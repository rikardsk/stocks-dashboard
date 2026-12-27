#!/usr/bin/env node
/**
 * Fetches live market data (S&P 500, Nasdaq, VIX, CNN Fear & Greed, and RSS stock news)
 * and merges it into data.json while preserving agent-curated macro events, IPOs, and briefings.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_PATH = path.join(__dirname, 'data.json');
const WATCHLIST_PATH = path.join(__dirname, 'watchlist.json');
const ETF_WATCHLIST_PATH = path.join(__dirname, 'etf-watchlist.json');
const WATCHLIST_ALERTS_PATH = path.join(__dirname, 'watchlist-alerts.json');
const DEFAULT_WATCHLIST = ['AAPL', 'MSFT', 'GOOGL', 'AMZN', 'META', 'TSLA', 'NVDA', 'AMD'];
const DEFAULT_ETF_WATCHLIST = ['VOO', 'QQQ', 'SCHD', 'SMH', 'GLD'];

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json,text/plain,*/*',
};

async function fetchJson(url, extraHeaders = {}) {
  const res = await fetch(url, {
    headers: { ...HEADERS, ...extraHeaders },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return res.json();
}

async function fetchText(url) {
  const res = await fetch(url, {
    headers: { ...HEADERS, Accept: 'application/rss+xml,application/xml,text/xml,*/*' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return res.text();
}

function pctChange(current, previous) {
  if (current == null || previous == null || previous === 0) return null;
  return Number((((current - previous) / previous) * 100).toFixed(2));
}

function absChange(current, previous) {
  if (current == null || previous == null) return null;
  return Number((current - previous).toFixed(2));
}

const SECTOR_ETFS = [
  { symbol: 'XLK', name: 'Technology', group: 'Cyclical' },
  { symbol: 'XLC', name: 'Comm. Services', group: 'Cyclical' },
  { symbol: 'XLY', name: 'Cons. Discret.', group: 'Cyclical' },
  { symbol: 'XLF', name: 'Financials', group: 'Cyclical' },
  { symbol: 'XLI', name: 'Industrials', group: 'Cyclical' },
  { symbol: 'XLB', name: 'Materials', group: 'Cyclical' },
  { symbol: 'XLE', name: 'Energy', group: 'Cyclical' },
  { symbol: 'XLRE', name: 'Real Estate', group: 'Rate-Sensitive' },
  { symbol: 'XLV', name: 'Health Care', group: 'Defensive' },
  { symbol: 'XLP', name: 'Cons. Staples', group: 'Defensive' },
  { symbol: 'XLU', name: 'Utilities', group: 'Defensive' },
];

const INDUSTRY_ETFS = [
  { symbol: 'SMH', name: 'Semiconductors', sector: 'Technology' },
  { symbol: 'IGV', name: 'Software', sector: 'Technology' },
  { symbol: 'CIBR', name: 'Cybersecurity', sector: 'Technology' },
  { symbol: 'BOTZ', name: 'AI & Robotics', sector: 'Technology' },
  { symbol: 'XBI', name: 'Biotech', sector: 'Health Care' },
  { symbol: 'XPH', name: 'Pharmaceuticals', sector: 'Health Care' },
  { symbol: 'IHI', name: 'Medical Devices', sector: 'Health Care' },
  { symbol: 'ITA', name: 'Aerospace & Defense', sector: 'Industrials' },
  { symbol: 'IYT', name: 'Transportation', sector: 'Industrials' },
  { symbol: 'JETS', name: 'Airlines', sector: 'Industrials' },
  { symbol: 'XHB', name: 'Homebuilders', sector: 'Cons. Discret.' },
  { symbol: 'XRT', name: 'Retail', sector: 'Cons. Discret.' },
  { symbol: 'KRE', name: 'Regional Banks', sector: 'Financials' },
  { symbol: 'KBE', name: 'Banks', sector: 'Financials' },
  { symbol: 'KIE', name: 'Insurance', sector: 'Financials' },
  { symbol: 'XOP', name: 'Oil & Gas E&P', sector: 'Energy' },
  { symbol: 'TAN', name: 'Solar', sector: 'Energy' },
  { symbol: 'URA', name: 'Uranium & Nuclear', sector: 'Energy' },
  { symbol: 'GDX', name: 'Gold Miners', sector: 'Materials' },
  { symbol: 'XME', name: 'Metals & Mining', sector: 'Materials' },
];

async function fetchYahooPreviousClose(symbol) {
  try {
    const encoded = encodeURIComponent(symbol);
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encoded}?range=1d&interval=1d`;
    const json = await fetchJson(url);
    const meta = json?.chart?.result?.[0]?.meta;
    const prev = meta?.previousClose ?? meta?.chartPreviousClose;
    return prev != null && Number.isFinite(prev) && prev > 0 ? Number(prev.toFixed(2)) : null;
  } catch {
    return null;
  }
}

async function fetchYahooSeries(symbol, displayName, range = '2y', { includeFullHistory = false } = {}) {
  const encoded = encodeURIComponent(symbol);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encoded}?range=${range}&interval=1d`;
  const json = await fetchJson(url);
  const result = json?.chart?.result?.[0];
  if (!result) throw new Error(`No chart result for ${symbol}`);

  const meta = result.meta || {};
  const timestamps = result.timestamp || [];
  const quote = result.indicators?.quote?.[0] || {};
  const closes = quote.close || [];
  const highs = quote.high || [];
  const lows = quote.low || [];

  const points = [];
  let lastRawIdx = -1;
  for (let i = 0; i < timestamps.length; i++) {
    const close = closes[i];
    if (close != null && Number.isFinite(close)) {
      lastRawIdx = i;
      const d = new Date(timestamps[i] * 1000);
      const pt = {
        date: d.toISOString().slice(0, 10),
        close: Number(close.toFixed(2)),
      };
      if (includeFullHistory) {
        if (highs[i] != null && Number.isFinite(highs[i])) pt.high = Number(highs[i].toFixed(2));
        if (lows[i] != null && Number.isFinite(lows[i])) pt.low = Number(lows[i].toFixed(2));
      }
      points.push(pt);
    }
  }

  if (points.length < 2) {
    throw new Error(`Insufficient price history for ${symbol}`);
  }

  const latestPrice = Number((meta.regularMarketPrice ?? points[points.length - 1].close).toFixed(2));
  const lastIdx = points.length - 1;
  const latestDateStr = points[lastIdx].date;
  const currentYear = latestDateStr.slice(0, 4);

  let dayPrev = points[Math.max(0, lastIdx - 1)].close;
  if (meta.previousClose != null && Number.isFinite(meta.previousClose) && meta.previousClose > 0) {
    dayPrev = Number(meta.previousClose.toFixed(2));
  } else {
    // Yahoo's multi-day interval=1d series can temporarily return null (or omit) yesterday's bar
    // during live sessions. Detect that gap and fetch the authoritative 1d chartPreviousClose.
    const prevBarNull = lastRawIdx > 0 && (closes[lastRawIdx - 1] == null || !Number.isFinite(closes[lastRawIdx - 1]));
    const marketDateStr =
      meta.regularMarketTime != null
        ? new Date(meta.regularMarketTime * 1000).toISOString().slice(0, 10)
        : null;
    const marketDateAhead = marketDateStr != null && marketDateStr > latestDateStr;
    const latestDateObj = new Date(`${latestDateStr}T00:00:00Z`);
    const prevDateObj = new Date(`${points[lastIdx - 1].date}T00:00:00Z`);
    const gapDays = Math.round((latestDateObj - prevDateObj) / 86400000);
    const dow = latestDateObj.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
    const expectedMaxGap = dow === 1 ? 3 : dow === 0 ? 2 : 1;
    const dateGapSuspicious = gapDays > expectedMaxGap;

    if (prevBarNull || marketDateAhead || dateGapSuspicious) {
      const exactPrev = await fetchYahooPreviousClose(symbol);
      if (exactPrev != null) {
        dayPrev = exactPrev;
      }
    }
  }
  const weekPrev = points[Math.max(0, lastIdx - 5)].close;
  const monthPrev = points[Math.max(0, lastIdx - 21)].close;

  // YTD baseline: last trading day of previous calendar year (fallback: first point of current year)
  let ytdPrev = null;
  for (let i = lastIdx; i >= 0; i--) {
    if (points[i].date < `${currentYear}-01-01`) {
      ytdPrev = points[i].close;
      break;
    }
  }
  if (ytdPrev == null) {
    ytdPrev = points[0].close;
  }

  // 1Y baseline: closest trading day on or before 1 calendar year ago
  const oneYearAgoDate = new Date(`${latestDateStr}T00:00:00Z`);
  oneYearAgoDate.setUTCFullYear(oneYearAgoDate.getUTCFullYear() - 1);
  const oneYearAgoStr = oneYearAgoDate.toISOString().slice(0, 10);
  let yearPrev = points[0].close;
  for (let i = lastIdx; i >= 0; i--) {
    if (points[i].date <= oneYearAgoStr) {
      yearPrev = points[i].close;
      break;
    }
  }

  // 5Y baseline: closest trading day on or before 5 calendar years ago (requires ~5Y of history)
  const fiveYearsAgoDate = new Date(`${latestDateStr}T00:00:00Z`);
  fiveYearsAgoDate.setUTCFullYear(fiveYearsAgoDate.getUTCFullYear() - 5);
  const fiveYearsAgoStr = fiveYearsAgoDate.toISOString().slice(0, 10);
  const fiveYearToleranceDate = new Date(fiveYearsAgoDate.getTime());
  fiveYearToleranceDate.setUTCDate(fiveYearToleranceDate.getUTCDate() + 30);
  const fiveYearToleranceStr = fiveYearToleranceDate.toISOString().slice(0, 10);
  let fiveYearPrev = null;
  if (points[0].date <= fiveYearToleranceStr) {
    fiveYearPrev = points[0].close;
    for (let i = lastIdx; i >= 0; i--) {
      if (points[i].date <= fiveYearsAgoStr) {
        fiveYearPrev = points[i].close;
        break;
      }
    }
  }

  const series = {
    symbol,
    name: displayName || meta.shortName || meta.longName || symbol,
    shortName: meta.shortName || displayName || symbol,
    exchange: meta.fullExchangeName || meta.exchangeName || '',
    price: latestPrice,
    currency: meta.currency || 'USD',
    marketState: meta.marketState || 'CLOSED',
    change1D: absChange(latestPrice, dayPrev),
    change1DPct: pctChange(latestPrice, dayPrev),
    change1W: absChange(latestPrice, weekPrev),
    change1WPct: pctChange(latestPrice, weekPrev),
    change1M: absChange(latestPrice, monthPrev),
    change1MPct: pctChange(latestPrice, monthPrev),
    changeYTD: absChange(latestPrice, ytdPrev),
    changeYTDPct: pctChange(latestPrice, ytdPrev),
    change1Y: absChange(latestPrice, yearPrev),
    change1YPct: pctChange(latestPrice, yearPrev),
    change5Y: absChange(latestPrice, fiveYearPrev),
    change5YPct: pctChange(latestPrice, fiveYearPrev),
    dayHigh: meta.regularMarketDayHigh != null ? Number(meta.regularMarketDayHigh.toFixed(2)) : null,
    dayLow: meta.regularMarketDayLow != null ? Number(meta.regularMarketDayLow.toFixed(2)) : null,
    fiftyTwoWeekHigh: meta.fiftyTwoWeekHigh != null ? Number(meta.fiftyTwoWeekHigh.toFixed(2)) : null,
    fiftyTwoWeekLow: meta.fiftyTwoWeekLow != null ? Number(meta.fiftyTwoWeekLow.toFixed(2)) : null,
    history: points.slice(-30),
  };

  if (includeFullHistory) {
    series.points = points;
  }

  return series;
}

export async function fetchSymbolHistory(symbol, range = '2y') {
  const allowedRanges = new Set(['1mo', '3mo', '6mo', 'ytd', '1y', '2y', '5y']);
  const safeRange = allowedRanges.has(range) ? range : '2y';
  return fetchYahooSeries(symbol, null, safeRange, { includeFullHistory: true });
}

// ---------------------------------------------------------------------------
// Yahoo Finance Equity Screener (cookie + crumb auth, server-side filtering)
// ---------------------------------------------------------------------------
const CRUMB_TTL_MS = 30 * 60 * 1000;
let yahooAuthCache = { cookie: '', crumb: '', ts: 0 };

async function getYahooAuth(forceRefresh = false) {
  if (
    !forceRefresh &&
    yahooAuthCache.crumb &&
    yahooAuthCache.cookie &&
    Date.now() - yahooAuthCache.ts < CRUMB_TTL_MS
  ) {
    return yahooAuthCache;
  }

  const r1 = await fetch('https://fc.yahoo.com', {
    headers: { 'User-Agent': HEADERS['User-Agent'] },
    redirect: 'manual',
    signal: AbortSignal.timeout(12000),
  });
  const setCookies =
    typeof r1.headers.getSetCookie === 'function'
      ? r1.headers.getSetCookie()
      : [r1.headers.get('set-cookie')].filter(Boolean);
  const cookie = setCookies
    .map((c) => String(c).split(';')[0].trim())
    .filter(Boolean)
    .join('; ');

  const r2 = await fetch('https://query1.finance.yahoo.com/v1/test/getcrumb', {
    headers: { 'User-Agent': HEADERS['User-Agent'], Cookie: cookie },
    signal: AbortSignal.timeout(12000),
  });
  if (!r2.ok) {
    throw new Error(`Yahoo crumb error (HTTP ${r2.status})`);
  }
  const crumb = (await r2.text()).trim();
  if (!crumb || crumb.startsWith('<')) {
    throw new Error('Failed to obtain valid Yahoo Finance crumb');
  }

  yahooAuthCache = { cookie, crumb, ts: Date.now() };
  return yahooAuthCache;
}

const ALLOWED_SCREENER_REGIONS = new Set(['us', 'se', 'gb', 'de', 'ca', 'all']);
const SCREENER_REGION_EXCHANGES = {
  // NYSE (NYQ) + Nasdaq Global Select (NMS), Global Market (NGM), Capital Market (NCM)
  us: ['NYQ', 'NMS', 'NGM', 'NCM'],
  // Nasdaq Stockholm & Nasdaq First North Sweden (both indexed under STO on Yahoo Finance)
  se: ['STO'],
};
const ALLOWED_SORT_FIELDS = new Set(['intradaymarketcap', 'percentchange', 'intradayprice', 'dayvolume']);

export async function runYahooScreener({
  mcapMode = 'any',
  mcapMin = null,
  mcapMax = null,
  sector = '',
  industry = '',
  region = 'us',
  sortField = 'intradaymarketcap',
  sortType = 'DESC',
  limit = 20,
  offset = 0,
} = {}) {
  const safeRegion = ALLOWED_SCREENER_REGIONS.has(String(region).toLowerCase())
    ? String(region).toLowerCase()
    : 'us';
  const safeLimit = Math.min(25, Math.max(5, Number(limit) || 20));
  const safeOffset = Math.max(0, Number(offset) || 0);
  const safeSortField = ALLOWED_SORT_FIELDS.has(sortField) ? sortField : 'intradaymarketcap';
  const safeSortType = String(sortType).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  const operands = [];
  if (safeRegion !== 'all') {
    operands.push({ operator: 'eq', operands: ['region', safeRegion] });
  }

  const regionExchanges = SCREENER_REGION_EXCHANGES[safeRegion];
  if (Array.isArray(regionExchanges) && regionExchanges.length === 1) {
    operands.push({ operator: 'eq', operands: ['exchange', regionExchanges[0]] });
  } else if (Array.isArray(regionExchanges) && regionExchanges.length > 1) {
    operands.push({
      operator: 'OR',
      operands: regionExchanges.map((ex) => ({ operator: 'eq', operands: ['exchange', ex] })),
    });
  }

  const minVal = mcapMin != null && Number.isFinite(Number(mcapMin)) ? Number(mcapMin) : null;
  const maxVal = mcapMax != null && Number.isFinite(Number(mcapMax)) ? Number(mcapMax) : null;

  if (mcapMode === 'above' && minVal != null && minVal >= 0) {
    operands.push({ operator: 'gt', operands: ['intradaymarketcap', minVal] });
  } else if (mcapMode === 'below' && maxVal != null && maxVal > 0) {
    operands.push({ operator: 'lt', operands: ['intradaymarketcap', maxVal] });
  } else if (mcapMode === 'between' && minVal != null && maxVal != null && maxVal > minVal) {
    operands.push({ operator: 'btwn', operands: ['intradaymarketcap', minVal, maxVal] });
  }

  const cleanSector = String(sector || '').trim();
  if (cleanSector) {
    operands.push({ operator: 'eq', operands: ['sector', cleanSector] });
  }

  const cleanIndustry = String(industry || '').trim();
  if (cleanIndustry) {
    operands.push({ operator: 'eq', operands: ['industry', cleanIndustry] });
  }

  // Yahoo screener requires at least one operand in query
  if (operands.length === 0) {
    operands.push({ operator: 'gt', operands: ['intradaymarketcap', 0] });
  }

  const payload = {
    size: safeLimit,
    offset: safeOffset,
    sortField: safeSortField,
    sortType: safeSortType,
    quoteType: 'EQUITY',
    query: {
      operator: 'AND',
      operands,
    },
  };

  async function executeRequest(forceRefreshAuth = false) {
    const { cookie, crumb } = await getYahooAuth(forceRefreshAuth);
    const url = `https://query1.finance.yahoo.com/v1/finance/screener?crumb=${encodeURIComponent(crumb)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'User-Agent': HEADERS['User-Agent'],
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    });
    return res;
  }

  let res = await executeRequest(false);
  if (res.status === 401 || res.status === 403) {
    res = await executeRequest(true);
  }
  if (!res.ok) {
    throw new Error(`Yahoo screener failed (HTTP ${res.status})`);
  }

  const json = await res.json();
  const result = json?.finance?.result?.[0];
  if (!result) {
    return { total: 0, count: 0, offset: safeOffset, limit: safeLimit, items: [] };
  }

  const quotes = Array.isArray(result.quotes) ? result.quotes : [];
  const items = quotes
    .filter((q) => q && q.symbol)
    .map((q) => {
      const price = q.regularMarketPrice != null ? Number(Number(q.regularMarketPrice).toFixed(2)) : null;
      const hi52 = q.fiftyTwoWeekHigh != null ? Number(Number(q.fiftyTwoWeekHigh).toFixed(2)) : null;
      const lo52 = q.fiftyTwoWeekLow != null ? Number(Number(q.fiftyTwoWeekLow).toFixed(2)) : null;
      const pctFrom52WHigh =
        price != null && hi52 != null && hi52 > 0
          ? Number((((price - hi52) / hi52) * 100).toFixed(2))
          : null;
      return {
        symbol: String(q.symbol).toUpperCase(),
        name: q.shortName || q.longName || q.symbol,
        price,
        currency: q.currency || 'USD',
        marketCap: q.marketCap != null && Number.isFinite(q.marketCap) ? Number(q.marketCap) : null,
        exchange: q.fullExchangeName || q.exchange || '',
        change1D: q.regularMarketChange != null ? Number(Number(q.regularMarketChange).toFixed(2)) : null,
        change1DPct:
          q.regularMarketChangePercent != null ? Number(Number(q.regularMarketChangePercent).toFixed(2)) : null,
        change1WPct: null,
        change1MPct: null,
        changeYTDPct: null,
        change1YPct: null,
        change5YPct: null,
        dayHigh: q.regularMarketDayHigh != null ? Number(Number(q.regularMarketDayHigh).toFixed(2)) : null,
        dayLow: q.regularMarketDayLow != null ? Number(Number(q.regularMarketDayLow).toFixed(2)) : null,
        fiftyTwoWeekHigh: hi52,
        fiftyTwoWeekLow: lo52,
        pctFrom52WHigh,
        history: [],
        historyLoaded: false,
      };
    });

  return {
    total: Number(result.total ?? items.length),
    count: items.length,
    offset: safeOffset,
    limit: safeLimit,
    items,
  };
}

export async function hydrateScreenerHistory(symbols = []) {
  const unique = [...new Set(symbols.map((s) => String(s || '').trim().toUpperCase()).filter(Boolean))].slice(0, 25);
  const out = {};
  const CONCURRENCY = 5;

  for (let i = 0; i < unique.length; i += CONCURRENCY) {
    const batch = unique.slice(i, i + CONCURRENCY);
    const settled = await Promise.allSettled(
      batch.map((sym) => fetchYahooSeries(sym, null, '5y'))
    );
    settled.forEach((res, idx) => {
      const sym = batch[idx];
      if (res.status === 'fulfilled' && res.value) {
        const s = res.value;
        out[sym] = {
          change1WPct: s.change1WPct,
          change1MPct: s.change1MPct,
          changeYTDPct: s.changeYTDPct,
          change1YPct: s.change1YPct,
          change5YPct: s.change5YPct,
          fiftyTwoWeekHigh: s.fiftyTwoWeekHigh,
          fiftyTwoWeekLow: s.fiftyTwoWeekLow,
          history: s.history || [],
          historyLoaded: true,
        };
      } else {
        out[sym] = {
          change1WPct: null,
          change1MPct: null,
          changeYTDPct: null,
          change1YPct: null,
          change5YPct: null,
          history: [],
          historyLoaded: true,
        };
      }
    });
  }

  return out;
}

function classifyVix(level) {
  if (level < 15) return { label: 'Calm', tone: 'calm', note: 'Low implied volatility — complacent / steady tape.' };
  if (level < 20) return { label: 'Normal', tone: 'normal', note: 'Healthy baseline volatility for equities.' };
  if (level < 25) return { label: 'Elevated', tone: 'elevated', note: 'Heightened hedging demand — choppy sessions likely.' };
  return { label: 'High Stress', tone: 'stress', note: 'Risk-off regime — wide intraday swings expected.' };
}

async function fetchFearAndGreed() {
  const url = 'https://production.dataviz.cnn.io/index/fearandgreed/graphdata';
  const json = await fetchJson(url, {
    Referer: 'https://edition.cnn.com/markets/fear-and-greed',
    Origin: 'https://edition.cnn.com',
  });
  const fg = json?.fear_and_greed;
  if (!fg || fg.score == null) throw new Error('Invalid Fear & Greed payload');

  const histRaw = json?.fear_and_greed_historical?.data || [];
  const fullHistory = histRaw.map((pt) => ({
    date: new Date(pt.x).toISOString().slice(0, 10),
    score: Number(pt.y.toFixed(1)),
  }));
  const history = fullHistory.slice(-30);

  return {
    score: Number(fg.score.toFixed(1)),
    rating: fg.rating || 'neutral',
    previousClose: fg.previous_close != null ? Number(fg.previous_close.toFixed(1)) : null,
    previous1Week: fg.previous_1_week != null ? Number(fg.previous_1_week.toFixed(1)) : null,
    previous1Month: fg.previous_1_month != null ? Number(fg.previous_1_month.toFixed(1)) : null,
    previous1Year: fg.previous_1_year != null ? Number(fg.previous_1_year.toFixed(1)) : null,
    timestamp: fg.timestamp || new Date().toISOString(),
    history,
    fullHistory,
  };
}

function decodeXmlEntities(str) {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseRssItems(xml, sourceName, limit = 6) {
  const items = [];
  const itemRegex = /<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi;
  let match;
  while ((match = itemRegex.exec(xml)) !== null && items.length < limit) {
    const block = match[1];
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
    const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/i);
    const pubDateMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
    const descMatch = block.match(/<description>([\s\S]*?)<\/description>/i);

    const title = titleMatch ? decodeXmlEntities(titleMatch[1]) : '';
    const link = linkMatch ? decodeXmlEntities(linkMatch[1]) : '';
    let publishedAt = null;
    if (pubDateMatch) {
      const parsedDate = new Date(decodeXmlEntities(pubDateMatch[1]));
      if (!Number.isNaN(parsedDate.getTime())) {
        publishedAt = parsedDate.toISOString();
      }
    }
    const summary = descMatch ? decodeXmlEntities(descMatch[1]).slice(0, 220) : '';

    if (title && link) {
      items.push({
        title,
        source: sourceName,
        url: link,
        publishedAt,
        summary,
        tag: 'Markets',
      });
    }
  }
  return items;
}

async function fetchLiveHeadlines() {
  const feeds = [
    { name: 'CNBC Markets', url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258' },
    { name: 'Yahoo Finance', url: 'https://finance.yahoo.com/news/rssindex' },
    { name: 'InvestorPlace', url: 'https://investorplace.com/feed/' },
    { name: 'Seeking Alpha', url: 'https://seekingalpha.com/market_currents.xml' },
    { name: 'Benzinga', url: 'https://www.benzinga.com/feed' },
    { name: 'MarketWatch', url: 'https://feeds.content.dowjones.io/public/rss/mw_topstories' },
    { name: 'Motley Fool', url: 'https://www.fool.com/feeds/index.aspx' },
  ];

  const feedResults = await Promise.allSettled(
    feeds.map(async (feed) => {
      const xml = await fetchText(feed.url);
      return parseRssItems(xml, feed.name, 6);
    })
  );

  const collected = [];
  for (const res of feedResults) {
    if (res.status === 'fulfilled') {
      collected.push(...res.value);
    }
  }

  // Deduplicate by normalized title and sort newest first
  const seen = new Set();
  const deduped = [];
  for (const item of collected) {
    const key = item.title.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 60);
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(item);
    }
  }
  deduped.sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));
  return deduped.slice(0, 42);
}

function cleanWikiCell(html) {
  return decodeXmlEntities(
    html
      .replace(/<sup\b[^>]*>[\s\S]*?<\/sup>/gi, '')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/&#91;\d+&#93;|\[\d+\]/g, '')
      .replace(/\s+/g, ' ')
  ).trim();
}

function parseDateToIso(dateStr) {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  // Handle MM/DD/YYYY (from Nasdaq API)
  const slashMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const [, m, d, y] = slashMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const parsed = new Date(`${trimmed} UTC`);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return null;
}

function formatShortDate(iso) {
  if (!iso) return 'TBD';
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function parseWikiIndexChangesTable(html, indexName, indexCode, maxRows = 12) {
  const tableMatch = html.match(/<table[^>]*id="changes"[^>]*>([\s\S]*?)<\/table>/i)
    || html.match(/<table[^>]*class="[^"]*wikitable[^"]*"[^>]*>([\s\S]*?)<\/table>/i);
  if (!tableMatch) return [];

  const rowsHtml = [...tableMatch[1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((m) => m[1]);
  const todayIso = new Date().toISOString().slice(0, 10);
  const results = [];
  const activeSpans = []; // track rowspan carryovers per column

  for (const rowHtml of rowsHtml) {
    // Skip header rows
    if (/<th\b/i.test(rowHtml) && !/<td\b/i.test(rowHtml)) continue;

    const cells = [];
    const tdMatches = [...rowHtml.matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/gi)];
    if (tdMatches.length === 0) continue;

    let col = 0;
    let tdIdx = 0;
    while (tdIdx < tdMatches.length || activeSpans[col]?.remaining > 0) {
      if (activeSpans[col]?.remaining > 0) {
        cells[col] = activeSpans[col].value;
        activeSpans[col].remaining -= 1;
        col += 1;
      } else if (tdIdx < tdMatches.length) {
        const attrs = tdMatches[tdIdx][1] || '';
        const text = cleanWikiCell(tdMatches[tdIdx][2]);
        const rowspanMatch = attrs.match(/rowspan=["']?(\d+)/i);
        const colspanMatch = attrs.match(/colspan=["']?(\d+)/i);
        const rowspan = rowspanMatch ? Number(rowspanMatch[1]) : 1;
        const colspan = colspanMatch ? Number(colspanMatch[1]) : 1;
        for (let c = 0; c < colspan; c++) {
          cells[col] = text;
          if (rowspan > 1) {
            activeSpans[col] = { value: text, remaining: rowspan - 1 };
          }
          col += 1;
        }
        tdIdx += 1;
      } else {
        break;
      }
    }

    const rawDate = cells[0] || '';
    const addedTicker = (cells[1] || '').toUpperCase();
    const addedName = cells[2] || '';
    const removedTicker = (cells[3] || '').toUpperCase();
    const removedName = cells[4] || '';
    const reason = cells[5] || '';

    const dateIso = parseDateToIso(rawDate);
    if (!dateIso || (!addedTicker && !removedTicker)) continue;

    results.push({
      index: indexName,
      indexCode,
      date: dateIso,
      dateLabel: formatShortDate(dateIso),
      status: dateIso >= todayIso ? 'upcoming' : 'recent',
      addedTicker: addedTicker || null,
      addedName: addedName || null,
      removedTicker: removedTicker || null,
      removedName: removedName || null,
      reason,
    });

    if (results.length >= maxRows) break;
  }

  return results;
}

async function fetchIndexChanges() {
  const wikiHeaders = {
    'User-Agent': 'StocksDashboard/1.0 (local personal market dashboard)',
    Accept: 'application/json',
  };

  const [spRes, ndxRes] = await Promise.allSettled([
    fetchJson(
      'https://en.wikipedia.org/w/api.php?action=parse&page=Historical_components_of_the_S%26P_500&prop=text&section=0&format=json',
      wikiHeaders
    ),
    fetchJson(
      'https://en.wikipedia.org/w/api.php?action=parse&page=Historical_components_of_the_Nasdaq-100&prop=text&section=0&format=json',
      wikiHeaders
    ),
  ]);

  const changes = [];
  const changeErrors = [];

  if (spRes.status === 'fulfilled') {
    const html = spRes.value?.parse?.text?.['*'] || '';
    changes.push(...parseWikiIndexChangesTable(html, 'S&P 500', 'SP500', 10));
  } else {
    changeErrors.push(`S&P 500 Changes: ${spRes.reason.message}`);
  }

  if (ndxRes.status === 'fulfilled') {
    const html = ndxRes.value?.parse?.text?.['*'] || '';
    changes.push(...parseWikiIndexChangesTable(html, 'Nasdaq-100', 'NDX100', 10));
  } else {
    changeErrors.push(`Nasdaq-100 Changes: ${ndxRes.reason.message}`);
  }

  // Sort newest / upcoming effective dates first, then S&P 500 before Nasdaq-100 on same date
  changes.sort((a, b) => {
    const dateCmp = (b.date || '').localeCompare(a.date || '');
    if (dateCmp !== 0) return dateCmp;
    return (a.indexCode || '').localeCompare(b.indexCode || '');
  });

  return { changes: changes.slice(0, 16), changeErrors };
}

function classifySplitRatio(rawRatio = '') {
  const cleaned = String(rawRatio).trim();
  const match = cleaned.match(/(\d+(?:\.\d+)?)\s*(?::|for|-)\s*(\d+(?:\.\d+)?)/i);
  if (match) {
    const left = Number(match[1]);
    const right = Number(match[2]);
    const normalized = `${match[1]}:${match[2]}`;
    if (left > right) return { type: 'forward', ratioLabel: normalized };
    if (left < right) return { type: 'reverse', ratioLabel: normalized };
    return { type: 'other', ratioLabel: normalized };
  }
  if (cleaned.includes('%')) {
    return { type: 'forward', ratioLabel: cleaned };
  }
  return { type: 'other', ratioLabel: cleaned || 'TBD' };
}

async function fetchUpcomingSplits() {
  const url = 'https://api.nasdaq.com/api/calendar/splits';
  const json = await fetchJson(url, {
    Origin: 'https://www.nasdaq.com',
    Referer: 'https://www.nasdaq.com/',
  });

  const rows = json?.data?.rows || [];
  const todayIso = new Date().toISOString().slice(0, 10);

  const splits = rows
    .map((row) => {
      const symbol = String(row.symbol || '').trim().toUpperCase();
      const name = String(row.name || '').trim();
      const dateIso = parseDateToIso(row.executionDate || '');
      const { type, ratioLabel } = classifySplitRatio(row.ratio);
      if (!symbol) return null;
      return {
        symbol,
        name: name || symbol,
        ratio: ratioLabel,
        type, // 'forward' | 'reverse' | 'other'
        executionDate: dateIso,
        dateLabel: dateIso ? formatShortDate(dateIso) : row.executionDate || 'TBD',
        status: !dateIso || dateIso >= todayIso ? 'upcoming' : 'recent',
      };
    })
    .filter(Boolean);

  // Soonest upcoming splits first
  splits.sort((a, b) => (a.executionDate || '9999-99-99').localeCompare(b.executionDate || '9999-99-99'));
  return splits;
}

const RIKSBANK_SCHEDULE_FALLBACK = [
  { date: '2027-02-03', time: '09:30 CET', title: 'Riksbankens räntebesked (Penningpolitisk uppdatering)', summary: 'Direktionens penningpolitiska beslut inklusive styrräntan och uppdaterad penningpolitisk bedömning.', url: 'https://www.riksbank.se/sv/press-och-publicerat/kalender/kalender-2027/' },
  { date: '2027-03-24', time: '09:30 CET', title: 'Riksbankens räntebesked & Penningpolitisk rapport', summary: 'Beslut om styrräntan samt fullständig penningpolitisk rapport med ny räntebana och inflationsprognos.', url: 'https://www.riksbank.se/sv/press-och-publicerat/kalender/kalender-2027/' },
  { date: '2027-05-05', time: '09:30 CET', title: 'Riksbankens räntebesked (Penningpolitisk uppdatering)', summary: 'Direktionens penningpolitiska beslut inklusive styrräntan och penningpolitisk uppdatering.', url: 'https://www.riksbank.se/sv/press-och-publicerat/kalender/kalender-2027/' },
  { date: '2027-06-22', time: '09:30 CET', title: 'Riksbankens räntebesked & Penningpolitisk rapport', summary: 'Beslut om styrräntan samt penningpolitisk rapport med uppdaterade makro- och ränteprognoser.', url: 'https://www.riksbank.se/sv/press-och-publicerat/kalender/kalender-2027/' },
  { date: '2027-08-19', time: '09:30 CET', title: 'Riksbankens räntebesked (Penningpolitisk uppdatering)', summary: 'Direktionens penningpolitiska beslut inklusive styrräntan och penningpolitisk uppdatering.', url: 'https://www.riksbank.se/sv/press-och-publicerat/kalender/kalender-2027/' },
  { date: '2027-09-23', time: '09:30 CET', title: 'Riksbankens räntebesked & Penningpolitisk rapport', summary: 'Beslut om styrräntan samt penningpolitisk rapport med ny räntebana.', url: 'https://www.riksbank.se/sv/press-och-publicerat/kalender/kalender-2027/' },
  { date: '2027-10-28', time: '09:30 CET', title: 'Riksbankens räntebesked (Penningpolitisk uppdatering)', summary: 'Direktionens penningpolitiska beslut inklusive styrräntan och penningpolitisk uppdatering.', url: 'https://www.riksbank.se/sv/press-och-publicerat/kalender/kalender-2027/' },
  { date: '2027-12-16', time: '09:30 CET', title: 'Riksbankens räntebesked & Penningpolitisk rapport', summary: 'Årets sista räntebesked samt penningpolitisk rapport för december 2027.', url: 'https://www.riksbank.se/sv/press-och-publicerat/kalender/kalender-2027/' },
];

async function fetchRiksbankRateSchedule() {
  const year = new Date().getUTCFullYear();
  const years = [year, year + 1];

  const settled = await Promise.allSettled(
    years.map(async (y) => {
      const html = await fetchText(
        `https://www.riksbank.se/sv/press-och-publicerat/kalender/kalender-${y}/`
      );
      const regex =
        /<a[^>]+href="([^"]*kalender-\d{4}\/(\d{4}-\d{2}-\d{2})[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
      const found = [];
      let m;
      while ((m = regex.exec(html)) !== null) {
        const href = m[1];
        const date = m[2];
        if (href.includes('/Download')) continue;
        const rawText = decodeXmlEntities(m[3]).replace(/^Visa\s+(?:mer|mindre)\s+F[öo]r\s+/i, '').trim();
        if (!/publicering av penningpolitiskt beslut/i.test(rawText)) continue;
        const isReport = /penningpolitisk rapport/i.test(rawText);
        found.push({
          date,
          time: '09:30 CET',
          title: isReport
            ? 'Riksbankens räntebesked & Penningpolitisk rapport'
            : 'Riksbankens räntebesked (Penningpolitisk uppdatering)',
          summary: isReport
            ? 'Beslut om styrräntan samt fullständig penningpolitisk rapport med ny räntebana och inflationsprognos.'
            : 'Direktionens penningpolitiska beslut inklusive styrräntan och penningpolitisk uppdatering.',
          url: href.startsWith('http') ? href : `https://www.riksbank.se${href}`,
        });
      }
      return found;
    })
  );

  const byDate = new Map();
  for (const res of settled) {
    if (res.status !== 'fulfilled') continue;
    for (const item of res.value) {
      if (!byDate.has(item.date)) byDate.set(item.date, item);
    }
  }

  const dynamic = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  return dynamic.length > 0 ? dynamic : RIKSBANK_SCHEDULE_FALLBACK;
}

function getWeekdayShort(iso) {
  if (!iso) return '';
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
}

async function fetchSwedishMacroEvents() {
  const todayIso = new Date().toISOString().slice(0, 10);
  const in30Days = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const events = [];

  const [scheduleRes, pressRes, calRes] = await Promise.allSettled([
    fetchRiksbankRateSchedule(),
    fetchText('https://www.riksbank.se/sv/rss/pressmeddelanden/'),
    fetchText('https://www.riksbank.se/sv/rss/kalender/'),
  ]);

  // 1. Next 2 official upcoming Riksbanken policy rate decisions (fetched dynamically from riksbank.se)
  const schedule =
    scheduleRes.status === 'fulfilled' && scheduleRes.value.length > 0
      ? scheduleRes.value
      : RIKSBANK_SCHEDULE_FALLBACK;
  const upcomingDecisions = schedule.filter((d) => d.date >= todayIso).slice(0, 2);
  for (const dec of upcomingDecisions) {
    events.push({
      date: dec.date,
      dayOfWeek: getWeekdayShort(dec.date),
      dateLabel: formatShortDate(dec.date),
      time: dec.time,
      title: dec.title,
      category: 'Riksbanken',
      region: 'SE',
      impact: 'high',
      status: 'upcoming',
      summary: dec.summary,
      url: dec.url,
    });
  }

  // 2. Near-term Riksbanken calendar items (next 30 days, e.g. deputy governor speeches on rate decision)
  if (calRes.status === 'fulfilled') {
    const calItems = parseRssItems(calRes.value, 'Riksbanken', 12);
    for (const item of calItems) {
      const dateMatch = (item.url || '').match(/kalender-\d{4}\/(\d{4}-\d{2}-\d{2})/i);
      const dateIso = dateMatch ? dateMatch[1] : null;
      if (!dateIso || dateIso < todayIso || dateIso > in30Days) continue;
      if (/^direktionen sammanträder$/i.test(item.title)) continue;
      events.push({
        date: dateIso,
        dayOfWeek: getWeekdayShort(dateIso),
        dateLabel: formatShortDate(dateIso),
        time: 'CET',
        title: `Riksbanken: ${item.title}`,
        category: 'Riksbanken',
        region: 'SE',
        impact: /styrränt|räntebesked|penningpolitisk/i.test(item.title) ? 'high' : 'medium',
        status: 'upcoming',
        summary: item.summary,
        url: item.url,
      });
    }
  }

  // 3. Latest official Riksbanken monetary policy / rate decision press releases
  if (pressRes.status === 'fulfilled') {
    const pressItems = parseRssItems(pressRes.value, 'Riksbanken', 8);
    const relevant = pressItems.filter((item) =>
      /styrränt|räntebesked|penningpolitisk|företagsundersökning|finansiella stabiliteten|protokoll/i.test(item.title)
    );
    for (const item of relevant.slice(0, 3)) {
      const dateIso = item.publishedAt ? item.publishedAt.slice(0, 10) : todayIso;
      const isRateDecision = /styrränt/i.test(item.title);
      events.push({
        date: dateIso,
        dayOfWeek: getWeekdayShort(dateIso),
        dateLabel: formatShortDate(dateIso),
        time: 'Released',
        title: isRateDecision ? `Riksbankens räntebesked: ${item.title}` : item.title,
        category: 'Riksbanken',
        region: 'SE',
        impact: isRateDecision ? 'high' : 'medium',
        status: 'released',
        summary: item.summary,
        url: item.url,
      });
    }
  }

  // Deduplicate by date + normalized title
  const seen = new Set();
  const deduped = [];
  for (const ev of events) {
    const key = `${ev.date}|${ev.title.toLowerCase().slice(0, 40)}`;
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(ev);
    }
  }

  return deduped;
}

async function readExistingData() {
  try {
    const raw = await fs.readFile(DATA_PATH, 'utf8');
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

async function fetchSectorHeatmap() {
  let xlySeries = null;
  let xlpSeries = null;
  const results = await Promise.allSettled(
    SECTOR_ETFS.map(async (etf) => {
      const needHistory = etf.symbol === 'XLY' || etf.symbol === 'XLP';
      const series = await fetchYahooSeries(etf.symbol, etf.name, '2y', {
        includeFullHistory: needHistory,
      });
      if (etf.symbol === 'XLY') xlySeries = series;
      if (etf.symbol === 'XLP') xlpSeries = series;
      return {
        symbol: etf.symbol,
        name: etf.name,
        group: etf.group,
        price: series.price,
        change1DPct: series.change1DPct,
        change1WPct: series.change1WPct,
        change1MPct: series.change1MPct,
        changeYTDPct: series.changeYTDPct,
        change1YPct: series.change1YPct,
      };
    })
  );

  const sectors = [];
  const sectorErrors = [];
  results.forEach((res, i) => {
    if (res.status === 'fulfilled') {
      sectors.push(res.value);
    } else {
      sectorErrors.push(`${SECTOR_ETFS[i].symbol}: ${res.reason.message}`);
    }
  });
  return { sectors, sectorErrors, xlySeries, xlpSeries };
}

async function fetchIndustryLeaders() {
  const results = await Promise.allSettled(
    INDUSTRY_ETFS.map(async (etf) => {
      const series = await fetchYahooSeries(etf.symbol, etf.name, '2y');
      return {
        symbol: etf.symbol,
        name: etf.name,
        sector: etf.sector,
        price: series.price,
        change1DPct: series.change1DPct,
        change1WPct: series.change1WPct,
        change1MPct: series.change1MPct,
        changeYTDPct: series.changeYTDPct,
        change1YPct: series.change1YPct,
      };
    })
  );

  const industries = [];
  const industryErrors = [];
  results.forEach((res, i) => {
    if (res.status === 'fulfilled') {
      industries.push(res.value);
    } else {
      industryErrors.push(`${INDUSTRY_ETFS[i].symbol}: ${res.reason.message}`);
    }
  });
  return { industries, industryErrors };
}

function buildMarketBreadth(rsp, spy) {
  if (!rsp || !spy) return null;
  const diff = (a, b) => (a != null && b != null ? Number((a - b).toFixed(2)) : null);

  const spread = {
    d1: diff(rsp.change1DPct, spy.change1DPct),
    w1: diff(rsp.change1WPct, spy.change1WPct),
    m1: diff(rsp.change1MPct, spy.change1MPct),
    ytd: diff(rsp.changeYTDPct, spy.changeYTDPct),
    y1: diff(rsp.change1YPct, spy.change1YPct),
  };

  let regime = { label: 'Balanced', tone: 'normal', note: 'Equal-weight and cap-weight S&P 500 moving in line.' };
  if (spread.m1 != null && spread.m1 > 0.75) {
    regime = { label: 'Broadening', tone: 'calm', note: 'Equal-weight (RSP) outperforming — broad market participation.' };
  } else if (spread.m1 != null && spread.m1 < -0.75) {
    regime = { label: 'Mega-Cap Led', tone: 'elevated', note: 'Cap-weight (SPY) outperforming — narrower mega-cap leadership.' };
  }

  // Build 30-day RSP/SPY relative ratio series indexed to 100
  const spyByDate = new Map((spy.history || []).map((p) => [p.date, p.close]));
  const rawRatios = [];
  for (const pt of rsp.history || []) {
    const spyClose = spyByDate.get(pt.date);
    if (spyClose && spyClose > 0) {
      rawRatios.push({ date: pt.date, ratio: pt.close / spyClose });
    }
  }
  const baseRatio = rawRatios[0]?.ratio || 1;
  const ratioHistory = rawRatios.map((r) => ({
    date: r.date,
    close: Number(((r.ratio / baseRatio) * 100).toFixed(2)),
  }));

  return {
    rsp: {
      symbol: rsp.symbol,
      price: rsp.price,
      change1DPct: rsp.change1DPct,
      change1WPct: rsp.change1WPct,
      change1MPct: rsp.change1MPct,
      changeYTDPct: rsp.changeYTDPct,
      change1YPct: rsp.change1YPct,
    },
    spy: {
      symbol: spy.symbol,
      price: spy.price,
      change1DPct: spy.change1DPct,
      change1WPct: spy.change1WPct,
      change1MPct: spy.change1MPct,
      changeYTDPct: spy.changeYTDPct,
      change1YPct: spy.change1YPct,
    },
    spread,
    regime,
    ratioHistory,
  };
}

function buildCyclicalDefensive(xly, xlp) {
  if (!xly || !xlp) return null;
  const diff = (a, b) => (a != null && b != null ? Number((a - b).toFixed(2)) : null);

  const spread = {
    d1: diff(xly.change1DPct, xlp.change1DPct),
    w1: diff(xly.change1WPct, xlp.change1WPct),
    m1: diff(xly.change1MPct, xlp.change1MPct),
    ytd: diff(xly.changeYTDPct, xlp.changeYTDPct),
    y1: diff(xly.change1YPct, xlp.change1YPct),
  };

  const xlyPts = xly.points || xly.history || [];
  const xlpPts = xlp.points || xlp.history || [];
  const xlpByDate = new Map(xlpPts.map((p) => [p.date, p.close]));

  const aligned = [];
  for (const pt of xlyPts) {
    const xlpClose = xlpByDate.get(pt.date);
    if (xlpClose && xlpClose > 0 && pt.close > 0) {
      aligned.push({
        date: pt.date,
        xly: Number(pt.close.toFixed(2)),
        xlp: Number(xlpClose.toFixed(2)),
        ratio: Number((pt.close / xlpClose).toFixed(4)),
      });
    }
  }

  // Compute 50-trading-day SMA on the full aligned series, then keep ~1Y (~260 trading days)
  const MA_WINDOW = 50;
  let runningSum = 0;
  const withMa = aligned.map((pt, idx) => {
    runningSum += pt.ratio;
    if (idx >= MA_WINDOW) runningSum -= aligned[idx - MA_WINDOW].ratio;
    const ma50 = idx >= MA_WINDOW - 1 ? Number((runningSum / MA_WINDOW).toFixed(4)) : null;
    return { ...pt, ma50 };
  });

  const history = withMa.slice(-260);
  const latest = history[history.length - 1] || null;
  const latestRatio = latest?.ratio ?? (xly.price && xlp.price ? Number((xly.price / xlp.price).toFixed(4)) : null);
  const latestMa50 = latest?.ma50 ?? null;
  const vsMa50Pct = latestRatio != null && latestMa50 != null ? pctChange(latestRatio, latestMa50) : null;

  const signalVal = vsMa50Pct != null ? vsMa50Pct : spread.m1;
  let regime = {
    label: 'Neutral',
    tone: 'normal',
    note: 'Cyclicals (XLY) and Consumer Staples (XLP) trading near equilibrium.',
  };
  if (signalVal != null && signalVal > 1.0) {
    regime = {
      label: 'Risk-On',
      tone: 'calm',
      note: 'Consumer Discretionary (XLY) outperforming Staples (XLP) — risk-on growth appetite.',
    };
  } else if (signalVal != null && signalVal < -1.0) {
    regime = {
      label: 'Defensive',
      tone: 'stress',
      note: 'Consumer Staples (XLP) outperforming Discretionary (XLY) — defensive positioning.',
    };
  }

  return {
    xly: {
      symbol: xly.symbol,
      name: 'Cons. Discretionary',
      price: xly.price,
      change1DPct: xly.change1DPct,
      change1WPct: xly.change1WPct,
      change1MPct: xly.change1MPct,
      changeYTDPct: xly.changeYTDPct,
      change1YPct: xly.change1YPct,
    },
    xlp: {
      symbol: xlp.symbol,
      name: 'Cons. Staples',
      price: xlp.price,
      change1DPct: xlp.change1DPct,
      change1WPct: xlp.change1WPct,
      change1MPct: xlp.change1MPct,
      changeYTDPct: xlp.changeYTDPct,
      change1YPct: xlp.change1YPct,
    },
    ratio: latestRatio,
    ma50: latestMa50,
    vsMa50Pct,
    spread,
    regime,
    history,
  };
}

export async function readWatchlist() {
  try {
    const raw = await fs.readFile(WATCHLIST_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .map((s) => String(s).trim().toUpperCase())
        .filter((s) => /^[A-Z0-9.\-^=]{1,12}$/.test(s));
    }
  } catch {
    // fallback to default
  }
  return [...DEFAULT_WATCHLIST];
}

export async function saveWatchlist(tickers) {
  const cleaned = [...new Set(
    tickers
      .map((s) => String(s).trim().toUpperCase())
      .filter((s) => /^[A-Z0-9.\-^=]{1,12}$/.test(s))
  )];
  await fs.writeFile(WATCHLIST_PATH, JSON.stringify(cleaned, null, 2) + '\n', 'utf8');
  return cleaned;
}

export async function readEtfWatchlist() {
  try {
    const raw = await fs.readFile(ETF_WATCHLIST_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .map((s) => String(s).trim().toUpperCase())
        .filter((s) => /^[A-Z0-9.\-^=]{1,12}$/.test(s));
    }
  } catch {
    // fallback to default
  }
  return [...DEFAULT_ETF_WATCHLIST];
}

export async function saveEtfWatchlist(tickers) {
  const cleaned = [...new Set(
    tickers
      .map((s) => String(s).trim().toUpperCase())
      .filter((s) => /^[A-Z0-9.\-^=]{1,12}$/.test(s))
  )];
  await fs.writeFile(ETF_WATCHLIST_PATH, JSON.stringify(cleaned, null, 2) + '\n', 'utf8');
  return cleaned;
}

export async function readWatchlistAlerts() {
  try {
    const raw = await fs.readFile(WATCHLIST_ALERTS_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // file does not exist yet
  }
  return {};
}

export async function saveWatchlistAlerts(alerts) {
  const cleaned = {};
  for (const [sym, cfg] of Object.entries(alerts || {})) {
    const ticker = String(sym).trim().toUpperCase();
    if (!/^[A-Z0-9.\-^=]{1,12}$/.test(ticker) || !cfg || typeof cfg !== 'object') continue;
    const above = cfg.above != null && cfg.above !== '' && Number.isFinite(Number(cfg.above)) && Number(cfg.above) > 0
      ? Number(Number(cfg.above).toFixed(2))
      : null;
    const below = cfg.below != null && cfg.below !== '' && Number.isFinite(Number(cfg.below)) && Number(cfg.below) > 0
      ? Number(Number(cfg.below).toFixed(2))
      : null;
    if (above != null || below != null) {
      cleaned[ticker] = { above, below };
    }
  }
  await fs.writeFile(WATCHLIST_ALERTS_PATH, JSON.stringify(cleaned, null, 2) + '\n', 'utf8');
  return cleaned;
}

async function fetchYahooMarketCaps(symbols) {
  const list = [...new Set((symbols || []).map((s) => String(s || '').trim().toUpperCase()).filter(Boolean))];
  const capMap = new Map();
  if (!list.length) return capMap;

  async function executeQuoteRequest(forceRefreshAuth = false) {
    const { cookie, crumb } = await getYahooAuth(forceRefreshAuth);
    const url = `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(
      list.join(',')
    )}&fields=marketCap&crumb=${encodeURIComponent(crumb)}`;
    return fetch(url, {
      headers: {
        'User-Agent': HEADERS['User-Agent'],
        Accept: 'application/json',
        Cookie: cookie,
      },
      signal: AbortSignal.timeout(12000),
    });
  }

  try {
    let res = await executeQuoteRequest(false);
    if (res.status === 401 || res.status === 403) {
      res = await executeQuoteRequest(true);
    }
    if (!res.ok) return capMap;
    const json = await res.json();
    const quotes = json?.quoteResponse?.result || [];
    for (const q of quotes) {
      if (q?.symbol && q.marketCap != null && Number.isFinite(Number(q.marketCap))) {
        capMap.set(String(q.symbol).toUpperCase(), Number(q.marketCap));
      }
    }
  } catch {
    // Non-fatal: watchlist still loads without market cap if quote endpoint is temporarily unavailable
  }
  return capMap;
}

export async function fetchSingleWatchlistItem(symbol, { marketCap } = {}) {
  const [s, capMap] = await Promise.all([
    fetchYahooSeries(symbol, null, '5y'),
    marketCap === undefined ? fetchYahooMarketCaps([symbol]) : Promise.resolve(null),
  ]);
  const resolvedMarketCap =
    marketCap !== undefined ? marketCap : capMap?.get(String(symbol).toUpperCase()) ?? null;
  return {
    symbol: s.symbol,
    name: s.shortName || s.name || s.symbol,
    exchange: s.exchange || '',
    marketCap: resolvedMarketCap,
    price: s.price,
    change1D: s.change1D,
    change1DPct: s.change1DPct,
    change1WPct: s.change1WPct,
    change1MPct: s.change1MPct,
    changeYTDPct: s.changeYTDPct,
    change1YPct: s.change1YPct,
    change5YPct: s.change5YPct,
    dayHigh: s.dayHigh,
    dayLow: s.dayLow,
    fiftyTwoWeekHigh: s.fiftyTwoWeekHigh,
    fiftyTwoWeekLow: s.fiftyTwoWeekLow,
    pctFrom52WHigh: pctChange(s.price, s.fiftyTwoWeekHigh),
    history: s.history,
  };
}

async function fetchWatchlistData(tickers) {
  const [capMap, results] = await Promise.all([
    fetchYahooMarketCaps(tickers),
    Promise.allSettled(tickers.map((symbol) => fetchSingleWatchlistItem(symbol, { marketCap: null }))),
  ]);

  const items = [];
  const watchlistErrors = [];
  results.forEach((res, i) => {
    if (res.status === 'fulfilled') {
      const sym = String(res.value.symbol || tickers[i]).toUpperCase();
      items.push({
        ...res.value,
        marketCap: capMap.get(sym) ?? null,
      });
    } else {
      watchlistErrors.push(`Watchlist ${tickers[i]}: ${res.reason.message}`);
    }
  });
  return { items, watchlistErrors };
}

export async function fetchYahooEtfMetadata(symbol) {
  const sym = String(symbol || '').trim().toUpperCase();
  const empty = {
    symbol: sym,
    totalAssets: null,
    expenseRatio: null,
    yieldPct: null,
    category: '',
    family: '',
    holdings: [],
    topHoldingsTotalPct: null,
  };
  if (!sym) return empty;

  async function executeSummaryRequest(forceRefreshAuth = false) {
    const { cookie, crumb } = await getYahooAuth(forceRefreshAuth);
    const url = `https://query1.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(
      sym
    )}?modules=topHoldings,fundProfile,summaryDetail&crumb=${encodeURIComponent(crumb)}`;
    return fetch(url, {
      headers: {
        'User-Agent': HEADERS['User-Agent'],
        Accept: 'application/json',
        Cookie: cookie,
      },
      signal: AbortSignal.timeout(12000),
    });
  }

  try {
    let res = await executeSummaryRequest(false);
    if (res.status === 401 || res.status === 403) {
      res = await executeSummaryRequest(true);
    }
    if (!res.ok) return empty;
    const json = await res.json();
    const result = json?.quoteSummary?.result?.[0];
    if (!result) return empty;

    const totalAssetsRaw = result?.summaryDetail?.totalAssets?.raw;
    const yieldRaw = result?.summaryDetail?.yield?.raw;
    const erRaw = result?.fundProfile?.feesExpensesInvestment?.annualReportExpenseRatio?.raw;
    const category = String(result?.fundProfile?.categoryName || '').trim();
    const family = String(result?.fundProfile?.family || '').trim();

    const rawHoldings = Array.isArray(result?.topHoldings?.holdings) ? result.topHoldings.holdings : [];
    const holdings = rawHoldings
      .map((h) => {
        const pctRaw = h?.holdingPercent?.raw;
        const weightPct =
          pctRaw != null && Number.isFinite(Number(pctRaw))
            ? Number((Number(pctRaw) * 100).toFixed(2))
            : null;
        return {
          symbol: String(h?.symbol || '').trim().toUpperCase(),
          name: String(h?.holdingName || h?.symbol || '').trim(),
          weightPct,
        };
      })
      .filter((h) => (h.symbol || h.name) && h.weightPct != null)
      .sort((a, b) => (b.weightPct ?? 0) - (a.weightPct ?? 0));

    const topHoldingsTotalPct =
      holdings.length > 0
        ? Number(holdings.reduce((sum, h) => sum + (h.weightPct || 0), 0).toFixed(2))
        : null;

    return {
      symbol: sym,
      totalAssets:
        totalAssetsRaw != null && Number.isFinite(Number(totalAssetsRaw)) ? Number(totalAssetsRaw) : null,
      expenseRatio:
        erRaw != null && Number.isFinite(Number(erRaw)) ? Number((Number(erRaw) * 100).toFixed(2)) : null,
      yieldPct:
        yieldRaw != null && Number.isFinite(Number(yieldRaw)) ? Number((Number(yieldRaw) * 100).toFixed(2)) : null,
      category,
      family,
      holdings,
      topHoldingsTotalPct,
    };
  } catch {
    return empty;
  }
}

export async function fetchSingleEtfWatchlistItem(symbol) {
  const [s, meta] = await Promise.all([
    fetchYahooSeries(symbol, null, '5y'),
    fetchYahooEtfMetadata(symbol),
  ]);
  return {
    symbol: s.symbol,
    name: s.shortName || s.name || s.symbol,
    exchange: s.exchange || '',
    totalAssets: meta.totalAssets,
    expenseRatio: meta.expenseRatio,
    yieldPct: meta.yieldPct,
    category: meta.category,
    family: meta.family,
    holdings: meta.holdings,
    topHoldingsTotalPct: meta.topHoldingsTotalPct,
    price: s.price,
    change1D: s.change1D,
    change1DPct: s.change1DPct,
    change1WPct: s.change1WPct,
    change1MPct: s.change1MPct,
    changeYTDPct: s.changeYTDPct,
    change1YPct: s.change1YPct,
    change5YPct: s.change5YPct,
    dayHigh: s.dayHigh,
    dayLow: s.dayLow,
    fiftyTwoWeekHigh: s.fiftyTwoWeekHigh,
    fiftyTwoWeekLow: s.fiftyTwoWeekLow,
    pctFrom52WHigh: pctChange(s.price, s.fiftyTwoWeekHigh),
    history: s.history,
  };
}

async function fetchEtfWatchlistData(tickers) {
  const results = await Promise.allSettled(tickers.map((symbol) => fetchSingleEtfWatchlistItem(symbol)));
  const items = [];
  const etfWatchlistErrors = [];
  results.forEach((res, i) => {
    if (res.status === 'fulfilled') {
      items.push(res.value);
    } else {
      etfWatchlistErrors.push(`ETF Watchlist ${tickers[i]}: ${res.reason.message}`);
    }
  });
  return { items, etfWatchlistErrors };
}

function buildYieldCurve(tnx, irx) {
  if (!tnx || !irx) return null;
  const sub = (a, b) => (a != null && b != null ? Number((a - b).toFixed(2)) : null);

  const spread = sub(tnx.price, irx.price);
  const change1D = sub(tnx.change1D, irx.change1D);
  const change1W = sub(tnx.change1W, irx.change1W);
  const change1M = sub(tnx.change1M, irx.change1M);
  const changeYTD = sub(tnx.changeYTD, irx.changeYTD);
  const change1Y = sub(tnx.change1Y, irx.change1Y);

  let regime = { label: 'Normal', tone: 'calm', note: 'Upward-sloping 10Y–3M curve — healthy growth expectations.' };
  if (spread != null && spread < -0.1) {
    regime = { label: 'Inverted', tone: 'stress', note: '10Y below 3M T-bill — historically a restrictive/recessionary signal.' };
  } else if (spread != null && spread <= 0.25) {
    regime = { label: 'Flat', tone: 'elevated', note: 'Narrow 10Y–3M spread — policy rates remain tight relative to long yields.' };
  }

  const irxByDate = new Map((irx.history || []).map((p) => [p.date, p.close]));
  const history = [];
  for (const pt of tnx.history || []) {
    const irxClose = irxByDate.get(pt.date);
    if (irxClose != null) {
      history.push({ date: pt.date, close: Number((pt.close - irxClose).toFixed(2)) });
    }
  }

  return {
    spread,
    change1D,
    change1W,
    change1M,
    changeYTD,
    change1Y,
    tnxPrice: tnx.price,
    irxPrice: irx.price,
    regime,
    history,
  };
}

function buildCreditSpread(hyg, ief) {
  if (!hyg || !ief) return null;
  const diff = (a, b) => (a != null && b != null ? Number((a - b).toFixed(2)) : null);

  const spread = {
    d1: diff(hyg.change1DPct, ief.change1DPct),
    w1: diff(hyg.change1WPct, ief.change1WPct),
    m1: diff(hyg.change1MPct, ief.change1MPct),
    ytd: diff(hyg.changeYTDPct, ief.changeYTDPct),
    y1: diff(hyg.change1YPct, ief.change1YPct),
  };

  let regime = { label: 'Balanced', tone: 'normal', note: 'High-yield credit moving in line with Treasuries.' };
  if (spread.m1 != null && spread.m1 > 0.5) {
    regime = { label: 'Risk-On', tone: 'calm', note: 'High-yield credit (HYG) outperforming Treasuries (IEF) — tight spreads.' };
  } else if (spread.m1 != null && spread.m1 < -0.5) {
    regime = { label: 'Credit Stress', tone: 'stress', note: 'Treasuries outperforming high-yield — widening credit spreads.' };
  }

  const iefByDate = new Map((ief.history || []).map((p) => [p.date, p.close]));
  const rawRatios = [];
  for (const pt of hyg.history || []) {
    const iefClose = iefByDate.get(pt.date);
    if (iefClose && iefClose > 0) {
      rawRatios.push({ date: pt.date, ratio: pt.close / iefClose });
    }
  }
  const baseRatio = rawRatios[0]?.ratio || 1;
  const ratioHistory = rawRatios.map((r) => ({
    date: r.date,
    close: Number(((r.ratio / baseRatio) * 100).toFixed(2)),
  }));

  return {
    hyg: {
      symbol: hyg.symbol,
      price: hyg.price,
      change1DPct: hyg.change1DPct,
      change1WPct: hyg.change1WPct,
      change1MPct: hyg.change1MPct,
      changeYTDPct: hyg.changeYTDPct,
      change1YPct: hyg.change1YPct,
    },
    ief: {
      symbol: ief.symbol,
      price: ief.price,
      change1DPct: ief.change1DPct,
      change1WPct: ief.change1WPct,
      change1MPct: ief.change1MPct,
      changeYTDPct: ief.changeYTDPct,
      change1YPct: ief.change1YPct,
    },
    spread,
    regime,
    ratioHistory,
  };
}

async function fetchCftcSp500Cot() {
  const url =
    "https://publicreporting.cftc.gov/resource/gpe5-46if.json?$where=cftc_contract_market_code='13874A'&$order=report_date_as_yyyy_mm_dd%20DESC&$limit=110";
  const rows = await fetchJson(url);
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('Empty CFTC COT payload');
  }

  const parsed = rows
    .map((r) => {
      const date = String(r.report_date_as_yyyy_mm_dd || '').slice(0, 10);
      const oi = Number(r.open_interest_all);
      if (!date || !Number.isFinite(oi) || oi <= 0) return null;

      const assetLong = Number(r.asset_mgr_positions_long || 0);
      const assetShort = Number(r.asset_mgr_positions_short || 0);
      const dealerLong = Number(r.dealer_positions_long_all || 0);
      const dealerShort = Number(r.dealer_positions_short_all || 0);
      const levLong = Number(r.lev_money_positions_long || 0);
      const levShort = Number(r.lev_money_positions_short || 0);
      const nonReptLong = Number(r.nonrept_positions_long_all || 0);
      const nonReptShort = Number(r.nonrept_positions_short_all || 0);

      const institutionalPct = Number((((assetLong - assetShort) / oi) * 100).toFixed(2));
      const dealerPct = Number((((dealerLong - dealerShort) / oi) * 100).toFixed(2));
      const levFundsPct = Number((((levLong - levShort) / oi) * 100).toFixed(2));
      const smallSpecPct = Number((((nonReptLong - nonReptShort) / oi) * 100).toFixed(2));

      return {
        date,
        openInterest: Math.round(oi),
        institutionalPct,
        dealerPct,
        levFundsPct,
        smallSpecPct,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.date.localeCompare(b.date));

  return parsed;
}

function percentileRank(values, target) {
  if (!values.length || target == null || !Number.isFinite(target)) return 50;
  let below = 0;
  let equal = 0;
  for (const v of values) {
    if (v < target) below += 1;
    else if (v === target) equal += 1;
  }
  return ((below + 0.5 * equal) / values.length) * 100;
}

function buildSmartDumbMoney({ sp500, vix, hyg, ief, fearAndGreed, cotWeekly }) {
  const spPoints = sp500?.points || sp500?.history || [];
  const vixPoints = vix?.points || vix?.history || [];
  const hygPoints = hyg?.points || hyg?.history || [];
  const iefPoints = ief?.points || ief?.history || [];
  const fgPoints = fearAndGreed?.fullHistory || fearAndGreed?.history || [];
  const cot = Array.isArray(cotWeekly) ? [...cotWeekly].sort((a, b) => a.date.localeCompare(b.date)) : [];

  if (spPoints.length < 30) return null;

  const vixByDate = new Map(vixPoints.map((p) => [p.date, p.close]));
  const hygByDate = new Map(hygPoints.map((p) => [p.date, p.close]));
  const iefByDate = new Map(iefPoints.map((p) => [p.date, p.close]));
  const fgByDate = new Map(fgPoints.map((p) => [p.date, p.score]));

  // Precompute daily HYG/IEF ratio & S&P 500 distance from 50D MA
  const creditRatioByDate = new Map();
  const creditRatioSeries = [];
  for (const pt of spPoints) {
    const h = hygByDate.get(pt.date);
    const f = iefByDate.get(pt.date);
    if (h != null && f != null && f > 0) {
      const r = h / f;
      creditRatioByDate.set(pt.date, r);
      creditRatioSeries.push({ date: pt.date, val: r });
    }
  }

  const spMomentumSeries = [];
  for (let i = 0; i < spPoints.length; i++) {
    const start = Math.max(0, i - 49);
    let sum = 0;
    for (let j = start; j <= i; j++) sum += spPoints[j].close;
    const ma50 = sum / (i - start + 1);
    const devPct = ma50 > 0 ? ((spPoints[i].close - ma50) / ma50) * 100 : 0;
    spMomentumSeries.push({ date: spPoints[i].date, val: devPct, close: spPoints[i].close });
  }

  // Rolling 252-day window (~1Y) over the last ~260 trading days
  const lookback = 252;
  const outputStartIdx = Math.max(0, spPoints.length - 265);
  const history = [];

  let lastFg = fgPoints.length ? fgPoints[0].score : 50;
  let lastVix = vixPoints.length ? vixPoints[0].close : 18;
  let lastCreditRatio = creditRatioSeries.length ? creditRatioSeries[0].val : 1;

  // Build aligned arrays for fast rolling slice
  const vixAligned = [];
  const creditAligned = [];
  const momAligned = [];
  const fgAligned = [];

  for (let i = 0; i < spPoints.length; i++) {
    const d = spPoints[i].date;
    if (vixByDate.has(d)) lastVix = vixByDate.get(d);
    if (creditRatioByDate.has(d)) lastCreditRatio = creditRatioByDate.get(d);
    if (fgByDate.has(d)) lastFg = fgByDate.get(d);
    vixAligned.push(lastVix);
    creditAligned.push(lastCreditRatio);
    momAligned.push(spMomentumSeries[i].val);
    fgAligned.push(lastFg);
  }

  const cotInstVals = cot.map((c) => c.institutionalPct);
  const cotSmallVals = cot.map((c) => c.smallSpecPct);

  let latestComponents = null;

  for (let i = outputStartIdx; i < spPoints.length; i++) {
    const date = spPoints[i].date;
    const winStart = Math.max(0, i - lookback + 1);

    const vixWin = vixAligned.slice(winStart, i + 1);
    const creditWin = creditAligned.slice(winStart, i + 1);
    const momWin = momAligned.slice(winStart, i + 1);

    const vixPct = percentileRank(vixWin, vixAligned[i]);
    const creditPct = percentileRank(creditWin, creditAligned[i]);
    const momPct = percentileRank(momWin, momAligned[i]);
    const fgVal = Math.max(0, Math.min(100, fgAligned[i]));

    // Find latest COT report on or before this date
    let cotIdx = -1;
    for (let k = cot.length - 1; k >= 0; k--) {
      if (cot[k].date <= date) {
        cotIdx = k;
        break;
      }
    }

    let cotInstPct = null;
    let cotSmallPct = null;
    if (cotIdx >= 0) {
      const cotWinStart = Math.max(0, cotIdx - 52);
      cotInstPct = percentileRank(cotInstVals.slice(cotWinStart, cotIdx + 1), cotInstVals[cotIdx]);
      cotSmallPct = percentileRank(cotSmallVals.slice(cotWinStart, cotIdx + 1), cotSmallVals[cotIdx]);
    }

    // Smart Money Confidence (0-100):
    // Institutional COT (50%) + Contrarian VIX accumulation (25%) + HYG/IEF credit strength (25%)
    const smartRaw =
      cotInstPct != null
        ? 0.5 * cotInstPct + 0.25 * vixPct + 0.25 * creditPct
        : 0.5 * vixPct + 0.5 * creditPct;

    // Dumb Money Confidence (0-100):
    // CNN Fear & Greed (50%) + Small Speculator COT (25%) + Trend-chasing S&P 500 momentum (25%)
    const dumbRaw =
      cotSmallPct != null
        ? 0.5 * fgVal + 0.25 * cotSmallPct + 0.25 * momPct
        : 0.65 * fgVal + 0.35 * momPct;

    const smart = Number(Math.max(0, Math.min(100, smartRaw)).toFixed(1));
    const dumb = Number(Math.max(0, Math.min(100, dumbRaw)).toFixed(1));
    const spread = Number((smart - dumb).toFixed(1));

    history.push({
      date,
      smart,
      dumb,
      spread,
      sp500: spPoints[i].close,
    });

    if (i === spPoints.length - 1) {
      latestComponents = {
        cotInstitutionalPct: cotIdx >= 0 ? cot[cotIdx].institutionalPct : null,
        cotInstitutionalRank: cotInstPct != null ? Number(cotInstPct.toFixed(1)) : null,
        cotSmallSpecPct: cotIdx >= 0 ? cot[cotIdx].smallSpecPct : null,
        cotSmallSpecRank: cotSmallPct != null ? Number(cotSmallPct.toFixed(1)) : null,
        vixPercentile: Number(vixPct.toFixed(1)),
        creditPercentile: Number(creditPct.toFixed(1)),
        fearGreed: Number(fgVal.toFixed(1)),
        momentumPercentile: Number(momPct.toFixed(1)),
      };
    }
  }

  if (!history.length) return null;

  const latest = history[history.length - 1];
  const latestDate = latest.date;
  const currentYear = latestDate.slice(0, 4);

  const atOffset = (offset) => history[Math.max(0, history.length - 1 - offset)]?.spread ?? latest.spread;
  let ytdBase = history[0].spread;
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].date < `${currentYear}-01-01`) {
      ytdBase = history[i].spread;
      break;
    }
  }

  const changes = {
    w1: Number((latest.spread - atOffset(5)).toFixed(1)),
    m1: Number((latest.spread - atOffset(21)).toFixed(1)),
    ytd: Number((latest.spread - ytdBase).toFixed(1)),
    y1: Number((latest.spread - history[0].spread).toFixed(1)),
  };

  let regime;
  if (latest.spread >= 20) {
    regime = {
      label: 'Smart Accumulating',
      tone: 'bullish',
      note: 'Institutions are positioned constructively while retail sentiment is cautious — classic contrarian tailwind.',
    };
  } else if (latest.spread <= -20) {
    regime = {
      label: 'Retail Euphoria',
      tone: 'bearish',
      note: 'Dumb Money confidence is well above Smart Money positioning — elevated near-term crowding risk.',
    };
  } else if (latest.smart >= 60 && latest.dumb >= 60) {
    regime = {
      label: 'Broad Risk-On',
      tone: 'bullish',
      note: 'Both institutional positioning and retail sentiment are elevated together in a momentum regime.',
    };
  } else if (latest.smart <= 40 && latest.dumb <= 40) {
    regime = {
      label: 'Broad De-Risking',
      tone: 'neutral',
      note: 'Both Smart Money and Dumb Money are defensive — waiting for positioning washout or catalyst.',
    };
  } else {
    regime = {
      label: 'Balanced Positioning',
      tone: 'neutral',
      note: 'No extreme divergence between institutional positioning and retail sentiment.',
    };
  }

  const cotHistory = cot.slice(-56).map((c) => ({
    date: c.date,
    institutionalPct: c.institutionalPct,
    smallSpecPct: c.smallSpecPct,
    levFundsPct: c.levFundsPct,
  }));

  return {
    smartScore: latest.smart,
    dumbScore: latest.dumb,
    spread: latest.spread,
    regime,
    changes,
    components: latestComponents,
    cotLatestDate: cot.length ? cot[cot.length - 1].date : null,
    hasCot: cot.length > 0,
    history,
    cotHistory,
  };
}

export async function refreshMarketData() {
  const existing = await readExistingData();
  const watchlistTickers = await readWatchlist();
  const etfWatchlistTickers = await readEtfWatchlist();
  const watchlistAlerts = await readWatchlistAlerts();
  const errors = [];

  const [
    sp500Res,
    nasdaqRes,
    vixRes,
    tnxRes,
    irxRes,
    dxyRes,
    goldRes,
    oilRes,
    btcRes,
    usdsekRes,
    omx30Res,
    iwmRes,
    rspRes,
    spyRes,
    hygRes,
    iefRes,
    sectorsRes,
    industriesRes,
    watchlistRes,
    etfWatchlistRes,
    fgRes,
    newsRes,
    indexChangesRes,
    splitsRes,
    swedishMacroRes,
    cftcCotRes,
  ] = await Promise.allSettled([
    fetchYahooSeries('^GSPC', 'S&P 500', '2y', { includeFullHistory: true }),
    fetchYahooSeries('^IXIC', 'Nasdaq Composite', '2y'),
    fetchYahooSeries('^VIX', 'CBOE Volatility Index', '2y', { includeFullHistory: true }),
    fetchYahooSeries('^TNX', 'US 10Y Treasury Yield', '2y'),
    fetchYahooSeries('^IRX', 'US 3M Treasury Yield', '2y'),
    fetchYahooSeries('DX-Y.NYB', 'US Dollar Index (DXY)', '2y'),
    fetchYahooSeries('GC=F', 'Gold Futures', '2y'),
    fetchYahooSeries('CL=F', 'WTI Crude Oil', '2y'),
    fetchYahooSeries('BTC-USD', 'Bitcoin', '2y'),
    fetchYahooSeries('SEK=X', 'USD / SEK', '2y'),
    fetchYahooSeries('^OMX', 'OMX Stockholm 30', '2y'),
    fetchYahooSeries('IWM', 'Russell 2000 ETF', '2y'),
    fetchYahooSeries('RSP', 'S&P 500 Equal Weight ETF', '2y'),
    fetchYahooSeries('SPY', 'S&P 500 Cap Weight ETF', '2y'),
    fetchYahooSeries('HYG', 'High-Yield Corporate Bond ETF', '2y', { includeFullHistory: true }),
    fetchYahooSeries('IEF', 'US 7-10Y Treasury ETF', '2y', { includeFullHistory: true }),
    fetchSectorHeatmap(),
    fetchIndustryLeaders(),
    fetchWatchlistData(watchlistTickers),
    fetchEtfWatchlistData(etfWatchlistTickers),
    fetchFearAndGreed(),
    fetchLiveHeadlines(),
    fetchIndexChanges(),
    fetchUpcomingSplits(),
    fetchSwedishMacroEvents(),
    fetchCftcSp500Cot(),
  ]);

  const sp500Raw = sp500Res.status === 'fulfilled' ? sp500Res.value : null;
  const sp500 = sp500Raw ? (({ points, ...rest }) => rest)(sp500Raw) : existing.indices?.sp500 || null;
  if (sp500Res.status === 'rejected') errors.push(`S&P 500: ${sp500Res.reason.message}`);

  const nasdaq = nasdaqRes.status === 'fulfilled' ? nasdaqRes.value : existing.indices?.nasdaq || null;
  if (nasdaqRes.status === 'rejected') errors.push(`Nasdaq: ${nasdaqRes.reason.message}`);

  const vixRaw = vixRes.status === 'fulfilled' ? vixRes.value : null;
  let vix = existing.vix || null;
  if (vixRaw) {
    const { points: _vixPoints, ...vixRest } = vixRaw;
    vix = {
      ...vixRest,
      regime: classifyVix(vixRaw.price),
    };
  } else {
    errors.push(`VIX: ${vixRes.reason.message}`);
  }

  const tnx = tnxRes.status === 'fulfilled' ? tnxRes.value : existing.macroPulse?.tnx || null;
  if (tnxRes.status === 'rejected') errors.push(`10Y Yield: ${tnxRes.reason.message}`);

  const dxy = dxyRes.status === 'fulfilled' ? dxyRes.value : existing.macroPulse?.dxy || null;
  if (dxyRes.status === 'rejected') errors.push(`DXY: ${dxyRes.reason.message}`);

  const gold = goldRes.status === 'fulfilled' ? goldRes.value : existing.crossAssets?.gold || null;
  if (goldRes.status === 'rejected') errors.push(`Gold: ${goldRes.reason.message}`);

  const oil = oilRes.status === 'fulfilled' ? oilRes.value : existing.crossAssets?.oil || null;
  if (oilRes.status === 'rejected') errors.push(`Crude Oil: ${oilRes.reason.message}`);

  const btc = btcRes.status === 'fulfilled' ? btcRes.value : existing.crossAssets?.btc || null;
  if (btcRes.status === 'rejected') errors.push(`Bitcoin: ${btcRes.reason.message}`);

  const usdsek = usdsekRes.status === 'fulfilled' ? usdsekRes.value : existing.nordicPulse?.usdsek || null;
  if (usdsekRes.status === 'rejected') errors.push(`USD/SEK: ${usdsekRes.reason.message}`);

  const omx30 = omx30Res.status === 'fulfilled' ? omx30Res.value : existing.nordicPulse?.omx30 || null;
  if (omx30Res.status === 'rejected') errors.push(`OMXS30: ${omx30Res.reason.message}`);

  const iwm = iwmRes.status === 'fulfilled' ? iwmRes.value : existing.nordicPulse?.iwm || null;
  if (iwmRes.status === 'rejected') errors.push(`Russell 2000 (IWM): ${iwmRes.reason.message}`);

  let yieldCurve = existing.yieldCurve || null;
  if (tnxRes.status === 'fulfilled' && irxRes.status === 'fulfilled') {
    yieldCurve = buildYieldCurve(tnxRes.value, irxRes.value);
  } else if (irxRes.status === 'rejected') {
    errors.push(`3M Yield (^IRX): ${irxRes.reason.message}`);
  }

  let creditRisk = existing.creditRisk || null;
  if (hygRes.status === 'fulfilled' && iefRes.status === 'fulfilled') {
    creditRisk = buildCreditSpread(hygRes.value, iefRes.value);
  } else {
    if (hygRes.status === 'rejected') errors.push(`HYG: ${hygRes.reason.message}`);
    if (iefRes.status === 'rejected') errors.push(`IEF: ${iefRes.reason.message}`);
  }

  let marketBreadth = existing.marketBreadth || null;
  if (rspRes.status === 'fulfilled' && spyRes.status === 'fulfilled') {
    marketBreadth = buildMarketBreadth(rspRes.value, spyRes.value);
  } else {
    if (rspRes.status === 'rejected') errors.push(`RSP: ${rspRes.reason.message}`);
    if (spyRes.status === 'rejected') errors.push(`SPY: ${spyRes.reason.message}`);
  }

  let sectors = existing.sectors || [];
  let cyclicalDefensive = existing.cyclicalDefensive || null;
  if (sectorsRes.status === 'fulfilled') {
    if (sectorsRes.value.sectors.length > 0) {
      sectors = sectorsRes.value.sectors;
    }
    if (sectorsRes.value.xlySeries && sectorsRes.value.xlpSeries) {
      cyclicalDefensive = buildCyclicalDefensive(sectorsRes.value.xlySeries, sectorsRes.value.xlpSeries);
    }
    errors.push(...sectorsRes.value.sectorErrors);
  } else {
    errors.push(`Sectors: ${sectorsRes.reason.message}`);
  }

  let industries = existing.industries || [];
  if (industriesRes.status === 'fulfilled') {
    if (industriesRes.value.industries.length > 0) {
      industries = industriesRes.value.industries;
    }
    errors.push(...industriesRes.value.industryErrors);
  } else {
    errors.push(`Industries: ${industriesRes.reason.message}`);
  }

  let watchlist = existing.watchlist || [];
  if (watchlistRes.status === 'fulfilled') {
    if (watchlistRes.value.items.length > 0 || watchlistTickers.length === 0) {
      watchlist = watchlistRes.value.items;
    }
    errors.push(...watchlistRes.value.watchlistErrors);
  } else {
    errors.push(`Watchlist: ${watchlistRes.reason.message}`);
  }

  let etfWatchlist = existing.etfWatchlist || [];
  if (etfWatchlistRes.status === 'fulfilled') {
    if (etfWatchlistRes.value.items.length > 0 || etfWatchlistTickers.length === 0) {
      etfWatchlist = etfWatchlistRes.value.items;
    }
    errors.push(...etfWatchlistRes.value.etfWatchlistErrors);
  } else {
    errors.push(`ETF Watchlist: ${etfWatchlistRes.reason.message}`);
  }

  const fgRaw = fgRes.status === 'fulfilled' ? fgRes.value : null;
  const fearAndGreed = fgRaw
    ? (({ fullHistory, ...rest }) => rest)(fgRaw)
    : existing.fearAndGreed || null;
  if (fgRes.status === 'rejected') errors.push(`Fear & Greed: ${fgRes.reason.message}`);

  let cotWeekly = existing.smartDumbMoney?.cotHistory || [];
  if (cftcCotRes.status === 'fulfilled') {
    cotWeekly = cftcCotRes.value;
  } else {
    errors.push(`CFTC COT: ${cftcCotRes.reason.message}`);
  }

  const smartDumbMoney =
    buildSmartDumbMoney({
      sp500: sp500Raw || sp500,
      vix: vixRaw || vix,
      hyg: hygRes.status === 'fulfilled' ? hygRes.value : null,
      ief: iefRes.status === 'fulfilled' ? iefRes.value : null,
      fearAndGreed: fgRaw || fearAndGreed,
      cotWeekly,
    }) || existing.smartDumbMoney || null;

  const liveHeadlines =
    newsRes.status === 'fulfilled' && newsRes.value.length > 0
      ? newsRes.value
      : existing.stockNews || [];
  if (newsRes.status === 'rejected') errors.push(`News RSS: ${newsRes.reason.message}`);

  let indexChanges = existing.indexChanges || [];
  if (indexChangesRes.status === 'fulfilled') {
    if (indexChangesRes.value.changes.length > 0) {
      indexChanges = indexChangesRes.value.changes;
    }
    errors.push(...indexChangesRes.value.changeErrors);
  } else {
    errors.push(`Index Changes: ${indexChangesRes.reason.message}`);
  }

  let upcomingSplits = existing.upcomingSplits || [];
  if (splitsRes.status === 'fulfilled') {
    upcomingSplits = splitsRes.value;
  } else {
    errors.push(`Upcoming Splits: ${splitsRes.reason.message}`);
  }

  let swedishMacroEvents = existing.swedishMacroEvents || [];
  if (swedishMacroRes.status === 'fulfilled') {
    if (swedishMacroRes.value.length > 0) {
      swedishMacroEvents = swedishMacroRes.value;
    }
  } else {
    errors.push(`Swedish Macro: ${swedishMacroRes.reason.message}`);
  }

  const nowIso = new Date().toISOString();
  const updated = {
    meta: {
      lastMarketRefresh: nowIso,
      lastCuratedRefresh: existing.meta?.lastCuratedRefresh || nowIso,
      weekLabel: existing.meta?.weekLabel || 'Week Ahead',
      errors,
    },
    weeklyBriefing: existing.weeklyBriefing || '',
    indices: {
      sp500,
      nasdaq,
    },
    vix,
    fearAndGreed,
    macroPulse: {
      tnx,
      dxy,
    },
    crossAssets: {
      gold,
      oil,
      btc,
    },
    nordicPulse: {
      usdsek,
      omx30,
      iwm,
    },
    yieldCurve,
    creditRisk,
    marketBreadth,
    cyclicalDefensive,
    smartDumbMoney,
    sectors,
    industries,
    watchlist,
    etfWatchlist,
    watchlistAlerts,
    macroEvents: existing.macroEvents || [],
    swedishMacroEvents,
    keyEarnings: existing.keyEarnings || [],
    upcomingIpos: existing.upcomingIpos || [],
    indexChanges,
    upcomingSplits,
    stockNews: liveHeadlines,
  };

  await fs.writeFile(DATA_PATH, JSON.stringify(updated, null, 2) + '\n', 'utf8');
  return updated;
}

// ---------------------------------------------------------------------------
// On-demand Curated Section Refreshers (Earnings, IPOs, U.S. Macro, Briefing)
// ---------------------------------------------------------------------------
const NASDAQ_HEADERS = {
  Origin: 'https://www.nasdaq.com',
  Referer: 'https://www.nasdaq.com/',
};

function parseDollarAmount(raw) {
  const cleaned = String(raw || '').replace(/[^0-9.\-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function fmtCompactUsd(n) {
  if (!n || !Number.isFinite(n)) return '';
  if (n >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(n >= 1e11 ? 0 : 1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(0)}M`;
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

function cleanNasdaqCell(raw) {
  const s = decodeXmlEntities(String(raw || ''))
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s || s === 'N/A' || s === '--' || s === '-') return '';
  return s;
}

function getWeekdayDates(startOffsetDays, count) {
  const dates = [];
  const base = new Date();
  const cur = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + startOffsetDays));
  while (dates.length < count) {
    const dow = cur.getUTCDay();
    if (dow !== 0 && dow !== 6) {
      dates.push(cur.toISOString().slice(0, 10));
    }
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return dates;
}

async function readExistingDataFile() {
  try {
    const raw = await fs.readFile(DATA_PATH, 'utf8');
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export async function fetchKeyEarnings(watchlistSymbols = []) {
  const wlSet = new Set(watchlistSymbols.map((s) => String(s || '').trim().toUpperCase()).filter(Boolean));
  const dates = getWeekdayDates(0, 10);
  const todayIso = new Date().toISOString().slice(0, 10);

  const settled = await Promise.allSettled(
    dates.map(async (dateIso) => {
      const json = await fetchJson(
        `https://api.nasdaq.com/api/calendar/earnings?date=${encodeURIComponent(dateIso)}`,
        NASDAQ_HEADERS
      );
      const rows = Array.isArray(json?.data?.rows) ? json.data.rows : [];
      return rows.map((r) => ({ ...r, _dateIso: dateIso }));
    })
  );

  const rawRows = [];
  for (const res of settled) {
    if (res.status === 'fulfilled') rawRows.push(...res.value);
  }

  const bySymbol = new Map();
  for (const r of rawRows) {
    const ticker = String(r.symbol || '').trim().toUpperCase();
    if (!ticker || bySymbol.has(ticker)) continue;
    const marketCapNum = parseDollarAmount(r.marketCap);
    const inWatchlist = wlSet.has(ticker);
    bySymbol.set(ticker, {
      ticker,
      company: cleanNasdaqCell(r.name) || ticker,
      date: r._dateIso,
      dayOfWeek: getWeekdayShort(r._dateIso),
      dateLabel: formatShortDate(r._dateIso),
      timing:
        r.time === 'time-pre-market'
          ? 'BMO'
          : r.time === 'time-after-hours'
          ? 'AMC'
          : 'TBD',
      marketCapNum,
      inWatchlist,
      epsEst: cleanNasdaqCell(r.epsForecast),
      lastYearEps: cleanNasdaqCell(r.lastYearEPS),
      noOfEsts: cleanNasdaqCell(r.noOfEsts),
      fiscalQ: cleanNasdaqCell(r.fiscalQuarterEnding),
      status: r._dateIso < todayIso ? 'reported' : 'upcoming',
    });
  }

  const all = [...bySymbol.values()];
  // Prioritize watchlist tickers + large/mid-cap bellwethers (>= $5B), falling back to largest available
  const major = all.filter((x) => x.inWatchlist || x.marketCapNum >= 5e9);
  const pool = major.length >= 6 ? major : all;

  pool.sort((a, b) => {
    if (a.inWatchlist !== b.inWatchlist) return a.inWatchlist ? -1 : 1;
    if (b.marketCapNum !== a.marketCapNum) return b.marketCapNum - a.marketCapNum;
    return a.date.localeCompare(b.date);
  });

  const selected = pool.slice(0, 12).sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    if (dateCmp !== 0) return dateCmp;
    return b.marketCapNum - a.marketCapNum;
  });

  return selected.map((e) => {
    const capLabel = fmtCompactUsd(e.marketCapNum);
    const sectorTag = e.inWatchlist
      ? capLabel
        ? `Watchlist · ${capLabel}`
        : 'Watchlist'
      : capLabel
      ? `${capLabel} Cap`
      : 'Equities';

    const summaryParts = [];
    if (e.fiscalQ) summaryParts.push(`FQ ending ${e.fiscalQ}`);
    if (e.epsEst) {
      summaryParts.push(
        `Consensus EPS ${e.epsEst}${e.noOfEsts ? ` (${e.noOfEsts} ests)` : ''}`
      );
    }
    if (e.lastYearEps) summaryParts.push(`Prior year EPS ${e.lastYearEps}`);

    return {
      company: e.company,
      ticker: e.ticker,
      date: e.date,
      dayOfWeek: e.dayOfWeek,
      dateLabel: e.dateLabel,
      timing: e.timing,
      sector: sectorTag,
      epsEst: e.epsEst || undefined,
      status: e.status,
      summary: summaryParts.join(' · ') || 'Scheduled U.S. earnings release from Nasdaq calendar.',
    };
  });
}

