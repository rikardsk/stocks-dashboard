#!/usr/bin/env node
/**
 * Lightweight local server for the Stocks Dashboard.
 * Serves static files and exposes POST /api/refresh for 1-click manual market updates.
 */

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  readWatchlist,
  saveWatchlist,
  readEtfWatchlist,
  saveEtfWatchlist,
  readWatchlistAlerts,
  saveWatchlistAlerts,
  fetchSingleWatchlistItem,
  fetchSingleEtfWatchlistItem,
  fetchYahooEtfMetadata,
  fetchSymbolHistory,
  runYahooScreener,
  hydrateScreenerHistory,
} from './fetch-market-data.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_PATH = path.join(__dirname, 'data.json');
const FETCHER_PATH = path.join(__dirname, 'fetch-market-data.mjs');
const FETCHER_URL = pathToFileURL(FETCHER_PATH).href;
const HISTORY_CACHE_TTL_MS = 5 * 60 * 1000;
const SCREENER_CACHE_TTL_MS = 5 * 60 * 1000;
const ETF_HOLDINGS_CACHE_TTL_MS = 15 * 60 * 1000;
const historyCache = new Map();
const screenerCache = new Map();
const screenerHydrateCache = new Map();
const etfHoldingsCache = new Map();

let cachedFetcherMod = null;
let cachedFetcherMtime = 0;

async function getLatestFetcher() {
  const stat = await fs.stat(FETCHER_PATH);
  if (!cachedFetcherMod || stat.mtimeMs !== cachedFetcherMtime) {
    historyCache.clear();
    screenerCache.clear();
    screenerHydrateCache.clear();
    etfHoldingsCache.clear();
    cachedFetcherMod = await import(`${FETCHER_URL}?t=${stat.mtimeMs}`);
    cachedFetcherMtime = stat.mtimeMs;
  }
  return cachedFetcherMod;
}

