function loadReadNewsSet() {
  try {
    const raw = localStorage.getItem('readNewsUrls');
    const parsed = JSON.parse(raw || '[]');
    if (Array.isArray(parsed)) return new Set(parsed.map(String));
  } catch {
    // ignore storage errors
  }
  return new Set();
}

function saveReadNewsSet(set) {
  try {
    const trimmed = [...set].slice(-300);
    localStorage.setItem('readNewsUrls', JSON.stringify(trimmed));
  } catch {
    // ignore storage errors
  }
}

function loadWatchlistTab() {
  try {
    const raw = localStorage.getItem('watchlistTab');
    if (raw === 'etfs' || raw === 'stocks') return raw;
  } catch {
    // ignore storage errors
  }
  return 'stocks';
}

const state = {
  data: null,
  macroFilter: 'all',
  macroTimeFilter: 'all',
  pastMacroFilter: 'all',
  indexFilter: 'all',
  splitFilter: 'forward',
  newsSource: 'all',
  newsQuery: '',
  readNews: loadReadNewsSet(),
  sectorTimeframe: '1W',
  industryTimeframe: '1M',
  industryMode: 'top',
  cycDefMode: 'ratio',
  cycDefTimeframe: '6M',
  smartDumbMode: 'confidence',
  smartDumbTimeframe: '6M',
  smartDumbShowSp500: true,
  pinnedSector: null,
  hoveredSector: null,
  watchlistTab: loadWatchlistTab(),
  watchlistSort: { key: null, dir: 'desc' },
};

const els = {
  weekLabel: document.getElementById('weekLabel'),
  marketSessionPill: document.getElementById('marketSessionPill'),
  marketSessionText: document.getElementById('marketSessionText'),
  syncStatus: document.getElementById('syncStatus'),
  statusDot: document.getElementById('statusDot'),
  lastUpdatedText: document.getElementById('lastUpdatedText'),
  healthWarnBadge: document.getElementById('healthWarnBadge'),
  feedHealthPopover: document.getElementById('feedHealthPopover'),
  healthPopoverState: document.getElementById('healthPopoverState'),
  healthPopoverMeta: document.getElementById('healthPopoverMeta'),
  healthPopoverList: document.getElementById('healthPopoverList'),
  autoRefreshBtn: document.getElementById('autoRefreshBtn'),
  autoRefreshLabel: document.getElementById('autoRefreshLabel'),
  refreshBtn: document.getElementById('refreshBtn'),
  refreshBtnLabel: document.getElementById('refreshBtnLabel'),
  briefingBanner: document.getElementById('briefingBanner'),
  briefingText: document.getElementById('briefingText'),
  sectorHeatmap: document.getElementById('sectorHeatmap'),
  industryLeadersGrid: document.getElementById('industryLeadersGrid'),
  industriesTitle: document.getElementById('industriesTitle'),
  industriesSubtitle: document.getElementById('industriesSubtitle'),
  industrySectorFilterChip: document.getElementById('industrySectorFilterChip'),
  watchlistBody: document.getElementById('watchlistBody'),
  watchlistPanel: document.querySelector('.watchlist-panel'),
  watchlistCount: document.getElementById('watchlistCount'),
  watchlistStocksCount: document.getElementById('watchlistStocksCount'),
  watchlistEtfsCount: document.getElementById('watchlistEtfsCount'),
  watchlistSubtitleText: document.getElementById('watchlistSubtitleText'),
  watchlistCapColHeader: document.getElementById('watchlistCapColHeader'),
  watchlistStamp: document.getElementById('watchlistStamp'),
  watchlistToggleBtn: document.getElementById('watchlistToggleBtn'),
  watchlistToggleLabel: document.getElementById('watchlistToggleLabel'),
  watchlistForm: document.getElementById('watchlistForm'),
  watchlistInput: document.getElementById('watchlistInput'),
  watchlistAddBtn: document.getElementById('watchlistAddBtn'),
  macroList: document.getElementById('macroList'),
  macroStamp: document.getElementById('macroStamp'),
  macroCount: document.getElementById('macroCount'),
  pastMacroList: document.getElementById('pastMacroList'),
  pastMacroCount: document.getElementById('pastMacroCount'),
  earningsList: document.getElementById('earningsList'),
  earningsCount: document.getElementById('earningsCount'),
  indexChangesList: document.getElementById('indexChangesList'),
  ipoList: document.getElementById('ipoList'),
  ipoCount: document.getElementById('ipoCount'),
  splitsList: document.getElementById('splitsList'),
  splitsCount: document.getElementById('splitsCount'),
  newsList: document.getElementById('newsList'),
  newsCount: document.getElementById('newsCount'),
  newsSearchInput: document.getElementById('newsSearchInput'),
  newsSearchClear: document.getElementById('newsSearchClear'),
  newsWatchlistPill: document.getElementById('newsWatchlistPill'),
  newsReadPill: document.getElementById('newsReadPill'),
  curatedStamp: document.getElementById('curatedStamp'),
  toast: document.getElementById('toast'),
};

function fmtNum(val, decimals = 2) {
  if (val == null || Number.isNaN(val)) return '--';
  return Number(val).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function fmtSignedPct(val) {
  if (val == null || Number.isNaN(val)) return '--';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(2)}%`;
}

function fmtSignedPts(val) {
  if (val == null || Number.isNaN(val)) return '';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(2)}`;
}

function dirClass(val, invert = false) {
  if (val == null || val === 0) return 'neu';
  const positive = invert ? val < 0 : val > 0;
  return positive ? 'pos' : 'neg';
}

function pillClass(val, invert = false) {
  if (val == null || val === 0) return 'pill-neu';
  const positive = invert ? val < 0 : val > 0;
  return positive ? 'pill-pos' : 'pill-neg';
}

function fmtRelativeTime(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const mins = Math.round(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  return `${days}d ago`;
}

function fmtTimestamp(iso) {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

let toastTimer = null;
function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), 3200);
}