export async function fetchUpcomingIpos() {
  const now = new Date();
  const ym1 = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const ym2 = `${nextMonth.getUTCFullYear()}-${String(nextMonth.getUTCMonth() + 1).padStart(2, '0')}`;

  const settled = await Promise.allSettled(
    [ym1, ym2].map((ym) =>
      fetchJson(`https://api.nasdaq.com/api/ipo/calendar?date=${encodeURIComponent(ym)}`, NASDAQ_HEADERS)
    )
  );

  const upcomingRows = [];
  const pricedRows = [];
  const filedRows = [];

  for (const res of settled) {
    if (res.status !== 'fulfilled') continue;
    const d = res.value?.data || {};
    if (Array.isArray(d.upcoming?.upcomingTable?.rows)) {
      upcomingRows.push(...d.upcoming.upcomingTable.rows);
    }
    if (Array.isArray(d.priced?.rows)) {
      pricedRows.push(...d.priced.rows);
    }
    if (Array.isArray(d.filed?.rows)) {
      filedRows.push(...d.filed.rows);
    }
  }

  const seen = new Set();
  const dedupeKey = (r) =>
    String(r.dealID || `${r.proposedTickerSymbol || ''}|${r.companyName || ''}`).toUpperCase();

  const mapRow = (r, kind) => {
    const ticker = cleanNasdaqCell(r.proposedTickerSymbol).toUpperCase();
    const company = cleanNasdaqCell(r.companyName) || ticker;
    if (!company) return null;
    const rawDate =
      kind === 'upcoming'
        ? r.expectedPriceDate
        : kind === 'priced'
        ? r.pricedDate
        : r.filedDate;
    const iso = parseDateToIso(rawDate || '');
    const dateLabel = iso ? formatShortDate(iso) : cleanNasdaqCell(rawDate) || 'TBD';
    const priceRaw = cleanNasdaqCell(r.proposedSharePrice);
    const priceRange = priceRaw ? (priceRaw.startsWith('$') ? priceRaw : `$${priceRaw}`) : '';
    const dealNum = parseDollarAmount(r.dollarValueOfSharesOffered);
    const dealSize = dealNum ? fmtCompactUsd(dealNum) : cleanNasdaqCell(r.dollarValueOfSharesOffered);
    const exchange = cleanNasdaqCell(r.proposedExchange) || (kind === 'filed' ? 'SEC Filing' : 'US');
    const shares = cleanNasdaqCell(r.sharesOffered);

    const note =
      kind === 'upcoming'
        ? `Scheduled U.S. IPO${shares ? ` (${shares} shares)` : ''}.`
        : kind === 'priced'
        ? `Recently priced U.S. IPO${shares ? ` (${shares} shares)` : ''}.`
        : `Recent SEC IPO filing in the U.S. pipeline (filed ${dateLabel}).`;

    return {
      company,
      ticker: ticker || undefined,
      expectedDate: kind === 'filed' ? `Filed ${dateLabel}` : kind === 'priced' ? `Priced ${dateLabel}` : dateLabel,
      priceRange: priceRange || undefined,
      dealSize: dealSize || undefined,
      exchange,
      note,
      _dealNum: dealNum,
    };
  };

  const results = [];
  for (const r of upcomingRows) {
    const k = dedupeKey(r);
    if (seen.has(k)) continue;
    seen.add(k);
    const item = mapRow(r, 'upcoming');
    if (item) results.push(item);
  }

  // If no scheduled upcoming IPOs (e.g. holiday week), surface recent priced + largest pipeline filings
  if (results.length < 4) {
    if (results.length === 0) {
      results.push({
        isNote: true,
        note: 'No U.S. IPOs have a firm pricing date scheduled right now — showing recently priced deals and notable SEC filings from Nasdaq.',
      });
    }

    const pricedMapped = [];
    for (const r of pricedRows) {
      const k = dedupeKey(r);
      if (seen.has(k)) continue;
      seen.add(k);
      const item = mapRow(r, 'priced');
      if (item) pricedMapped.push(item);
    }
    results.push(...pricedMapped.slice(0, 3));

    const filedMapped = [];
    for (const r of filedRows) {
      const k = dedupeKey(r);
      if (seen.has(k)) continue;
      seen.add(k);
      const item = mapRow(r, 'filed');
      if (item) filedMapped.push(item);
    }
    filedMapped.sort((a, b) => (b._dealNum || 0) - (a._dealNum || 0));
    results.push(...filedMapped.slice(0, 3));
  }

  return results.slice(0, 8).map(({ _dealNum, ...rest }) => rest);
}