async function readDataFile() {
  try {
    const raw = await fs.readFile(DATA_PATH, 'utf8');
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

async function writeDataFile(data) {
  await fs.writeFile(DATA_PATH, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

async function runLatestRefresh() {
  historyCache.clear();
  const mod = await import(`${FETCHER_URL}?t=${Date.now()}`);
  return mod.refreshMarketData();
}
const PORT = Number(process.env.PORT || 3456);
const HOST = process.env.HOST || '127.0.0.1';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

let refreshInFlight = null;

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  const pathname = reqUrl.pathname;

  // Manual refresh endpoint
  if (pathname === '/api/refresh' && req.method === 'POST') {
    try {
      if (!refreshInFlight) {
        refreshInFlight = runLatestRefresh().finally(() => {
          refreshInFlight = null;
        });
      }
      const data = await refreshInFlight;
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify({ ok: true, data }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: err.message }));
    }
    return;
  }

  // Per-section refresh endpoints (earnings, ipos, macro, briefing, splits, news, index-changes)
  const sectionRefreshMap = {
    '/api/refresh/earnings': 'refreshKeyEarnings',
    '/api/refresh/ipos': 'refreshUpcomingIpos',
    '/api/refresh/macro': 'refreshMacroEvents',
    '/api/refresh/briefing': 'refreshWeeklyBriefing',
    '/api/refresh/splits': 'refreshUpcomingSplits',
    '/api/refresh/news': 'refreshStockNews',
    '/api/refresh/index-changes': 'refreshIndexChanges',
  };
  if (sectionRefreshMap[pathname] && req.method === 'POST') {
    try {
      const fetcher = await getLatestFetcher();
      const fnName = sectionRefreshMap[pathname];
      const result = await fetcher[fnName]();
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify({ ok: true, ...result }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: err.message }));
    }
    return;
  }

  // Instant Watchlist add/remove endpoint (supports list: 'stocks' | 'etfs')
  if (pathname === '/api/watchlist' && req.method === 'POST') {
    try {
      let body = '';
      for await (const chunk of req) body += chunk;
      const { action, symbol, list } = JSON.parse(body || '{}');
      const isEtf = list === 'etfs';
      const ticker = String(symbol || '').trim().toUpperCase();
      if (!/^[A-Z0-9.\-^=]{1,12}$/.test(ticker)) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: 'Invalid ticker symbol' }));
        return;
      }

      const current = isEtf ? await readEtfWatchlist() : await readWatchlist();
      const data = await readDataFile();
      const dataKey = isEtf ? 'etfWatchlist' : 'watchlist';
      const currentItems = Array.isArray(data[dataKey]) ? data[dataKey] : [];

      if (action === 'add') {
        if (current.includes(ticker) && currentItems.some((w) => w.symbol === ticker)) {
          res.writeHead(200, {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
          });
          res.end(JSON.stringify({ ok: true, data, list: isEtf ? 'etfs' : 'stocks', alreadyExists: true }));
          return;
        }

        let item;
        try {
          const fetcher = await getLatestFetcher();
          item = isEtf
            ? await fetcher.fetchSingleEtfWatchlistItem(ticker)
            : await fetcher.fetchSingleWatchlistItem(ticker);
        } catch (fetchErr) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: `Could not find ticker "${ticker}" (${fetchErr.message})` }));
          return;
        }

        const nextTickers = current.includes(ticker) ? current : [...current, ticker];
        if (isEtf) {
          await saveEtfWatchlist(nextTickers);
        } else {
          await saveWatchlist(nextTickers);
        }
        const filtered = currentItems.filter((w) => w.symbol !== ticker);
        data[dataKey] = [...filtered, item];
        await writeDataFile(data);

        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(JSON.stringify({ ok: true, data, list: isEtf ? 'etfs' : 'stocks' }));
        return;
      }

      if (action === 'remove') {
        const nextTickers = current.filter((t) => t !== ticker);
        if (isEtf) {
          await saveEtfWatchlist(nextTickers);
        } else {
          await saveWatchlist(nextTickers);
        }
        data[dataKey] = currentItems.filter((w) => w.symbol !== ticker);
        await writeDataFile(data);

        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(JSON.stringify({ ok: true, data, list: isEtf ? 'etfs' : 'stocks' }));
        return;
      }

      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'Unsupported action' }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: err.message }));
    }
    return;
  }

  // On-demand ETF Top Holdings & Fund Metadata endpoint (15m cache)
  if (pathname === '/api/etf/holdings' && req.method === 'GET') {
    const rawSymbol = String(reqUrl.searchParams.get('symbol') || '').trim().toUpperCase();
    if (!/^[A-Z0-9.\-^=]{1,16}$/.test(rawSymbol)) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'Invalid ticker symbol' }));
      return;
    }

    const cached = etfHoldingsCache.get(rawSymbol);
    if (cached && Date.now() - cached.ts < ETF_HOLDINGS_CACHE_TTL_MS) {
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify({ ok: true, data: cached.data, cached: true }));
      return;
    }

    try {
      const fetcher = await getLatestFetcher();
      const data = await fetcher.fetchYahooEtfMetadata(rawSymbol);
      etfHoldingsCache.set(rawSymbol, { ts: Date.now(), data });
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify({ ok: true, data, cached: false }));
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: err.message }));
    }
    return;
  }

  // Watchlist price alert endpoint (target above / stop below)
  if (pathname === '/api/watchlist/alert' && req.method === 'POST') {
    try {
      let body = '';
      for await (const chunk of req) body += chunk;
      const { symbol, above, below } = JSON.parse(body || '{}');
      const ticker = String(symbol || '').trim().toUpperCase();
      if (!/^[A-Z0-9.\-^=]{1,12}$/.test(ticker)) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: 'Invalid ticker symbol' }));
        return;
      }

      const currentAlerts = await readWatchlistAlerts();
      const nextAlerts = { ...currentAlerts, [ticker]: { above, below } };
      const saved = await saveWatchlistAlerts(nextAlerts);

      const data = await readDataFile();
      data.watchlistAlerts = saved;
      await writeDataFile(data);

      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify({ ok: true, alerts: saved, data }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: err.message }));
    }
    return;
  }

  // On-demand 2Y history endpoint for interactive chart drawer (5m in-memory cache)
  if (pathname === '/api/history' && req.method === 'GET') {
    const rawSymbol = String(reqUrl.searchParams.get('symbol') || '').trim().toUpperCase();
    const rawRange = String(reqUrl.searchParams.get('range') || '2y').trim().toLowerCase();
    if (!/^[A-Z0-9.\-^=]{1,16}$/.test(rawSymbol)) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'Invalid ticker symbol' }));
      return;
    }

    const cacheKey = `${rawSymbol}|${rawRange}`;
    const cached = historyCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < HISTORY_CACHE_TTL_MS) {
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify({ ok: true, data: cached.data, cached: true }));
      return;
    }

    try {
      const data = await fetchSymbolHistory(rawSymbol, rawRange);
      historyCache.set(cacheKey, { ts: Date.now(), data });
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify({ ok: true, data, cached: false }));
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: err.message }));
    }
    return;
  }

  // On-demand Equity Screener endpoint (Stage 1: instant server-side Yahoo filter, 5m cache)
  if (pathname === '/api/screener' && req.method === 'POST') {
    try {
      let body = '';
      for await (const chunk of req) body += chunk;
      const params = JSON.parse(body || '{}');
      const cacheKey = JSON.stringify({
        mcapMode: params.mcapMode || 'any',
        mcapMin: params.mcapMin ?? null,
        mcapMax: params.mcapMax ?? null,
        sector: params.sector || '',
        industry: params.industry || '',
        region: params.region || 'us',
        sortField: params.sortField || 'intradaymarketcap',
        sortType: params.sortType || 'DESC',
        limit: params.limit || 20,
        offset: params.offset || 0,
      });

      const fetcher = await getLatestFetcher();
      const cached = screenerCache.get(cacheKey);
      if (cached && Date.now() - cached.ts < SCREENER_CACHE_TTL_MS) {
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(JSON.stringify({ ok: true, data: cached.data, cached: true }));
        return;
      }

      const data = await fetcher.runYahooScreener(params);
      screenerCache.set(cacheKey, { ts: Date.now(), data });
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify({ ok: true, data, cached: false }));
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: err.message }));
    }
    return;
  }

  // On-demand Screener Stage 2 hydration (1W/1M/YTD/1Y/5Y + 30D sparkline, per-symbol 5m cache)
  if (pathname === '/api/screener/hydrate' && req.method === 'POST') {
    try {
      let body = '';
      for await (const chunk of req) body += chunk;
      const { symbols } = JSON.parse(body || '{}');
      if (!Array.isArray(symbols) || symbols.length === 0) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: 'symbols array is required' }));
        return;
      }

      const cleanSymbols = [...new Set(
        symbols
          .map((s) => String(s || '').trim().toUpperCase())
          .filter((s) => /^[A-Z0-9.\-^=]{1,16}$/.test(s))
      )].slice(0, 25);

      const fetcher = await getLatestFetcher();
      const now = Date.now();
      const result = {};
      const missing = [];

      for (const sym of cleanSymbols) {
        const hit = screenerHydrateCache.get(sym);
        if (hit && now - hit.ts < SCREENER_CACHE_TTL_MS) {
          result[sym] = hit.data;
        } else {
          missing.push(sym);
        }
      }

      if (missing.length > 0) {
        const fetched = await fetcher.hydrateScreenerHistory(missing);
        const ts = Date.now();
        for (const [sym, val] of Object.entries(fetched)) {
          screenerHydrateCache.set(sym, { ts, data: val });
          result[sym] = val;
        }
      }

      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify({ ok: true, data: result }));
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: err.message }));
    }
    return;
  }

  // Live data endpoint (always uncached)
  if (pathname === '/api/data' && req.method === 'GET') {
    try {
      const content = await fs.readFile(path.join(__dirname, 'data.json'), 'utf8');
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(content);
    } catch (err) {
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'data.json not found' }));
    }
    return;
  }

  // Static files
  const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const fullPath = path.resolve(__dirname, relPath);
  if (!fullPath.startsWith(__dirname)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  try {
    const stat = await fs.stat(fullPath);
    if (!stat.isFile()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    const content = await fs.readFile(fullPath);
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.json' ? 'no-store' : 'no-cache',
    });
    res.end(content);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Stocks Dashboard running at http://${HOST}:${PORT}`);
});