function renderSparkline(containerId, history, positive = true) {
  const container = document.getElementById(containerId);
  if (!container) return;
  if (!history || history.length < 2) {
    container.innerHTML = '';
    return;
  }

  const w = 280;
  const h = 52;
  const padY = 5;
  const vals = history.map((p) => p.close);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;

  const coords = history.map((p, i) => {
    const x = (i / (history.length - 1)) * w;
    const y = h - padY - ((p.close - min) / span) * (h - padY * 2);
    return { x, y, ...p };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L${w},${h} L0,${h} Z`;
  const stroke = positive ? '#22c55e' : '#ef4444';
  const gradId = `grad-${containerId}`;
  const last = coords[coords.length - 1];

  container.innerHTML = `
    <svg class="sparkline-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${stroke}" stop-opacity="0.28" />
          <stop offset="100%" stop-color="${stroke}" stop-opacity="0.0" />
        </linearGradient>
      </defs>
      <path d="${areaPath}" fill="url(#${gradId})" />
      <path d="${linePath}" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" />
      <circle cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="2.8" fill="${stroke}" />
    </svg>
  `;
}

function renderIndexCard(prefix, idx, { prefixStr = '', ptsUnit = ' pts' } = {}) {
  if (!idx) return;
  document.getElementById(`${prefix}Price`).textContent = `${prefixStr}${fmtNum(idx.price, 2)}`;

  const dayPill = document.getElementById(`${prefix}DayPill`);
  dayPill.textContent = `1D ${fmtSignedPct(idx.change1DPct)}`;
  dayPill.className = `delta-pill ${pillClass(idx.change1DPct)}`;

  const dayPts = document.getElementById(`${prefix}DayPts`);
  if (dayPts) {
    if (idx.change1D == null || Number.isNaN(idx.change1D)) {
      dayPts.textContent = '';
    } else if (prefixStr) {
      const sign = idx.change1D > 0 ? '+' : idx.change1D < 0 ? '-' : '';
      dayPts.textContent = `${sign}${prefixStr}${Math.abs(idx.change1D).toFixed(2)}`;
    } else {
      dayPts.textContent = `${fmtSignedPts(idx.change1D)}${ptsUnit}`;
    }
  }

  const weekEl = document.getElementById(`${prefix}Week`);
  weekEl.textContent = fmtSignedPct(idx.change1WPct);
  weekEl.className = `period-val mono ${dirClass(idx.change1WPct)}`;

  const monthEl = document.getElementById(`${prefix}Month`);
  monthEl.textContent = fmtSignedPct(idx.change1MPct);
  monthEl.className = `period-val mono ${dirClass(idx.change1MPct)}`;

  const ytdEl = document.getElementById(`${prefix}Ytd`);
  if (ytdEl) {
    ytdEl.textContent = fmtSignedPct(idx.changeYTDPct);
    ytdEl.className = `period-val mono ${dirClass(idx.changeYTDPct)}`;
  }

  const yearEl = document.getElementById(`${prefix}Year`);
  if (yearEl) {
    yearEl.textContent = fmtSignedPct(idx.change1YPct);
    yearEl.className = `period-val mono ${dirClass(idx.change1YPct)}`;
  }

  renderSparkline(`${prefix}Sparkline`, idx.history, (idx.change1MPct ?? 0) >= 0);
}

function renderVix(vix) {
  if (!vix) return;
  document.getElementById('vixPrice').textContent = fmtNum(vix.price, 2);
  document.getElementById('vixDayPts').textContent = `1D ${fmtSignedPts(vix.change1D)} (${fmtSignedPct(vix.change1DPct)})`;

  const badge = document.getElementById('vixRegimeBadge');
  const regime = vix.regime || { label: 'Normal', tone: 'normal', note: '' };
  badge.textContent = regime.label;
  const toneClass =
    regime.tone === 'calm'
      ? 'pill-pos'
      : regime.tone === 'normal'
      ? 'pill-neu'
      : regime.tone === 'elevated'
      ? 'pill-amber'
      : 'pill-neg';
  badge.className = `regime-badge ${toneClass}`;

  const clampedPct = Math.max(2, Math.min(98, (vix.price / 40) * 100));
  document.getElementById('vixMarker').style.left = `${clampedPct}%`;

  const weekEl = document.getElementById('vixWeek');
  weekEl.textContent = fmtSignedPct(vix.change1WPct);
  weekEl.className = `period-val mono ${dirClass(vix.change1WPct, true)}`;

  const monthEl = document.getElementById('vixMonth');
  monthEl.textContent = fmtSignedPct(vix.change1MPct);
  monthEl.className = `period-val mono ${dirClass(vix.change1MPct, true)}`;

  document.getElementById('vixNote').textContent = regime.note;
}

function fgColor(score) {
  if (score < 25) return '#ef4444';
  if (score < 45) return '#f97316';
  if (score < 55) return '#eab308';
  if (score < 75) return '#84cc16';
  return '#22c55e';
}

function renderFearAndGreed(fg) {
  if (!fg) return;
  const score = Math.max(0, Math.min(100, Number(fg.score)));
  const rating = (fg.rating || 'neutral')
    .split(' ')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

  const pill = document.getElementById('fgRatingPill');
  pill.textContent = rating;
  pill.className =
    'fg-rating-pill ' +
    (score < 45 ? 'pill-neg' : score < 55 ? 'pill-amber' : 'pill-pos');

  // Semicircular SVG gauge
  const cx = 110;
  const cy = 96;
  const r = 74;
  const angleRad = Math.PI - (score / 100) * Math.PI;
  const nx = cx + (r - 12) * Math.cos(angleRad);
  const ny = cy - (r - 12) * Math.sin(angleRad);
  const color = fgColor(score);

  const arc = (startPct, endPct, stroke) => {
    const a1 = Math.PI - (startPct / 100) * Math.PI;
    const a2 = Math.PI - (endPct / 100) * Math.PI;
    const x1 = cx + r * Math.cos(a1);
    const y1 = cy - r * Math.sin(a1);
    const x2 = cx + r * Math.cos(a2);
    const y2 = cy - r * Math.sin(a2);
    return `<path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="${stroke}" stroke-width="11" stroke-linecap="butt" opacity="0.88" />`;
  };

  document.getElementById('fgGauge').innerHTML = `
    <svg width="220" height="110" viewBox="0 0 220 110" aria-label="Fear and Greed score ${score}">
      ${arc(0, 24, '#ef4444')}
      ${arc(25, 44, '#f97316')}
      ${arc(45, 55, '#eab308')}
      ${arc(56, 75, '#84cc16')}
      ${arc(76, 100, '#22c55e')}
      <line x1="${cx}" y1="${cy}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="#f8fafc" stroke-width="2.5" stroke-linecap="round" />
      <circle cx="${cx}" cy="${cy}" r="5" fill="#f8fafc" />
      <text x="${cx}" y="${cy - 18}" text-anchor="middle" fill="${color}" font-family="JetBrains Mono, monospace" font-size="26" font-weight="700">${Math.round(score)}</text>
    </svg>
  `;

  document.getElementById('fgPrevClose').textContent = fg.previousClose != null ? Math.round(fg.previousClose) : '--';
  document.getElementById('fgPrevWeek').textContent = fg.previous1Week != null ? Math.round(fg.previous1Week) : '--';
  document.getElementById('fgPrevMonth').textContent = fg.previous1Month != null ? Math.round(fg.previous1Month) : '--';
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getEasterSundayUtc(year) {
  // Anonymous Gregorian algorithm (Meeus/Jones/Butcher)
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3=Mar, 4=Apr
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

function addUtcDays(date, days) {
  return new Date(date.getTime() + days * 86400000);
}

function toIsoUtc(date) {
  return date.toISOString().slice(0, 10);
}

function getNthWeekdayUtc(year, monthIndex, weekday, nth) {
  const first = new Date(Date.UTC(year, monthIndex, 1));
  const offset = (weekday - first.getUTCDay() + 7) % 7;
  return new Date(Date.UTC(year, monthIndex, 1 + offset + (nth - 1) * 7));
}

function getLastWeekdayUtc(year, monthIndex, weekday) {
  const last = new Date(Date.UTC(year, monthIndex + 1, 0));
  const offset = (last.getUTCDay() - weekday + 7) % 7;
  return new Date(Date.UTC(year, monthIndex, last.getUTCDate() - offset));
}

function getWeekdayInRangeUtc(year, monthIndex, startDay, endDay, weekday) {
  for (let day = startDay; day <= endDay; day += 1) {
    const d = new Date(Date.UTC(year, monthIndex, day));
    if (d.getUTCDay() === weekday) return d;
  }
  return null;
}

function getObservedUsHolidayUtc(year, monthIndex, day, allowFridayOnSaturday = true) {
  const d = new Date(Date.UTC(year, monthIndex, day));
  const dow = d.getUTCDay();
  if (dow === 6) {
    return allowFridayOnSaturday ? { date: addUtcDays(d, -1), observed: true } : null;
  }
  if (dow === 0) {
    return { date: addUtcDays(d, 1), observed: true };
  }
  return { date: d, observed: false };
}

function makeHolidayEvent({ dateObj, title, region, summary, earlyClose = false, time = 'All Day' }) {
  const iso = toIsoUtc(dateObj);
  const dayOfWeek = dateObj.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
  const dateLabel = dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return {
    date: iso,
    dayOfWeek,
    dateLabel,
    time,
    title,
    category: earlyClose ? 'Early Close' : 'Market Holiday',
    region,
    impact: 'holiday',
    holidayType: earlyClose ? 'early-close' : 'closed',
    isHoliday: true,
    summary,
  };
}

function buildUsMarketHolidays(year) {
  const events = [];
  const easter = getEasterSundayUtc(year);

  const pushClosed = (dateObj, title, note) => {
    if (!dateObj) return;
    events.push(
      makeHolidayEvent({
        dateObj,
        title,
        region: 'US',
        time: 'All Day',
        summary: note || 'NYSE & Nasdaq closed for U.S. market holiday.',
      })
    );
  };

  const pushEarly = (dateObj, title, note) => {
    if (!dateObj) return;
    const dow = dateObj.getUTCDay();
    if (dow === 0 || dow === 6) return;
    events.push(
      makeHolidayEvent({
        dateObj,
        title,
        region: 'US',
        earlyClose: true,
        time: '13:00 ET',
        summary: note || 'NYSE & Nasdaq early close at 13:00 ET.',
      })
    );
  };

  // New Year's Day (NYSE does not observe Dec 31 when Jan 1 is Saturday)
  const newYears = getObservedUsHolidayUtc(year, 0, 1, false);
  if (newYears) {
    pushClosed(
      newYears.date,
      newYears.observed ? "New Year's Day (Observed)" : "New Year's Day",
      'NYSE & Nasdaq closed for U.S. federal holiday.'
    );
  }

  // MLK Jr. Day (3rd Mon Jan)
  pushClosed(
    getNthWeekdayUtc(year, 0, 1, 3),
    'Martin Luther King, Jr. Day',
    'NYSE & Nasdaq closed for U.S. federal holiday.'
  );

  // Presidents' Day (3rd Mon Feb)
  pushClosed(
    getNthWeekdayUtc(year, 1, 1, 3),
    "Presidents' Day",
    'NYSE & Nasdaq closed for Washington\'s Birthday (U.S. federal holiday).'
  );

  // Good Friday
  pushClosed(
    addUtcDays(easter, -2),
    'Good Friday',
    'NYSE & Nasdaq closed for Good Friday exchange holiday.'
  );

  // Memorial Day (Last Mon May)
  pushClosed(
    getLastWeekdayUtc(year, 4, 1),
    'Memorial Day',
    'NYSE & Nasdaq closed for U.S. federal holiday.'
  );

  // Juneteenth (June 19)
  const juneteenth = getObservedUsHolidayUtc(year, 5, 19, true);
  if (juneteenth) {
    pushClosed(
      juneteenth.date,
      juneteenth.observed ? 'Juneteenth (Observed)' : 'Juneteenth National Independence Day',
      'NYSE & Nasdaq closed for U.S. federal holiday.'
    );
  }

  // Independence Day (July 4) + Early Close July 3 when July 4 is Tue-Fri
  const july4Raw = new Date(Date.UTC(year, 6, 4));
  const july4Dow = july4Raw.getUTCDay();
  if (july4Dow >= 2 && july4Dow <= 5) {
    pushEarly(
      new Date(Date.UTC(year, 6, 3)),
      'Independence Day Eve (Early Close)',
      'NYSE & Nasdaq close early at 13:00 ET ahead of Independence Day.'
    );
  }
  const july4 = getObservedUsHolidayUtc(year, 6, 4, true);
  if (july4) {
    pushClosed(
      july4.date,
      july4.observed ? 'Independence Day (Observed)' : 'Independence Day',
      'NYSE & Nasdaq closed for U.S. federal holiday.'
    );
  }

  // Labor Day (1st Mon Sep)
  pushClosed(
    getNthWeekdayUtc(year, 8, 1, 1),
    'Labor Day',
    'NYSE & Nasdaq closed for U.S. federal holiday.'
  );

  // Thanksgiving (4th Thu Nov) + Black Friday Early Close
  const thanksgiving = getNthWeekdayUtc(year, 10, 4, 4);
  pushClosed(
    thanksgiving,
    'Thanksgiving Day',
    'NYSE & Nasdaq closed for U.S. federal holiday.'
  );
  pushEarly(
    addUtcDays(thanksgiving, 1),
    'Day After Thanksgiving (Early Close)',
    'NYSE & Nasdaq close early at 13:00 ET (Black Friday session).'
  );

  // Christmas (Dec 25) + Christmas Eve Early Close when Dec 25 is Tue-Fri
  const xmasRaw = new Date(Date.UTC(year, 11, 25));
  const xmasDow = xmasRaw.getUTCDay();
  if (xmasDow >= 2 && xmasDow <= 5) {
    pushEarly(
      new Date(Date.UTC(year, 11, 24)),
      'Christmas Eve (Early Close)',
      'NYSE & Nasdaq close early at 13:00 ET ahead of Christmas Day.'
    );
  }
  const xmas = getObservedUsHolidayUtc(year, 11, 25, true);
  if (xmas) {
    pushClosed(
      xmas.date,
      xmas.observed ? 'Christmas Day (Observed)' : 'Christmas Day',
      'NYSE & Nasdaq closed for U.S. federal holiday.'
    );
  }

  return events;
}

function buildSwedishMarketHolidays(year) {
  const events = [];
  const easter = getEasterSundayUtc(year);

  const pushClosed = (dateObj, title, note) => {
    if (!dateObj) return;
    const dow = dateObj.getUTCDay();
    if (dow === 0 || dow === 6) return;
    events.push(
      makeHolidayEvent({
        dateObj,
        title,
        region: 'SE',
        time: 'All Day',
        summary: note || 'Nasdaq Stockholm closed for Swedish public holiday.',
      })
    );
  };

  const pushHalfDay = (dateObj, title, note) => {
    if (!dateObj) return;
    const dow = dateObj.getUTCDay();
    if (dow === 0 || dow === 6) return;
    events.push(
      makeHolidayEvent({
        dateObj,
        title,
        region: 'SE',
        earlyClose: true,
        time: '13:00 CET',
        summary: note || 'Nasdaq Stockholm half-day trading — closes at 13:00 CET.',
      })
    );
  };

  // Full closures (weekdays only)
  pushClosed(new Date(Date.UTC(year, 0, 1)), "Nyårsdagen (New Year's Day)");
  pushHalfDay(new Date(Date.UTC(year, 0, 5)), 'Trettondagsafton (Half-Day)', 'Nasdaq Stockholm half-day trading ahead of Epiphany (closes 13:00 CET).');
  pushClosed(new Date(Date.UTC(year, 0, 6)), 'Trettondedag jul (Epiphany)');

  pushHalfDay(addUtcDays(easter, -3), 'Skärtorsdagen (Half-Day)', 'Nasdaq Stockholm half-day trading on Maundy Thursday (closes 13:00 CET).');
  pushClosed(addUtcDays(easter, -2), 'Långfredagen (Good Friday)');
  pushClosed(addUtcDays(easter, 1), 'Annandag påsk (Easter Monday)');

  pushHalfDay(new Date(Date.UTC(year, 3, 30)), 'Valborgsmässoafton (Half-Day)', 'Nasdaq Stockholm half-day trading on Walpurgis Eve (closes 13:00 CET).');
  pushClosed(new Date(Date.UTC(year, 4, 1)), 'Första maj (May Day)');

  pushHalfDay(addUtcDays(easter, 38), 'Dag före Kristi himmelsfärdsdag (Half-Day)', 'Nasdaq Stockholm half-day trading ahead of Ascension Day (closes 13:00 CET).');
  pushClosed(addUtcDays(easter, 39), 'Kristi himmelsfärdsdag (Ascension Day)');

  pushClosed(new Date(Date.UTC(year, 5, 6)), 'Sveriges nationaldag (National Day)');

  const midsummerEve = getWeekdayInRangeUtc(year, 5, 19, 25, 5);
  pushClosed(midsummerEve, 'Midsommarafton (Midsummer Eve)', 'Nasdaq Stockholm closed for Midsummer Eve.');

  const allSaintsEve = getWeekdayInRangeUtc(year, 9, 30, 31, 5) || getWeekdayInRangeUtc(year, 10, 1, 5, 5);
  pushHalfDay(allSaintsEve, 'Dag före Alla helgons dag (Half-Day)', 'Nasdaq Stockholm half-day trading ahead of All Saints\' Day (closes 13:00 CET).');

  pushClosed(new Date(Date.UTC(year, 11, 24)), 'Julafton (Christmas Eve)', 'Nasdaq Stockholm closed for Christmas Eve.');
  pushClosed(new Date(Date.UTC(year, 11, 25)), 'Juldagen (Christmas Day)');
  pushClosed(new Date(Date.UTC(year, 11, 26)), 'Annandag jul (Boxing Day)');
  pushClosed(new Date(Date.UTC(year, 11, 31)), "Nyårsafton (New Year's Eve)", 'Nasdaq Stockholm closed for New Year\'s Eve.');

  return events;
}

function buildMarketHolidayEvents(todayIso, horizonDays = 365, recentDays = 7) {
  const todayUtc = new Date(`${todayIso}T00:00:00Z`);
  const year = todayUtc.getUTCFullYear();
  const minIso = toIsoUtc(addUtcDays(todayUtc, -recentDays));
  const maxIso = toIsoUtc(addUtcDays(todayUtc, horizonDays));

  const all = [
    ...buildUsMarketHolidays(year),
    ...buildUsMarketHolidays(year + 1),
    ...buildSwedishMarketHolidays(year),
    ...buildSwedishMarketHolidays(year + 1),
  ];

  return all.filter((ev) => ev.date >= minIso && ev.date <= maxIso);
}

function matchesMacroCategoryFilter(ev, filter) {
  if (filter === 'holidays' && !ev.isHoliday) return false;
  if (filter === 'high' && ev.impact !== 'high') return false;
  if (filter === 'fed' && !['Fed', 'Inflation', 'Riksbanken'].includes(ev.category)) {
    return false;
  }
  if (filter === 'sweden' && ev.region !== 'SE') return false;
  return true;
}

function renderMacroEventItemHtml(ev, isReleased) {
  const isHoliday = Boolean(ev.isHoliday);
  const isEarlyClose = ev.holidayType === 'early-close';

  const impactClass = isReleased
    ? 'impact-released'
    : isHoliday
    ? isEarlyClose
      ? 'impact-early-close'
      : 'impact-holiday'
    : ev.impact === 'high'
    ? 'impact-high'
    : 'impact-medium';
  const impactLabel = isReleased
    ? isHoliday
      ? 'Passed'
      : 'Released'
    : isHoliday
    ? isEarlyClose
      ? 'Early Close'
      : 'Market Closed'
    : ev.impact === 'high'
    ? 'High Impact'
    : 'Medium';
  const timeLabel = isReleased ? (isHoliday ? 'Closed' : 'Released') : ev.time || '';

  const metricsParts = [];
  if (ev.actual) metricsParts.push(`<span>Actual: <strong>${escapeHtml(ev.actual)}</strong></span>`);
  if (ev.consensus) metricsParts.push(`<span>Consensus: <strong>${escapeHtml(ev.consensus)}</strong></span>`);
  if (ev.previous) metricsParts.push(`<span>Prior: <strong>${escapeHtml(ev.previous)}</strong></span>`);

  const titleHtml = ev.url
    ? `<a class="macro-title-link" href="${escapeHtml(ev.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(ev.title)}</a>`
    : escapeHtml(ev.title);

  const regionBadgeHtml =
    ev.region === 'SE'
      ? `<span class="region-badge se">SE</span>`
      : ev.region === 'US'
      ? `<span class="region-badge us">US</span>`
      : '';

  const itemClasses = [
    'macro-item',
    isReleased ? 'recent' : '',
    isHoliday ? 'holiday' : '',
    isEarlyClose ? 'early-close' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return `
        <article class="${itemClasses}">
          <div class="macro-date-col">
            <span class="macro-day">${escapeHtml(ev.dayOfWeek || '')}</span>
            <span class="macro-date mono">${escapeHtml(ev.dateLabel || ev.date || '')}</span>
            <span class="macro-time mono">${escapeHtml(timeLabel)}</span>
          </div>
          <div>
            <div class="macro-top-row">
              <h3 class="macro-title">${titleHtml}</h3>
              <div class="macro-badges">
                ${regionBadgeHtml}
                ${ev.category ? `<span class="cat-badge">${escapeHtml(ev.category)}</span>` : ''}
                <span class="impact-badge ${impactClass}">${impactLabel}</span>
              </div>
            </div>
            <p class="macro-note">${escapeHtml(ev.summary || '')}</p>
            ${metricsParts.length ? `<div class="macro-metrics mono">${metricsParts.join('')}</div>` : ''}
          </div>
        </article>
      `;
}

function renderMacroEvents() {
  const usEvents = state.data?.macroEvents || [];
  const seEvents = state.data?.swedishMacroEvents || [];

  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const todayUtc = new Date(`${todayIso}T00:00:00Z`);

  const timeRangeDaysMap = {
    '7d': 7,
    '30d': 30,
    '90d': 90,
    '365d': 365,
  };
  const explicitHorizonDays = timeRangeDaysMap[state.macroTimeFilter] ?? null;

  const holidayHorizon =
    explicitHorizonDays !== null
      ? explicitHorizonDays
      : state.macroFilter === 'holidays'
      ? 365
      : state.macroFilter === 'sweden'
      ? 90
      : 60;

  const upcomingHolidayEvents = buildMarketHolidayEvents(todayIso, holidayHorizon, 0);
  const pastHolidayEvents = buildMarketHolidayEvents(todayIso, 0, 30);

  const isReleasedEvent = (ev) => ev.status === 'released' || (Boolean(ev.date) && ev.date < todayIso);
  const maxUpcomingIso =
    explicitHorizonDays !== null ? toIsoUtc(addUtcDays(todayUtc, explicitHorizonDays)) : null;

  const upcoming = [...usEvents, ...seEvents, ...upcomingHolidayEvents]
    .filter((ev) => !isReleasedEvent(ev))
    .sort((a, b) => (a.date || '9999-99-99').localeCompare(b.date || '9999-99-99'));

  const filteredUpcoming = upcoming.filter((ev) => {
    if (!matchesMacroCategoryFilter(ev, state.macroFilter)) return false;
    if (maxUpcomingIso) {
      if (!ev.date) return false;
      return ev.date >= todayIso && ev.date <= maxUpcomingIso;
    }
    return true;
  });

  if (els.macroCount) {
    els.macroCount.textContent = `${filteredUpcoming.length} ${filteredUpcoming.length === 1 ? 'event' : 'events'}`;
  }

  if (!filteredUpcoming.length) {
    els.macroList.innerHTML = `<div class="empty-state">No upcoming macro events match this filter and time window.</div>`;
  } else {
    els.macroList.innerHTML = filteredUpcoming
      .map((ev) => renderMacroEventItemHtml(ev, false))
      .join('');
  }

  // Render past & released events into their own card
  const released = [...usEvents, ...seEvents, ...pastHolidayEvents]
    .filter((ev) => isReleasedEvent(ev))
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const filteredPast = released.filter((ev) => matchesMacroCategoryFilter(ev, state.pastMacroFilter));

  if (els.pastMacroCount) {
    els.pastMacroCount.textContent = String(filteredPast.length);
  }

  if (els.pastMacroList) {
    if (!filteredPast.length) {
      els.pastMacroList.innerHTML = `<div class="empty-state">No past or released macro events match this filter.</div>`;
    } else {
      els.pastMacroList.innerHTML = filteredPast
        .map((ev) => renderMacroEventItemHtml(ev, true))
        .join('');
    }
  }
}

function renderIndexChanges() {
  const all = state.data?.indexChanges || [];
  const filtered = all.filter((item) => {
    if (state.indexFilter === 'all') return true;
    return item.indexCode === state.indexFilter;
  });

  if (!filtered.length) {
    els.indexChangesList.innerHTML = `<div class="empty-state">No S&amp;P 500 or Nasdaq-100 changes available. Click Refresh Now.</div>`;
    return;
  }

  els.indexChangesList.innerHTML = filtered
    .slice(0, 10)
    .map((item) => {
      const idxClass = item.indexCode === 'NDX100' ? 'ndx100' : 'sp500';
      const idxLabel = item.indexCode === 'NDX100' ? 'NDX 100' : 'S&P 500';
      const isUpcoming = item.status === 'upcoming';
      const statusLabel = isUpcoming ? 'Upcoming' : 'Effective';

      return `
        <article class="index-change-item ${isUpcoming ? 'upcoming' : 'recent'}">
          <div class="index-change-top">
            <div class="index-change-badges">
              <span class="index-badge ${idxClass}">${idxLabel}</span>
              <span class="status-badge ${isUpcoming ? 'upcoming' : 'recent'}">${statusLabel}</span>
            </div>
            <span class="ipo-date mono">${escapeHtml(item.dateLabel || item.date || 'TBD')}</span>
          </div>
          <div class="index-change-swap">
            <div class="swap-side added">
              <span class="swap-sign">+</span>
              <span class="swap-ticker">${escapeHtml(item.addedTicker || '—')}</span>
              <span class="swap-name" title="${escapeHtml(item.addedName || '')}">${escapeHtml(item.addedName || '')}</span>
            </div>
            <div class="swap-side removed">
              <span class="swap-sign">−</span>
              <span class="swap-ticker">${escapeHtml(item.removedTicker || '—')}</span>
              <span class="swap-name" title="${escapeHtml(item.removedName || '')}">${escapeHtml(item.removedName || '')}</span>
            </div>
          </div>
          ${item.reason ? `<p class="index-change-reason">${escapeHtml(item.reason)}</p>` : ''}
        </article>
      `;
    })
    .join('');
}

function renderUpcomingSplits() {
  const all = state.data?.upcomingSplits || [];
  const watchlistSet = new Set((state.data?.watchlist || []).map((w) => String(w.symbol || '').toUpperCase()));
  const filtered = all.filter((s) => {
    if (state.splitFilter === 'all') return true;
    return s.type === state.splitFilter;
  });

  els.splitsCount.textContent = String(filtered.length);

  if (!filtered.length) {
    const reverseCount = all.filter((s) => s.type === 'reverse').length;
    const forwardCount = all.filter((s) => s.type === 'forward').length;
    let hint = 'No upcoming splits scheduled right now.';
    if (state.splitFilter === 'forward' && reverseCount > 0) {
      hint = `No upcoming forward splits scheduled (${reverseCount} reverse split${reverseCount === 1 ? '' : 's'} available).`;
    } else if (state.splitFilter === 'reverse' && forwardCount > 0) {
      hint = `No upcoming reverse splits scheduled (${forwardCount} forward split${forwardCount === 1 ? '' : 's'} available).`;
    }
    els.splitsList.innerHTML = `<div class="empty-state">${escapeHtml(hint)}</div>`;
    return;
  }

  els.splitsList.innerHTML = filtered
    .map((s) => {
      const typeClass = s.type === 'forward' ? 'forward' : s.type === 'reverse' ? 'reverse' : 'other';
      const typeLabel = s.type === 'forward' ? 'Forward' : s.type === 'reverse' ? 'Reverse' : 'Split';
      const inWatchlist = watchlistSet.has(s.symbol);

      return `
        <article class="split-item">
          <div class="split-left">
            <div class="split-title-row">
              <span class="split-symbol">${escapeHtml(s.symbol)}</span>
              <span class="split-type-badge ${typeClass}">${typeLabel}</span>
              ${inWatchlist ? `<span class="ipo-ticker">Watchlist</span>` : ''}
            </div>
            <p class="split-company" title="${escapeHtml(s.name)}">${escapeHtml(s.name)}</p>
          </div>
          <div class="split-right">
            <span class="split-ratio ${typeClass}">${escapeHtml(s.ratio)}</span>
            <span class="split-date mono">${escapeHtml(s.dateLabel || s.executionDate || 'TBD')}</span>
          </div>
        </article>
      `;
    })
    .join('');
}

function renderIpos(ipos = []) {
  const realListings = ipos.filter((i) => !i.isNote);
  els.ipoCount.textContent = String(realListings.length);

  if (!ipos.length) {
    els.ipoList.innerHTML = `<div class="empty-state">No upcoming U.S. IPOs scheduled for this window.</div>`;
    return;
  }

  els.ipoList.innerHTML = ipos
    .map((ipo) => {
      if (ipo.isNote) {
        return `<div class="ipo-context-note">${escapeHtml(ipo.note)}</div>`;
      }
      return `
        <article class="ipo-item">
          <div class="ipo-top">
            <div>
              <span class="ipo-company">${escapeHtml(ipo.company)}</span>
              ${ipo.ticker ? `<span class="ipo-ticker">${escapeHtml(ipo.ticker)}</span>` : ''}
            </div>
            <span class="ipo-date mono">${escapeHtml(ipo.expectedDate || 'TBD')}</span>
          </div>
          <div class="ipo-meta mono">
            ${ipo.priceRange ? `<span>Range: <strong>${escapeHtml(ipo.priceRange)}</strong></span>` : ''}
            ${ipo.dealSize ? `<span>Size: <strong>${escapeHtml(ipo.dealSize)}</strong></span>` : ''}
            ${ipo.exchange ? `<span>${escapeHtml(ipo.exchange)}</span>` : ''}
          </div>
          ${ipo.note ? `<p class="ipo-note">${escapeHtml(ipo.note)}</p>` : ''}
        </article>
      `;
    })
    .join('');
}

function newsItemKey(item) {
  return String(item.url || item.title || '').trim();
}

const COMPANY_ALIASES = {
  GOOGL: ['google', 'alphabet'],
  GOOG: ['google', 'alphabet'],
  META: ['meta platforms', 'facebook'],
  AMZN: ['amazon'],
  MSFT: ['microsoft'],
  AAPL: ['apple'],
  NVDA: ['nvidia'],
  TSLA: ['tesla'],
  AMD: ['advanced micro devices'],
  BAC: ['bank of america'],
  JPM: ['jpmorgan', 'jp morgan'],
  BRK: ['berkshire'],
  NFLX: ['netflix'],
  AVGO: ['broadcom'],
};

function buildWatchlistMatchers(watchlist = []) {
  return watchlist.map((w) => {
    const symbol = String(w.symbol || '').toUpperCase();
    const escapedSym = symbol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // For 1-2 char tickers, require $, (, or : prefix to avoid false positives on common words
    const symRegex =
      symbol.length <= 2
        ? new RegExp(`(?:\\$|\\(|:\\s*)${escapedSym}\\b`)
        : new RegExp(`(?:\\$|\\b)${escapedSym}\\b`);

    const nameTokens = new Set();
    if (COMPANY_ALIASES[symbol]) {
      COMPANY_ALIASES[symbol].forEach((a) => nameTokens.add(a));
    }
    const rawName = String(w.name || '')
      .replace(/,?\s*(Inc\.?|Corp\.?|Corporation|Holdings?|Platforms?|Company|Co\.?|Group|PLC|Ltd\.?|Limited|N\.V\.?|S\.A\.?|Class\s+[A-Z]|Common\s+Stock)$/gi, '')
      .replace(/\.com$/i, '')
      .trim()
      .toLowerCase();
    if (rawName.length >= 4 && !/^(the|new|first|united|general|american|global|national)$/.test(rawName)) {
      nameTokens.add(rawName);
    }

    const nameRegexes = [...nameTokens].map(
      (tok) => new RegExp(`\\b${tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i')
    );

    return { symbol, name: w.name || symbol, symRegex, nameRegexes };
  });
}

function matchNewsWatchlistTickers(item, matchers) {
  if (!matchers.length) return [];
  const text = `${item.title || ''} ${item.summary || ''}`;
  const matched = [];
  for (const m of matchers) {
    if (m.symRegex.test(text) || m.nameRegexes.some((re) => re.test(text))) {
      matched.push(m);
    }
  }
  return matched;
}

function renderNews() {
  const all = state.data?.stockNews || [];
  const matchers = buildWatchlistMatchers(state.data?.watchlist || []);
  const matchesMap = new Map();
  let watchlistUnreadCount = 0;

  for (const item of all) {
    const key = newsItemKey(item);
    const matches = matchNewsWatchlistTickers(item, matchers);
    if (matches.length > 0) {
      matchesMap.set(key, matches);
      if (!state.readNews.has(key)) {
        watchlistUnreadCount += 1;
      }
    }
  }

  if (els.newsWatchlistPill) {
    els.newsWatchlistPill.textContent =
      watchlistUnreadCount > 0 ? `Watchlist (${watchlistUnreadCount})` : 'Watchlist';
  }

  const readCount = all.filter((item) => state.readNews.has(newsItemKey(item))).length;
  if (els.newsReadPill) {
    els.newsReadPill.textContent = readCount > 0 ? `Read (${readCount})` : 'Read';
  }

  const query = (state.newsQuery || '').trim().toLowerCase();

  const filtered = all.filter((item) => {
    const key = newsItemKey(item);
    const isRead = state.readNews.has(key);
    if (state.newsSource === 'read') {
      if (!isRead) return false;
    } else {
      if (isRead) return false;
      if (state.newsSource === 'watchlist' && !matchesMap.has(key)) return false;
      if (state.newsSource !== 'all' && state.newsSource !== 'watchlist' && item.source !== state.newsSource) {
        return false;
      }
    }
    if (query) {
      const matchedSyms = (matchesMap.get(key) || []).map((m) => m.symbol).join(' ');
      const haystack = `${item.title || ''} ${item.summary || ''} ${item.source || ''} ${matchedSyms}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
  const displayed = state.newsSource === 'all' && !query ? filtered.slice(0, 15) : filtered;

  els.newsCount.textContent = String(displayed.length);
  if (!displayed.length) {
    const msg = query
      ? `No headlines matching "${state.newsQuery.trim()}".`
      : state.newsSource === 'read'
      ? 'No articles marked as read yet.'
      : state.newsSource === 'watchlist'
      ? 'No unread headlines match your watchlist tickers right now.'
      : readCount > 0 && state.newsSource === 'all'
      ? 'All headlines marked as read. Switch to Read to revisit them.'
      : state.newsSource === 'all'
      ? 'No stock headlines available yet. Click Refresh Now.'
      : `No unread headlines from ${state.newsSource}. Check Read or switch to All.`;
    els.newsList.innerHTML = `<div class="empty-state">${escapeHtml(msg)}</div>`;
    return;
  }

  els.newsList.innerHTML = displayed
    .map((item) => {
      const key = newsItemKey(item);
      const isRead = state.readNews.has(key);
      const matchedTickers = matchesMap.get(key) || [];
      const tickerChipsHtml = matchedTickers.length
        ? `<div class="news-ticker-tags">${matchedTickers
            .slice(0, 4)
            .map(
              (m) =>
                `<button type="button" class="news-ticker-chip" data-chart-symbol="${escapeHtml(m.symbol)}" data-chart-name="${escapeHtml(m.name)}" data-chart-category="Watchlist" data-chart-unit="usd" title="Open ${escapeHtml(m.symbol)} chart">${escapeHtml(m.symbol)}</button>`
            )
            .join('')}</div>`
        : '';

      return `
        <article class="news-item">
          <div class="news-meta-row">
            <div class="news-meta-right">
              <span class="news-source">${escapeHtml(item.source || 'Markets')}</span>
              ${tickerChipsHtml}
            </div>
            <div class="news-meta-right">
              <span class="news-time mono">${escapeHtml(item.publishedLabel || fmtRelativeTime(item.publishedAt))}</span>
              <button
                type="button"
                class="news-read-btn ${isRead ? 'is-read' : ''}"
                data-toggle-read="${escapeHtml(key)}"
                aria-pressed="${isRead ? 'true' : 'false'}"
                title="${isRead ? 'Mark as unread' : 'Mark as read'}"
              >${isRead ? '✓ Read' : 'Mark read'}</button>
            </div>
          </div>
          <a class="news-link" href="${escapeHtml(item.url || '#')}" target="_blank" rel="noopener noreferrer" data-news-link="${escapeHtml(key)}">
            <h3 class="news-title">${escapeHtml(item.title)}</h3>
            ${item.summary ? `<p class="news-summary">${escapeHtml(item.summary)}</p>` : ''}
          </a>
        </article>
      `;
    })
    .join('');
}

function fmtBps(val) {
  if (val == null || Number.isNaN(val)) return '--';
  const bps = Math.round(val * 100);
  const sign = bps > 0 ? '+' : '';
  return `${sign}${bps} bps`;
}

function renderMacroPulse(pulse) {
  if (!pulse) return;

  // 10-Year Treasury Yield (^TNX)
  const tnx = pulse.tnx;
  if (tnx) {
    document.getElementById('tnxPrice').textContent = `${fmtNum(tnx.price, 2)}%`;
    const dayPill = document.getElementById('tnxDayPill');
    dayPill.textContent = `1D ${fmtBps(tnx.change1D)}`;
    // Rising yields are typically a headwind for growth/Nasdaq valuations
    dayPill.className = `delta-pill ${pillClass(tnx.change1D, true)}`;

    const wEl = document.getElementById('tnxWeek');
    wEl.textContent = fmtBps(tnx.change1W);
    wEl.className = dirClass(tnx.change1W, true);

    const mEl = document.getElementById('tnxMonth');
    mEl.textContent = fmtBps(tnx.change1M);
    mEl.className = dirClass(tnx.change1M, true);

    const ytdEl = document.getElementById('tnxYtd');
    if (ytdEl) {
      ytdEl.textContent = fmtBps(tnx.changeYTD);
      ytdEl.className = dirClass(tnx.changeYTD, true);
    }

    const yearEl = document.getElementById('tnxYear');
    if (yearEl) {
      yearEl.textContent = fmtBps(tnx.change1Y);
      yearEl.className = dirClass(tnx.change1Y, true);
    }

    renderSparkline('tnxSparkline', tnx.history, (tnx.change1M ?? 0) <= 0);
  }

  // US Dollar Index (DXY)
  const dxy = pulse.dxy;
  if (dxy) {
    document.getElementById('dxyPrice').textContent = fmtNum(dxy.price, 2);
    const dayPill = document.getElementById('dxyDayPill');
    dayPill.textContent = `1D ${fmtSignedPct(dxy.change1DPct)}`;
    dayPill.className = `delta-pill ${pillClass(dxy.change1DPct, true)}`;

    const wEl = document.getElementById('dxyWeek');
    wEl.textContent = fmtSignedPct(dxy.change1WPct);
    wEl.className = dirClass(dxy.change1WPct, true);

    const mEl = document.getElementById('dxyMonth');
    mEl.textContent = fmtSignedPct(dxy.change1MPct);
    mEl.className = dirClass(dxy.change1MPct, true);

    const ytdEl = document.getElementById('dxyYtd');
    if (ytdEl) {
      ytdEl.textContent = fmtSignedPct(dxy.changeYTDPct);
      ytdEl.className = dirClass(dxy.changeYTDPct, true);
    }

    const yearEl = document.getElementById('dxyYear');
    if (yearEl) {
      yearEl.textContent = fmtSignedPct(dxy.change1YPct);
      yearEl.className = dirClass(dxy.change1YPct, true);
    }

    renderSparkline('dxySparkline', dxy.history, (dxy.change1MPct ?? 0) <= 0);
  }
}

function sectorTileBg(pct, timeframe = '1W') {
  if (pct == null || Number.isNaN(pct)) return 'rgba(148, 163, 184, 0.1)';
  const scaleMap = { '1D': 3.5, '1W': 7, '1M': 12, YTD: 24, '1Y': 32 };
  const scale = scaleMap[timeframe] || 7;
  const intensity = Math.min(1, Math.abs(pct) / scale);
  if (pct > 0.05) {
    const alpha = (0.14 + intensity * 0.42).toFixed(2);
    return `rgba(34, 197, 94, ${alpha})`;
  }
  if (pct < -0.05) {
    const alpha = (0.14 + intensity * 0.44).toFixed(2);
    return `rgba(239, 68, 68, ${alpha})`;
  }
  return 'rgba(148, 163, 184, 0.14)';
}

function applyCrossHighlight() {
  const activeSector = state.hoveredSector || state.pinnedSector;
  document.querySelectorAll('.sector-tile').forEach((tile) => {
    const name = tile.dataset.sectorName;
    tile.classList.toggle('sector-pinned', Boolean(state.pinnedSector && name === state.pinnedSector));
    if (!activeSector) {
      tile.classList.remove('cross-highlight', 'cross-dim');
    } else {
      tile.classList.toggle('cross-highlight', name === activeSector);
      tile.classList.toggle('cross-dim', name !== activeSector);
    }
  });

  document.querySelectorAll('.industry-tile').forEach((tile) => {
    const name = tile.dataset.sectorName;
    if (!activeSector) {
      tile.classList.remove('cross-highlight', 'cross-dim');
    } else {
      tile.classList.toggle('cross-highlight', name === activeSector);
      tile.classList.toggle('cross-dim', name !== activeSector);
    }
  });
}

function togglePinnedSector(sectorName) {
  state.pinnedSector = state.pinnedSector === sectorName ? null : sectorName;
  renderSectorHeatmap();
  renderIndustryLeaders();
}

function renderIndustryLeaders() {
  const industries = state.data?.industries || [];
  if (!els.industryLeadersGrid) return;
  if (!industries.length) {
    els.industryLeadersGrid.innerHTML = `<div class="empty-state">No industry ETF data available. Click Refresh Now.</div>`;
    return;
  }

  const tfKeyMap = {
    '1D': 'change1DPct',
    '1W': 'change1WPct',
    '1M': 'change1MPct',
    YTD: 'changeYTDPct',
    '1Y': 'change1YPct',
  };
  const key = tfKeyMap[state.industryTimeframe] || 'change1MPct';
  const secondaryLabel = state.industryTimeframe === 'YTD' ? '1M' : 'YTD';
  const secondaryKey = state.industryTimeframe === 'YTD' ? 'change1MPct' : 'changeYTDPct';
  const isBottom = state.industryMode === 'bottom';

  let pool = [...industries];
  if (state.pinnedSector) {
    pool = pool.filter((ind) => ind.sector === state.pinnedSector);
  }

  if (els.industriesTitle) {
    if (state.pinnedSector) {
      els.industriesTitle.textContent = `Sub-Sector ETFs · ${state.pinnedSector}`;
    } else {
      els.industriesTitle.textContent = isBottom
        ? 'Industry Laggards · Bottom 8'
        : 'Industry Leaders · Top 8';
    }
  }
  if (els.industriesSubtitle) {
    els.industriesSubtitle.textContent = state.pinnedSector
      ? `Showing ${pool.length} tracked sub-sector ETF${pool.length === 1 ? '' : 's'} in ${state.pinnedSector} · Click chip to clear filter`
      : isBottom
      ? 'Weakest-performing U.S. sub-sector ETFs ranked across 20 major industries · Hover or pin a sector to cross-highlight'
      : 'Best-performing U.S. sub-sector ETFs ranked across 20 major industries · Hover or pin a sector to cross-highlight';
  }
  if (els.industrySectorFilterChip) {
    if (state.pinnedSector) {
      els.industrySectorFilterChip.textContent = `${state.pinnedSector} ×`;
      els.industrySectorFilterChip.hidden = false;
    } else {
      els.industrySectorFilterChip.hidden = true;
    }
  }

  if (!pool.length) {
    els.industryLeadersGrid.innerHTML = `<div class="empty-state">No tracked sub-sector ETFs belong to ${escapeHtml(state.pinnedSector || 'this sector')}.</div>`;
    applyCrossHighlight();
    return;
  }

  const sorted = pool.sort((a, b) => {
    const av = a[key] ?? (isBottom ? 999 : -999);
    const bv = b[key] ?? (isBottom ? 999 : -999);
    return isBottom ? av - bv : bv - av;
  });
  const displayed = state.pinnedSector ? sorted : sorted.slice(0, 8);

  els.industryLeadersGrid.innerHTML = displayed
    .map((ind, idx) => {
      const val = ind[key];
      const secVal = ind[secondaryKey];
      const tint =
        val != null && val > 0.05
          ? `rgba(34, 197, 94, ${(0.07 + Math.min(1, Math.abs(val) / 25) * 0.14).toFixed(2)})`
          : val != null && val < -0.05
          ? `rgba(239, 68, 68, ${(0.07 + Math.min(1, Math.abs(val) / 25) * 0.14).toFixed(2)})`
          : 'var(--surface-subtle)';

      return `
        <div
          class="industry-tile"
          style="background: ${tint};"
          data-sector-name="${escapeHtml(ind.sector || '')}"
          data-chart-symbol="${escapeHtml(ind.symbol)}"
          data-chart-name="${escapeHtml(ind.name)}"
          data-chart-category="${escapeHtml(ind.sector || 'Industry ETF')}"
          data-chart-unit="usd"
          tabindex="0"
          role="button"
          aria-label="Open ${escapeHtml(ind.name)} (${escapeHtml(ind.symbol)}) interactive chart"
          title="${escapeHtml(ind.name)} (${escapeHtml(ind.symbol)}) · Sector: ${escapeHtml(ind.sector)} | $${fmtNum(ind.price, 2)} | 1D ${fmtSignedPct(ind.change1DPct)} | 1W ${fmtSignedPct(ind.change1WPct)} | 1M ${fmtSignedPct(ind.change1MPct)} | YTD ${fmtSignedPct(ind.changeYTDPct)} | 1Y ${fmtSignedPct(ind.change1YPct)}"
        >
          <div class="industry-tile-top">
            <span class="industry-rank-ticker">
              <span class="industry-rank">#${idx + 1}</span>
              <span class="industry-ticker">${escapeHtml(ind.symbol)}</span>
            </span>
            <button type="button" class="industry-sector-tag" data-pin-sector="${escapeHtml(ind.sector || '')}" title="Filter by ${escapeHtml(ind.sector)}">${escapeHtml(ind.sector)}</button>
          </div>
          <div class="industry-name">${escapeHtml(ind.name)}</div>
          <div class="industry-tile-bottom">
            <span class="industry-val ${dirClass(val)}">${fmtSignedPct(val)}</span>
            <span class="industry-sub-meta">${secondaryLabel} ${fmtSignedPct(secVal)}</span>
          </div>
        </div>
      `;
    })
    .join('');

  applyCrossHighlight();
}

function renderSectorHeatmap() {
  const sectors = state.data?.sectors || [];
  if (!sectors.length) {
    els.sectorHeatmap.innerHTML = `<div class="empty-state">No sector ETF data available. Click Refresh Now.</div>`;
    return;
  }

  const tfKeyMap = {
    '1D': 'change1DPct',
    '1W': 'change1WPct',
    '1M': 'change1MPct',
    YTD: 'changeYTDPct',
    '1Y': 'change1YPct',
  };
  const key = tfKeyMap[state.sectorTimeframe] || 'change1WPct';

  const sorted = [...sectors].sort((a, b) => (b[key] ?? -999) - (a[key] ?? -999));

  els.sectorHeatmap.innerHTML = sorted
    .map((s) => {
      const val = s[key];
      const bg = sectorTileBg(val, state.sectorTimeframe);
      const isPinned = state.pinnedSector === s.name;
      return `
        <div
          class="sector-tile${isPinned ? ' sector-pinned' : ''}"
          style="background: ${bg};"
          data-sector-name="${escapeHtml(s.name)}"
          data-chart-symbol="${escapeHtml(s.symbol)}"
          data-chart-name="${escapeHtml(s.name)}"
          data-chart-category="S&amp;P 500 Sector"
          data-chart-unit="usd"
          tabindex="0"
          role="button"
          aria-label="Open ${escapeHtml(s.name)} (${escapeHtml(s.symbol)}) interactive chart"
          title="${escapeHtml(s.name)} (${escapeHtml(s.symbol)}): $${fmtNum(s.price, 2)} | 1D ${fmtSignedPct(s.change1DPct)} | 1W ${fmtSignedPct(s.change1WPct)} | 1M ${fmtSignedPct(s.change1MPct)} | YTD ${fmtSignedPct(s.changeYTDPct)} | 1Y ${fmtSignedPct(s.change1YPct)}"
        >
          <div class="sector-tile-top">
            <span class="sector-ticker">${escapeHtml(s.symbol)}</span>
            <div class="sector-tile-actions">
              <span class="sector-group">${escapeHtml(s.group || '')}</span>
              <button
                type="button"
                class="sector-pin-btn${isPinned ? ' active' : ''}"
                data-pin-sector="${escapeHtml(s.name)}"
                title="${isPinned ? 'Clear sector filter' : `Filter Industry Leaders by ${s.name}`}"
                aria-label="${isPinned ? 'Clear sector filter' : `Filter industries by ${s.name}`}"
              >
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon>
                </svg>
              </button>
            </div>
          </div>
          <div class="sector-name">${escapeHtml(s.name)}</div>
          <div class="sector-val">${fmtSignedPct(val)}</div>
        </div>
      `;
    })
    .join('');

  applyCrossHighlight();
}

function renderCrossAssetCard(prefix, asset, decimals = 2) {
  if (!asset) return;
  document.getElementById(`${prefix}Price`).textContent = `$${fmtNum(asset.price, decimals)}`;

  const dayPill = document.getElementById(`${prefix}DayPill`);
  dayPill.textContent = `1D ${fmtSignedPct(asset.change1DPct)}`;
  dayPill.className = `delta-pill ${pillClass(asset.change1DPct)}`;

  const setPeriod = (id, val) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = fmtSignedPct(val);
    el.className = dirClass(val);
  };

  setPeriod(`${prefix}Week`, asset.change1WPct);
  setPeriod(`${prefix}Month`, asset.change1MPct);
  setPeriod(`${prefix}Ytd`, asset.changeYTDPct);
  setPeriod(`${prefix}Year`, asset.change1YPct);

  renderSparkline(`${prefix}Sparkline`, asset.history, (asset.change1MPct ?? 0) >= 0);
}

function renderCrossAssets(assets) {
  if (!assets) return;
  renderCrossAssetCard('gold', assets.gold, 2);
  renderCrossAssetCard('oil', assets.oil, 2);
  renderCrossAssetCard('btc', assets.btc, 0);
}

function renderNordicCard(prefix, asset, { prefixStr = '', suffixStr = '', decimals = 2 } = {}) {
  if (!asset) return;
  const priceEl = document.getElementById(`${prefix}Price`);
  if (priceEl) priceEl.textContent = `${prefixStr}${fmtNum(asset.price, decimals)}${suffixStr}`;

  const dayPill = document.getElementById(`${prefix}DayPill`);
  if (dayPill) {
    dayPill.textContent = `1D ${fmtSignedPct(asset.change1DPct)}`;
    dayPill.className = `delta-pill ${pillClass(asset.change1DPct)}`;
  }

  const setPeriod = (id, val) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = fmtSignedPct(val);
    el.className = dirClass(val);
  };

  setPeriod(`${prefix}Week`, asset.change1WPct);
  setPeriod(`${prefix}Month`, asset.change1MPct);
  setPeriod(`${prefix}Ytd`, asset.changeYTDPct);
  setPeriod(`${prefix}Year`, asset.change1YPct);

  renderSparkline(`${prefix}Sparkline`, asset.history, (asset.change1MPct ?? 0) >= 0);
}

function renderNordicPulse(pulse) {
  if (!pulse) return;
  renderNordicCard('usdsek', pulse.usdsek, { suffixStr: ' kr', decimals: 2 });
  renderIndexCard('omx30', pulse.omx30);
  renderIndexCard('iwm', pulse.iwm, { prefixStr: '$' });
}

function renderYieldCurve(yc) {
  if (!yc) return;
  const badge = document.getElementById('ycRegimeBadge');
  const regime = yc.regime || { label: 'Normal', tone: 'calm' };
  if (badge) {
    badge.textContent = regime.label;
    const toneClass =
      regime.tone === 'calm'
        ? 'pill-pos'
        : regime.tone === 'elevated'
        ? 'pill-amber'
        : 'pill-neg';
    badge.className = `regime-badge ${toneClass}`;
  }

  const spreadEl = document.getElementById('ycSpread');
  if (spreadEl) {
    const sign = yc.spread > 0 ? '+' : '';
    spreadEl.textContent = yc.spread != null ? `${sign}${yc.spread.toFixed(2)}%` : '--';
    spreadEl.className = `driver-price mono ${yc.spread == null ? 'neu' : yc.spread < 0 ? 'neg' : 'pos'}`;
  }

  const subEl = document.getElementById('ycSub');
  if (subEl) {
    subEl.textContent = `10Y ${yc.tnxPrice != null ? `${fmtNum(yc.tnxPrice, 2)}%` : '--'} · 3M ${yc.irxPrice != null ? `${fmtNum(yc.irxPrice, 2)}%` : '--'}`;
  }

  const setBps = (id, val) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = fmtBps(val);
    el.className = `period-val ${dirClass(val)}`;
  };
  setBps('ycWeek', yc.change1W);
  setBps('ycMonth', yc.change1M);
  setBps('ycYtd', yc.changeYTD);
  setBps('ycYear', yc.change1Y);

  renderSparkline('ycSparkline', yc.history, (yc.spread ?? 0) >= 0);
}

function renderCreditRisk(credit) {
  if (!credit) return;
  const { spread, regime, hyg, ief, ratioHistory } = credit;

  const badge = document.getElementById('creditRegimeBadge');
  if (badge) {
    badge.textContent = regime?.label || 'Balanced';
    const toneClass =
      regime?.tone === 'calm'
        ? 'pill-pos'
        : regime?.tone === 'stress'
        ? 'pill-neg'
        : 'pill-neu';
    badge.className = `regime-badge ${toneClass}`;
  }

  const mainEl = document.getElementById('creditSpread1M');
  if (mainEl) {
    mainEl.textContent = fmtSignedPct(spread?.m1);
    mainEl.className = `driver-price mono ${dirClass(spread?.m1)}`;
  }

  const subEl = document.getElementById('creditSub');
  if (subEl && hyg && ief) {
    subEl.textContent = `1M spread (HYG ${fmtSignedPct(hyg.change1MPct)} vs IEF ${fmtSignedPct(ief.change1MPct)})`;
  }

  const setSpread = (id, val) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = fmtSignedPct(val);
    el.className = `period-val ${dirClass(val)}`;
  };
  setSpread('creditWeek', spread?.w1);
  setSpread('creditMonth', spread?.m1);
  setSpread('creditYtd', spread?.ytd);
  setSpread('creditYear', spread?.y1);

  renderSparkline('creditSparkline', ratioHistory, (spread?.m1 ?? 0) >= 0);
}

function renderMarketBreadth(breadth) {
  if (!breadth) return;
  const { spread, regime, rsp, spy, ratioHistory } = breadth;

  const badge = document.getElementById('breadthRegimeBadge');
  badge.textContent = regime?.label || 'Balanced';
  const toneClass =
    regime?.tone === 'calm'
      ? 'pill-pos'
      : regime?.tone === 'elevated'
      ? 'pill-amber'
      : 'pill-neu';
  badge.className = `regime-badge ${toneClass}`;

  const mainEl = document.getElementById('breadthSpread1M');
  mainEl.textContent = fmtSignedPct(spread?.m1);
  mainEl.className = `driver-price mono ${dirClass(spread?.m1)}`;

  const setSpread = (id, val) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = fmtSignedPct(val);
    el.className = `period-val mono ${dirClass(val)}`;
  };

  setSpread('breadthWeek', spread?.w1);
  setSpread('breadthMonth', spread?.m1);
  setSpread('breadthYtd', spread?.ytd);
  setSpread('breadthYear', spread?.y1);

  renderSparkline('breadthSparkline', ratioHistory, (spread?.m1 ?? 0) >= 0);

  const subEl = document.getElementById('breadthSub');
  if (subEl && rsp && spy) {
    subEl.textContent = `1M spread (RSP ${fmtSignedPct(rsp.change1MPct)} vs SPY ${fmtSignedPct(spy.change1MPct)})`;
  }
}

function sliceCyclicalDefensiveHistory(history, tf) {
  if (!Array.isArray(history) || history.length < 2) return [];
  if (tf === '1M') return history.slice(-22);
  if (tf === '3M') return history.slice(-65);
  if (tf === '6M') return history.slice(-130);
  if (tf === 'YTD') {
    const latestYear = (history[history.length - 1]?.date || '').slice(0, 4);
    const idx = history.findIndex((p) => (p.date || '').startsWith(latestYear));
    if (idx >= 0) return history.slice(Math.max(0, idx - 1));
  }
  return history;
}

function fmtShortChartDate(iso) {
  if (!iso) return '';
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function renderCyclicalDefensive(cd = state.data?.cyclicalDefensive) {
  const chartEl = document.getElementById('cycDefChart');
  const legendEl = document.getElementById('cycDefLegend');
  const readoutEl = document.getElementById('cycDefReadout');
  if (!chartEl) return;

  if (!cd || !Array.isArray(cd.history) || cd.history.length < 2) {
    chartEl.innerHTML = `<div class="empty-state">Click <strong>Refresh Now</strong> to load Cyclical (XLY) vs. Consumer Defensive (XLP) history.</div>`;
    if (legendEl) legendEl.innerHTML = '';
    if (readoutEl) readoutEl.textContent = '';
    return;
  }

  const { spread, regime, ratio, ma50, vsMa50Pct, xly, xlp } = cd;

  const badge = document.getElementById('cycDefRegimeBadge');
  if (badge) {
    badge.textContent = regime?.label || 'Neutral';
    const toneClass =
      regime?.tone === 'calm'
        ? 'pill-pos'
        : regime?.tone === 'stress'
        ? 'pill-neg'
        : 'pill-neu';
    badge.className = `regime-badge ${toneClass}`;
  }

  const ratioEl = document.getElementById('cycDefRatio');
  if (ratioEl) {
    ratioEl.textContent = ratio != null ? ratio.toFixed(2) : '--';
    ratioEl.className = `driver-price mono ${dirClass(vsMa50Pct ?? spread?.m1)}`;
  }

  const vsMaEl = document.getElementById('cycDefVsMa');
  if (vsMaEl) {
    if (vsMa50Pct != null) {
      vsMaEl.textContent = `${fmtSignedPct(vsMa50Pct)} vs 50D MA`;
      vsMaEl.className = `cyc-def-ma-pill mono ${dirClass(vsMa50Pct)}`;
    } else {
      vsMaEl.textContent = '50D MA --';
      vsMaEl.className = 'cyc-def-ma-pill mono';
    }
  }

  const noteEl = document.getElementById('cycDefNote');
  if (noteEl) {
    const detail =
      xly && xlp
        ? `1M: XLY ${fmtSignedPct(xly.change1MPct)} vs XLP ${fmtSignedPct(xlp.change1MPct)}`
        : '';
    noteEl.textContent = [regime?.note, detail].filter(Boolean).join(' · ');
  }

  const setSpread = (id, val) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = fmtSignedPct(val);
    el.className = `period-val mono ${dirClass(val)}`;
  };
  setSpread('cycDefWeek', spread?.w1);
  setSpread('cycDefMonth', spread?.m1);
  setSpread('cycDefYtd', spread?.ytd);
  setSpread('cycDefYear', spread?.y1);

  const pts = sliceCyclicalDefensiveHistory(cd.history, state.cycDefTimeframe);
  if (pts.length < 2) {
    chartEl.innerHTML = `<div class="empty-state">Not enough data points for this timeframe.</div>`;
    return;
  }

  const mode = state.cycDefMode || 'ratio';
  const W = 860;
  const H = 224;
  const pad = { top: 14, right: 58, bottom: 26, left: 10 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const xFor = (i) => pad.left + (i / (pts.length - 1)) * plotW;

  let yMin;
  let yMax;
  let seriesSvg = '';
  const defaultReadout = 'Hover graph to inspect daily values';
  let hoverPoints = [];

  if (mode === 'ratio') {
    const vals = [];
    for (const p of pts) {
      vals.push(p.ratio);
      if (p.ma50 != null) vals.push(p.ma50);
    }
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const padSpan = (rawMax - rawMin || 0.05) * 0.12;
    yMin = rawMin - padSpan;
    yMax = rawMax + padSpan;
    const ySpan = yMax - yMin || 1;
    const yFor = (v) => pad.top + (1 - (v - yMin) / ySpan) * plotH;

    const startRatio = pts[0].ratio;
    const endRatio = pts[pts.length - 1].ratio;
    const periodRatioChg = startRatio ? ((endRatio - startRatio) / startRatio) * 100 : 0;
    const stroke = periodRatioChg >= 0 ? '#22c55e' : '#ef4444';

    const ratioCoords = pts.map((p, i) => ({ x: xFor(i), y: yFor(p.ratio), p }));
    const linePath = ratioCoords
      .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
      .join(' ');
    const areaPath = `${linePath} L${ratioCoords[ratioCoords.length - 1].x.toFixed(1)},${(pad.top + plotH).toFixed(1)} L${ratioCoords[0].x.toFixed(1)},${(pad.top + plotH).toFixed(1)} Z`;

    const maSegments = [];
    let currentSeg = [];
    pts.forEach((p, i) => {
      if (p.ma50 != null) {
        currentSeg.push({ x: xFor(i), y: yFor(p.ma50) });
      } else if (currentSeg.length) {
        maSegments.push(currentSeg);
        currentSeg = [];
      }
    });
    if (currentSeg.length) maSegments.push(currentSeg);
    const maPath = maSegments
      .map((seg) => seg.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' '))
      .join(' ');

    const last = ratioCoords[ratioCoords.length - 1];
    seriesSvg = `
      <defs>
        <linearGradient id="cycDefRatioGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${stroke}" stop-opacity="0.24" />
          <stop offset="100%" stop-color="${stroke}" stop-opacity="0.0" />
        </linearGradient>
      </defs>
      <path d="${areaPath}" fill="url(#cycDefRatioGrad)" />
      ${maPath ? `<path d="${maPath}" fill="none" stroke="#f59e0b" stroke-width="1.5" stroke-dasharray="5 4" opacity="0.88" />` : ''}
      <path d="${linePath}" fill="none" stroke="${stroke}" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round" />
      <circle cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="3.4" fill="${stroke}" />
      <line id="cycDefCrosshair" class="cyc-def-crosshair" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + plotH}" visibility="hidden" />
      <circle id="cycDefDot1" r="4" fill="${stroke}" stroke="#080b10" stroke-width="1.5" visibility="hidden" />
    `;

    if (legendEl) {
      legendEl.innerHTML = `
        <span class="cyc-def-legend-item">
          <span class="cyc-def-swatch" style="background:${stroke}"></span>
          XLY / XLP Ratio <strong class="${dirClass(periodRatioChg)}">${fmtSignedPct(periodRatioChg)} (${state.cycDefTimeframe})</strong>
        </span>
        <span class="cyc-def-legend-item">
          <span class="cyc-def-swatch dashed"></span>
          50D SMA ${ma50 != null ? `(${ma50.toFixed(2)})` : ''}
        </span>
      `;
    }

    hoverPoints = ratioCoords.map((c) => ({
      x: c.x,
      y1: c.y,
      date: c.p.date,
      ratio: c.p.ratio,
      ma50: c.p.ma50,
      xly: c.p.xly,
      xlp: c.p.xlp,
    }));
  } else {
    const baseXly = pts[0].xly || 1;
    const baseXlp = pts[0].xlp || 1;
    const normPts = pts.map((p) => ({
      date: p.date,
      xlyPct: ((p.xly / baseXly) - 1) * 100,
      xlpPct: ((p.xlp / baseXlp) - 1) * 100,
      xly: p.xly,
      xlp: p.xlp,
    }));
    const vals = [0];
    for (const p of normPts) {
      vals.push(p.xlyPct, p.xlpPct);
    }
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const padSpan = (rawMax - rawMin || 2) * 0.12;
    yMin = rawMin - padSpan;
    yMax = rawMax + padSpan;
    const ySpan = yMax - yMin || 1;
    const yFor = (v) => pad.top + (1 - (v - yMin) / ySpan) * plotH;

    const xlyColor = '#38bdf8';
    const xlpColor = '#f59e0b';
    const xlyCoords = normPts.map((p, i) => ({ x: xFor(i), y: yFor(p.xlyPct), p }));
    const xlpCoords = normPts.map((p, i) => ({ x: xFor(i), y: yFor(p.xlpPct), p }));

    const xlyPath = xlyCoords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const xlpPath = xlpCoords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const zeroY = yFor(0);
    const lastXly = xlyCoords[xlyCoords.length - 1];
    const lastXlp = xlpCoords[xlpCoords.length - 1];
    const periodSpread = lastXly.p.xlyPct - lastXlp.p.xlpPct;

    seriesSvg = `
      <line class="cyc-def-zero-line" x1="${pad.left}" y1="${zeroY.toFixed(1)}" x2="${W - pad.right}" y2="${zeroY.toFixed(1)}" />
      <path d="${xlpPath}" fill="none" stroke="${xlpColor}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
      <path d="${xlyPath}" fill="none" stroke="${xlyColor}" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round" />
      <circle cx="${lastXlp.x.toFixed(1)}" cy="${lastXlp.y.toFixed(1)}" r="3.2" fill="${xlpColor}" />
      <circle cx="${lastXly.x.toFixed(1)}" cy="${lastXly.y.toFixed(1)}" r="3.4" fill="${xlyColor}" />
      <line id="cycDefCrosshair" class="cyc-def-crosshair" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + plotH}" visibility="hidden" />
      <circle id="cycDefDot1" r="4" fill="${xlyColor}" stroke="#080b10" stroke-width="1.5" visibility="hidden" />
      <circle id="cycDefDot2" r="4" fill="${xlpColor}" stroke="#080b10" stroke-width="1.5" visibility="hidden" />
    `;

    if (legendEl) {
      legendEl.innerHTML = `
        <span class="cyc-def-legend-item">
          <span class="cyc-def-swatch" style="background:${xlyColor}"></span>
          XLY Cyclical <strong class="${dirClass(lastXly.p.xlyPct)}">${fmtSignedPct(lastXly.p.xlyPct)}</strong>
        </span>
        <span class="cyc-def-legend-item">
          <span class="cyc-def-swatch" style="background:${xlpColor}"></span>
          XLP Defensive <strong class="${dirClass(lastXlp.p.xlpPct)}">${fmtSignedPct(lastXlp.p.xlpPct)}</strong>
        </span>
        <span class="cyc-def-legend-item">
          Spread <strong class="${dirClass(periodSpread)}">${fmtSignedPct(periodSpread)}</strong>
        </span>
      `;
    }

    hoverPoints = normPts.map((p, i) => ({
      x: xFor(i),
      y1: yFor(p.xlyPct),
      y2: yFor(p.xlpPct),
      date: p.date,
      xlyPct: p.xlyPct,
      xlpPct: p.xlpPct,
    }));
  }

  // Horizontal gridlines & Y-axis labels
  const gridSteps = 4;
  let gridSvg = '';
  for (let i = 0; i <= gridSteps; i++) {
    const t = i / gridSteps;
    const y = pad.top + t * plotH;
    const val = yMax - t * (yMax - yMin);
    const label = mode === 'ratio' ? val.toFixed(2) : `${val >= 0 ? '+' : ''}${val.toFixed(1)}%`;
    gridSvg += `
      <line class="cyc-def-grid-line" x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" />
      <text class="cyc-def-axis-label" x="${W - pad.right + 8}" y="${(y + 3.5).toFixed(1)}">${label}</text>
    `;
  }

  // X-axis date ticks (5 evenly spaced)
  const tickCount = Math.min(5, pts.length);
  let xAxisSvg = '';
  for (let i = 0; i < tickCount; i++) {
    const idx = Math.round((i / (tickCount - 1)) * (pts.length - 1));
    const x = xFor(idx);
    const anchor = i === 0 ? 'start' : i === tickCount - 1 ? 'end' : 'middle';
    xAxisSvg += `<text class="cyc-def-axis-label" x="${x.toFixed(1)}" y="${H - 6}" text-anchor="${anchor}">${fmtShortChartDate(pts[idx].date)}</text>`;
  }

  chartEl.innerHTML = `
    <svg class="cyc-def-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Cyclical versus Consumer Defensive market gauge chart">
      ${gridSvg}
      ${xAxisSvg}
      ${seriesSvg}
      <rect id="cycDefHitbox" x="${pad.left}" y="${pad.top}" width="${plotW}" height="${plotH}" fill="transparent" />
    </svg>
  `;

  if (readoutEl) readoutEl.textContent = defaultReadout;

  const svg = chartEl.querySelector('.cyc-def-svg');
  const hitbox = chartEl.querySelector('#cycDefHitbox');
  const crosshair = chartEl.querySelector('#cycDefCrosshair');
  const dot1 = chartEl.querySelector('#cycDefDot1');
  const dot2 = chartEl.querySelector('#cycDefDot2');

  if (svg && hitbox && crosshair && dot1 && hoverPoints.length) {
    hitbox.addEventListener('mousemove', (e) => {
      const rect = svg.getBoundingClientRect();
      if (!rect.width) return;
      const svgX = ((e.clientX - rect.left) / rect.width) * W;
      const frac = Math.max(0, Math.min(1, (svgX - pad.left) / plotW));
      const idx = Math.round(frac * (hoverPoints.length - 1));
      const pt = hoverPoints[idx];
      if (!pt) return;

      crosshair.setAttribute('x1', pt.x.toFixed(1));
      crosshair.setAttribute('x2', pt.x.toFixed(1));
      crosshair.setAttribute('visibility', 'visible');

      dot1.setAttribute('cx', pt.x.toFixed(1));
      dot1.setAttribute('cy', pt.y1.toFixed(1));
      dot1.setAttribute('visibility', 'visible');

      if (dot2 && pt.y2 != null) {
        dot2.setAttribute('cx', pt.x.toFixed(1));
        dot2.setAttribute('cy', pt.y2.toFixed(1));
        dot2.setAttribute('visibility', 'visible');
      }

      if (readoutEl) {
        if (mode === 'ratio') {
          const maText = pt.ma50 != null ? ` · 50D MA <strong>${pt.ma50.toFixed(2)}</strong>` : '';
          readoutEl.innerHTML = `${fmtShortChartDate(pt.date)} · Ratio <strong>${pt.ratio.toFixed(2)}</strong>${maText} · XLY $${pt.xly.toFixed(2)} / XLP $${pt.xlp.toFixed(2)}`;
        } else {
          const sp = pt.xlyPct - pt.xlpPct;
          readoutEl.innerHTML = `${fmtShortChartDate(pt.date)} · XLY <strong class="${dirClass(pt.xlyPct)}">${fmtSignedPct(pt.xlyPct)}</strong> · XLP <strong class="${dirClass(pt.xlpPct)}">${fmtSignedPct(pt.xlpPct)}</strong> · Δ <strong class="${dirClass(sp)}">${fmtSignedPct(sp)}</strong>`;
        }
      }
    });

    hitbox.addEventListener('mouseleave', () => {
      crosshair.setAttribute('visibility', 'hidden');
      dot1.setAttribute('visibility', 'hidden');
      if (dot2) dot2.setAttribute('visibility', 'hidden');
      if (readoutEl) readoutEl.textContent = defaultReadout;
    });
  }
}

function renderSmartDumbMoney(sd = state.data?.smartDumbMoney) {
  const chartEl = document.getElementById('sdChart');
  const legendEl = document.getElementById('sdLegend');
  const readoutEl = document.getElementById('sdReadout');
  if (!chartEl) return;

  if (!sd || !Array.isArray(sd.history) || sd.history.length < 2) {
    chartEl.innerHTML = `<div class="empty-state">Click <strong>Refresh Now</strong> to load Smart Money vs. Dumb Money positioning data.</div>`;
    if (legendEl) legendEl.innerHTML = '';
    if (readoutEl) readoutEl.textContent = '';
    return;
  }

  const badge = document.getElementById('sdRegimeBadge');
  if (badge) {
    badge.textContent = sd.regime?.label || 'Balanced';
    const toneClass =
      sd.regime?.tone === 'bullish'
        ? 'pill-pos'
        : sd.regime?.tone === 'bearish'
        ? 'pill-neg'
        : 'pill-neu';
    badge.className = `regime-badge ${toneClass}`;
  }

  const subtitleEl = document.getElementById('sdSubtitle');
  if (subtitleEl && sd.cotLatestDate) {
    subtitleEl.textContent = `Institutional positioning (CFTC E-mini S&P 500 as of ${sd.cotLatestDate}, VIX hedging, credit) vs. retail sentiment (CNN F&G, small specs, momentum)`;
  }

  const smartEl = document.getElementById('sdSmartVal');
  if (smartEl) smartEl.textContent = sd.smartScore != null ? `${sd.smartScore.toFixed(1)}%` : '--';

  const dumbEl = document.getElementById('sdDumbVal');
  if (dumbEl) dumbEl.textContent = sd.dumbScore != null ? `${sd.dumbScore.toFixed(1)}%` : '--';

  const spreadEl = document.getElementById('sdSpreadVal');
  if (spreadEl) {
    const sp = sd.spread;
    spreadEl.textContent = sp != null ? `${sp > 0 ? '+' : ''}${sp.toFixed(1)}` : '--';
    spreadEl.className = `sd-score-val mono ${dirClass(sp)}`;
  }

  const noteEl = document.getElementById('sdNote');
  if (noteEl) noteEl.textContent = sd.regime?.note || '';

  const compEl = document.getElementById('sdComponents');
  if (compEl && sd.components) {
    const c = sd.components;
    const chips = [];
    if (c.cotInstitutionalPct != null) {
      chips.push(`<span class="sd-chip">CFTC Inst: <strong>${c.cotInstitutionalPct > 0 ? '+' : ''}${c.cotInstitutionalPct.toFixed(1)}% OI</strong></span>`);
    }
    if (c.cotSmallSpecPct != null) {
      chips.push(`<span class="sd-chip">Small Spec: <strong>${c.cotSmallSpecPct > 0 ? '+' : ''}${c.cotSmallSpecPct.toFixed(1)}% OI</strong></span>`);
    }
    if (c.fearGreed != null) {
      chips.push(`<span class="sd-chip">CNN F&amp;G: <strong>${c.fearGreed.toFixed(0)}</strong></span>`);
    }
    if (c.vixPercentile != null) {
      chips.push(`<span class="sd-chip">VIX Pct: <strong>${c.vixPercentile.toFixed(0)}%</strong></span>`);
    }
    if (c.creditPercentile != null) {
      chips.push(`<span class="sd-chip">HYG/IEF Pct: <strong>${c.creditPercentile.toFixed(0)}%</strong></span>`);
    }
    compEl.innerHTML = chips.join('');
  }

  const mode = state.smartDumbMode || 'confidence';
  const showSp500 = state.smartDumbShowSp500 !== false;
  const sourceSeries = mode === 'cot' ? sd.cotHistory || [] : sd.history || [];
  const pts = sliceCyclicalDefensiveHistory(sourceSeries, state.smartDumbTimeframe);

  if (pts.length < 2) {
    chartEl.innerHTML = `<div class="empty-state">Not enough data points for this mode and timeframe.</div>`;
    if (legendEl) legendEl.innerHTML = '';
    return;
  }

  // Resolve S&P 500 close for each point (direct in daily modes, nearest on-or-before trading day in COT mode)
  const spDaily = Array.isArray(sd.history) ? sd.history : [];
  const lookupSp500 = (pt) => {
    if (pt.sp500 != null && Number.isFinite(pt.sp500)) return pt.sp500;
    if (!spDaily.length || !pt.date) return null;
    for (let k = spDaily.length - 1; k >= 0; k--) {
      if (spDaily[k].date <= pt.date && spDaily[k].sp500 != null) {
        return spDaily[k].sp500;
      }
    }
    return null;
  };
  const spValues = pts.map((p) => lookupSp500(p));
  const validSpValues = spValues.filter((v) => v != null && Number.isFinite(v));
  const hasSpOverlay = showSp500 && validSpValues.length >= 2;

  const W = 860;
  const H = 224;
  const pad = { top: 14, right: 58, bottom: 26, left: hasSpOverlay ? 54 : 10 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;
  const xFor = (i) => pad.left + (i / (pts.length - 1)) * plotW;

  // Build S&P 500 secondary-axis overlay path & left-axis labels
  let spOverlaySvg = '';
  let spAxisSvg = '';
  let spLegendHtml = '';
  const spYByIdx = new Array(pts.length).fill(null);

  if (hasSpOverlay) {
    const spRawMin = Math.min(...validSpValues);
    const spRawMax = Math.max(...validSpValues);
    const spPad = (spRawMax - spRawMin || 50) * 0.1;
    const spMin = spRawMin - spPad;
    const spMax = spRawMax + spPad;
    const spSpan = spMax - spMin || 1;
    const yForSp = (v) => pad.top + (1 - (v - spMin) / spSpan) * plotH;

    const spSegments = [];
    let curSeg = [];
    let lastSpCoord = null;
    for (let i = 0; i < pts.length; i++) {
      const v = spValues[i];
      if (v != null && Number.isFinite(v)) {
        const y = yForSp(v);
        spYByIdx[i] = y;
        const coord = { x: xFor(i), y, v };
        curSeg.push(coord);
        lastSpCoord = coord;
      } else if (curSeg.length) {
        spSegments.push(curSeg);
        curSeg = [];
      }
    }
    if (curSeg.length) spSegments.push(curSeg);

    const spPath = spSegments
      .map((seg) => seg.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' '))
      .join(' ');

    if (spPath) {
      spOverlaySvg = `
        <path d="${spPath}" fill="none" stroke="#60a5fa" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round" opacity="0.72" />
        ${lastSpCoord ? `<circle cx="${lastSpCoord.x.toFixed(1)}" cy="${lastSpCoord.y.toFixed(1)}" r="2.8" fill="#60a5fa" opacity="0.85" />` : ''}
      `;
    }

    const spTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => spMin + t * (spMax - spMin));
    spAxisSvg = spTicks
      .map((v) => {
        const y = yForSp(v);
        return `<text x="${(pad.left - 7).toFixed(1)}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" class="sd-sp-axis-label">${Math.round(v).toLocaleString('en-US')}</text>`;
      })
      .join('');

    const firstSp = validSpValues[0];
    const lastSp = validSpValues[validSpValues.length - 1];
    const spChgPct = firstSp ? ((lastSp - firstSp) / firstSp) * 100 : 0;
    spLegendHtml = `
      <span class="cyc-def-legend-item">
        <span class="cyc-def-swatch" style="background:#60a5fa"></span>
        S&amp;P 500 <strong class="${dirClass(spChgPct)}">${fmtSignedPct(spChgPct)}</strong>
      </span>
    `;
  }

  let yMin;
  let yMax;
  let seriesSvg = '';
  let yTicks = [];
  let hoverPoints = [];
  const defaultReadout = mode === 'cot' ? 'Hover graph to inspect weekly CFTC COT positioning' : 'Hover graph to inspect daily values';

  if (mode === 'confidence') {
    yMin = 0;
    yMax = 100;
    const yFor = (v) => pad.top + (1 - (v - yMin) / 100) * plotH;
    yTicks = [0, 30, 50, 70, 100];

    const smartCoords = pts.map((p, i) => ({ x: xFor(i), y: yFor(p.smart), p }));
    const dumbCoords = pts.map((p, i) => ({ x: xFor(i), y: yFor(p.dumb), p }));

    const smartPath = smartCoords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const dumbPath = dumbCoords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const lastSmart = smartCoords[smartCoords.length - 1];
    const lastDumb = dumbCoords[dumbCoords.length - 1];

    const y70 = yFor(70);
    const y30 = yFor(30);

    seriesSvg = `
      <rect x="${pad.left}" y="${pad.top}" width="${plotW}" height="${(y70 - pad.top).toFixed(1)}" fill="rgba(34, 197, 94, 0.05)" />
      <rect x="${pad.left}" y="${y30.toFixed(1)}" width="${plotW}" height="${(pad.top + plotH - y30).toFixed(1)}" fill="rgba(239, 68, 68, 0.05)" />
      <text x="${pad.left + 6}" y="${(pad.top + 11).toFixed(1)}" class="sd-zone-label">EXTREME CONFIDENCE (&gt;70%)</text>
      <text x="${pad.left + 6}" y="${(pad.top + plotH - 5).toFixed(1)}" class="sd-zone-label">EXTREME FEAR (&lt;30%)</text>
      ${spOverlaySvg}
      <path d="${dumbPath}" fill="none" stroke="#f87171" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
      <path d="${smartPath}" fill="none" stroke="#34d399" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" />
      <circle cx="${lastDumb.x.toFixed(1)}" cy="${lastDumb.y.toFixed(1)}" r="3.2" fill="#f87171" />
      <circle cx="${lastSmart.x.toFixed(1)}" cy="${lastSmart.y.toFixed(1)}" r="3.4" fill="#34d399" />
      <line id="sdCrosshair" class="cyc-def-crosshair" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + plotH}" visibility="hidden" />
      <circle id="sdDotSp" r="3.4" fill="#60a5fa" stroke="#080b10" stroke-width="1.4" visibility="hidden" />
      <circle id="sdDot1" r="4" fill="#34d399" stroke="#080b10" stroke-width="1.5" visibility="hidden" />
      <circle id="sdDot2" r="4" fill="#f87171" stroke="#080b10" stroke-width="1.5" visibility="hidden" />
    `;

    if (legendEl) {
      legendEl.innerHTML = `
        <span class="cyc-def-legend-item">
          <span class="cyc-def-swatch" style="background:#34d399"></span>
          Smart Money <strong class="pos">${lastSmart.p.smart.toFixed(1)}%</strong>
        </span>
        <span class="cyc-def-legend-item">
          <span class="cyc-def-swatch" style="background:#f87171"></span>
          Dumb Money <strong class="neg">${lastDumb.p.dumb.toFixed(1)}%</strong>
        </span>
        ${spLegendHtml}
      `;
    }

    hoverPoints = smartCoords.map((c, i) => ({
      x: c.x,
      y1: c.y,
      y2: dumbCoords[i].y,
      ySp: spYByIdx[i],
      date: c.p.date,
      smart: c.p.smart,
      dumb: c.p.dumb,
      spread: c.p.spread,
      sp500: spValues[i],
    }));
  } else if (mode === 'spread') {
    const vals = pts.map((p) => p.spread);
    const maxAbs = Math.max(25, ...vals.map((v) => Math.abs(v)));
    const bound = Math.ceil(maxAbs / 10) * 10;
    yMin = -bound;
    yMax = bound;
    const ySpan = yMax - yMin || 1;
    const yFor = (v) => pad.top + (1 - (v - yMin) / ySpan) * plotH;
    yTicks = [-bound, -bound / 2, 0, bound / 2, bound];

    const zeroY = yFor(0);
    const coords = pts.map((p, i) => ({ x: xFor(i), y: yFor(p.spread), p }));
    const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${zeroY.toFixed(1)} L${coords[0].x.toFixed(1)},${zeroY.toFixed(1)} Z`;
    const last = coords[coords.length - 1];
    const stroke = last.p.spread >= 0 ? '#34d399' : '#f87171';

    seriesSvg = `
      <defs>
        <clipPath id="sdAboveZero"><rect x="${pad.left}" y="${pad.top}" width="${plotW}" height="${Math.max(0, zeroY - pad.top).toFixed(1)}" /></clipPath>
        <clipPath id="sdBelowZero"><rect x="${pad.left}" y="${zeroY.toFixed(1)}" width="${plotW}" height="${Math.max(0, pad.top + plotH - zeroY).toFixed(1)}" /></clipPath>
      </defs>
      <path d="${areaPath}" fill="rgba(52, 211, 153, 0.2)" clip-path="url(#sdAboveZero)" />
      <path d="${areaPath}" fill="rgba(248, 113, 113, 0.2)" clip-path="url(#sdBelowZero)" />
      <line x1="${pad.left}" y1="${zeroY.toFixed(1)}" x2="${pad.left + plotW}" y2="${zeroY.toFixed(1)}" class="cyc-def-zero-line" />
      ${spOverlaySvg}
      <path d="${linePath}" fill="none" stroke="${stroke}" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round" />
      <circle cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="3.4" fill="${stroke}" />
      <line id="sdCrosshair" class="cyc-def-crosshair" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + plotH}" visibility="hidden" />
      <circle id="sdDotSp" r="3.4" fill="#60a5fa" stroke="#080b10" stroke-width="1.4" visibility="hidden" />
      <circle id="sdDot1" r="4" fill="${stroke}" stroke="#080b10" stroke-width="1.5" visibility="hidden" />
    `;

    if (legendEl) {
      legendEl.innerHTML = `
        <span class="cyc-def-legend-item">
          <span class="cyc-def-swatch" style="background:${stroke}"></span>
          Smart − Dumb Spread <strong class="${dirClass(last.p.spread)}">${last.p.spread > 0 ? '+' : ''}${last.p.spread.toFixed(1)}</strong>
        </span>
        ${spLegendHtml}
      `;
    }

    hoverPoints = coords.map((c, i) => ({
      x: c.x,
      y1: c.y,
      ySp: spYByIdx[i],
      date: c.p.date,
      smart: c.p.smart,
      dumb: c.p.dumb,
      spread: c.p.spread,
      sp500: spValues[i],
    }));
  } else {
    // CFTC COT raw positioning (% of Open Interest)
    const vals = [0];
    for (const p of pts) {
      vals.push(p.institutionalPct, p.smallSpecPct);
    }
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const padSpan = (rawMax - rawMin || 5) * 0.14;
    yMin = rawMin - padSpan;
    yMax = rawMax + padSpan;
    const ySpan = yMax - yMin || 1;
    const yFor = (v) => pad.top + (1 - (v - yMin) / ySpan) * plotH;
    yTicks = [0, 1, 2, 3, 4].map((t) => yMin + (t / 4) * (yMax - yMin));

    const instCoords = pts.map((p, i) => ({ x: xFor(i), y: yFor(p.institutionalPct), p }));
    const specCoords = pts.map((p, i) => ({ x: xFor(i), y: yFor(p.smallSpecPct), p }));
    const instPath = instCoords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const specPath = specCoords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const lastInst = instCoords[instCoords.length - 1];
    const lastSpec = specCoords[specCoords.length - 1];
    const zeroY = yFor(0);

    seriesSvg = `
      <line x1="${pad.left}" y1="${zeroY.toFixed(1)}" x2="${pad.left + plotW}" y2="${zeroY.toFixed(1)}" class="cyc-def-zero-line" />
      ${spOverlaySvg}
      <path d="${specPath}" fill="none" stroke="#f87171" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
      <path d="${instPath}" fill="none" stroke="#34d399" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" />
      <circle cx="${lastSpec.x.toFixed(1)}" cy="${lastSpec.y.toFixed(1)}" r="3.2" fill="#f87171" />
      <circle cx="${lastInst.x.toFixed(1)}" cy="${lastInst.y.toFixed(1)}" r="3.4" fill="#34d399" />
      <line id="sdCrosshair" class="cyc-def-crosshair" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + plotH}" visibility="hidden" />
      <circle id="sdDotSp" r="3.4" fill="#60a5fa" stroke="#080b10" stroke-width="1.4" visibility="hidden" />
      <circle id="sdDot1" r="4" fill="#34d399" stroke="#080b10" stroke-width="1.5" visibility="hidden" />
      <circle id="sdDot2" r="4" fill="#f87171" stroke="#080b10" stroke-width="1.5" visibility="hidden" />
    `;

    if (legendEl) {
      legendEl.innerHTML = `
        <span class="cyc-def-legend-item">
          <span class="cyc-def-swatch" style="background:#34d399"></span>
          Asset Mgr / Inst <strong class="${dirClass(lastInst.p.institutionalPct)}">${lastInst.p.institutionalPct > 0 ? '+' : ''}${lastInst.p.institutionalPct.toFixed(1)}% OI</strong>
        </span>
        <span class="cyc-def-legend-item">
          <span class="cyc-def-swatch" style="background:#f87171"></span>
          Small Speculators <strong class="${dirClass(lastSpec.p.smallSpecPct)}">${lastSpec.p.smallSpecPct > 0 ? '+' : ''}${lastSpec.p.smallSpecPct.toFixed(1)}% OI</strong>
        </span>
        ${spLegendHtml}
      `;
    }

    hoverPoints = instCoords.map((c, i) => ({
      x: c.x,
      y1: c.y,
      y2: specCoords[i].y,
      ySp: spYByIdx[i],
      date: c.p.date,
      institutionalPct: c.p.institutionalPct,
      smallSpecPct: c.p.smallSpecPct,
      levFundsPct: c.p.levFundsPct,
      sp500: spValues[i],
    }));
  }

  const ySpan = yMax - yMin || 1;
  const yForGrid = (v) => pad.top + (1 - (v - yMin) / ySpan) * plotH;

  const gridLines = yTicks
    .map((v) => {
      const y = yForGrid(v);
      const label =
        mode === 'confidence'
          ? `${v.toFixed(0)}%`
          : mode === 'spread'
          ? `${v > 0 ? '+' : ''}${v.toFixed(0)}`
          : `${v > 0 ? '+' : ''}${v.toFixed(1)}%`;
      return `
        <line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${pad.left + plotW}" y2="${y.toFixed(1)}" class="cyc-def-grid-line" />
        <text x="${(pad.left + plotW + 6).toFixed(1)}" y="${(y + 3.5).toFixed(1)}" class="cyc-def-axis-label">${label}</text>
      `;
    })
    .join('');

  const xTickCount = Math.min(6, pts.length);
  const xLabels = [];
  for (let i = 0; i < xTickCount; i++) {
    const idx = Math.round((i / Math.max(1, xTickCount - 1)) * (pts.length - 1));
    const x = xFor(idx);
    const anchor = i === 0 ? 'start' : i === xTickCount - 1 ? 'end' : 'middle';
    xLabels.push(
      `<text x="${x.toFixed(1)}" y="${(H - 6).toFixed(1)}" text-anchor="${anchor}" class="cyc-def-axis-label">${fmtShortChartDate(pts[idx].date)}</text>`
    );
  }

  chartEl.innerHTML = `
    <svg id="sdSvg" class="cyc-def-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Smart Money vs Dumb Money chart">
      ${gridLines}
      ${spAxisSvg}
      ${seriesSvg}
      ${xLabels.join('')}
      <rect id="sdHitbox" x="${pad.left}" y="${pad.top}" width="${plotW}" height="${plotH}" fill="transparent" />
    </svg>
  `;

  if (readoutEl) readoutEl.textContent = defaultReadout;

  const svg = document.getElementById('sdSvg');
  const hitbox = document.getElementById('sdHitbox');
  const crosshair = document.getElementById('sdCrosshair');
  const dot1 = document.getElementById('sdDot1');
  const dot2 = document.getElementById('sdDot2');
  const dotSp = document.getElementById('sdDotSp');

  if (svg && hitbox && crosshair && dot1 && hoverPoints.length) {
    hitbox.addEventListener('mousemove', (e) => {
      const rect = svg.getBoundingClientRect();
      if (!rect.width) return;
      const svgX = ((e.clientX - rect.left) / rect.width) * W;
      const frac = Math.max(0, Math.min(1, (svgX - pad.left) / plotW));
      const idx = Math.round(frac * (hoverPoints.length - 1));
      const pt = hoverPoints[idx];
      if (!pt) return;

      crosshair.setAttribute('x1', pt.x.toFixed(1));
      crosshair.setAttribute('x2', pt.x.toFixed(1));
      crosshair.setAttribute('visibility', 'visible');

      dot1.setAttribute('cx', pt.x.toFixed(1));
      dot1.setAttribute('cy', pt.y1.toFixed(1));
      dot1.setAttribute('visibility', 'visible');

      if (dot2 && pt.y2 != null) {
        dot2.setAttribute('cx', pt.x.toFixed(1));
        dot2.setAttribute('cy', pt.y2.toFixed(1));
        dot2.setAttribute('visibility', 'visible');
      }

      if (dotSp) {
        if (pt.ySp != null) {
          dotSp.setAttribute('cx', pt.x.toFixed(1));
          dotSp.setAttribute('cy', pt.ySp.toFixed(1));
          dotSp.setAttribute('visibility', 'visible');
        } else {
          dotSp.setAttribute('visibility', 'hidden');
        }
      }

      if (readoutEl) {
        const spText = pt.sp500 != null ? ` · S&amp;P 500 <strong>${pt.sp500.toLocaleString('en-US', { maximumFractionDigits: 1 })}</strong>` : '';
        if (mode === 'cot') {
          const lev = pt.levFundsPct != null ? ` · Lev Funds <strong>${pt.levFundsPct > 0 ? '+' : ''}${pt.levFundsPct.toFixed(1)}%</strong>` : '';
          readoutEl.innerHTML = `${fmtShortChartDate(pt.date)} · Inst <strong class="${dirClass(pt.institutionalPct)}">${pt.institutionalPct > 0 ? '+' : ''}${pt.institutionalPct.toFixed(1)}%</strong> · Small Spec <strong class="${dirClass(pt.smallSpecPct)}">${pt.smallSpecPct > 0 ? '+' : ''}${pt.smallSpecPct.toFixed(1)}%</strong>${lev}${spText}`;
        } else {
          readoutEl.innerHTML = `${fmtShortChartDate(pt.date)} · Smart <strong class="pos">${pt.smart.toFixed(1)}%</strong> · Dumb <strong class="neg">${pt.dumb.toFixed(1)}%</strong> · Spread <strong class="${dirClass(pt.spread)}">${pt.spread > 0 ? '+' : ''}${pt.spread.toFixed(1)}</strong>${spText}`;
        }
      }
    });

    hitbox.addEventListener('mouseleave', () => {
      crosshair.setAttribute('visibility', 'hidden');
      dot1.setAttribute('visibility', 'hidden');
      if (dot2) dot2.setAttribute('visibility', 'hidden');
      if (dotSp) dotSp.setAttribute('visibility', 'hidden');
      if (readoutEl) readoutEl.textContent = defaultReadout;
    });
  }
}

function renderKeyEarnings(items = []) {
  els.earningsCount.textContent = String(items.length);
  if (!items.length) {
    els.earningsList.innerHTML = `<div class="empty-state">No bellwether earnings scheduled for this window.</div>`;
    return;
  }

  els.earningsList.innerHTML = items
    .map((e) => {
      const timingRaw = (e.timing || '').toUpperCase();
      const timingClass =
        e.status === 'reported'
          ? 'reported'
          : timingRaw === 'BMO'
          ? 'bmo'
          : '';
      const timingLabel =
        e.status === 'reported'
          ? 'Reported'
          : timingRaw === 'BMO'
          ? 'Before Open'
          : timingRaw === 'AMC'
          ? 'After Close'
          : e.timing || 'Scheduled';

      const metrics = [];
      if (e.epsEst) metrics.push(`<span>EPS Est: <strong>${escapeHtml(e.epsEst)}</strong></span>`);
      if (e.revEst) metrics.push(`<span>Rev Est: <strong>${escapeHtml(e.revEst)}</strong></span>`);
      if (e.result) metrics.push(`<span>Result: <strong>${escapeHtml(e.result)}</strong></span>`);

      return `
        <article class="earnings-item ${e.status === 'reported' ? 'recent' : ''}">
          <div class="macro-date-col">
            <span class="macro-day">${escapeHtml(e.dayOfWeek || '')}</span>
            <span class="macro-date mono">${escapeHtml(e.dateLabel || '')}</span>
            <span class="macro-time mono">${escapeHtml(e.sector || '')}</span>
          </div>
          <div>
            <div class="macro-top-row">
              <h3 class="macro-title">
                ${escapeHtml(e.company)}
                ${e.ticker ? `<span class="ipo-ticker">${escapeHtml(e.ticker)}</span>` : ''}
              </h3>
              <span class="earnings-timing ${timingClass}">${escapeHtml(timingLabel)}</span>
            </div>
            <p class="macro-note">${escapeHtml(e.summary || '')}</p>
            ${metrics.length ? `<div class="macro-metrics mono">${metrics.join('')}</div>` : ''}
          </div>
        </article>
      `;
    })
    .join('');
}

function buildInlineSparklineSvg(history, positive, uid) {
  if (!history || history.length < 2) return '';
  const w = 96;
  const h = 26;
  const padY = 3;
  const vals = history.map((p) => p.close);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const coords = history.map((p, i) => {
    const x = (i / (history.length - 1)) * w;
    const y = h - padY - ((p.close - min) / span) * (h - padY * 2);
    return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const stroke = positive ? '#22c55e' : '#ef4444';
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${coords.join(' ')}" fill="none" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" /></svg>`;
}