function classifyUsMacroEvent(eventName = '') {
  const n = eventName.toLowerCase();
  let category = 'Macro';
  if (/\bfomc\b|\bfed\b|powell|beige book|interest rate decision|monetary policy/.test(n)) {
    category = 'Fed';
  } else if (/\bcpi\b|\bpce\b|\bppi\b|inflation|price index|import prices|export prices/.test(n)) {
    category = 'Inflation';
  } else if (/payroll|unemployment|jobless|jolts|\badp\b|employment|hourly earnings|labor/.test(n)) {
    category = 'Labor';
  } else if (/\bgdp\b|retail sales|\bism\b|\bpmi\b|industrial production|durable goods|factory orders|trade balance/.test(n)) {
    category = 'Growth';
  } else if (/housing|home sales|building permits|mortgage|case-shiller/.test(n)) {
    category = 'Housing';
  } else if (/consumer confidence|michigan|personal spending|personal income|consumer sentiment/.test(n)) {
    category = 'Consumer';
  }

  const highImpact =
    /\bfomc\b|fed interest rate|powell|\bcpi\b|\bpce\b|\bppi\b|nonfarm payrolls|unemployment rate|initial jobless claims|\bgdp\b|retail sales|ism manufacturing|ism services|consumer confidence|michigan consumer|durable goods|jolts|adp employment/.test(
      n
    );

  return { category, impact: highImpact ? 'high' : 'medium' };
}

