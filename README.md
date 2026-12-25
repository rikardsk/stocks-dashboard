# Market Pulse — Stocks & Macro Dashboard

A lightweight, zero-dependency local web dashboard for tracking equities, macro indicators, sector rotation, watchlists, market calendars, and stock news. Built with vanilla HTML, CSS, JavaScript, and a local Node.js HTTP server.

## Features

- **Core Market Indicators** — Live tracking for S&P 500 (`^GSPC`), Nasdaq Composite (`^IXIC`), Volatility Index (VIX), and CNN Fear & Greed Index with multi-timeframe returns and sparklines.
- **Cross-Asset & FX Pulse** — US 10Y Treasury Yield, US Dollar Index, Gold Futures, WTI Crude Oil, Bitcoin, USD/SEK, OMX Stockholm 30, and Russell 2000.
- **Macro Signals & Market Internals** — US Yield Curve (10Y − 3M), High-Yield Credit Risk, Market Breadth, Cyclical vs. Consumer Defensive gauge, and Smart Money vs. Dumb Money positioning.
- **Sector & Industry Rotation** — Interactive S&P 500 sector ETF heatmap (`XLK`, `XLC`, `XLY`, `XLF`, `XLI`, `XLB`, `XLE`, `XLRE`, `XLV`, `XLP`, `XLU`) and 20 industry ETFs with timeframe switching and sector filtering.
- **Interactive Chart Drawer** — Click any index, asset, or watchlist ticker to inspect on-demand historical charts.
- **Personal Watchlist & Price Alerts** — Add or remove tickers on the fly (`watchlist.json`) and configure target-above / stop-below price alerts (`watchlist-alerts.json`).
- **Equity Screener** — On-demand Yahoo Finance screener filtered by market cap, sector, industry, and region with multi-period performance hydration.
- **Briefing, Calendars & News** — Week Ahead Brief, Macro & Policy Calendar, Key Earnings, Index Additions & Exclusions, Upcoming IPOs, Stock Splits, and searchable Stock News & Catalysts with per-section refresh and optional 5-minute auto-refresh.

## Prerequisites

- **Node.js 18+** (uses built-in `fetch` and native ES modules — no `npm install` required).

## Getting Started

### Windows (Quick Start)

Double-click [`start-dashboard.bat`](start-dashboard.bat) to start the server and open the dashboard at `http://127.0.0.1:3456`.

### Command Line

```bash
node server.mjs
```

Then open [http://127.0.0.1:3456](http://127.0.0.1:3456) in your browser.

You can customize the bind address and port with environment variables:

```bash
HOST=127.0.0.1 PORT=3456 node server.mjs
```

### Refreshing Market Data

- Click **Refresh Now** (or press `R`) in the top bar for a full refresh.
- Toggle **Auto** in the top bar for automatic 5-minute background refreshes.
- Use individual section refresh buttons to update Earnings, IPOs, Macro Events, Briefing, Splits, News, or Index Changes independently.
- Or run the fetcher directly from the CLI:
  ```bash
  node fetch-market-data.mjs
  ```

## Project Structure

| File | Description |
| --- | --- |
| `index.html` | Dashboard layout and semantic sections |
| `styles.css` | Dark-theme styling, responsive grids, charts, and modals |
| `app.js` | Frontend state management, rendering, interactive charts, and API calls |
| `server.mjs` | Zero-dependency Node.js HTTP server for static files and local API endpoints |
| `fetch-market-data.mjs` | Live market data, Yahoo Finance screener/history, CNN Fear & Greed, and RSS news fetcher |
| `start-dashboard.bat` | Windows launcher script |
| `data.json` | Cached market snapshot and curated calendar/briefing data |
| `watchlist.json` | Saved watchlist ticker symbols |
| `watchlist-alerts.json` | Saved per-ticker price alert thresholds |

## Local API Endpoints

- `GET /api/data` — Returns the latest `data.json` snapshot.
- `POST /api/refresh` — Triggers a full live market data refresh.
- `POST /api/refresh/{earnings,ipos,macro,briefing,splits,news,index-changes}` — Refreshes an individual dashboard section.
- `POST /api/watchlist` — Adds or removes a ticker symbol from `watchlist.json`.
- `POST /api/watchlist/alert` — Saves price alert thresholds for a ticker.
- `GET /api/history?symbol=AAPL&range=2y` — Fetches cached historical chart data for a symbol.
- `POST /api/screener` & `POST /api/screener/hydrate` — Runs and hydrates on-demand equity screener queries.