function loadLocalAlerts() {
  try {
    const raw = localStorage.getItem('watchlistAlerts');
    const parsed = JSON.parse(raw || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  } catch {
    // ignore
  }
  return {};
}

function saveLocalAlerts(alerts) {
  try {
    localStorage.setItem('watchlistAlerts', JSON.stringify(alerts || {}));
  } catch {
    // ignore
  }
}

function getWatchlistAlerts() {
  if (state.data?.watchlistAlerts && typeof state.data.watchlistAlerts === 'object') {
    return state.data.watchlistAlerts;
  }
  return loadLocalAlerts();
}

function evaluateWatchlistAlert(item, alerts) {
  const cfg = alerts?.[String(item.symbol || '').toUpperCase()];
  if (!cfg || (cfg.above == null && cfg.below == null)) return { status: 'none', cfg: null };
  const price = Number(item.price);
  if (cfg.above != null && Number.isFinite(price) && price >= Number(cfg.above)) {
    return { status: 'hit-above', cfg };
  }
  if (cfg.below != null && Number.isFinite(price) && price <= Number(cfg.below)) {
    return { status: 'hit-below', cfg };
  }
  return { status: 'armed', cfg };
}

function buildRange52Cell(item) {
  const high = item.fiftyTwoWeekHigh;
  const low = item.fiftyTwoWeekLow;
  const price = item.price;
  if (high == null || low == null || price == null || high <= low) {
    return `<span class="mono neu" style="font-size:0.72rem;" title="Click Refresh Now to load 52-week range">--</span>`;
  }
  const posPct = Math.max(0, Math.min(100, ((price - low) / (high - low)) * 100));
  const ddPct = item.pctFrom52WHigh != null ? item.pctFrom52WHigh : ((price - high) / high) * 100;
  const ddLabel = ddPct >= -0.25 ? 'At High' : `${ddPct.toFixed(1)}%`;
  const ddClass = ddPct >= -3 ? 'pos' : ddPct <= -15 ? 'neg' : 'neu';
  return `
    <div class="wl-range-cell" title="52W Low $${fmtNum(low, 2)} · 52W High $${fmtNum(high, 2)} · ${ddPct.toFixed(1)}% from high">
      <div class="wl-range-track">
        <div class="wl-range-fill" style="width:${posPct.toFixed(1)}%;"></div>
        <div class="wl-range-dot" style="left:${posPct.toFixed(1)}%;"></div>
      </div>
      <div class="wl-range-meta mono">
        <span>$${fmtNum(low, 0)}–$${fmtNum(high, 0)}</span>
        <span class="${ddClass}">${ddLabel}</span>
      </div>
    </div>
  `;
}

function calcTrend30DPct(history) {
  if (!Array.isArray(history) || history.length < 2) return null;
  const first = history[0]?.close;
  const last = history[history.length - 1]?.close;
  if (first == null || last == null || first === 0) return null;
  return Number((((last - first) / first) * 100).toFixed(2));
}

function renderWatchlist() {
  const isEtf = state.watchlistTab === 'etfs';
  const stockItems = state.data?.watchlist || [];
  const etfItems = state.data?.etfWatchlist || [];
  const items = isEtf ? etfItems : stockItems;
  const alerts = getWatchlistAlerts();

  if (els.watchlistCount) {
    els.watchlistCount.textContent = String(items.length);
  }
  if (els.watchlistStocksCount) {
    els.watchlistStocksCount.textContent = String(stockItems.length);
  }
  if (els.watchlistEtfsCount) {
    els.watchlistEtfsCount.textContent = String(etfItems.length);
  }
  document.querySelectorAll('.watchlist-tab-pill').forEach((btn) => {
    const active = btn.dataset.watchlistTab === state.watchlistTab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  if (els.watchlistInput) {
    els.watchlistInput.placeholder = isEtf ? 'Add ETF (e.g. VOO, QQQ)' : 'Add ticker (e.g. AVGO)';
    els.watchlistInput.setAttribute('aria-label', isEtf ? 'Add ETF ticker' : 'Add stock ticker');
  }
  if (els.watchlistSubtitleText) {
    els.watchlistSubtitleText.textContent = isEtf
      ? 'Track core & thematic ETFs · Click Holdings to inspect top components'
      : 'Click any column header to sort, or add/remove tickers';
  }
  if (els.watchlistCapColHeader) {
    els.watchlistCapColHeader.textContent = isEtf ? 'AUM' : 'Mkt Cap';
    els.watchlistCapColHeader.dataset.sort = isEtf ? 'totalAssets' : 'marketCap';
    els.watchlistCapColHeader.title = isEtf ? 'Assets Under Management (Net Assets)' : 'Market Capitalization';
  }

  if (!items.length) {
    els.watchlistBody.innerHTML = `<tr><td colspan="13"><div class="empty-state">${
      isEtf ? 'Your ETF watchlist is empty. Add an ETF ticker above (e.g. VOO, QQQ).' : 'Your watchlist is empty. Add a ticker above.'
    }</div></td></tr>`;
    return;
  }

  let list = items.map((w) => {
    const pctFrom52WHigh =
      w.pctFrom52WHigh != null
        ? w.pctFrom52WHigh
        : w.fiftyTwoWeekHigh && w.price != null
        ? Number((((w.price - w.fiftyTwoWeekHigh) / w.fiftyTwoWeekHigh) * 100).toFixed(2))
        : null;
    return { ...w, pctFrom52WHigh, trend30DPct: calcTrend30DPct(w.history) };
  });

  const { key, dir } = state.watchlistSort;
  if (key) {
    list.sort((a, b) => {
      if (key === 'symbol' || key === 'exchange') {
        const av = key === 'exchange' ? fmtExchange(a.exchange) : String(a.symbol || '');
        const bv = key === 'exchange' ? fmtExchange(b.exchange) : String(b.symbol || '');
        const cmp = av.localeCompare(bv);
        return dir === 'asc' ? cmp : -cmp;
      }
      const aNull = a[key] == null;
      const bNull = b[key] == null;
      if (aNull && bNull) return 0;
      if (aNull) return 1;
      if (bNull) return -1;
      return dir === 'asc' ? a[key] - b[key] : b[key] - a[key];
    });
  }

  document.querySelectorAll('#watchlistTable th.sortable').forEach((th) => {
    const active = th.dataset.sort === key;
    th.classList.toggle('sorted', active);
    th.dataset.dir = active ? dir : '';
  });

  els.watchlistBody.innerHTML = list
    .map((w) => {
      const alertInfo = evaluateWatchlistAlert(w, alerts);
      const rowClass =
        alertInfo.status === 'hit-above'
          ? 'wl-row-hit-above'
          : alertInfo.status === 'hit-below'
          ? 'wl-row-hit-below'
          : '';

      let badgeHtml = '';
      if (alertInfo.status === 'hit-above') {
        badgeHtml = `<span class="wl-alert-badge hit-above" title="Price crossed target above $${fmtNum(alertInfo.cfg.above, 2)}">↑ Target $${fmtNum(alertInfo.cfg.above, 2)}</span>`;
      } else if (alertInfo.status === 'hit-below') {
        badgeHtml = `<span class="wl-alert-badge hit-below" title="Price crossed stop below $${fmtNum(alertInfo.cfg.below, 2)}">↓ Stop $${fmtNum(alertInfo.cfg.below, 2)}</span>`;
      } else if (alertInfo.status === 'armed') {
        const parts = [];
        if (alertInfo.cfg.above != null) parts.push(`↑$${fmtNum(alertInfo.cfg.above, 0)}`);
        if (alertInfo.cfg.below != null) parts.push(`↓$${fmtNum(alertInfo.cfg.below, 0)}`);
        badgeHtml = `<span class="wl-alert-badge armed" title="Active price alert">${escapeHtml(parts.join(' / '))}</span>`;
      }

      const bellClass =
        alertInfo.status === 'hit-above'
          ? 'wl-alert-btn triggered-above'
          : alertInfo.status === 'hit-below'
          ? 'wl-alert-btn triggered-below'
          : alertInfo.status === 'armed'
          ? 'wl-alert-btn has-alert'
          : 'wl-alert-btn';

      const bellTitle =
        alertInfo.status === 'none'
          ? `Set price alert for ${w.symbol}`
          : `Edit price alert for ${w.symbol}`;

      const capVal = isEtf ? w.totalAssets : w.marketCap;
      const capMetaParts = [];
      if (isEtf && w.expenseRatio != null) capMetaParts.push(`ER ${w.expenseRatio.toFixed(2)}%`);
      if (isEtf && w.yieldPct != null) capMetaParts.push(`Yield ${w.yieldPct.toFixed(2)}%`);
      const capTitle = capMetaParts.length ? capMetaParts.join(' · ') : '';

      const holdingsBtnHtml = isEtf
        ? `<button type="button" class="wl-holdings-btn" data-holdings-symbol="${escapeHtml(w.symbol)}" title="Show largest components of ${escapeHtml(w.symbol)}" aria-label="Show largest components of ${escapeHtml(w.symbol)}">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M21.21 15.89A10 10 0 1 1 8 2.83"></path>
              <path d="M22 12A10 10 0 0 0 12 2v10z"></path>
            </svg>
            <span>Holdings</span>
          </button>`
        : '';

      return `
      <tr
        class="${rowClass}"
        data-chart-symbol="${escapeHtml(w.symbol)}"
        data-chart-name="${escapeHtml(w.name || w.symbol)}"
        data-chart-category="${isEtf ? 'ETF Watchlist' : 'Watchlist'}"
        data-chart-unit="usd"
        data-chart-exchange="${escapeHtml(w.exchange || '')}"
        tabindex="0"
      >
        <td>
          <div class="wl-ticker-cell">
            <div class="wl-symbol-row">
              <span class="wl-symbol mono">${escapeHtml(w.symbol)}</span>
              ${badgeHtml}
            </div>
            <span class="wl-name">${escapeHtml(w.name || '')}</span>
          </div>
        </td>
        <td class="wl-exchange-cell">${buildExchangeBadge(w.exchange)}</td>
        <td class="num mono screener-mcap-cell" title="${escapeHtml(capTitle)}">${fmtMarketCap(capVal)}</td>
        <td class="num mono">$${fmtNum(w.price, 2)}</td>
        <td class="num mono ${dirClass(w.change1DPct)}">${fmtSignedPct(w.change1DPct)}</td>
        <td class="num mono ${dirClass(w.change1WPct)}">${fmtSignedPct(w.change1WPct)}</td>
        <td class="num mono ${dirClass(w.change1MPct)}">${fmtSignedPct(w.change1MPct)}</td>
        <td class="num mono ${dirClass(w.changeYTDPct)}">${fmtSignedPct(w.changeYTDPct)}</td>
        <td class="num mono ${dirClass(w.change1YPct)}">${fmtSignedPct(w.change1YPct)}</td>
        <td class="num mono ${dirClass(w.change5YPct)}">${fmtSignedPct(w.change5YPct)}</td>
        <td>${buildRange52Cell(w)}</td>
        <td><div class="wl-spark" title="${w.trend30DPct != null ? `30-session change: ${fmtSignedPct(w.trend30DPct)}` : ''}">${buildInlineSparklineSvg(w.history, (w.change1MPct ?? 0) >= 0, w.symbol)}</div></td>
        <td class="num">
          <div class="wl-actions-cell">
            ${holdingsBtnHtml}
            <button type="button" class="${bellClass}" data-alert-symbol="${escapeHtml(w.symbol)}" title="${escapeHtml(bellTitle)}" aria-label="${escapeHtml(bellTitle)}">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
              </svg>
            </button>
            <button type="button" class="wl-remove-btn" data-remove="${escapeHtml(w.symbol)}" title="Remove ${escapeHtml(w.symbol)}" aria-label="Remove ${escapeHtml(w.symbol)}">×</button>
          </div>
        </td>
      </tr>
    `;
    })
    .join('');
  if (typeof renderScreenerTable === 'function' && screenerState.items.length > 0) {
    renderScreenerTable();
  }
}

async function updateWatchlist(action, symbol, listOverride = null) {
  if (location.protocol === 'file:') {
    showToast('Run via start-dashboard.bat (local server) to edit watchlist tickers.');
    return;
  }
  const targetList = listOverride || state.watchlistTab || 'stocks';
  const listLabel = targetList === 'etfs' ? 'ETF watchlist' : 'watchlist';
  els.watchlistAddBtn.disabled = true;
  try {
    const res = await fetch('/api/watchlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, symbol, list: targetList }),
    });
    const payload = await res.json();
    if (!res.ok || !payload.ok) throw new Error(payload.error || 'Update failed');
    renderAll(payload.data);
    if (targetList === 'etfs' && payload.list !== 'etfs') {
      showToast('Server is running an older version — restart start-dashboard.bat to edit ETFs.');
    } else {
      showToast(action === 'add' ? `Added ${symbol.toUpperCase()} to ${listLabel}.` : `Removed ${symbol.toUpperCase()}.`);
    }
  } catch (err) {
    showToast(`Watchlist error: ${err.message}`);
  } finally {
    els.watchlistAddBtn.disabled = false;
  }
}

function renderAll(data) {
  state.data = data;

  if (data.meta?.weekLabel) {
    els.weekLabel.textContent = data.meta.weekLabel;
  }

  els.lastUpdatedText.textContent = `Market data: ${fmtTimestamp(data.meta?.lastMarketRefresh)}`;
  els.curatedStamp.textContent = `Macro & IPO brief: ${fmtTimestamp(data.meta?.lastCuratedRefresh)}`;
  renderMarketSession(data);
  renderFeedHealth(data);
  if (els.watchlistStamp) {
    els.watchlistStamp.textContent = `· Updated ${fmtTimestamp(data.meta?.lastMarketRefresh)}`;
  }
  if (els.macroStamp) {
    els.macroStamp.textContent = `U.S. brief: ${fmtTimestamp(data.meta?.lastCuratedRefresh)} · SE live: ${fmtTimestamp(data.meta?.lastMarketRefresh)}`;
  }

  if (data.weeklyBriefing) {
    els.briefingText.textContent = data.weeklyBriefing;
    els.briefingBanner.hidden = false;
  } else {
    els.briefingBanner.hidden = true;
  }

  renderIndexCard('sp500', data.indices?.sp500);
  renderIndexCard('nasdaq', data.indices?.nasdaq);
  renderVix(data.vix);
  renderFearAndGreed(data.fearAndGreed);
  renderMacroPulse(data.macroPulse);
  renderCrossAssets(data.crossAssets);
  renderNordicPulse(data.nordicPulse);
  renderYieldCurve(data.yieldCurve);
  renderCreditRisk(data.creditRisk);
  renderMarketBreadth(data.marketBreadth);
  renderCyclicalDefensive(data.cyclicalDefensive);
  renderSmartDumbMoney(data.smartDumbMoney);
  renderSectorHeatmap();
  renderIndustryLeaders();
  renderWatchlist();
  renderMacroEvents();
  renderKeyEarnings(data.keyEarnings);
  renderIndexChanges();
  renderIpos(data.upcomingIpos);
  renderUpcomingSplits();
  renderNews();
}

async function loadData() {
  try {
    const url = location.protocol === 'file:' ? 'data.json' : '/api/data';
    const res = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    renderAll(data);
  } catch (err) {
    els.lastUpdatedText.textContent = 'Could not load data.json';
    showToast('Failed to load dashboard data.');
  }
}

async function handleManualRefresh() {
  if (location.protocol === 'file:') {
    showToast('Start server.mjs (or start-dashboard.bat) to use 1-click live refresh.');
    return;
  }

  els.refreshBtn.disabled = true;
  els.refreshBtn.classList.add('spinning');
  els.refreshBtnLabel.textContent = 'Refreshing…';
  els.statusDot.classList.add('loading');

  try {
    const res = await fetch('/api/refresh', { method: 'POST' });
    const payload = await res.json();
    if (!res.ok || !payload.ok) {
      throw new Error(payload.error || 'Refresh failed');
    }
    chartHistoryCache.clear();
    renderAll(payload.data);
    const errCount = payload.data?.meta?.errors?.length || 0;
    showToast(
      errCount === 0
        ? 'Market data & headlines refreshed.'
        : `Refreshed with ${errCount} warning(s).`
    );
  } catch (err) {
    showToast(`Refresh failed: ${err.message}`);
  } finally {
    els.refreshBtn.disabled = false;
    els.refreshBtn.classList.remove('spinning');
    els.refreshBtnLabel.textContent = 'Refresh Now';
    els.statusDot.classList.remove('loading');
  }
}

// Event bindings
els.refreshBtn.addEventListener('click', handleManualRefresh);

document.querySelectorAll('.filter-pill[data-filter]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-pill[data-filter]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.macroFilter = btn.dataset.filter;
    renderMacroEvents();
  });
});