function summarizeMacroDescription(rawDesc = '') {
  const cleaned = cleanNasdaqCell(rawDesc);
  if (!cleaned) return '';
  const firstSentence = cleaned.split(/(?<=[.!?])\s+/)[0] || cleaned;
  return firstSentence.length > 185 ? `${firstSentence.slice(0, 182).trim()}…` : firstSentence;
}

export async function fetchUsMacroEvents() {
  const dates = getWeekdayDates(-2, 12);
  const todayIso = new Date().toISOString().slice(0, 10);

  const settled = await Promise.allSettled(
    dates.map(async (dateIso) => {
      const json = await fetchJson(
        `https://api.nasdaq.com/api/calendar/economicevents?date=${encodeURIComponent(dateIso)}`,
        NASDAQ_HEADERS
      );
      const rows = Array.isArray(json?.data?.rows) ? json.data.rows : [];
      return rows
        .filter((r) => String(r.country || '').toLowerCase() === 'united states')
        .map((r) => ({ ...r, _dateIso: dateIso }));
    })
  );

  const seen = new Set();
  const events = [];

  for (const res of settled) {
    if (res.status !== 'fulfilled') continue;
    for (const r of res.value) {
      const title = cleanNasdaqCell(r.eventName);
      if (!title) continue;
      const key = `${r._dateIso}|${title.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const { category, impact } = classifyUsMacroEvent(title);
      const actual = cleanNasdaqCell(r.actual);
      const consensus = cleanNasdaqCell(r.consensus);
      const previous = cleanNasdaqCell(r.previous);
      const timeRaw = cleanNasdaqCell(r.gmt);
      const time = timeRaw && timeRaw !== '24H' ? `${timeRaw} ET` : 'TBD';
      const isReleased = Boolean(actual) || r._dateIso < todayIso;

      events.push({
        date: r._dateIso,
        dayOfWeek: getWeekdayShort(r._dateIso),
        dateLabel: formatShortDate(r._dateIso),
        time,
        title,
        category,
        region: 'US',
        impact,
        status: isReleased ? 'released' : 'upcoming',
        actual: actual || undefined,
        consensus: consensus || undefined,
        previous: previous || undefined,
        summary:
          summarizeMacroDescription(r.description) ||
          `Scheduled U.S. ${category.toLowerCase()} release from Nasdaq economic calendar.`,
      });
    }
  }

  // Keep all high-impact events plus notable medium-impact events (up to 18 total)
  const high = events.filter((e) => e.impact === 'high');
  const med = events.filter((e) => e.impact !== 'high');
  const picked = [...high, ...med].slice(0, 18);
  picked.sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
  return picked;
}

export function generateWeeklyBriefing(data = {}) {
  const now = new Date();
  const end = new Date(now.getTime() + 7 * 86400000);
  const startLabel = formatShortDate(now.toISOString().slice(0, 10));
  const endLabel = formatShortDate(end.toISOString().slice(0, 10));
  const weekLabel = `Week Ahead · ${startLabel} – ${endLabel}, ${end.getUTCFullYear()}`;

  const sp = data.indices?.sp500;
  const ndx = data.indices?.nasdaq;
  const vix = data.vix;
  const fg = data.fearAndGreed;
  const tnx = data.macroPulse?.tnx;
  const sectors = Array.isArray(data.sectors) ? data.sectors : [];

  const fmtPct = (v) => (v == null || Number.isNaN(v) ? null : `${v > 0 ? '+' : ''}${Number(v).toFixed(1)}%`);

  // Sentence 1: Market tone & macro pulse
  const sp1w = sp?.change1WPct;
  const ndx1w = ndx?.change1WPct;
  let tone = 'Equities are trading mixed';
  if (sp1w != null) {
    if (sp1w >= 1.5) tone = 'Equities are in risk-on mode';
    else if (sp1w >= 0.3) tone = 'Equities are grinding higher';
    else if (sp1w <= -1.5) tone = 'Equities remain under pressure';
    else if (sp1w <= -0.3) tone = 'Equities are tilting cautious';
  }

  const indexParts = [];
  if (fmtPct(sp1w)) indexParts.push(`S&P 500 ${fmtPct(sp1w)} 1W`);
  if (fmtPct(ndx1w)) indexParts.push(`Nasdaq ${fmtPct(ndx1w)} 1W`);
  if (vix?.price != null) {
    indexParts.push(`VIX ${Number(vix.price).toFixed(1)}${vix.regime?.label ? ` — ${vix.regime.label}` : ''}`);
  }
  if (fg?.score != null) {
    const rating = String(fg.rating || '')
      .split(' ')
      .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
      .join(' ');
    indexParts.push(`Fear & Greed ${Math.round(fg.score)}${rating ? ` (${rating})` : ''}`);
  }

  let s1 = indexParts.length ? `${tone} (${indexParts.join(', ')}).` : `${tone}.`;

  // Optional rates & sector leadership snippet
  const pulseParts = [];
  if (tnx?.price != null) {
    pulseParts.push(`10Y Treasury yields sit at ${Number(tnx.price).toFixed(2)}%`);
  }
  const rankedSectors = sectors.filter((s) => s.change1WPct != null).sort((a, b) => b.change1WPct - a.change1WPct);
  if (rankedSectors.length >= 2) {
    const leader = rankedSectors[0];
    const laggard = rankedSectors[rankedSectors.length - 1];
    pulseParts.push(
      `${leader.name} (${leader.symbol} ${fmtPct(leader.change1WPct)}) leads 1W rotation while ${laggard.name} (${laggard.symbol} ${fmtPct(laggard.change1WPct)}) lags`
    );
  }
  const s2 = pulseParts.length ? `${pulseParts.join(', and ')}.` : '';

  // Sentence 3: Upcoming catalysts (macro + earnings)
  const todayIso = now.toISOString().slice(0, 10);
  const upcomingMacro = [...(data.macroEvents || []), ...(data.swedishMacroEvents || [])]
    .filter((ev) => ev.status !== 'released' && (!ev.date || ev.date >= todayIso))
    .sort((a, b) => (a.impact === 'high' ? 0 : 1) - (b.impact === 'high' ? 0 : 1) || (a.date || '').localeCompare(b.date || ''))
    .slice(0, 3);

  const upcomingEarnings = (data.keyEarnings || [])
    .filter((e) => e.status !== 'reported')
    .slice(0, 3);

  const catalystParts = [];
  if (upcomingMacro.length) {
    const macroList = upcomingMacro
      .map((ev) => `${ev.dayOfWeek ? `${ev.dayOfWeek}'s ` : ''}${ev.title}`)
      .join(', ');
    catalystParts.push(`macro releases (${macroList})`);
  }
  if (upcomingEarnings.length) {
    const earnList = upcomingEarnings.map((e) => e.ticker || e.company).join(', ');
    catalystParts.push(`earnings from ${earnList}`);
  }

  const s3 = catalystParts.length
    ? `Key catalysts ahead: ${catalystParts.join(' and ')}.`
    : 'Light scheduled catalyst calendar ahead — watch rate moves and sector breadth for direction.';

  return {
    weekLabel,
    weeklyBriefing: [s1, s2, s3].filter(Boolean).join(' '),
  };
}

export async function refreshKeyEarnings() {
  const existing = await readExistingDataFile();
  const wl = await readWatchlist();
  const keyEarnings = await fetchKeyEarnings(wl);
  const nowIso = new Date().toISOString();
  const updated = {
    ...existing,
    meta: {
      ...(existing.meta || {}),
      lastCuratedRefresh: nowIso,
    },
    keyEarnings,
  };
  await fs.writeFile(DATA_PATH, JSON.stringify(updated, null, 2) + '\n', 'utf8');
  return { data: updated, count: keyEarnings.length };
}

export async function refreshUpcomingIpos() {
  const existing = await readExistingDataFile();
  const upcomingIpos = await fetchUpcomingIpos();
  const nowIso = new Date().toISOString();
  const updated = {
    ...existing,
    meta: {
      ...(existing.meta || {}),
      lastCuratedRefresh: nowIso,
    },
    upcomingIpos,
  };
  await fs.writeFile(DATA_PATH, JSON.stringify(updated, null, 2) + '\n', 'utf8');
  return { data: updated, count: upcomingIpos.filter((i) => !i.isNote).length };
}

export async function refreshMacroEvents() {
  const existing = await readExistingDataFile();
  const [usRes, seRes] = await Promise.allSettled([
    fetchUsMacroEvents(),
    fetchSwedishMacroEvents(),
  ]);
  const macroEvents =
    usRes.status === 'fulfilled' && usRes.value.length > 0
      ? usRes.value
      : existing.macroEvents || [];
  const swedishMacroEvents =
    seRes.status === 'fulfilled' && seRes.value.length > 0
      ? seRes.value
      : existing.swedishMacroEvents || [];

  const nowIso = new Date().toISOString();
  const updated = {
    ...existing,
    meta: {
      ...(existing.meta || {}),
      lastCuratedRefresh: nowIso,
    },
    macroEvents,
    swedishMacroEvents,
  };
  await fs.writeFile(DATA_PATH, JSON.stringify(updated, null, 2) + '\n', 'utf8');
  return { data: updated, count: macroEvents.length + swedishMacroEvents.length };
}

export async function refreshWeeklyBriefing() {
  const existing = await readExistingDataFile();
  const { weekLabel, weeklyBriefing } = generateWeeklyBriefing(existing);
  const nowIso = new Date().toISOString();
  const updated = {
    ...existing,
    meta: {
      ...(existing.meta || {}),
      lastCuratedRefresh: nowIso,
      weekLabel,
    },
    weeklyBriefing,
  };
  await fs.writeFile(DATA_PATH, JSON.stringify(updated, null, 2) + '\n', 'utf8');
  return { data: updated, weeklyBriefing, weekLabel };
}

export async function refreshUpcomingSplits() {
  const existing = await readExistingDataFile();
  const upcomingSplits = await fetchUpcomingSplits();
  const nowIso = new Date().toISOString();
  const updated = {
    ...existing,
    meta: {
      ...(existing.meta || {}),
      lastMarketRefresh: nowIso,
    },
    upcomingSplits,
  };
  await fs.writeFile(DATA_PATH, JSON.stringify(updated, null, 2) + '\n', 'utf8');
  return { data: updated, count: upcomingSplits.length };
}

export async function refreshStockNews() {
  const existing = await readExistingDataFile();
  const stockNews = await fetchLiveHeadlines();
  const nowIso = new Date().toISOString();
  const updated = {
    ...existing,
    meta: {
      ...(existing.meta || {}),
      lastMarketRefresh: nowIso,
    },
    stockNews,
  };
  await fs.writeFile(DATA_PATH, JSON.stringify(updated, null, 2) + '\n', 'utf8');
  return { data: updated, count: stockNews.length };
}

export async function refreshIndexChanges() {
  const existing = await readExistingDataFile();
  const { changes } = await fetchIndexChanges();
  const indexChanges = changes.length > 0 ? changes : existing.indexChanges || [];
  const nowIso = new Date().toISOString();
  const updated = {
    ...existing,
    meta: {
      ...(existing.meta || {}),
      lastMarketRefresh: nowIso,
    },
    indexChanges,
  };
  await fs.writeFile(DATA_PATH, JSON.stringify(updated, null, 2) + '\n', 'utf8');
  return { data: updated, count: indexChanges.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  refreshMarketData()
    .then((data) => {
      const summary = {
        refreshedAt: data.meta.lastMarketRefresh,
        sp500: data.indices.sp500?.price,
        nasdaq: data.indices.nasdaq?.price,
        vix: data.vix?.price,
        tnx: data.macroPulse?.tnx?.price,
        dxy: data.macroPulse?.dxy?.price,
        gold: data.crossAssets?.gold?.price,
        oil: data.crossAssets?.oil?.price,
        btc: data.crossAssets?.btc?.price,
        sectorsCount: data.sectors?.length || 0,
        industriesCount: data.industries?.length || 0,
        fearAndGreed: data.fearAndGreed?.score,
        smartMoney: data.smartDumbMoney?.smartScore,
        dumbMoney: data.smartDumbMoney?.dumbScore,
        smartDumbSpread: data.smartDumbMoney?.spread,
        cotRows: data.smartDumbMoney?.cotHistory?.length || 0,
        indexChangesCount: data.indexChanges?.length || 0,
        splitsCount: data.upcomingSplits?.length || 0,
        swedishMacroCount: data.swedishMacroEvents?.length || 0,
        newsCount: data.stockNews?.length || 0,
        errors: data.meta.errors,
      };
      console.log(JSON.stringify(summary, null, 2));
    })
    .catch((err) => {
      console.error('Failed to refresh market data:', err);
      process.exit(1);
    });
}