document.querySelectorAll('.filter-pill[data-macro-time]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-pill[data-macro-time]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.macroTimeFilter = btn.dataset.macroTime;
    renderMacroEvents();
  });
});

document.querySelectorAll('.filter-pill[data-past-macro-filter]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-pill[data-past-macro-filter]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.pastMacroFilter = btn.dataset.pastMacroFilter;
    renderMacroEvents();
  });
});

document.querySelectorAll('.filter-pill[data-index-filter]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-pill[data-index-filter]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.indexFilter = btn.dataset.indexFilter;
    renderIndexChanges();
  });
});

document.querySelectorAll('.filter-pill[data-split-filter]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-pill[data-split-filter]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.splitFilter = btn.dataset.splitFilter;
    renderUpcomingSplits();
  });
});

document.querySelectorAll('.filter-pill[data-news-source]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-pill[data-news-source]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.newsSource = btn.dataset.newsSource;
    renderNews();
  });
});

els.newsList.addEventListener('click', (e) => {
  const toggleBtn = e.target.closest('.news-read-btn');
  if (toggleBtn) {
    const key = toggleBtn.dataset.toggleRead;
    if (!key) return;
    if (state.readNews.has(key)) {
      state.readNews.delete(key);
    } else {
      state.readNews.add(key);
    }
    saveReadNewsSet(state.readNews);
    renderNews();
    return;
  }

  const link = e.target.closest('.news-link');
  if (link) {
    const key = link.dataset.newsLink;
    if (key && !state.readNews.has(key)) {
      state.readNews.add(key);
      saveReadNewsSet(state.readNews);
      renderNews();
    }
  }
});

document.querySelectorAll('.cyc-def-mode-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.cyc-def-mode-pill').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.cycDefMode = btn.dataset.cdMode;
    renderCyclicalDefensive();
  });
});

const SECTION_REFRESH_LABELS = {
  earnings: 'Key Earnings',
  ipos: 'Upcoming IPOs',
  macro: 'Macro Calendar',
  briefing: 'Week Ahead Brief',
  splits: 'Upcoming Stock Splits',
  news: 'Stock News & Catalysts',
  'index-changes': 'Index Additions & Exclusions',
};

async function refreshCuratedSection(section, btn) {
  const label = SECTION_REFRESH_LABELS[section] || section;
  if (location.protocol === 'file:') {
    showToast(`Start the local dashboard server to refresh ${label}.`);
    return;
  }

  btn.disabled = true;
  btn.classList.add('loading');
  try {
    const res = await fetch(`/api/refresh/${encodeURIComponent(section)}`, { method: 'POST' });
    const payload = await res.json();
    if (!res.ok || !payload.ok) {
      throw new Error(payload.error || `Failed to refresh ${label}`);
    }
    if (payload.data) {
      renderAll(payload.data);
    }
    const countSuffix =
      typeof payload.count === 'number' ? ` (${payload.count} items)` : '';
    showToast(`Updated ${label}${countSuffix}.`);
  } catch (err) {
    showToast(`${label} refresh failed: ${err.message}`);
  } finally {
    btn.disabled = false;
    btn.classList.remove('loading');
  }
}

document.querySelectorAll('[data-section-refresh]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const section = btn.dataset.sectionRefresh;
    if (section) refreshCuratedSection(section, btn);
  });
});

document.querySelectorAll('.cyc-def-tf-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.cyc-def-tf-pill').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.cycDefTimeframe = btn.dataset.cdTf;
    renderCyclicalDefensive();
  });
});

document.querySelectorAll('.sd-mode-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.sd-mode-pill').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.smartDumbMode = btn.dataset.sdMode;
    renderSmartDumbMoney();
  });
});

document.querySelectorAll('.sd-tf-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.sd-tf-pill').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.smartDumbTimeframe = btn.dataset.sdTf;
    renderSmartDumbMoney();
  });
});

const sdSpOverlayBtn = document.getElementById('sdSpOverlayBtn');
if (sdSpOverlayBtn) {
  sdSpOverlayBtn.addEventListener('click', () => {
    state.smartDumbShowSp500 = !state.smartDumbShowSp500;
    sdSpOverlayBtn.classList.toggle('active', state.smartDumbShowSp500);
    sdSpOverlayBtn.setAttribute('aria-pressed', String(state.smartDumbShowSp500));
    renderSmartDumbMoney();
  });
}

document.querySelectorAll('.sector-tf-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.sector-tf-pill').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.sectorTimeframe = btn.dataset.tf;
    renderSectorHeatmap();
  });
});

document.querySelectorAll('.industry-tf-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.industry-tf-pill').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.industryTimeframe = btn.dataset.indTf;
    renderIndustryLeaders();
  });
});

document.querySelectorAll('.industry-mode-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.industry-mode-pill').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.industryMode = btn.dataset.indMode;
    renderIndustryLeaders();
  });
});

if (els.industrySectorFilterChip) {
  els.industrySectorFilterChip.addEventListener('click', () => {
    state.pinnedSector = null;
    renderSectorHeatmap();
    renderIndustryLeaders();
  });
}

// Sector <-> Industry cross-highlighting on hover & click-to-pin
function bindCrossHighlightContainer(container) {
  if (!container) return;
  container.addEventListener('mouseover', (e) => {
    const tile = e.target.closest('[data-sector-name]');
    const nextSector = tile ? tile.dataset.sectorName : null;
    if (nextSector !== state.hoveredSector) {
      state.hoveredSector = nextSector;
      applyCrossHighlight();
    }
  });
  container.addEventListener('mouseleave', () => {
    if (state.hoveredSector !== null) {
      state.hoveredSector = null;
      applyCrossHighlight();
    }
  });
  container.addEventListener('click', (e) => {
    const pinBtn = e.target.closest('[data-pin-sector]');
    if (!pinBtn) return;
    e.stopPropagation();
    togglePinnedSector(pinBtn.dataset.pinSector);
  });
}

bindCrossHighlightContainer(els.sectorHeatmap);
bindCrossHighlightContainer(els.industryLeadersGrid);

document.querySelectorAll('#watchlistTable th.sortable').forEach((th) => {
  th.addEventListener('click', () => {
    const k = th.dataset.sort;
    if (state.watchlistSort.key === k) {
      state.watchlistSort.dir = state.watchlistSort.dir === 'desc' ? 'asc' : 'desc';
    } else {
      state.watchlistSort = { key: k, dir: k === 'symbol' || k === 'exchange' ? 'asc' : 'desc' };
    }
    renderWatchlist();
  });
});

document.querySelectorAll('.watchlist-tab-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    const nextTab = btn.dataset.watchlistTab === 'etfs' ? 'etfs' : 'stocks';
    if (state.watchlistTab === nextTab) return;
    state.watchlistTab = nextTab;
    if (state.watchlistSort.key === 'marketCap' && nextTab === 'etfs') {
      state.watchlistSort.key = 'totalAssets';
    } else if (state.watchlistSort.key === 'totalAssets' && nextTab === 'stocks') {
      state.watchlistSort.key = 'marketCap';
    }
    try {
      localStorage.setItem('watchlistTab', nextTab);
    } catch {
      // ignore storage errors
    }
    renderWatchlist();
  });
});

els.watchlistForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const sym = els.watchlistInput.value.trim().toUpperCase();
  if (!sym) return;
  els.watchlistInput.value = '';
  await updateWatchlist('add', sym);
});

els.watchlistBody.addEventListener('click', async (e) => {
  const holdingsBtn = e.target.closest('.wl-holdings-btn');
  if (holdingsBtn) {
    e.stopPropagation();
    openHoldingsModal(holdingsBtn.dataset.holdingsSymbol);
    return;
  }
  const alertBtn = e.target.closest('.wl-alert-btn');
  if (alertBtn) {
    e.stopPropagation();
    openAlertModal(alertBtn.dataset.alertSymbol);
    return;
  }
  const btn = e.target.closest('.wl-remove-btn');
  if (!btn) return;
  e.stopPropagation();
  await updateWatchlist('remove', btn.dataset.remove);
});

function setWatchlistCollapsed(collapsed) {
  els.watchlistPanel.classList.toggle('collapsed', collapsed);
  els.watchlistToggleBtn.setAttribute('aria-expanded', String(!collapsed));
  const actionLabel = collapsed ? 'Expand Personal Watchlist' : 'Minimize Personal Watchlist';
  els.watchlistToggleBtn.setAttribute('aria-label', actionLabel);
  els.watchlistToggleBtn.title = actionLabel;
  try {
    localStorage.setItem('watchlistCollapsed', collapsed ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

els.watchlistToggleBtn.addEventListener('click', () => {
  const isCollapsed = els.watchlistPanel.classList.contains('collapsed');
  setWatchlistCollapsed(!isCollapsed);
});

try {
  if (localStorage.getItem('watchlistCollapsed') === '1') {
    setWatchlistCollapsed(true);
  }
} catch {
  // ignore storage errors
}

function initCollapsiblePanel(panelId, btnId, storageKey) {
  const panel = document.getElementById(panelId);
  const btn = document.getElementById(btnId);
  if (!panel || !btn) return;
  const label = btn.querySelector('.collapse-label');

  const setCollapsed = (collapsed) => {
    panel.classList.toggle('collapsed', collapsed);
    btn.setAttribute('aria-expanded', String(!collapsed));
    const actionLabel = collapsed ? 'Expand panel' : 'Minimize panel';
    btn.setAttribute('aria-label', actionLabel);
    btn.title = actionLabel;
    if (label) label.textContent = collapsed ? 'Expand' : 'Minimize';
    try {
      localStorage.setItem(storageKey, collapsed ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  };

  btn.addEventListener('click', () => {
    setCollapsed(!panel.classList.contains('collapsed'));
  });

  try {
    if (localStorage.getItem(storageKey) === '1') {
      setCollapsed(true);
    }
  } catch {
    // ignore storage errors
  }
}

initCollapsiblePanel('cycDefPanel', 'cycDefToggleBtn', 'cycDefCollapsed');
initCollapsiblePanel('smartDumbPanel', 'sdToggleBtn', 'smartDumbCollapsed');
initCollapsiblePanel('industriesPanel', 'industriesToggleBtn', 'industriesCollapsed');
initCollapsiblePanel('macroPanel', 'macroToggleBtn', 'macroCollapsed');
initCollapsiblePanel('pastMacroPanel', 'pastMacroToggleBtn', 'pastMacroCollapsed');
initCollapsiblePanel('earningsPanel', 'earningsToggleBtn', 'earningsCollapsed');
initCollapsiblePanel('indexChangesPanel', 'indexChangesToggleBtn', 'indexChangesCollapsed');
initCollapsiblePanel('ipoPanel', 'ipoToggleBtn', 'ipoCollapsed');
initCollapsiblePanel('splitsPanel', 'splitsToggleBtn', 'splitsCollapsed');
initCollapsiblePanel('newsPanel', 'newsToggleBtn', 'newsCollapsed');
initCollapsiblePanel('screenerPanel', 'screenerToggleBtn', 'screenerCollapsed');

/* =========================================================
   Interactive Deep-Dive Chart Drawer
   ========================================================= */
const chartHistoryCache = new Map();

const drawerEls = {
  backdrop: document.getElementById('chartDrawerBackdrop'),
  drawer: document.getElementById('chartDrawer'),
  closeBtn: document.getElementById('drawerCloseBtn'),
  symbol: document.getElementById('drawerSymbol'),
  category: document.getElementById('drawerCategory'),
  exchange: document.getElementById('drawerExchange'),
  sourceNote: document.getElementById('drawerSourceNote'),
  title: document.getElementById('drawerTitle'),
  price: document.getElementById('drawerPrice'),
  dayPill: document.getElementById('drawerDayPill'),
  periodLabel: document.getElementById('drawerPeriodLabel'),
  periodVal: document.getElementById('drawerPeriodVal'),
  readout: document.getElementById('drawerReadout'),
  loading: document.getElementById('drawerChartLoading'),
  chartWrap: document.getElementById('drawerChartWrap'),
  toggleSma50: document.getElementById('toggleSma50'),
  toggleSma200: document.getElementById('toggleSma200'),
  toggleCompareSp: document.getElementById('toggleCompareSp'),
  rangeSection: document.getElementById('drawerRangeSection'),
  drawdown: document.getElementById('drawerDrawdown'),
  rangeFill: document.getElementById('drawerRangeFill'),
  rangeMarker: document.getElementById('drawerRangeMarker'),
  low52: document.getElementById('drawer52Low'),
  high52: document.getElementById('drawer52High'),
  statPeriodHL: document.getElementById('drawerStatPeriodHL'),
  statDayRange: document.getElementById('drawerStatDayRange'),
  statSma50: document.getElementById('drawerStatSma50'),
  statSma200: document.getElementById('drawerStatSma200'),
  perf1W: document.getElementById('drawerPerf1W'),
  perf1M: document.getElementById('drawerPerf1M'),
  perfYTD: document.getElementById('drawerPerfYTD'),
  perf1Y: document.getElementById('drawerPerf1Y'),
};

const drawerState = {
  open: false,
  symbol: null,
  name: '',
  category: '',
  exchange: '',
  unit: 'plain', // 'plain' | 'usd' | 'usd0' | 'yield'
  timeframe: '6M',
  showSma50: true,
  showSma200: true,
  compareSp: false,
  series: null,
  spSeries: null,
  isFallback30D: false,
  requestId: 0,
};

function fmtDrawerValue(val, unit = drawerState.unit) {
  if (val == null || Number.isNaN(val)) return '--';
  if (unit === 'yield') return `${fmtNum(val, 2)}%`;
  if (unit === 'sek') return `${fmtNum(val, 2)} kr`;
  if (unit === 'usd0') return `$${fmtNum(val, 0)}`;
  if (unit === 'usd') return `$${fmtNum(val, 2)}`;
  return fmtNum(val, 2);
}

function fmtChartAxisDate(iso, showYear = false) {
  if (!iso) return '';
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: showYear ? undefined : 'numeric',
    year: showYear ? '2-digit' : undefined,
    timeZone: 'UTC',
  });
}

function fmtFullDate(iso) {
  if (!iso) return '';
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function findLocalSeriesFallback(symbol) {
  const d = state.data;
  if (!d) return null;
  const candidates = [
    d.indices?.sp500,
    d.indices?.nasdaq,
    d.vix,
    d.macroPulse?.tnx,
    d.macroPulse?.dxy,
    d.crossAssets?.gold,
    d.crossAssets?.oil,
    d.crossAssets?.btc,
    d.nordicPulse?.usdsek,
    d.nordicPulse?.omx30,
    d.nordicPulse?.iwm,
    ...(d.watchlist || []),
    ...(d.sectors || []),
    ...(d.industries || []),
  ].filter(Boolean);
  const match = candidates.find((c) => String(c.symbol || '').toUpperCase() === symbol.toUpperCase());
  if (!match) return null;
  return {
    ...match,
    points: match.points || match.history || [],
  };
}

async function fetchChartHistory(symbol) {
  const key = symbol.toUpperCase();
  if (chartHistoryCache.has(key)) {
    return { data: chartHistoryCache.get(key), fallback: false };
  }

  if (location.protocol !== 'file:') {
    try {
      const res = await fetch(`/api/history?symbol=${encodeURIComponent(key)}&range=2y`, {
        cache: 'no-store',
      });
      const payload = await res.json();
      if (res.ok && payload.ok && payload.data?.points?.length >= 2) {
        chartHistoryCache.set(key, payload.data);
        return { data: payload.data, fallback: false };
      }
    } catch {
      // fall through to local fallback
    }
  }

  const fallback = findLocalSeriesFallback(key);
  if (fallback && fallback.points?.length >= 2) {
    return { data: fallback, fallback: true };
  }
  return { data: fallback, fallback: true };
}

function computeSmaArray(points, period) {
  const out = new Array(points.length).fill(null);
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    sum += points[i].close;
    if (i >= period) {
      sum -= points[i - period].close;
    }
    if (i >= period - 1) {
      out[i] = Number((sum / period).toFixed(2));
    }
  }
  return out;
}

function sliceByTimeframe(points, timeframe) {
  if (!points || points.length < 2) return { startIdx: 0, slice: points || [] };
  if (timeframe === '2Y') return { startIdx: 0, slice: points };

  const lastDate = new Date(`${points[points.length - 1].date}T12:00:00Z`);
  let cutoffIso = '';

  if (timeframe === 'YTD') {
    const year = points[points.length - 1].date.slice(0, 4);
    // Include last trading day of previous year as baseline if available
    let idx = points.findIndex((p) => p.date >= `${year}-01-01`);
    if (idx > 0) idx -= 1;
    if (idx < 0) idx = 0;
    return { startIdx: idx, slice: points.slice(idx) };
  }

  const cutoff = new Date(lastDate);
  if (timeframe === '1M') cutoff.setUTCMonth(cutoff.getUTCMonth() - 1);
  else if (timeframe === '3M') cutoff.setUTCMonth(cutoff.getUTCMonth() - 3);
  else if (timeframe === '6M') cutoff.setUTCMonth(cutoff.getUTCMonth() - 6);
  else if (timeframe === '1Y') cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 1);
  cutoffIso = cutoff.toISOString().slice(0, 10);

  let idx = points.findIndex((p) => p.date >= cutoffIso);
  if (idx < 0) idx = 0;
  if (points.length - idx < 2) idx = Math.max(0, points.length - 2);
  return { startIdx: idx, slice: points.slice(idx) };
}

function alignComparisonSeries(primarySlice, spPoints) {
  if (!primarySlice.length || !spPoints?.length) return null;
  const spByDate = new Map(spPoints.map((p) => [p.date, p.close]));
  // Sort SP dates for carry-forward lookup (handles weekend crypto dates cleanly)
  const aligned = [];
  let lastKnown = null;

  // Seed lastKnown with closest SP close on or before first primary date
  const firstDate = primarySlice[0].date;
  for (let i = spPoints.length - 1; i >= 0; i--) {
    if (spPoints[i].date <= firstDate) {
      lastKnown = spPoints[i].close;
      break;
    }
  }
  if (lastKnown == null) lastKnown = spPoints[0].close;

  for (const pt of primarySlice) {
    if (spByDate.has(pt.date)) {
      lastKnown = spByDate.get(pt.date);
    }
    aligned.push(lastKnown);
  }
  return aligned;
}

function syncDrawerControls() {
  document.querySelectorAll('.drawer-tf-pill').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.drawerTf === drawerState.timeframe);
  });

  const isSp500 = drawerState.symbol === '^GSPC';
  drawerEls.toggleCompareSp.hidden = isSp500;
  if (isSp500) drawerState.compareSp = false;

  const smaDisabled = drawerState.compareSp;
  drawerEls.toggleSma50.classList.toggle('active', drawerState.showSma50 && !smaDisabled);
  drawerEls.toggleSma50.setAttribute('aria-pressed', String(drawerState.showSma50 && !smaDisabled));
  drawerEls.toggleSma50.disabled = smaDisabled;
  drawerEls.toggleSma50.style.opacity = smaDisabled ? '0.45' : '1';

  drawerEls.toggleSma200.classList.toggle('active', drawerState.showSma200 && !smaDisabled);
  drawerEls.toggleSma200.setAttribute('aria-pressed', String(drawerState.showSma200 && !smaDisabled));
  drawerEls.toggleSma200.disabled = smaDisabled;
  drawerEls.toggleSma200.style.opacity = smaDisabled ? '0.45' : '1';

  drawerEls.toggleCompareSp.classList.toggle('active', drawerState.compareSp);
  drawerEls.toggleCompareSp.setAttribute('aria-pressed', String(drawerState.compareSp));
}

function renderDrawerReadoutDefault() {
  drawerEls.readout.innerHTML = `<span class="readout-hint">Hover or drag across chart to inspect daily prices, SMAs &amp; relative performance</span>`;
}

function renderDrawerStats(series, fullPoints, slicedPoints, sma50Full, sma200Full) {
  const unit = drawerState.unit;
  const price = series?.price ?? slicedPoints[slicedPoints.length - 1]?.close ?? null;

  // 52-Week High / Low (prefer Yahoo meta, fallback to last 252 trading days)
  const lastYearPts = fullPoints.slice(-252);
  let high52 = series?.fiftyTwoWeekHigh;
  let low52 = series?.fiftyTwoWeekLow;
  if ((high52 == null || low52 == null) && lastYearPts.length >= 2) {
    const highs = lastYearPts.map((p) => p.high ?? p.close);
    const lows = lastYearPts.map((p) => p.low ?? p.close);
    high52 = high52 ?? Math.max(...highs);
    low52 = low52 ?? Math.min(...lows);
  }

  if (high52 != null && low52 != null && price != null && high52 > low52) {
    drawerEls.rangeSection.hidden = false;
    const posPct = Math.max(0, Math.min(100, ((price - low52) / (high52 - low52)) * 100));
    drawerEls.rangeFill.style.width = `${posPct.toFixed(1)}%`;
    drawerEls.rangeMarker.style.left = `${posPct.toFixed(1)}%`;
    drawerEls.low52.textContent = `Low: ${fmtDrawerValue(low52, unit)}`;
    drawerEls.high52.textContent = `High: ${fmtDrawerValue(high52, unit)}`;

    const ddPct = ((price - high52) / high52) * 100;
    if (ddPct >= -0.25) {
      drawerEls.drawdown.textContent = 'At 52W High';
      drawerEls.drawdown.className = 'drawer-drawdown mono pos';
    } else {
      drawerEls.drawdown.textContent = `${ddPct.toFixed(1)}% from 52W High`;
      drawerEls.drawdown.className = `drawer-drawdown mono ${ddPct < -10 ? 'neg' : 'neu'}`;
    }
  } else {
    drawerEls.rangeSection.hidden = true;
  }

  // Period High / Low
  if (slicedPoints.length >= 2) {
    const pHigh = Math.max(...slicedPoints.map((p) => p.high ?? p.close));
    const pLow = Math.min(...slicedPoints.map((p) => p.low ?? p.close));
    drawerEls.statPeriodHL.textContent = `${fmtDrawerValue(pHigh, unit)} / ${fmtDrawerValue(pLow, unit)}`;
  } else {
    drawerEls.statPeriodHL.textContent = '--';
  }

  // Day Range
  if (series?.dayLow != null && series?.dayHigh != null) {
    drawerEls.statDayRange.textContent = `${fmtDrawerValue(series.dayLow, unit)} – ${fmtDrawerValue(series.dayHigh, unit)}`;
  } else {
    drawerEls.statDayRange.textContent = 'N/A';
  }

  // 50D / 200D SMA stats
  const latestSma50 = sma50Full[sma50Full.length - 1];
  const latestSma200 = sma200Full[sma200Full.length - 1];

  if (latestSma50 != null && price != null) {
    const diff50 = ((price - latestSma50) / latestSma50) * 100;
    drawerEls.statSma50.innerHTML = `${fmtDrawerValue(latestSma50, unit)} <span class="${dirClass(diff50)}">(${fmtSignedPct(diff50)})</span>`;
  } else {
    drawerEls.statSma50.textContent = 'Need 50D data';
  }

  if (latestSma200 != null && price != null) {
    const diff200 = ((price - latestSma200) / latestSma200) * 100;
    drawerEls.statSma200.innerHTML = `${fmtDrawerValue(latestSma200, unit)} <span class="${dirClass(diff200)}">(${fmtSignedPct(diff200)})</span>`;
  } else {
    drawerEls.statSma200.textContent = 'Need 200D data';
  }

  // Multi-period performance strip
  const isYield = unit === 'yield';
  const setPerf = (el, pctVal, absVal) => {
    if (!el) return;
    if (isYield) {
      el.textContent = fmtBps(absVal);
      el.className = `period-val mono ${dirClass(absVal, true)}`;
    } else {
      el.textContent = fmtSignedPct(pctVal);
      el.className = `period-val mono ${dirClass(pctVal)}`;
    }
  };

  setPerf(drawerEls.perf1W, series?.change1WPct, series?.change1W);
  setPerf(drawerEls.perf1M, series?.change1MPct, series?.change1M);
  setPerf(drawerEls.perfYTD, series?.changeYTDPct, series?.changeYTD);
  setPerf(drawerEls.perf1Y, series?.change1YPct, series?.change1Y);
}

function renderDrawerChart() {
  syncDrawerControls();
  const series = drawerState.series;
  const fullPoints = series?.points || series?.history || [];

  drawerEls.symbol.textContent = drawerState.symbol || '--';
  drawerEls.category.textContent = drawerState.category || 'Asset';
  drawerEls.title.textContent = drawerState.name || series?.name || drawerState.symbol || '--';

  const rawExchange = series?.exchange || drawerState.exchange || '';
  const exchangeLabel = fmtExchange(rawExchange);
  if (drawerEls.exchange) {
    if (exchangeLabel && exchangeLabel !== '--') {
      drawerEls.exchange.textContent = exchangeLabel;
      drawerEls.exchange.title =
        rawExchange && rawExchange !== exchangeLabel
          ? `Exchange: ${exchangeLabel} (${rawExchange})`
          : `Exchange: ${exchangeLabel}`;
      drawerEls.exchange.hidden = false;
    } else {
      drawerEls.exchange.textContent = '';
      drawerEls.exchange.removeAttribute('title');
      drawerEls.exchange.hidden = true;
    }
  }

  if (drawerState.isFallback30D) {
    drawerEls.sourceNote.textContent = '30D snapshot';
    drawerEls.sourceNote.hidden = false;
  } else {
    drawerEls.sourceNote.hidden = true;
  }

  const unit = drawerState.unit;
  const price = series?.price ?? fullPoints[fullPoints.length - 1]?.close ?? null;
  drawerEls.price.textContent = fmtDrawerValue(price, unit);

  if (unit === 'yield') {
    drawerEls.dayPill.textContent = `1D ${fmtBps(series?.change1D)}`;
    drawerEls.dayPill.className = `delta-pill ${pillClass(series?.change1D, true)}`;
  } else {
    drawerEls.dayPill.textContent = `1D ${fmtSignedPct(series?.change1DPct)}`;
    drawerEls.dayPill.className = `delta-pill ${pillClass(series?.change1DPct)}`;
  }

  if (fullPoints.length < 2) {
    drawerEls.chartWrap.innerHTML = `<div class="empty-state" style="padding: 96px 20px;">Not enough historical points to chart ${escapeHtml(drawerState.symbol || '')}.</div>`;
    renderDrawerReadoutDefault();
    return;
  }

  const sma50Full = computeSmaArray(fullPoints, 50);
  const sma200Full = computeSmaArray(fullPoints, 200);

  const { startIdx, slice } = sliceByTimeframe(fullPoints, drawerState.timeframe);
  const sma50Slice = sma50Full.slice(startIdx);
  const sma200Slice = sma200Full.slice(startIdx);

  renderDrawerStats(series, fullPoints, slice, sma50Full, sma200Full);

  const firstClose = slice[0].close;
  const lastClose = slice[slice.length - 1].close;
  const periodPct = firstClose ? ((lastClose - firstClose) / firstClose) * 100 : 0;
  const periodAbs = lastClose - firstClose;

  const compareActive =
    drawerState.compareSp &&
    drawerState.symbol !== '^GSPC' &&
    drawerState.spSeries?.points?.length >= 2;

  let primaryVals = slice.map((p) => p.close);
  let spPctVals = null;

  if (compareActive) {
    const alignedSp = alignComparisonSeries(slice, drawerState.spSeries.points);
    if (alignedSp && alignedSp[0]) {
      const spBase = alignedSp[0];
      primaryVals = slice.map((p) => ((p.close - firstClose) / firstClose) * 100);
      spPctVals = alignedSp.map((v) => ((v - spBase) / spBase) * 100);
    }
  }

  // Update Period Delta Header
  if (compareActive && spPctVals) {
    const spEndPct = spPctVals[spPctVals.length - 1];
    const alpha = periodPct - spEndPct;
    drawerEls.periodLabel.textContent = `${drawerState.timeframe} Alpha vs S&P`;
    drawerEls.periodVal.textContent = fmtSignedPct(alpha);
    drawerEls.periodVal.className = `drawer-period-val mono ${dirClass(alpha)}`;
  } else if (unit === 'yield') {
    drawerEls.periodLabel.textContent = `${drawerState.timeframe} Move`;
    drawerEls.periodVal.textContent = fmtBps(periodAbs);
    drawerEls.periodVal.className = `drawer-period-val mono ${dirClass(periodAbs, true)}`;
  } else {
    drawerEls.periodLabel.textContent = `${drawerState.timeframe} Return`;
    drawerEls.periodVal.textContent = fmtSignedPct(periodPct);
    drawerEls.periodVal.className = `drawer-period-val mono ${dirClass(periodPct)}`;
  }

  // SVG Layout
  const W = 620;
  const H = 290;
  const pad = { top: 18, right: 66, bottom: 28, left: 12 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const allYValues = [...primaryVals];
  if (compareActive && spPctVals) {
    allYValues.push(...spPctVals, 0);
  } else {
    if (drawerState.showSma50) {
      sma50Slice.forEach((v) => { if (v != null) allYValues.push(v); });
    }
    if (drawerState.showSma200) {
      sma200Slice.forEach((v) => { if (v != null) allYValues.push(v); });
    }
  }

  let minY = Math.min(...allYValues);
  let maxY = Math.max(...allYValues);
  const rawSpan = maxY - minY || Math.abs(maxY) * 0.05 || 1;
  minY -= rawSpan * 0.08;
  maxY += rawSpan * 0.08;
  const spanY = maxY - minY || 1;

  const xFor = (i) => pad.left + (i / Math.max(1, slice.length - 1)) * plotW;
  const yFor = (val) => pad.top + (1 - (val - minY) / spanY) * plotH;

  const buildPath = (vals) => {
    let d = '';
    let drawing = false;
    for (let i = 0; i < vals.length; i++) {
      const v = vals[i];
      if (v == null || Number.isNaN(v)) {
        drawing = false;
        continue;
      }
      d += `${drawing ? 'L' : 'M'}${xFor(i).toFixed(1)},${yFor(v).toFixed(1)} `;
      drawing = true;
    }
    return d.trim();
  };

  const mainLine = buildPath(primaryVals);
  const mainArea = `${mainLine} L${xFor(slice.length - 1).toFixed(1)},${(pad.top + plotH).toFixed(1)} L${pad.left},${(pad.top + plotH).toFixed(1)} Z`;

  const isPositive = unit === 'yield' && !compareActive ? periodAbs <= 0 : periodPct >= 0;
  const mainStroke = isPositive ? '#22c55e' : '#ef4444';

  // Y-axis gridlines (5 ticks)
  const yTicks = 5;
  const gridHtml = [];
  for (let t = 0; t < yTicks; t++) {
    const frac = t / (yTicks - 1);
    const val = maxY - frac * spanY;
    const y = pad.top + frac * plotH;
    const label = compareActive
      ? `${val > 0 ? '+' : ''}${val.toFixed(1)}%`
      : fmtDrawerValue(val, unit);
    gridHtml.push(`
      <line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="rgba(255,255,255,0.06)" stroke-width="1" />
      <text x="${W - pad.right + 8}" y="${(y + 3.5).toFixed(1)}" fill="#64748b" font-family="JetBrains Mono, monospace" font-size="10.5">${escapeHtml(label)}</text>
    `);
  }

  // Reference baseline (0% in compare mode, or starting close in price mode)
  const refVal = compareActive ? 0 : primaryVals[0];
  const refY = yFor(refVal);
  const refLineHtml =
    refY >= pad.top && refY <= pad.top + plotH
      ? `<line x1="${pad.left}" y1="${refY.toFixed(1)}" x2="${W - pad.right}" y2="${refY.toFixed(1)}" stroke="rgba(148,163,184,0.28)" stroke-width="1" stroke-dasharray="4 4" />`
      : '';

  // X-axis labels (5 evenly spaced)
  const showYear = ['1Y', '2Y'].includes(drawerState.timeframe);
  const xTickCount = Math.min(5, slice.length);
  const xLabelsHtml = [];
  for (let k = 0; k < xTickCount; k++) {
    const idx = Math.round((k / Math.max(1, xTickCount - 1)) * (slice.length - 1));
    const x = xFor(idx);
    const anchor = k === 0 ? 'start' : k === xTickCount - 1 ? 'end' : 'middle';
    xLabelsHtml.push(
      `<text x="${x.toFixed(1)}" y="${H - 7}" text-anchor="${anchor}" fill="#64748b" font-family="JetBrains Mono, monospace" font-size="10.5">${escapeHtml(fmtChartAxisDate(slice[idx].date, showYear))}</text>`
    );
  }

  // Optional overlay paths
  const sma50Path = !compareActive && drawerState.showSma50 ? buildPath(sma50Slice) : '';
  const sma200Path = !compareActive && drawerState.showSma200 ? buildPath(sma200Slice) : '';
  const spPath = compareActive && spPctVals ? buildPath(spPctVals) : '';

  const lastX = xFor(slice.length - 1);
  const lastY = yFor(primaryVals[primaryVals.length - 1]);

  drawerEls.chartWrap.innerHTML = `
    <svg class="drawer-chart-svg" id="drawerChartSvg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${escapeHtml(drawerState.symbol)} price chart">
      <defs>
        <linearGradient id="drawerAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${mainStroke}" stop-opacity="${compareActive ? '0.14' : '0.24'}" />
          <stop offset="100%" stop-color="${mainStroke}" stop-opacity="0.0" />
        </linearGradient>
      </defs>
      ${gridHtml.join('')}
      ${refLineHtml}
      ${xLabelsHtml.join('')}
      <path d="${mainArea}" fill="url(#drawerAreaGrad)" />
      ${sma200Path ? `<path d="${sma200Path}" fill="none" stroke="#a855f7" stroke-width="1.4" stroke-dasharray="4 3" opacity="0.9" />` : ''}
      ${sma50Path ? `<path d="${sma50Path}" fill="none" stroke="#f59e0b" stroke-width="1.5" stroke-dasharray="3 2" opacity="0.92" />` : ''}
      ${spPath ? `<path d="${spPath}" fill="none" stroke="#38bdf8" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" opacity="0.95" />` : ''}
      <path d="${mainLine}" fill="none" stroke="${mainStroke}" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round" />
      <circle cx="${lastX.toFixed(1)}" cy="${lastY.toFixed(1)}" r="3.4" fill="${mainStroke}" />

      <!-- Interactive crosshair elements -->
      <g id="drawerCrosshair" style="display: none; pointer-events: none;">
        <line id="chVert" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + plotH}" stroke="rgba(241,245,249,0.34)" stroke-width="1" stroke-dasharray="3 3" />
        <line id="chHoriz" x1="${pad.left}" y1="0" x2="${W - pad.right}" y2="0" stroke="rgba(241,245,249,0.2)" stroke-width="1" stroke-dasharray="3 3" />
        <circle id="chDotSp" cx="0" cy="0" r="4" fill="#38bdf8" stroke="#080b10" stroke-width="1.8" style="display: none;" />
        <circle id="chDotMain" cx="0" cy="0" r="4.5" fill="${mainStroke}" stroke="#080b10" stroke-width="2" />
      </g>

      <rect id="drawerHitArea" x="${pad.left}" y="${pad.top}" width="${plotW}" height="${plotH}" fill="transparent" />
    </svg>
  `;

  renderDrawerReadoutDefault();

  // Wire up pointer crosshair interaction
  const svg = document.getElementById('drawerChartSvg');
  const hitArea = document.getElementById('drawerHitArea');
  const chGroup = document.getElementById('drawerCrosshair');
  const chVert = document.getElementById('chVert');
  const chHoriz = document.getElementById('chHoriz');
  const chDotMain = document.getElementById('chDotMain');
  const chDotSp = document.getElementById('chDotSp');

  const updateCrosshair = (clientX) => {
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    const svgX = ((clientX - rect.left) / rect.width) * W;
    const clampedX = Math.max(pad.left, Math.min(pad.left + plotW, svgX));
    const ratio = (clampedX - pad.left) / plotW;
    const idx = Math.max(0, Math.min(slice.length - 1, Math.round(ratio * (slice.length - 1))));

    const pt = slice[idx];
    const cx = xFor(idx);
    const cy = yFor(primaryVals[idx]);

    chGroup.style.display = 'block';
    chVert.setAttribute('x1', cx.toFixed(1));
    chVert.setAttribute('x2', cx.toFixed(1));
    chHoriz.setAttribute('y1', cy.toFixed(1));
    chHoriz.setAttribute('y2', cy.toFixed(1));
    chDotMain.setAttribute('cx', cx.toFixed(1));
    chDotMain.setAttribute('cy', cy.toFixed(1));

    const parts = [
      `<span class="readout-item"><strong>${escapeHtml(fmtFullDate(pt.date))}</strong></span>`,
    ];

    if (compareActive && spPctVals) {
      const pPct = primaryVals[idx];
      const sPct = spPctVals[idx];
      const diff = pPct - sPct;
      const spY = yFor(sPct);
      chDotSp.style.display = 'block';
      chDotSp.setAttribute('cx', cx.toFixed(1));
      chDotSp.setAttribute('cy', spY.toFixed(1));

      parts.push(
        `<span class="readout-item"><span class="readout-dot" style="background:${mainStroke}"></span>${escapeHtml(drawerState.symbol)}: <strong class="${dirClass(pPct)}">${fmtSignedPct(pPct)}</strong> (${fmtDrawerValue(pt.close, unit)})</span>`,
        `<span class="readout-item"><span class="readout-dot" style="background:#38bdf8"></span>S&amp;P 500: <strong class="${dirClass(sPct)}">${fmtSignedPct(sPct)}</strong></span>`,
        `<span class="readout-item">Spread: <strong class="${dirClass(diff)}">${fmtSignedPct(diff)}</strong></span>`
      );
    } else {
      chDotSp.style.display = 'none';
      const sinceStartPct = firstClose ? ((pt.close - firstClose) / firstClose) * 100 : 0;
      const sinceStartHtml =
        unit === 'yield'
          ? `<span class="${dirClass(pt.close - firstClose, true)}">(${fmtBps(pt.close - firstClose)})</span>`
          : `<span class="${dirClass(sinceStartPct)}">(${fmtSignedPct(sinceStartPct)})</span>`;
      parts.push(
        `<span class="readout-item"><span class="readout-dot" style="background:${mainStroke}"></span>Close: <strong>${fmtDrawerValue(pt.close, unit)}</strong> ${sinceStartHtml}</span>`
      );
      if (drawerState.showSma50 && sma50Slice[idx] != null) {
        parts.push(
          `<span class="readout-item"><span class="readout-dot" style="background:#f59e0b"></span>SMA50: <strong>${fmtDrawerValue(sma50Slice[idx], unit)}</strong></span>`
        );
      }
      if (drawerState.showSma200 && sma200Slice[idx] != null) {
        parts.push(
          `<span class="readout-item"><span class="readout-dot" style="background:#a855f7"></span>SMA200: <strong>${fmtDrawerValue(sma200Slice[idx], unit)}</strong></span>`
        );
      }
    }

    drawerEls.readout.innerHTML = `<div class="readout-group">${parts.join('')}</div>`;
  };

  hitArea.addEventListener('pointermove', (e) => updateCrosshair(e.clientX));
  hitArea.addEventListener('pointerdown', (e) => {
    hitArea.setPointerCapture?.(e.pointerId);
    updateCrosshair(e.clientX);
  });
  hitArea.addEventListener('pointerleave', () => {
    chGroup.style.display = 'none';
    renderDrawerReadoutDefault();
  });
}

async function openChartDrawer({ symbol, name, category = 'Equity', unit = 'plain', exchange = '' }) {
  if (!symbol) return;
  const reqId = ++drawerState.requestId;

  drawerState.open = true;
  drawerState.symbol = symbol.toUpperCase();
  drawerState.name = name || symbol.toUpperCase();
  drawerState.category = category;
  drawerState.unit = unit;
  drawerState.exchange = exchange || '';
  drawerState.isFallback30D = false;

  // Show drawer immediately with local snapshot while 2Y history loads
  drawerEls.backdrop.classList.add('open');
  drawerEls.backdrop.setAttribute('aria-hidden', 'false');
  drawerEls.drawer.classList.add('open');
  drawerEls.drawer.setAttribute('aria-hidden', 'false');
  document.body.classList.add('drawer-open');

  const localSnap = findLocalSeriesFallback(drawerState.symbol);
  drawerState.series = localSnap;
  renderDrawerChart();

  const needsRemote = !chartHistoryCache.has(drawerState.symbol);
  if (needsRemote) {
    drawerEls.loading.hidden = false;
  }

  try {
    const tasks = [fetchChartHistory(drawerState.symbol)];
    if (drawerState.compareSp && drawerState.symbol !== '^GSPC') {
      tasks.push(fetchChartHistory('^GSPC'));
    }
    const [primaryRes, spRes] = await Promise.all(tasks);
    if (reqId !== drawerState.requestId) return;

    if (primaryRes?.data) {
      drawerState.series = primaryRes.data;
      drawerState.isFallback30D = primaryRes.fallback;
      if (!name && primaryRes.data.name) {
        drawerState.name = primaryRes.data.name;
      }
      if (primaryRes.data.exchange) {
        drawerState.exchange = primaryRes.data.exchange;
      }
    }
    if (spRes?.data) {
      drawerState.spSeries = spRes.data;
    }
    renderDrawerChart();
  } finally {
    if (reqId === drawerState.requestId) {
      drawerEls.loading.hidden = true;
    }
  }
}

function closeChartDrawer() {
  if (!drawerState.open) return;
  drawerState.open = false;
  drawerEls.backdrop.classList.remove('open');
  drawerEls.backdrop.setAttribute('aria-hidden', 'true');
  drawerEls.drawer.classList.remove('open');
  drawerEls.drawer.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('drawer-open');
}

// Drawer button bindings
drawerEls.closeBtn.addEventListener('click', closeChartDrawer);
drawerEls.backdrop.addEventListener('click', closeChartDrawer);

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && drawerState.open) {
    closeChartDrawer();
  }
});

document.querySelectorAll('.drawer-tf-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    drawerState.timeframe = btn.dataset.drawerTf;
    renderDrawerChart();
  });
});

drawerEls.toggleSma50.addEventListener('click', () => {
  drawerState.showSma50 = !drawerState.showSma50;
  renderDrawerChart();
});

drawerEls.toggleSma200.addEventListener('click', () => {
  drawerState.showSma200 = !drawerState.showSma200;
  renderDrawerChart();
});

drawerEls.toggleCompareSp.addEventListener('click', async () => {
  drawerState.compareSp = !drawerState.compareSp;
  if (drawerState.compareSp && !drawerState.spSeries && drawerState.symbol !== '^GSPC') {
    drawerEls.loading.hidden = false;
    const reqId = drawerState.requestId;
    try {
      const spRes = await fetchChartHistory('^GSPC');
      if (reqId === drawerState.requestId && spRes?.data) {
        drawerState.spSeries = spRes.data;
      }
    } finally {
      if (reqId === drawerState.requestId) {
        drawerEls.loading.hidden = true;
      }
    }
  }
  renderDrawerChart();
});

// Delegated click & keyboard trigger for any [data-chart-symbol] card, tile, or watchlist row
function handleChartTrigger(e) {
  const chip = e.target.closest('.news-ticker-chip[data-chart-symbol]');
  if (chip) {
    e.stopPropagation();
    openChartDrawer({
      symbol: chip.dataset.chartSymbol,
      name: chip.dataset.chartName,
      category: chip.dataset.chartCategory || 'Watchlist',
      unit: chip.dataset.chartUnit || 'usd',
      exchange: chip.dataset.chartExchange || '',
    });
    return;
  }
  if (e.target.closest('.wl-remove-btn, .wl-alert-btn, button, a, input')) return;
  const trigger = e.target.closest('[data-chart-symbol]');
  if (!trigger) return;
  openChartDrawer({
    symbol: trigger.dataset.chartSymbol,
    name: trigger.dataset.chartName,
    category: trigger.dataset.chartCategory || 'Asset',
    unit: trigger.dataset.chartUnit || 'plain',
    exchange: trigger.dataset.chartExchange || '',
  });
}

/* =========================================================
   Watchlist Price Alert Modal
   ========================================================= */
const alertModalEls = {
  backdrop: document.getElementById('alertModalBackdrop'),
  modal: document.getElementById('alertModal'),
  closeBtn: document.getElementById('alertModalClose'),
  symbol: document.getElementById('alertModalSymbol'),
  title: document.getElementById('alertModalTitle'),
  current: document.getElementById('alertModalCurrent'),
  form: document.getElementById('alertModalForm'),
  aboveInput: document.getElementById('alertAboveInput'),
  belowInput: document.getElementById('alertBelowInput'),
  clearBtn: document.getElementById('alertClearBtn'),
  saveBtn: document.getElementById('alertSaveBtn'),
};

let activeAlertSymbol = null;

function openAlertModal(symbol) {
  const sym = String(symbol || '').toUpperCase();
  const allItems = [...(state.data?.watchlist || []), ...(state.data?.etfWatchlist || [])];
  const item = allItems.find((w) => String(w.symbol || '').toUpperCase() === sym);
  if (!item) return;

  activeAlertSymbol = sym;
  const alerts = getWatchlistAlerts();
  const existing = alerts[sym] || {};

  alertModalEls.symbol.textContent = sym;
  alertModalEls.title.textContent = `${item.name || sym} Alert`;
  alertModalEls.current.textContent = `Current price: $${fmtNum(item.price, 2)}`;
  alertModalEls.aboveInput.value = existing.above != null ? existing.above : '';
  alertModalEls.belowInput.value = existing.below != null ? existing.below : '';

  alertModalEls.backdrop.classList.add('open');
  alertModalEls.backdrop.setAttribute('aria-hidden', 'false');
  alertModalEls.modal.classList.add('open');
  alertModalEls.modal.setAttribute('aria-hidden', 'false');
  alertModalEls.aboveInput.focus();
}

function closeAlertModal() {
  activeAlertSymbol = null;
  alertModalEls.backdrop.classList.remove('open');
  alertModalEls.backdrop.setAttribute('aria-hidden', 'true');
  alertModalEls.modal.classList.remove('open');
  alertModalEls.modal.setAttribute('aria-hidden', 'true');
}

async function persistWatchlistAlert(symbol, above, below) {
  const sym = String(symbol || '').toUpperCase();
  const aboveNum = above !== '' && above != null && Number.isFinite(Number(above)) && Number(above) > 0 ? Number(Number(above).toFixed(2)) : null;
  const belowNum = below !== '' && below != null && Number.isFinite(Number(below)) && Number(below) > 0 ? Number(Number(below).toFixed(2)) : null;

  if (location.protocol === 'file:') {
    const next = { ...getWatchlistAlerts() };
    if (aboveNum == null && belowNum == null) {
      delete next[sym];
    } else {
      next[sym] = { above: aboveNum, below: belowNum };
    }
    saveLocalAlerts(next);
    if (state.data) state.data.watchlistAlerts = next;
    renderWatchlist();
    showToast(aboveNum == null && belowNum == null ? `Cleared alert for ${sym}.` : `Saved alert for ${sym} (local).`);
    return;
  }

  alertModalEls.saveBtn.disabled = true;
  try {
    const res = await fetch('/api/watchlist/alert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ symbol: sym, above: aboveNum, below: belowNum }),
    });
    const payload = await res.json();
    if (!res.ok || !payload.ok) throw new Error(payload.error || 'Could not save alert');
    if (state.data) {
      state.data.watchlistAlerts = payload.alerts || {};
    }
    saveLocalAlerts(payload.alerts || {});
    renderWatchlist();
    showToast(aboveNum == null && belowNum == null ? `Cleared alert for ${sym}.` : `Saved price alert for ${sym}.`);
  } catch (err) {
    showToast(`Alert error: ${err.message}`);
  } finally {
    alertModalEls.saveBtn.disabled = false;
  }
}

alertModalEls.closeBtn.addEventListener('click', closeAlertModal);
alertModalEls.backdrop.addEventListener('click', closeAlertModal);

alertModalEls.form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!activeAlertSymbol) return;
  const sym = activeAlertSymbol;
  const above = alertModalEls.aboveInput.value.trim();
  const below = alertModalEls.belowInput.value.trim();
  closeAlertModal();
  await persistWatchlistAlert(sym, above, below);
});

alertModalEls.clearBtn.addEventListener('click', async () => {
  if (!activeAlertSymbol) return;
  const sym = activeAlertSymbol;
  closeAlertModal();
  await persistWatchlistAlert(sym, null, null);
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && activeAlertSymbol) {
    closeAlertModal();
  }
  if (e.key === 'Escape' && activeHoldingsSymbol) {
    closeHoldingsModal();
  }
});

/* =========================================================
   ETF Top Holdings Modal
========================================================= */
const holdingsModalEls = {
  backdrop: document.getElementById('holdingsModalBackdrop'),
  modal: document.getElementById('holdingsModal'),
  symbol: document.getElementById('holdingsModalSymbol'),
  title: document.getElementById('holdingsModalTitle'),
  closeBtn: document.getElementById('holdingsModalClose'),
  meta: document.getElementById('holdingsModalMeta'),
  summary: document.getElementById('holdingsModalSummary'),
  body: document.getElementById('holdingsModalBody'),
};

let activeHoldingsSymbol = null;

function renderHoldingsContent(etf) {
  const metaPills = [];
  if (etf.category) metaPills.push(`<span class="holdings-meta-pill">${escapeHtml(etf.category)}</span>`);
  if (etf.totalAssets != null) {
    metaPills.push(`<span class="holdings-meta-pill mono">AUM ${fmtMarketCap(etf.totalAssets)}</span>`);
  }
  if (etf.expenseRatio != null) {
    metaPills.push(`<span class="holdings-meta-pill mono">ER ${etf.expenseRatio.toFixed(2)}%</span>`);
  }
  if (etf.yieldPct != null) {
    metaPills.push(`<span class="holdings-meta-pill mono">Yield ${etf.yieldPct.toFixed(2)}%</span>`);
  }
  holdingsModalEls.meta.innerHTML = metaPills.join('');
  holdingsModalEls.meta.hidden = metaPills.length === 0;

  const holdings = Array.isArray(etf.holdings) ? etf.holdings : [];
  if (!holdings.length) {
    holdingsModalEls.summary.hidden = true;
    holdingsModalEls.body.innerHTML = `
      <div class="holdings-empty">
        No equity component breakdown is published for <strong>${escapeHtml(etf.symbol)}</strong>
        (common for commodity, futures, or single-asset funds).
      </div>
    `;
    return;
  }

  const totalPct =
    etf.topHoldingsTotalPct != null
      ? etf.topHoldingsTotalPct
      : Number(holdings.reduce((sum, h) => sum + (h.weightPct || 0), 0).toFixed(2));
  const maxPct = Math.max(...holdings.map((h) => h.weightPct || 0), 1);

  holdingsModalEls.summary.hidden = false;
  holdingsModalEls.summary.innerHTML = `
    <span>Top ${holdings.length} Largest Components</span>
    <span class="mono holdings-total-pct">${totalPct.toFixed(2)}% of fund</span>
  `;

  holdingsModalEls.body.innerHTML = `
    <div class="holdings-list">
      ${holdings
        .map((h, idx) => {
          const barWidth = Math.max(4, Math.round(((h.weightPct || 0) / maxPct) * 100));
          const hasTicker = Boolean(h.symbol);
          return `
            <div class="holding-row${hasTicker ? ' holding-row-clickable' : ''}"${
              hasTicker
                ? ` data-holding-chart-symbol="${escapeHtml(h.symbol)}" data-holding-chart-name="${escapeHtml(h.name || h.symbol)}" title="Click to open ${escapeHtml(h.symbol)} 2Y chart"`
                : ''
            }>
              <span class="holding-rank mono">${idx + 1}</span>
              <div class="holding-info">
                <div class="holding-head">
                  ${hasTicker ? `<span class="holding-symbol mono">${escapeHtml(h.symbol)}</span>` : ''}
                  <span class="holding-name">${escapeHtml(h.name || h.symbol || 'Component')}</span>
                </div>
                <div class="holding-bar-track">
                  <div class="holding-bar-fill" style="width:${barWidth}%"></div>
                </div>
              </div>
              <span class="holding-pct mono">${h.weightPct != null ? `${h.weightPct.toFixed(2)}%` : '--'}</span>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

async function openHoldingsModal(symbol) {
  const sym = String(symbol || '').toUpperCase();
  const etf = (state.data?.etfWatchlist || []).find((w) => String(w.symbol || '').toUpperCase() === sym);
  if (!etf) return;

  activeHoldingsSymbol = sym;
  holdingsModalEls.symbol.textContent = sym;
  holdingsModalEls.title.textContent = `${etf.name || sym} — Largest Components`;

  holdingsModalEls.backdrop.classList.add('open');
  holdingsModalEls.backdrop.setAttribute('aria-hidden', 'false');
  holdingsModalEls.modal.classList.add('open');
  holdingsModalEls.modal.setAttribute('aria-hidden', 'false');

  const hasCachedHoldings = Array.isArray(etf.holdings) && etf.holdings.length > 0;
  if (hasCachedHoldings || location.protocol === 'file:') {
    renderHoldingsContent(etf);
    return;
  }

  holdingsModalEls.meta.innerHTML = '';
  holdingsModalEls.meta.hidden = true;
  holdingsModalEls.summary.hidden = true;
  holdingsModalEls.body.innerHTML = `
    <div class="holdings-loading">
      <span class="drawer-spinner" aria-hidden="true"></span>
      <span>Loading top holdings for ${escapeHtml(sym)}…</span>
    </div>
  `;

  try {
    const res = await fetch(`/api/etf/holdings?symbol=${encodeURIComponent(sym)}`);
    const payload = await res.json();
    if (!res.ok || !payload.ok) throw new Error(payload.error || 'Could not load holdings');
    if (activeHoldingsSymbol !== sym) return;
    Object.assign(etf, payload.data);
    renderHoldingsContent(etf);
  } catch (err) {
    if (activeHoldingsSymbol !== sym) return;
    holdingsModalEls.body.innerHTML = `<div class="holdings-empty">Could not load holdings: ${escapeHtml(err.message)}</div>`;
  }
}

function closeHoldingsModal() {
  activeHoldingsSymbol = null;
  holdingsModalEls.backdrop.classList.remove('open');
  holdingsModalEls.backdrop.setAttribute('aria-hidden', 'true');
  holdingsModalEls.modal.classList.remove('open');
  holdingsModalEls.modal.setAttribute('aria-hidden', 'true');
}

holdingsModalEls.closeBtn.addEventListener('click', closeHoldingsModal);
holdingsModalEls.backdrop.addEventListener('click', closeHoldingsModal);
holdingsModalEls.body.addEventListener('click', (e) => {
  const row = e.target.closest('[data-holding-chart-symbol]');
  if (!row) return;
  const symbol = row.dataset.holdingChartSymbol;
  const name = row.dataset.holdingChartName || symbol;
  closeHoldingsModal();
  openChartDrawer({
    symbol,
    name,
    category: 'ETF Component',
    unit: 'usd',
  });
});

document.addEventListener('click', handleChartTrigger);
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const trigger = e.target.closest('[data-chart-symbol]');
  if (!trigger || e.target.closest('button, a, input')) return;
  e.preventDefault();
  openChartDrawer({
    symbol: trigger.dataset.chartSymbol,
    name: trigger.dataset.chartName,
    category: trigger.dataset.chartCategory || 'Asset',
    unit: trigger.dataset.chartUnit || 'plain',
    exchange: trigger.dataset.chartExchange || '',
  });
});

/* =========================================================
   Live Desk UX: Market Session, Feed Health, Auto-Refresh,
   News Search & Keyboard Shortcuts
   ========================================================= */
function renderMarketSession(data) {
  if (!els.marketSessionPill || !els.marketSessionText) return;
  const rawState = String(
    data?.indices?.sp500?.marketState || data?.indices?.nasdaq?.marketState || 'CLOSED'
  ).toUpperCase();

  els.marketSessionPill.classList.remove('is-open', 'is-extended');
  if (rawState === 'REGULAR') {
    els.marketSessionPill.classList.add('is-open');
    els.marketSessionText.textContent = 'US Open';
    els.marketSessionPill.title = 'U.S. regular trading session is live';
  } else if (rawState === 'PRE' || rawState === 'PREPRE') {
    els.marketSessionPill.classList.add('is-extended');
    els.marketSessionText.textContent = 'Pre-Market';
    els.marketSessionPill.title = 'U.S. pre-market extended hours';
  } else if (rawState === 'POST' || rawState === 'POSTPOST') {
    els.marketSessionPill.classList.add('is-extended');
    els.marketSessionText.textContent = 'After-Hours';
    els.marketSessionPill.title = 'U.S. after-hours extended trading';
  } else {
    els.marketSessionText.textContent = 'US Closed';
    els.marketSessionPill.title = 'U.S. equity markets are currently closed';
  }
}

function renderFeedHealth(data) {
  const errors = data?.meta?.errors || [];
  const hasErrors = errors.length > 0;

  if (els.statusDot) {
    els.statusDot.classList.toggle('warn', hasErrors);
  }
  if (els.healthWarnBadge) {
    els.healthWarnBadge.textContent = String(errors.length);
    els.healthWarnBadge.hidden = !hasErrors;
  }
  if (els.healthPopoverState) {
    els.healthPopoverState.textContent = hasErrors ? `${errors.length} warning(s)` : 'All healthy';
    els.healthPopoverState.className = `health-popover-state mono ${hasErrors ? 'neg' : 'pos'}`;
  }
  if (els.healthPopoverMeta) {
    els.healthPopoverMeta.innerHTML = `
      <span>Market feeds: <strong>${escapeHtml(fmtTimestamp(data?.meta?.lastMarketRefresh))}</strong></span>
      <span>Curated brief: <strong>${escapeHtml(fmtTimestamp(data?.meta?.lastCuratedRefresh))}</strong></span>
    `;
  }
  if (els.healthPopoverList) {
    if (!hasErrors) {
      els.healthPopoverList.innerHTML = `<div class="health-ok-row">✓ All Yahoo Finance, CNN, Nasdaq, Wikipedia, Riksbanken &amp; RSS feeds responded cleanly.</div>`;
    } else {
      els.healthPopoverList.innerHTML = errors
        .map((err) => `<div class="health-err-row">${escapeHtml(err)}</div>`)
        .join('');
    }
  }
}

function setHealthPopoverOpen(open) {
  if (!els.feedHealthPopover || !els.syncStatus) return;
  els.feedHealthPopover.hidden = !open;
  els.syncStatus.setAttribute('aria-expanded', String(open));
}

if (els.syncStatus && els.feedHealthPopover) {
  els.syncStatus.addEventListener('click', (e) => {
    e.stopPropagation();
    setHealthPopoverOpen(els.feedHealthPopover.hidden);
  });

  document.addEventListener('click', (e) => {
    if (
      !els.feedHealthPopover.hidden &&
      !e.target.closest('.health-popover-anchor')
    ) {
      setHealthPopoverOpen(false);
    }
  });
}

// Auto-Refresh (5-minute interval, persisted in localStorage)
const AUTO_REFRESH_INTERVAL_MS = 5 * 60 * 1000;
let autoRefreshTimer = null;
let autoRefreshEnabled = false;

function setAutoRefresh(enabled, { notify = false } = {}) {
  autoRefreshEnabled = Boolean(enabled);
  if (autoRefreshTimer) {
    clearInterval(autoRefreshTimer);
    autoRefreshTimer = null;
  }

  if (els.autoRefreshBtn && els.autoRefreshLabel) {
    els.autoRefreshBtn.classList.toggle('active', autoRefreshEnabled);
    els.autoRefreshBtn.setAttribute('aria-pressed', String(autoRefreshEnabled));
    els.autoRefreshLabel.textContent = autoRefreshEnabled ? 'Auto: 5m' : 'Auto: Off';
  }

  try {
    localStorage.setItem('autoRefreshEnabled', autoRefreshEnabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }

  if (autoRefreshEnabled) {
    autoRefreshTimer = setInterval(() => {
      if (document.hidden || els.refreshBtn.disabled || location.protocol === 'file:') return;
      handleManualRefresh();
    }, AUTO_REFRESH_INTERVAL_MS);
  }

  if (notify) {
    showToast(autoRefreshEnabled ? 'Auto-refresh enabled (every 5 min).' : 'Auto-refresh paused.');
  }
}

if (els.autoRefreshBtn) {
  els.autoRefreshBtn.addEventListener('click', () => {
    if (location.protocol === 'file:') {
      showToast('Start server.mjs (or start-dashboard.bat) to use auto-refresh.');
      return;
    }
    setAutoRefresh(!autoRefreshEnabled, { notify: true });
  });

  try {
    if (localStorage.getItem('autoRefreshEnabled') === '1' && location.protocol !== 'file:') {
      setAutoRefresh(true);
    }
  } catch {
    // ignore
  }
}

// News Keyword Search
if (els.newsSearchInput) {
  const syncSearch = () => {
    state.newsQuery = els.newsSearchInput.value;
    if (els.newsSearchClear) {
      els.newsSearchClear.hidden = !state.newsQuery;
    }
    renderNews();
  };

  els.newsSearchInput.addEventListener('input', syncSearch);
  if (els.newsSearchClear) {
    els.newsSearchClear.addEventListener('click', () => {
      els.newsSearchInput.value = '';
      syncSearch();
      els.newsSearchInput.focus();
    });
  }
}

// Global Keyboard Shortcuts: R (refresh), / (news search), Esc (close popover / clear search)
document.addEventListener('keydown', (e) => {
  const tag = (e.target?.tagName || '').toLowerCase();
  const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable;

  if (e.key === 'Escape') {
    if (els.feedHealthPopover && !els.feedHealthPopover.hidden) {
      setHealthPopoverOpen(false);
    }
    if (document.activeElement === els.newsSearchInput) {
      if (els.newsSearchInput.value) {
        els.newsSearchInput.value = '';
        state.newsQuery = '';
        if (els.newsSearchClear) els.newsSearchClear.hidden = true;
        renderNews();
      } else {
        els.newsSearchInput.blur();
      }
    }
    return;
  }

  if (isTyping || e.ctrlKey || e.metaKey || e.altKey) return;

  if (e.key === 'r' || e.key === 'R') {
    if (!drawerState.open && !activeAlertSymbol && !els.refreshBtn.disabled) {
      e.preventDefault();
      handleManualRefresh();
    }
  } else if (e.key === '/') {
    if (!drawerState.open && !activeAlertSymbol && els.newsSearchInput) {
      e.preventDefault();
      const newsPanel = document.getElementById('newsPanel');
      if (newsPanel?.classList.contains('collapsed')) {
        document.getElementById('newsToggleBtn')?.click();
      }
      els.newsSearchInput.focus();
      els.newsSearchInput.select();
    }
  }
});

// ============================================================================
// Equity Screener (bottom of page, Personal Watchlist layout, 2-stage loading)
// ============================================================================
const SCREENER_SECTORS = {
  Technology: [
    'Communication Equipment',
    'Computer Hardware',
    'Consumer Electronics',
    'Electronic Components',
    'Electronics & Computer Distribution',
    'Information Technology Services',
    'Scientific & Technical Instruments',
    'Semiconductor Equipment & Materials',
    'Semiconductors',
    'Software - Application',
    'Software - Infrastructure',
    'Solar',
  ],
  Healthcare: [
    'Biotechnology',
    'Diagnostics & Research',
    'Drug Manufacturers - General',
    'Drug Manufacturers - Specialty & Generic',
    'Health Information Services',
    'Healthcare Plans',
    'Medical Care Facilities',
    'Medical Devices',
    'Medical Distribution',
    'Medical Instruments & Supplies',
    'Pharmaceutical Retailers',
  ],
  'Financial Services': [
    'Asset Management',
    'Banks - Diversified',
    'Banks - Regional',
    'Capital Markets',
    'Credit Services',
    'Financial Conglomerates',
    'Financial Data & Stock Exchanges',
    'Insurance - Diversified',
    'Insurance - Life',
    'Insurance - Property & Casualty',
    'Insurance - Reinsurance',
    'Insurance - Specialty',
    'Insurance Brokers',
    'Mortgage Finance',
    'Shell Companies',
  ],
  'Consumer Cyclical': [
    'Apparel Manufacturing',
    'Apparel Retail',
    'Auto & Truck Dealerships',
    'Auto Manufacturers',
    'Auto Parts',
    'Department Stores',
    'Footwear & Accessories',
    'Furnishings, Fixtures & Appliances',
    'Gambling',
    'Home Improvement Retail',
    'Internet Retail',
    'Leisure',
    'Lodging',
    'Luxury Goods',
    'Packaging & Containers',
    'Personal Services',
    'Recreational Vehicles',
    'Residential Construction',
    'Resorts & Casinos',
    'Restaurants',
    'Specialty Retail',
    'Textile Manufacturing',
    'Travel Services',
  ],
  'Communication Services': [
    'Advertising Agencies',
    'Broadcasting',
    'Electronic Gaming & Multimedia',
    'Entertainment',
    'Internet Content & Information',
    'Publishing',
    'Telecom Services',
  ],
  Industrials: [
    'Aerospace & Defense',
    'Airlines',
    'Airports & Air Services',
    'Building Products & Equipment',
    'Business Equipment & Supplies',
    'Conglomerates',
    'Consulting Services',
    'Electrical Equipment & Parts',
    'Engineering & Construction',
    'Farm & Heavy Construction Machinery',
    'Industrial Distribution',
    'Infrastructure Operations',
    'Integrated Freight & Logistics',
    'Marine Shipping',
    'Metal Fabrication',
    'Pollution & Treatment Controls',
    'Railroads',
    'Rental & Leasing Services',
    'Security & Protection Services',
    'Specialty Business Services',
    'Specialty Industrial Machinery',
    'Staffing & Employment Services',
    'Tools & Accessories',
    'Trucking',
    'Waste Management',
  ],
  'Consumer Defensive': [
    'Beverages - Brewers',
    'Beverages - Non-Alcoholic',
    'Beverages - Wineries & Distilleries',
    'Confectioners',
    'Discount Stores',
    'Education & Training Services',
    'Farm Products',
    'Food Distribution',
    'Grocery Stores',
    'Household & Personal Products',
    'Packaged Foods',
    'Tobacco',
  ],
  Energy: [
    'Oil & Gas Drilling',
    'Oil & Gas E&P',
    'Oil & Gas Equipment & Services',
    'Oil & Gas Integrated',
    'Oil & Gas Midstream',
    'Oil & Gas Refining & Marketing',
    'Thermal Coal',
    'Uranium',
  ],
  'Basic Materials': [
    'Agricultural Inputs',
    'Aluminum',
    'Building Materials',
    'Chemicals',
    'Coking Coal',
    'Copper',
    'Gold',
    'Lumber & Wood Production',
    'Other Industrial Metals & Mining',
    'Other Precious Metals & Mining',
    'Paper & Paper Products',
    'Silver',
    'Specialty Chemicals',
    'Steel',
  ],
  'Real Estate': [
    'REIT - Diversified',
    'REIT - Healthcare Facilities',
    'REIT - Hotel & Motel',
    'REIT - Industrial',
    'REIT - Mortgage',
    'REIT - Office',
    'REIT - Residential',
    'REIT - Retail',
    'REIT - Specialty',
    'Real Estate - Development',
    'Real Estate - Diversified',
    'Real Estate Services',
  ],
  Utilities: [
    'Utilities - Diversified',
    'Utilities - Independent Power Producers',
    'Utilities - Regulated Electric',
    'Utilities - Regulated Gas',
    'Utilities - Regulated Water',
    'Utilities - Renewable',
  ],
};

const screenerState = {
  items: [],
  total: 0,
  offset: 0,
  limit: 20,
  loading: false,
  hydrating: false,
  hasSearched: false,
  error: null,
  sort: { key: 'marketCap', dir: 'desc' },
  runId: 0,
  lastParams: null,
};

const screenerEls = {
  form: document.getElementById('screenerForm'),
  mcapMode: document.getElementById('screenerMcapMode'),
  mcapInputs: document.getElementById('screenerMcapInputs'),
  mcapValueLabel: document.getElementById('screenerMcapValueLabel'),
  mcapMin: document.getElementById('screenerMcapMin'),
  mcapMax: document.getElementById('screenerMcapMax'),
  mcapSep: document.getElementById('screenerMcapSep'),
  mcapUnit: document.getElementById('screenerMcapUnit'),
  sector: document.getElementById('screenerSector'),
  industry: document.getElementById('screenerIndustry'),
  region: document.getElementById('screenerRegion'),
  limit: document.getElementById('screenerLimit'),
  runBtn: document.getElementById('screenerRunBtn'),
  resetBtn: document.getElementById('screenerResetBtn'),
  count: document.getElementById('screenerCount'),
  stamp: document.getElementById('screenerStamp'),
  status: document.getElementById('screenerStatus'),
  body: document.getElementById('screenerBody'),
  footer: document.getElementById('screenerFooter'),
  matchSummary: document.getElementById('screenerMatchSummary'),
  prevBtn: document.getElementById('screenerPrevBtn'),
  nextBtn: document.getElementById('screenerNextBtn'),
};

function fmtMarketCap(val) {
  if (val == null || !Number.isFinite(Number(val))) return '--';
  const n = Number(val);
  if (n >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(n >= 1e11 ? 0 : 1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(0)}M`;
  return `$${fmtNum(n, 0)}`;
}

const EXCHANGE_LABELS = {
  NYQ: 'NYSE',
  NMS: 'NasdaqGS',
  NGM: 'NasdaqGM',
  NCM: 'NasdaqCM',
  STO: 'Stockholm',
  LSE: 'LSE',
  GER: 'XETRA',
  FRA: 'Frankfurt',
  TOR: 'TSX',
  VAN: 'TSXV',
  PCX: 'NYSE Arca',
  ASE: 'NYSE Amex',
  PNK: 'OTC',
  OQX: 'OTC',
  OQB: 'OTC',
};

function fmtExchange(raw) {
  const s = String(raw || '').trim();
  if (!s) return '--';
  return EXCHANGE_LABELS[s] || s;
}

function buildExchangeBadge(raw) {
  const label = fmtExchange(raw);
  if (label === '--') return `<span class="wl-exchange-empty mono">--</span>`;
  return `<span class="wl-exchange-pill mono" title="${escapeHtml(String(raw || label))}">${escapeHtml(label)}</span>`;
}

function populateScreenerSectors() {
  if (!screenerEls.sector) return;
  const sectors = Object.keys(SCREENER_SECTORS);
  screenerEls.sector.innerHTML =
    `<option value="">All Sectors</option>` +
    sectors.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
  populateScreenerIndustries('');
}

function populateScreenerIndustries(selectedSector) {
  if (!screenerEls.industry) return;
  const prevVal = screenerEls.industry.value;
  if (selectedSector && SCREENER_SECTORS[selectedSector]) {
    const list = SCREENER_SECTORS[selectedSector];
    screenerEls.industry.innerHTML =
      `<option value="">All Industries</option>` +
      list.map((ind) => `<option value="${escapeHtml(ind)}">${escapeHtml(ind)}</option>`).join('');
    if (list.includes(prevVal)) {
      screenerEls.industry.value = prevVal;
    }
  } else {
    const groups = Object.entries(SCREENER_SECTORS)
      .map(
        ([sec, inds]) =>
          `<optgroup label="${escapeHtml(sec)}">${inds
            .map((ind) => `<option value="${escapeHtml(ind)}">${escapeHtml(ind)}</option>`)
            .join('')}</optgroup>`
      )
      .join('');
    screenerEls.industry.innerHTML = `<option value="">All Industries</option>${groups}`;
    if (prevVal) screenerEls.industry.value = prevVal;
  }
}

function syncScreenerMcapControls() {
  if (!screenerEls.mcapMode) return;
  const mode = screenerEls.mcapMode.value;
  const disabled = mode === 'any';
  screenerEls.mcapInputs.classList.toggle('is-disabled', disabled);

  if (mode === 'above') {
    screenerEls.mcapValueLabel.textContent = 'Min Cap';
    screenerEls.mcapMin.hidden = false;
    screenerEls.mcapSep.hidden = true;
    screenerEls.mcapMax.hidden = true;
    screenerEls.mcapMin.placeholder = 'Min';
  } else if (mode === 'below') {
    screenerEls.mcapValueLabel.textContent = 'Max Cap';
    screenerEls.mcapMin.hidden = true;
    screenerEls.mcapSep.hidden = true;
    screenerEls.mcapMax.hidden = false;
    screenerEls.mcapMax.placeholder = 'Max';
    if (!screenerEls.mcapMax.value) screenerEls.mcapMax.value = '10';
  } else if (mode === 'between') {
    screenerEls.mcapValueLabel.textContent = 'Cap Range';
    screenerEls.mcapMin.hidden = false;
    screenerEls.mcapSep.hidden = false;
    screenerEls.mcapMax.hidden = false;
    screenerEls.mcapMin.placeholder = 'Min';
    screenerEls.mcapMax.placeholder = 'Max';
    if (!screenerEls.mcapMin.value) screenerEls.mcapMin.value = '2';
    if (!screenerEls.mcapMax.value) screenerEls.mcapMax.value = '50';
  } else {
    screenerEls.mcapValueLabel.textContent = 'Cap Filter';
    screenerEls.mcapMin.hidden = false;
    screenerEls.mcapSep.hidden = true;
    screenerEls.mcapMax.hidden = true;
  }
}

function setScreenerStatus(text) {
  if (!screenerEls.status) return;
  if (!text) {
    screenerEls.status.hidden = true;
    screenerEls.status.textContent = '';
  } else {
    screenerEls.status.hidden = false;
    screenerEls.status.textContent = text;
  }
}

function renderScreenerTable() {
  if (!screenerEls.body) return;
  const items = screenerState.items || [];
  if (screenerEls.count) {
    screenerEls.count.textContent = screenerState.hasSearched ? String(screenerState.total) : '0';
  }

  if (screenerState.loading) {
    screenerEls.body.innerHTML = `<tr><td colspan="13"><div class="empty-state">Screening equities on Yahoo Finance…</div></td></tr>`;
    if (screenerEls.footer) screenerEls.footer.hidden = true;
    return;
  }

  if (screenerState.error) {
    screenerEls.body.innerHTML = `<tr><td colspan="13"><div class="empty-state neg">${escapeHtml(screenerState.error)}</div></td></tr>`;
    if (screenerEls.footer) screenerEls.footer.hidden = true;
    return;
  }

  if (!screenerState.hasSearched) {
    screenerEls.body.innerHTML = `<tr><td colspan="13"><div class="empty-state">Choose filters above and click <strong>Search</strong> to screen stocks.</div></td></tr>`;
    if (screenerEls.footer) screenerEls.footer.hidden = true;
    return;
  }

  if (!items.length) {
    screenerEls.body.innerHTML = `<tr><td colspan="13"><div class="empty-state">No stocks matched these filters. Try widening your market cap range or clearing the industry filter.</div></td></tr>`;
    if (screenerEls.footer) screenerEls.footer.hidden = true;
    return;
  }

  const watchlistSet = new Set((state.data?.watchlist || []).map((w) => String(w.symbol || '').toUpperCase()));
  let list = items.map((w) => {
    const pctFrom52WHigh =
      w.pctFrom52WHigh != null
        ? w.pctFrom52WHigh
        : w.fiftyTwoWeekHigh && w.price != null
        ? Number((((w.price - w.fiftyTwoWeekHigh) / w.fiftyTwoWeekHigh) * 100).toFixed(2))
        : null;
    return { ...w, pctFrom52WHigh, trend30DPct: calcTrend30DPct(w.history) };
  });

  const { key, dir } = screenerState.sort;
  if (key) {
    list.sort((a, b) => {
      if (key === 'symbol' || key === 'exchange') {
        const av = key === 'exchange' ? fmtExchange(a.exchange) : String(a.symbol || '');
        const bv = key === 'exchange' ? fmtExchange(b.exchange) : String(b.symbol || '');
        const cmp = av.localeCompare(bv);
        return dir === 'asc' ? cmp : -cmp;
      }
      const av = a[key] ?? -999999999999999;
      const bv = b[key] ?? -999999999999999;
      return dir === 'asc' ? av - bv : bv - av;
    });
  }

  document.querySelectorAll('#screenerTable th.sortable').forEach((th) => {
    const active = th.dataset.sort === key;
    th.classList.toggle('sorted', active);
    th.dataset.dir = active ? dir : '';
  });

  const shimmerCell = `<span class="screener-shimmer" aria-hidden="true"></span>`;

  screenerEls.body.innerHTML = list
    .map((w) => {
      const inWatchlist = watchlistSet.has(w.symbol);
      const pendingHist = !w.historyLoaded && screenerState.hydrating;
      const cell1W = pendingHist ? shimmerCell : fmtSignedPct(w.change1WPct);
      const cell1M = pendingHist ? shimmerCell : fmtSignedPct(w.change1MPct);
      const cellYTD = pendingHist ? shimmerCell : fmtSignedPct(w.changeYTDPct);
      const cell1Y = pendingHist ? shimmerCell : fmtSignedPct(w.change1YPct);
      const cell5Y = pendingHist ? shimmerCell : fmtSignedPct(w.change5YPct);
      const sparkHtml = pendingHist
        ? `<span class="screener-shimmer screener-shimmer-spark" aria-hidden="true"></span>`
        : buildInlineSparklineSvg(w.history, (w.change1MPct ?? w.change1DPct ?? 0) >= 0, `scr-${w.symbol}`);

      return `
      <tr
        data-chart-symbol="${escapeHtml(w.symbol)}"
        data-chart-name="${escapeHtml(w.name || w.symbol)}"
        data-chart-category="Screener"
        data-chart-unit="usd"
        data-chart-exchange="${escapeHtml(w.exchange || '')}"
        tabindex="0"
      >
        <td>
          <div class="wl-ticker-cell">
            <div class="wl-symbol-row">
              <span class="wl-symbol mono">${escapeHtml(w.symbol)}</span>
            </div>
            <span class="wl-name" title="${escapeHtml(w.name || '')}">${escapeHtml(w.name || '')}</span>
          </div>
        </td>
        <td class="wl-exchange-cell">${buildExchangeBadge(w.exchange)}</td>
        <td class="num mono screener-mcap-cell">${fmtMarketCap(w.marketCap)}</td>
        <td class="num mono">$${fmtNum(w.price, 2)}</td>
        <td class="num mono ${dirClass(w.change1DPct)}">${fmtSignedPct(w.change1DPct)}</td>
        <td class="num mono ${pendingHist ? '' : dirClass(w.change1WPct)}">${cell1W}</td>
        <td class="num mono ${pendingHist ? '' : dirClass(w.change1MPct)}">${cell1M}</td>
        <td class="num mono ${pendingHist ? '' : dirClass(w.changeYTDPct)}">${cellYTD}</td>
        <td class="num mono ${pendingHist ? '' : dirClass(w.change1YPct)}">${cell1Y}</td>
        <td class="num mono ${pendingHist ? '' : dirClass(w.change5YPct)}">${cell5Y}</td>
        <td>${buildRange52Cell(w)}</td>
        <td><div class="wl-spark" title="${w.trend30DPct != null ? `30-session change: ${fmtSignedPct(w.trend30DPct)}` : ''}">${sparkHtml}</div></td>
        <td class="num">
          <button
            type="button"
            class="screener-add-btn ${inWatchlist ? 'in-watchlist' : ''}"
            data-screener-add="${escapeHtml(w.symbol)}"
            ${inWatchlist ? 'disabled' : ''}
            title="${inWatchlist ? `${escapeHtml(w.symbol)} is in your Personal Watchlist` : `Add ${escapeHtml(w.symbol)} to Personal Watchlist`}"
            aria-label="${inWatchlist ? `${escapeHtml(w.symbol)} already in watchlist` : `Add ${escapeHtml(w.symbol)} to watchlist`}"
          >${inWatchlist ? '✓' : '+'}</button>
        </td>
      </tr>
    `;
    })
    .join('');

  if (screenerEls.footer) {
    const start = screenerState.offset + 1;
    const end = screenerState.offset + items.length;
    screenerEls.matchSummary.textContent = `Showing ${start}–${end} of ${screenerState.total.toLocaleString('en-US')} matches`;
    screenerEls.prevBtn.disabled = screenerState.offset <= 0 || screenerState.loading;
    screenerEls.nextBtn.disabled = end >= screenerState.total || screenerState.loading;
    screenerEls.footer.hidden = false;
  }
}

function buildScreenerQueryParams(offset = 0) {
  const mode = screenerEls.mcapMode.value;
  const mult = screenerEls.mcapUnit.value === 'M' ? 1e6 : 1e9;
  const rawMin = screenerEls.mcapMin.value.trim();
  const rawMax = screenerEls.mcapMax.value.trim();
  const mcapMin = rawMin !== '' && Number.isFinite(Number(rawMin)) ? Number(rawMin) * mult : null;
  const mcapMax = rawMax !== '' && Number.isFinite(Number(rawMax)) ? Number(rawMax) * mult : null;

  if (mode === 'between' && (mcapMin == null || mcapMax == null || mcapMax <= mcapMin)) {
    throw new Error('For "Between", enter a Max market cap greater than Min.');
  }
  if (mode === 'above' && mcapMin == null) {
    throw new Error('Enter a minimum market cap value.');
  }
  if (mode === 'below' && (mcapMax == null || mcapMax <= 0)) {
    throw new Error('Enter a maximum market cap greater than 0.');
  }

  return {
    mcapMode: mode,
    mcapMin,
    mcapMax,
    sector: screenerEls.sector.value || '',
    industry: screenerEls.industry.value || '',
    region: screenerEls.region.value || 'us',
    limit: Number(screenerEls.limit.value) || 20,
    offset,
  };
}

async function runScreenerSearch(offset = 0) {
  if (location.protocol === 'file:') {
    showToast('Run via start-dashboard.bat (local server) to use the Stock Screener.');
    return;
  }

  let params;
  try {
    params = buildScreenerQueryParams(offset);
  } catch (err) {
    showToast(err.message);
    return;
  }

  const runId = ++screenerState.runId;
  screenerState.loading = true;
  screenerState.hydrating = false;
  screenerState.hasSearched = true;
  screenerState.error = null;
  screenerState.offset = offset;
  screenerState.limit = params.limit;
  screenerState.lastParams = params;
  screenerEls.runBtn.disabled = true;
  setScreenerStatus('Searching…');
  renderScreenerTable();

  try {
    const res = await fetch('/api/screener', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (res.status === 404) {
      throw new Error('Screener endpoint not loaded yet — restart start-dashboard.bat to activate /api/screener.');
    }
    const payload = await res.json().catch(() => null);
    if (runId !== screenerState.runId) return;
    if (!res.ok || !payload?.ok) {
      throw new Error(payload?.error || `Screener request failed (HTTP ${res.status})`);
    }

    screenerState.items = payload.data.items || [];
    screenerState.total = payload.data.total || 0;
    screenerState.offset = payload.data.offset || 0;
    screenerState.loading = false;
    screenerState.hydrating = screenerState.items.length > 0;
    if (screenerEls.stamp) {
      screenerEls.stamp.textContent = `· Screened ${fmtTimestamp(new Date().toISOString())}`;
    }
    renderScreenerTable();

    // Stage 2: hydrate 1W / 1M / YTD / 1Y / 5Y returns and 30D sparklines
    if (screenerState.items.length > 0) {
      setScreenerStatus('Loading trends…');
      const symbols = screenerState.items.map((i) => i.symbol);
      const hRes = await fetch('/api/screener/hydrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbols }),
      });
      const hPayload = await hRes.json();
      if (runId !== screenerState.runId) return;
      if (hRes.ok && hPayload.ok && hPayload.data) {
        screenerState.items = screenerState.items.map((item) => {
          const hist = hPayload.data[item.symbol];
          if (!hist) return { ...item, historyLoaded: true };
          const hi52 = item.fiftyTwoWeekHigh ?? hist.fiftyTwoWeekHigh;
          const lo52 = item.fiftyTwoWeekLow ?? hist.fiftyTwoWeekLow;
          const pctFrom52WHigh =
            item.price != null && hi52 != null && hi52 > 0
              ? Number((((item.price - hi52) / hi52) * 100).toFixed(2))
              : item.pctFrom52WHigh;
          return {
            ...item,
            change1WPct: hist.change1WPct,
            change1MPct: hist.change1MPct,
            changeYTDPct: hist.changeYTDPct,
            change1YPct: hist.change1YPct,
            change5YPct: hist.change5YPct,
            fiftyTwoWeekHigh: hi52,
            fiftyTwoWeekLow: lo52,
            pctFrom52WHigh,
            history: hist.history || [],
            historyLoaded: true,
          };
        });
      }
      screenerState.hydrating = false;
      setScreenerStatus('');
      renderScreenerTable();
    } else {
      setScreenerStatus('');
    }
  } catch (err) {
    if (runId !== screenerState.runId) return;
    screenerState.loading = false;
    screenerState.hydrating = false;
    screenerState.items = [];
    screenerState.error = err.message || 'Screener request failed';
    setScreenerStatus('');
    renderScreenerTable();
    showToast(`Screener error: ${err.message}`);
  } finally {
    if (runId === screenerState.runId) {
      screenerEls.runBtn.disabled = false;
    }
  }
}

if (screenerEls.form) {
  populateScreenerSectors();
  syncScreenerMcapControls();

  screenerEls.mcapMode.addEventListener('change', syncScreenerMcapControls);
  screenerEls.sector.addEventListener('change', () => {
    populateScreenerIndustries(screenerEls.sector.value);
  });

  screenerEls.form.addEventListener('submit', (e) => {
    e.preventDefault();
    runScreenerSearch(0);
  });

  screenerEls.resetBtn.addEventListener('click', () => {
    screenerEls.mcapMode.value = 'above';
    screenerEls.mcapMin.value = '10';
    screenerEls.mcapMax.value = '';
    screenerEls.mcapUnit.value = 'B';
    screenerEls.sector.value = '';
    populateScreenerIndustries('');
    screenerEls.industry.value = '';
    screenerEls.region.value = 'us';
    screenerEls.limit.value = '20';
    syncScreenerMcapControls();
    screenerState.runId++;
    screenerState.items = [];
    screenerState.total = 0;
    screenerState.offset = 0;
    screenerState.hasSearched = false;
    screenerState.error = null;
    screenerState.loading = false;
    screenerState.hydrating = false;
    screenerState.sort = { key: 'marketCap', dir: 'desc' };
    setScreenerStatus('');
    renderScreenerTable();
  });

  screenerEls.prevBtn.addEventListener('click', () => {
    const prevOffset = Math.max(0, screenerState.offset - screenerState.limit);
    runScreenerSearch(prevOffset);
  });

  screenerEls.nextBtn.addEventListener('click', () => {
    const nextOffset = screenerState.offset + screenerState.limit;
    if (nextOffset < screenerState.total) {
      runScreenerSearch(nextOffset);
    }
  });

  document.querySelectorAll('#screenerTable th.sortable').forEach((th) => {
    th.addEventListener('click', () => {
      const k = th.dataset.sort;
      if (screenerState.sort.key === k) {
        screenerState.sort.dir = screenerState.sort.dir === 'desc' ? 'asc' : 'desc';
      } else {
        screenerState.sort = { key: k, dir: k === 'symbol' || k === 'exchange' ? 'asc' : 'desc' };
      }
      renderScreenerTable();
    });
  });

  screenerEls.body.addEventListener('click', async (e) => {
    const addBtn = e.target.closest('.screener-add-btn');
    if (!addBtn || addBtn.disabled) return;
    e.stopPropagation();
    const sym = addBtn.dataset.screenerAdd;
    if (!sym) return;
    addBtn.disabled = true;
    addBtn.textContent = '…';
    await updateWatchlist('add', sym, 'stocks');
    renderScreenerTable();
  });
}

loadData();
