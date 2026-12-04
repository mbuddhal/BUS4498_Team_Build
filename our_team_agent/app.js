(() => {
  'use strict';

  const STORAGE_KEY = 'stockbrief.market-reports.v1';
  const DEMO_FIXTURES = {
    AAPL: { company: 'Apple Inc.', price: 278.61, open_price: 276.42, high_price: 280.11, low_price: 275.88, comparison_price: 276.08, after_hours_price: 279.04, after_hours_percent_change: 0.15, percent_change: 0.92, market_status: 'demo_live', copy: 'Price is higher than the previous close. The linked demo context may have contributed, but it does not prove a single cause.', source: 'Synthetic classroom fixture', held: false, contributing_factors: [{ summary: 'Product and services coverage appeared in today’s labeled context.', source_url: 'https://finnhub.io/', published_at: '2026-12-01T16:00:00.000Z', confidence: 'possible' }], headlines: [{ headline: 'Apple fixture: product and services coverage', url: 'https://finnhub.io/' }] },
    MSFT: { company: 'Microsoft Corp.', price: 492.18, open_price: 490.02, high_price: 494.27, low_price: 488.91, comparison_price: 489.77, after_hours_price: 491.76, after_hours_percent_change: -0.09, percent_change: 0.49, market_status: 'demo_live', copy: 'Price is modestly higher than the previous close. The linked demo context is informational and may have contributed.', source: 'Synthetic classroom fixture', held: false, contributing_factors: [{ summary: 'Business and cloud coverage appeared in today’s labeled context.', source_url: 'https://finnhub.io/', published_at: '2026-12-01T16:00:00.000Z', confidence: 'possible' }], headlines: [{ headline: 'Microsoft fixture: business and cloud coverage', url: 'https://finnhub.io/' }] },
    NVDA: { company: 'NVIDIA Corp.', price: 183.42, open_price: 186.10, high_price: 187.33, low_price: 181.25, comparison_price: 185.64, after_hours_price: 182.97, after_hours_percent_change: -0.25, percent_change: -1.20, market_status: 'demo_live', copy: 'The price moved lower. The cause question is held because the supplied context does not prove a cause.', source: 'Synthetic classroom fixture · no causal source', held: true, headlines: [] },
    AVGO: { company: 'Broadcom Inc.', price: 401.26, open_price: 398.84, high_price: 405.11, low_price: 396.72, comparison_price: 397.58, after_hours_price: 402.11, after_hours_percent_change: 0.21, percent_change: 0.93, market_status: 'demo_live', copy: 'Price is higher than the previous close. The linked demo context may have contributed, but it does not prove a single cause.', source: 'Synthetic classroom fixture', held: false, contributing_factors: [{ summary: 'Semiconductor and infrastructure coverage appeared in today’s labeled context.', source_url: 'https://finnhub.io/', published_at: '2026-12-01T16:00:00.000Z', confidence: 'possible' }], headlines: [{ headline: 'Broadcom fixture: semiconductor and infrastructure coverage', url: 'https://finnhub.io/' }] },
    MU: { company: 'Micron Technology, Inc.', price: 238.47, open_price: 235.91, high_price: 241.08, low_price: 234.66, comparison_price: 236.12, after_hours_price: 239.18, after_hours_percent_change: 0.30, percent_change: 1.00, market_status: 'demo_live', copy: 'Price is higher than the previous close. The linked demo context is informational and may have contributed.', source: 'Synthetic classroom fixture', held: false, contributing_factors: [{ summary: 'Memory and semiconductor coverage appeared in today’s labeled context.', source_url: 'https://finnhub.io/', published_at: '2026-12-01T16:00:00.000Z', confidence: 'possible' }], headlines: [{ headline: 'Micron fixture: memory and semiconductor coverage', url: 'https://finnhub.io/' }] },
    TSLA: { company: 'Tesla, Inc.', price: 446.38, open_price: 449.20, high_price: 453.17, low_price: 441.05, comparison_price: 451.62, after_hours_price: 444.91, after_hours_percent_change: -0.33, percent_change: -1.16, market_status: 'demo_live', copy: 'The price moved lower. The cause question is held because the supplied context does not prove a cause.', source: 'Synthetic classroom fixture · no causal source', held: true, headlines: [] },
  };
  const DEFAULT_STATE = { watchlist: { symbols: [] }, paused: false, runs: [], lessons: [], reports: [] };
  const TICKER_SUGGESTIONS = [
    ['AAPL', 'Apple'], ['MSFT', 'Microsoft'], ['NVDA', 'NVIDIA'], ['TSLA', 'Tesla'],
    ['AMZN', 'Amazon'], ['GOOGL', 'Alphabet'], ['META', 'Meta Platforms'], ['AMD', 'Advanced Micro Devices'],
    ['AVGO', 'Broadcom'], ['MU', 'Micron Technology'], ['NFLX', 'Netflix'], ['SPY', 'SPDR S&P 500 ETF'],
    ['QQQ', 'Invesco QQQ ETF'], ['JPM', 'JPMorgan Chase'], ['COST', 'Costco'], ['V', 'Visa']
  ].map(([symbol, name]) => ({ symbol, name }));
  const config = window.STOCKBRIEF_CONFIG || { mode: 'demo' };
  const params = new URLSearchParams(window.location.search);
  const liveMode = params.get('mode') === 'live' || config.mode === 'live';
  const client = liveMode && window.supabase?.createClient && config.supabaseUrl && config.supabasePublishableKey
    ? window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey)
    : null;
  const $ = (selector) => document.querySelector(selector);
  const symbolsInput = $('#symbols');
  const tickerSuggestions = $('#ticker-suggestions');
  const runKeyInput = $('#run-key');
  const briefingList = $('#briefing-list');
  const reviewCallout = $('#review-callout');
  const pauseButton = $('#pause-button');
  const runButton = $('#run-button');
  const previousButton = $('#previous-button');
  const downloadButton = $('#download-button');
  const scheduleButton = $('#schedule-button');
  const emailActionSelect = $('#email-action-select');
  const reviewDialog = $('#review-dialog');
  const reviewButton = $('#review-button');
  const viewTabs = $('#view-tabs');
  const marketTab = $('#market-tab');
  const reviewerTab = $('#reviewer-tab');
  const marketWorkspace = $('#market-workspace');
  const reviewerConsole = $('#reviewer-console');
  const reviewerPanel = $('#reviewer-panel');
  const reviewerQueue = $('#reviewer-queue');
  const reviewerStatus = $('#reviewer-status');
  const reviewerRefresh = $('#reviewer-refresh');
  const dialogEvidence = $('#dialog-evidence');
  const authForm = $('#auth-form');
  const authMessage = $('#auth-message');
  const watchlistMessage = $('#watchlist-message');
  const authState = $('#auth-state');
  const signoutButton = $('#signout-button');
  const createAccountButton = $('#create-account-button');
  const anonymousButton = $('#anonymous-button');
  const resetButton = $('#reset-button');
  const tickerRail = $('#ticker-rail');
  const signinScreen = $('#signin-screen');
  const workspaceScreen = $('#workspace');
  const DEMO_ENTRY_KEY = 'stockbrief.demo-entered';
  let demoEntered = sessionStorage.getItem(DEMO_ENTRY_KEY) === '1';
  let selectedSymbol = params.get('symbol');
  let displayedSymbol = null;
  let state = loadState();
  let currentUser = null;
  let skillContract = null;
  let selectedReviewSymbol = null;
  let selectedReviewPacket = null;
  let selectedReviewGroup = null;
  let reviewerAccess = false;
  let reviewerQueueState = [];
  let activeView = 'market';
  let refreshingRun = false;
  let tickerSearchTimer = null;
  let tickerSearchRequest = 0;
  const tickerSearchCache = new Map();

  function cloneDefaultState() { return JSON.parse(JSON.stringify(DEFAULT_STATE)); }
  function storageKeyFor(userId = null) { return liveMode ? `${STORAGE_KEY}.${userId || 'signed-out'}` : `${STORAGE_KEY}.demo`; }
  function loadState(storageKey = storageKeyFor()) {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
      return saved ? { ...cloneDefaultState(), ...saved, watchlist: { ...cloneDefaultState().watchlist, ...(saved.watchlist || {}) } } : cloneDefaultState();
    } catch { return cloneDefaultState(); }
  }
  function persistState() { localStorage.setItem(storageKeyFor(currentUser?.id || null), JSON.stringify(state)); }
  function setText(selector, value) { const node = $(selector); if (node) node.textContent = String(value); }
  function setTone(selector, isError) { const node = $(selector); if (node) node.classList.toggle('error-message', Boolean(isError)); }
  function setWatchlistMessage(message, isError = false) { setText('#watchlist-message', message); setTone('#watchlist-message', isError); }
  function setRunStatus(message, isError = false) { setText('#run-status', message); setTone('#run-status', isError); setWatchlistMessage(message, isError); }
  function normalizedSymbols() { return symbolsInput.value.split(',').map((value) => value.trim().toUpperCase()).filter(Boolean).slice(0, 20); }
  function invalidSymbols(symbols) {
    const malformed = symbols.filter((symbol) => !/^[A-Z][A-Z0-9.\-]{0,9}$/.test(symbol));
    if (liveMode) return malformed;
    return Array.from(new Set([...malformed, ...symbols.filter((symbol) => !Object.prototype.hasOwnProperty.call(DEMO_FIXTURES, symbol))]));
  }
  function invalidTickerMessage(symbols) { return `One or more tickers are invalid: ${symbols.join(', ')}. Double-check what you've entered.`; }
  function friendlyReportError(error) {
    const detail = `${error?.code || ''} ${error?.message || ''}`.toLowerCase();
    if (detail.includes('invalid_symbols') || detail.includes('market_data_unavailable') || detail.includes('finnhub_invalid_quote') || detail.includes('unsupported')) return 'One or more tickers are invalid. Double-check what you\'ve entered.';
    if (detail.includes('authentication_required') || detail.includes('invalid_session')) return 'Sign in or continue anonymously before running a report.';
    return `Report failed safely: ${error?.message || 'check Supabase and provider settings.'}`;
  }
  function formatDate(value) { return value ? new Date(value).toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }) : 'Unavailable'; }
  function formatMoney(value) { if (value === null || value === undefined || value === '') return '—'; const numeric = Number(value); return Number.isFinite(numeric) ? `$${numeric.toFixed(2)}` : '—'; }
  function formatPercent(value) { return Number.isFinite(Number(value)) ? `${Number(value) >= 0 ? '+' : ''}${Number(value).toFixed(2)}%` : '—'; }
  function makeNode(tag, className, value) { const node = document.createElement(tag); if (className) node.className = className; if (value !== undefined) node.textContent = value; return node; }
  function activeTickerToken() { return symbolsInput.value.split(',').at(-1).trim().toUpperCase(); }
  function hideTickerSuggestions() {
    if (tickerSearchTimer) clearTimeout(tickerSearchTimer);
    tickerSearchTimer = null;
    tickerSearchRequest += 1;
    if (!tickerSuggestions) return;
    tickerSuggestions.hidden = true;
    tickerSuggestions.replaceChildren();
  }
  function chooseTickerSuggestion(symbol) {
    const parts = symbolsInput.value.split(',');
    parts[parts.length - 1] = ` ${symbol}`;
    symbolsInput.value = parts.join(',').replace(/^\s+/, '').replace(/,\s*,/g, ', ');
    symbolsInput.focus();
    setWatchlistMessage('');
    hideTickerSuggestions();
  }
  function localTickerMatches(token) {
    return TICKER_SUGGESTIONS.filter((item) => item.symbol.startsWith(token) || item.name.toUpperCase().includes(token)).slice(0, 6);
  }
  function showTickerMatches(matches) {
    if (!tickerSuggestions) return;
    /* Nothing to offer once the typed ticker is the only match: keep the buttons below clear. */
    if (!matches.length || (matches.length === 1 && matches[0].symbol === activeTickerToken())) { hideTickerSuggestions(); return; }
    tickerSuggestions.replaceChildren();
    matches.forEach((item) => {
      const button = makeNode('button', 'ticker-suggestion', '');
      button.type = 'button'; button.setAttribute('role', 'option');
      button.append(makeNode('strong', '', item.symbol), makeNode('span', '', item.name));
      button.addEventListener('mousedown', (event) => event.preventDefault());
      button.addEventListener('click', () => chooseTickerSuggestion(item.symbol));
      tickerSuggestions.append(button);
    });
    tickerSuggestions.hidden = false;
  }
  async function searchFinnhubSymbols(query) {
    const normalized = query.trim().toUpperCase();
    if (tickerSearchCache.has(normalized)) return tickerSearchCache.get(normalized);
    if (!config.functionsUrl) return [];
    const response = await fetch(config.functionsUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: config.supabasePublishableKey || '' },
      body: JSON.stringify({ action: 'symbol_search', query: normalized }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload?.error) throw new Error(payload?.error || `symbol_search_${response.status}`);
    const matches = Array.isArray(payload?.symbols) ? payload.symbols : [];
    tickerSearchCache.set(normalized, matches);
    return matches;
  }
  function renderTickerSuggestions() {
    if (!tickerSuggestions) return;
    const token = activeTickerToken();
    if (!token) { hideTickerSuggestions(); return; }
    const localMatches = localTickerMatches(token);
    showTickerMatches(localMatches);
    if (!liveMode || token.length < 2) return;
    if (tickerSearchTimer) clearTimeout(tickerSearchTimer);
    const requestId = ++tickerSearchRequest;
    tickerSearchTimer = setTimeout(async () => {
      try {
        const matches = await searchFinnhubSymbols(token);
        if (requestId !== tickerSearchRequest || activeTickerToken() !== token) return;
        showTickerMatches(matches.length ? matches : localMatches);
      } catch {
        if (requestId === tickerSearchRequest && activeTickerToken() === token) showTickerMatches(localMatches);
      }
    }, 350);
  }
  function isAnonymous() { return Boolean(currentUser?.is_anonymous); }
  function hasSavedSymbols() { return Array.isArray(state.watchlist.symbols) && state.watchlist.symbols.length > 0; }
  function formMatchesSaved() { return JSON.stringify(normalizedSymbols()) === JSON.stringify(state.watchlist.symbols || []); }
  function packetFor(symbol) {
    const latest = state.runs.at(-1);
    return (latest?.reviewPackets || []).find((packet) => packet.symbol === symbol);
  }

  function isPendingReviewPacket(packet) {
    return !packet?.decision || packet.decision === 'pending' || packet.decision === 'needs_more_evidence';
  }

  function reviewPacketId(packet) {
    return packet?.packetId || packet?.id || null;
  }

  function normalizeReviewPacket(packet) {
    return {
      ...packet,
      packetId: reviewPacketId(packet),
      reason: packet.reason || packet.question || 'Evidence needs review before a contributing factor is included.',
      exceptionType: packet.exceptionType || packet.exception_type || 'unsupported_insight',
      evidenceQuality: packet.evidenceQuality || packet.evidence_quality || 'weak',
      proposedWording: packet.proposedWording || packet.proposed_wording || '',
    };
  }

  function groupReviewPackets(packets = []) {
    const groups = new Map();
    packets.filter(isPendingReviewPacket).forEach((packet) => {
      const symbol = packet.symbol || 'Unknown ticker';
      if (!groups.has(symbol)) groups.set(symbol, { symbol, packets: [] });
      groups.get(symbol).packets.push(normalizeReviewPacket(packet));
    });
    return Array.from(groups.values()).map((group) => ({
      ...group,
      count: group.packets.length,
      exceptionTypes: [...new Set(group.packets.map((packet) => packet.exceptionType).filter(Boolean))],
      reasons: [...new Set(group.packets.map((packet) => packet.reason).filter(Boolean))],
    }));
  }

  function makeLink(className, text, href) {
    const link = makeNode('a', className, text);
    link.href = href; link.target = '_blank'; link.rel = 'noreferrer';
    return link;
  }

  function renderFactors(container, factors = [], held = false) {
    const block = makeNode('section', 'factor-block');
    block.append(makeNode('h4', '', 'Possible contributing factors'));
    if (!Array.isArray(factors) || !factors.length) {
      block.append(makeNode('p', 'factor-empty', held
        ? 'No possible contributing factor is included yet because the available evidence is waiting for human review.'
        : 'No source-backed possible contributing factor was available for this report window.'));
      container.append(block);
      return;
    }
    const list = makeNode('ul', 'factor-list');
    factors.slice(0, 3).forEach((factor) => {
      const li = makeNode('li');
      li.append(makeNode('span', 'factor-text', factor.summary || factor.claim || 'Related market context'));
      const meta = makeNode('span', 'factor-meta');
      if (factor.source_url || factor.url) meta.append(makeLink('news-link', 'Read article', factor.source_url || factor.url));
      if (factor.published_at) meta.append(makeNode('time', 'factor-time num', formatDate(factor.published_at)));
      if (meta.childNodes.length) li.append(meta);
      list.append(li);
    });
    block.append(list); container.append(block);
  }

  function factorsFromEvidence(evidence = []) {
    return (Array.isArray(evidence) ? evidence : []).filter((item) => item?.source_url && (item?.summary || item?.claim)).slice(0, 3).map((item) => ({
      summary: item.summary || item.claim,
      source_url: item.source_url || item.url,
      published_at: item.published_at || '',
      confidence: 'possible',
    }));
  }

  function cardStatus(card) {
    return card.reviewState === 'approved' ? 'Approved' : card.reviewState === 'rejected' ? 'Rejected' : card.held ? 'Review' : 'Ready';
  }

  function priceValue(value) {
    if (value === null || value === undefined || value === '') return null;
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : null;
  }

  function rangePosition(value, low, high) {
    return `${Math.min(100, Math.max(0, ((value - low) / (high - low)) * 100)).toFixed(2)}%`;
  }

  function renderDayRange(card) {
    const low = priceValue(card.low_price); const high = priceValue(card.high_price);
    if (low === null || high === null || high <= low) return null;
    const inRange = (value) => value !== null && value >= low && value <= high;
    const figure = makeNode('figure', 'day-range');
    figure.setAttribute('aria-label', `Day range from ${formatMoney(low)} to ${formatMoney(high)}`);
    const track = makeNode('div', 'range-track');
    track.setAttribute('aria-hidden', 'true');
    const pins = [['after-hours', priceValue(card.after_hours_price), 'After-hours'], ['current', priceValue(card.price), 'Current / close']].filter(([, value]) => inRange(value));
    pins.forEach(([kind, value, label]) => {
      const pin = makeNode('span', `range-pin range-pin--${kind}`);
      pin.style.setProperty('--at', rangePosition(value, low, high));
      pin.title = `${label} ${formatMoney(value)}`;
      track.append(pin);
    });
    const scale = makeNode('figcaption', 'range-scale');
    const lowLabel = makeNode('span'); lowLabel.append(makeNode('span', 'range-label', 'Low'), makeNode('span', 'measure', formatMoney(low)));
    const key = makeNode('span', 'range-key');
    pins.slice().reverse().forEach(([kind]) => key.append(makeNode('span', `range-key-item range-key-item--${kind}`, kind === 'current' ? 'Now' : 'After hours')));
    const highLabel = makeNode('span', 'range-end'); highLabel.append(makeNode('span', 'range-label', 'High'), makeNode('span', 'measure', formatMoney(high)));
    scale.append(lowLabel, key, highLabel);
    figure.append(track, scale);
    return figure;
  }

  function renderDetail(card) {
    const row = makeNode('article', 'briefing-row');
    const head = makeNode('header', 'briefing-head');
    const identity = makeNode('div', 'identity');
    identity.append(makeNode('h3', 'symbol', card.symbol), makeNode('p', 'company', card.company || 'Market observation'));
    const status = cardStatus(card);
    const tag = makeNode('span', 'status-tag', status);
    tag.dataset.state = status.toLowerCase();
    head.append(identity, tag);

    const quote = makeNode('div', 'quote');
    const price = makeNode('strong', 'measure measure--hero', formatMoney(card.price));
    price.setAttribute('aria-label', `Current or closing price ${formatMoney(card.price)}`);
    const down = Number(card.percent_change) < 0;
    const move = makeNode('span', `measure move-change ${down ? 'down' : 'up'}`, formatPercent(card.percent_change));
    move.setAttribute('aria-label', `Change ${formatPercent(card.percent_change)}`);
    const stats = makeNode('dl', 'market-stats');
    const known = ([, value]) => value != null && value !== '' && Number.isFinite(Number(value));
    const statsData = [['Open', formatMoney(card.open_price), known(['Open', card.open_price])], ['After-hours', formatMoney(card.after_hours_price), true], ['After-hours %', formatPercent(card.after_hours_percent_change), true]];
    statsData.filter(([, , include]) => include).forEach(([label, value]) => {
      const item = makeNode('div', 'stat');
      item.append(makeNode('dt', 'stat-label', label), makeNode('dd', 'measure', value));
      stats.append(item);
    });
    quote.append(price, move, stats);

    row.append(head, quote);
    const range = renderDayRange(card);
    if (range) row.append(range);
    else if ([[0, card.low_price], [0, card.high_price]].some(known)) {
      const fallback = makeNode('dl', 'market-stats market-stats--row');
      [['Low', card.low_price], ['High', card.high_price]].filter(known).forEach(([label, value]) => {
        const item = makeNode('div', 'stat');
        item.append(makeNode('dt', 'stat-label', label), makeNode('dd', 'measure', formatMoney(value)));
        fallback.append(item);
      });
      row.append(fallback);
    }
    const details = makeNode('section', 'briefing-copy');
    details.setAttribute('aria-label', 'Brief explanation');
    details.append(makeNode('p', '', card.copy || 'No explanation returned.'));
    row.append(details);
    renderFactors(row, card.contributing_factors, card.held);

    const news = makeNode('section', 'news-block');
    news.append(makeNode('h4', '', 'Headlines'));
    if (card.headlines?.length) {
      const list = makeNode('ul', 'news-list');
      card.headlines.slice(0, 5).forEach((item) => {
        const li = makeNode('li');
        li.append(makeLink('news-link', item.headline || item.claim || 'Open source article', item.url || item.source_url || '#'));
        list.append(li);
      });
      news.append(list);
    } else news.append(makeNode('p', 'news-empty', 'None for this report window.'));
    row.append(news);

    const meta = makeNode('dl', 'source-link');
    const source = card.source_url ? makeLink('news-link', card.source || card.source_name || 'Open source', card.source_url) : document.createTextNode(card.source || card.source_name || 'Source unavailable');
    [['Status', document.createTextNode(`${card.reportScope === 'previous_close' ? 'Previous close' : 'Live session'}, ${card.market_status || 'market data'}`)], ['Observed', makeNode('time', 'num', formatDate(card.observed_at))], ['Source', source]].forEach(([label, value]) => {
      const item = makeNode('div');
      const dd = makeNode('dd'); dd.append(value);
      item.append(makeNode('dt', '', label), dd);
      meta.append(item);
    });
    row.append(meta);
    return row;
  }

  function revealSelectedTab() {
    const tab = displayedSymbol && document.getElementById(`ticker-tab-${displayedSymbol}`);
    if (!tab || tickerRail.hidden) return;
    if (tab.offsetLeft < tickerRail.scrollLeft || tab.offsetLeft + tab.offsetWidth > tickerRail.scrollLeft + tickerRail.clientWidth) tickerRail.scrollLeft = tab.offsetLeft;
  }

  function selectTicker(symbol, focus = false) {
    selectedSymbol = symbol;
    const url = new URL(window.location.href);
    url.searchParams.set('symbol', symbol);
    window.history.replaceState(null, '', url);
    renderRows(state.runs.at(-1)?.cards || []);
    renderReviewCallout();
    if (focus) document.getElementById(`ticker-tab-${symbol}`)?.focus();
  }

  function renderRows(cards = []) {
    briefingList.replaceChildren();
    tickerRail.replaceChildren();
    if (!cards.length) {
      tickerRail.hidden = true;
      displayedSymbol = null;
      briefingList.removeAttribute('aria-labelledby');
      const empty = makeNode('div', 'briefing-empty');
      empty.append(makeNode('h3', '', 'No report yet'), makeNode('p', 'muted', 'Add tickers, then run a report.'));
      briefingList.append(empty);
      return;
    }
    const selected = cards.find((card) => card.symbol === selectedSymbol) || cards[0];
    displayedSymbol = selected.symbol;
    tickerRail.hidden = cards.length < 2;
    cards.forEach((card) => {
      const isSelected = card === selected;
      const tab = makeNode('button', 'ticker-tab');
      tab.type = 'button'; tab.id = `ticker-tab-${card.symbol}`;
      tab.setAttribute('role', 'tab'); tab.setAttribute('aria-selected', String(isSelected)); tab.setAttribute('aria-controls', 'briefing-list');
      tab.tabIndex = isSelected ? 0 : -1;
      const down = Number(card.percent_change) < 0;
      const top = makeNode('span', 'ticker-tab-top');
      top.append(makeNode('span', 'ticker-tab-symbol', card.symbol));
      const status = cardStatus(card);
      if (status === 'Review') top.append(makeNode('span', 'ticker-tab-flag', status));
      const figures = makeNode('span', 'ticker-tab-figures');
      figures.append(makeNode('span', 'measure', formatMoney(card.price)), makeNode('span', `measure ticker-tab-change ${down ? 'down' : 'up'}`, formatPercent(card.percent_change)));
      tab.append(top, figures);
      tab.addEventListener('click', () => selectTicker(card.symbol, true));
      tickerRail.append(tab);
    });
    briefingList.setAttribute('aria-labelledby', `ticker-tab-${selected.symbol}`);
    revealSelectedTab();
    briefingList.append(renderDetail(selected));
    const latest = state.runs.at(-1);
    setText('#sources-value', `${latest?.evidenceMode === 'connected' ? 'Finnhub market data' : 'Labeled demo data'}, ${cards.length} symbol${cards.length === 1 ? '' : 's'}`);
  }

  tickerRail.addEventListener('keydown', (event) => {
    const tabs = Array.from(tickerRail.querySelectorAll('[role="tab"]'));
    const index = tabs.indexOf(document.activeElement);
    if (index < 0) return;
    const next = { ArrowRight: index + 1, ArrowDown: index + 1, ArrowLeft: index - 1, ArrowUp: index - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const target = tabs[(next + tabs.length) % tabs.length];
    selectTicker(target.id.replace('ticker-tab-', ''), true);
  });

  function renderMemory() {
    const activeLessons = state.lessons.filter((lesson) => lesson.active !== false);
    setText('#watchlist-memory', `Saved symbols: ${state.watchlist.symbols.join(', ') || 'none'}`);
    setText('#lesson-memory', activeLessons.length ? `Active reviewer lessons: ${activeLessons.length}` : 'No reviewer lessons yet.');
    setText('#run-memory', `Reports remembered across sessions: ${state.runs.length}`);
    setText('#memory-status', activeLessons.length ? `${activeLessons.length} caution${activeLessons.length === 1 ? '' : 's'} will be checked on the next run.` : 'No active lessons yet.');
  }

  function setActiveView(view) {
    activeView = view === 'reviewer' && reviewerAccess ? 'reviewer' : 'market';
    const reviewerVisible = activeView === 'reviewer';
    if (marketWorkspace) marketWorkspace.hidden = reviewerVisible;
    if (reviewerConsole) reviewerConsole.hidden = !reviewerVisible;
    if (marketTab) { marketTab.classList.toggle('is-active', !reviewerVisible); marketTab.setAttribute('aria-selected', String(!reviewerVisible)); }
    if (reviewerTab) { reviewerTab.classList.toggle('is-active', reviewerVisible); reviewerTab.setAttribute('aria-selected', String(reviewerVisible)); }
  }

  function setReviewerVisibility(visible) {
    if (viewTabs) viewTabs.hidden = !visible;
    if (!visible) setActiveView('market');
  }

  function syncDemoReviewerQueue() {
    if (liveMode || !reviewerAccess) return;
    const latest = state.runs.at(-1);
    const packets = latest?.reviewPackets || (latest?.reviewPacket ? [latest.reviewPacket] : []);
    reviewerQueueState = packets
      .filter(isPendingReviewPacket)
      .map((packet) => ({
        id: packet.packetId || null,
        run_id: latest?.runId || null,
        symbol: packet.symbol,
        exception_type: packet.exceptionType || 'unsupported_insight',
        evidence_quality: packet.evidenceQuality || 'weak',
        question: packet.reason || 'Evidence needs review before a contributing factor is included.',
        proposed_wording: packet.proposedWording || '',
        evidence: packet.evidence || []
      }));
    const groupCount = groupReviewPackets(reviewerQueueState).length;
    setText('#reviewer-status', `${reviewerQueueState.length} pending exception${reviewerQueueState.length === 1 ? '' : 's'} across ${groupCount} ticker${groupCount === 1 ? '' : 's'}.`);
    renderReviewerQueue();
  }

  function renderReviewCallout() {
    const latest = state.runs.at(-1);
    const packets = latest?.reviewPackets || (latest?.reviewPacket ? [latest.reviewPacket] : []);
    const pending = packets.filter(isPendingReviewPacket);
    const group = groupReviewPackets(pending).find((item) => item.symbol === displayedSymbol);
    if (!group) { reviewCallout.hidden = true; selectedReviewSymbol = null; return; }
    const packet = group.packets[0];
    selectedReviewSymbol = group.symbol;
    reviewCallout.hidden = false;
    setText('#review-callout strong', group.count > 1 ? 'Ticker review group' : 'Possible contributor held');
    setText('#review-symbol', group.symbol);
    setText('#review-reason', group.count > 1
      ? `${group.symbol} has ${group.count} pending evidence exceptions. ${group.reasons.slice(0, 2).join(' ')}${group.reasons.length > 2 ? ' More details are in the review flow.' : ''}`
      : packet.reason);
    reviewButton.hidden = !reviewerAccess;
    reviewButton.textContent = group.count > 1 ? `Review ${group.symbol} (${group.count})` : `Review ${group.symbol}`;
    setText('#review-reviewer-note', reviewerAccess ? 'Reviewer action is required only for this exception; market facts remain available.' : 'A designated reviewer is checking this possible contributor. Market facts remain available.');
  }

  function renderState() {
    symbolsInput.value = state.watchlist.symbols.join(', ');
    pauseButton.setAttribute('aria-pressed', String(state.paused));
    const pauseLabel = state.paused ? 'Resume reports' : 'Pause reports'; pauseButton.setAttribute('aria-label', pauseLabel);
    const latest = state.runs.at(-1);
    if (latest) { setText('#run-time', formatDate(latest.createdAt)); renderRows(latest.cards); setText('#run-status', latest.statusMessage); }
    else { setText('#run-time', 'No report yet'); renderRows([]); }
    renderReviewCallout(); renderMemory(); syncDemoReviewerQueue();
  }

  async function loadSkillContract() {
    if (skillContract) return skillContract;
    try { const response = await fetch('./agent/skills/stockbrief-briefing/skill-contract.json', { cache: 'no-store' }); if (!response.ok) throw new Error(); skillContract = await response.json(); setText('#skill-status', `Loaded ${skillContract.name} v${skillContract.version}.`); return skillContract; }
    catch { setText('#skill-status', 'Skill contract unavailable. Use the local server before running.'); return null; }
  }

  function fixtureCards(symbols, scope) {
    return symbols.map((symbol) => {
      const fixture = DEMO_FIXTURES[symbol];
      if (fixture) return { symbol, ...fixture, reportScope: scope, observed_at: new Date().toISOString() };
      return { symbol, company: 'Unresolved symbol', copy: 'No labeled demo record is available for this symbol.', source: 'No verified source · review required', held: true, reportScope: scope, headlines: [] };
    });
  }

  function cardsFromResult(result, symbols, scope) {
    const briefing = Array.isArray(result.briefing) ? result.briefing : result.briefing?.briefing || result.output?.briefing || [];
    const markets = new Map((result.market_evidence || []).map((item) => [item.symbol, item]));
    const contexts = new Map();
    (result.context_evidence || []).forEach((item) => { if (!contexts.has(item.symbol)) contexts.set(item.symbol, []); contexts.get(item.symbol).push(item); });
    const packets = new Map((result.review_packets || []).map((item) => [item.symbol, item]));
    return symbols.map((symbol) => {
      const market = markets.get(symbol) || {};
      const item = briefing.find((entry) => entry.symbol === symbol) || {};
      const packet = packets.get(symbol);
      const contributingFactors = Array.isArray(item.contributing_factors) && item.contributing_factors.length
        ? item.contributing_factors
        : (!isPendingReviewPacket(packet) ? factorsFromEvidence(packet?.evidence) : []);
      const sourceNames = [market.source_name || 'Finnhub Stock API', market.after_hours_source_name].filter(Boolean).join(' · ');
      return { symbol, company: market.company || 'Market observation', price: market.price, open_price: market.open_price, high_price: market.high_price, low_price: market.low_price, comparison_price: market.comparison_price, close_price: market.close_price, after_hours_price: market.after_hours_price, after_hours_percent_change: market.after_hours_percent_change, after_hours_observed_at: market.after_hours_observed_at, after_hours_source_name: market.after_hours_source_name, percent_change: market.percent_change, market_status: market.market_status, observed_at: market.after_hours_observed_at || market.observed_at, source: sourceNames, source_url: market.source_url || null, reportScope: scope, copy: item.explanation || 'No explanation returned.', held: item.support_status === 'held_for_review' || item.review_required === true, contributing_factors: contributingFactors, review_reason: item.review_reason || null, evidence_quality: item.evidence_quality || null, headlines: contexts.get(symbol) || [], packet_id: packet?.id || null };
    });
  }

  function packetsFromResult(result, cards) {
    return result.review_packets?.length ? result.review_packets.map((packet) => ({ packetId: packet.id || packet.packetId || null, symbol: packet.symbol, reason: packet.question || packet.reason || 'The available evidence needs a reviewer before a contributing factor is included.', exceptionType: packet.exception_type || packet.exceptionType || 'unsupported_insight', evidenceQuality: packet.evidence_quality || packet.evidenceQuality || 'weak', evidence: packet.evidence || [], proposedWording: packet.proposed_wording || packet.proposedWording || '', decision: packet.decision || null })) : cards.filter((card) => card.held).map((card) => ({ packetId: card.packet_id || null, symbol: card.symbol, reason: card.review_reason || 'The available evidence needs a reviewer before a contributing factor is included.', exceptionType: 'unsupported_insight', evidenceQuality: card.evidence_quality || 'weak', evidence: card.contributing_factors || [], proposedWording: card.copy || '', decision: null }));
  }

  function applyServerRunStatus(latest, data) {
    const stored = data?.output || {};
    const symbols = state.watchlist.symbols.length ? state.watchlist.symbols.slice() : latest.cards.map((card) => card.symbol);
    const scope = data.report_scope || latest.reportScope || 'live';
    const result = { ...stored, review_packets: Array.isArray(data.review_packets) ? data.review_packets : [] };
    const hasPersistedEvidence = Array.isArray(stored.market_evidence) && Array.isArray(stored.briefing);
    const cards = hasPersistedEvidence
      ? cardsFromResult(result, symbols, scope)
      : latest.cards.map((card) => {
        const packet = result.review_packets.find((item) => item.symbol === card.symbol);
        if (!packet) return card;
        const pending = isPendingReviewPacket(packet);
        return { ...card, held: pending, reviewState: pending ? undefined : packet.decision };
      });
    const packets = packetsFromResult(result, cards);
    const pending = packets.filter(isPendingReviewPacket);
    latest.reportScope = scope;
    latest.cards = cards;
    latest.reviewPackets = packets;
    latest.reviewPacket = packets[0] || null;
    latest.status = data.run_status || latest.status;
    latest.statusMessage = `${scope === 'previous_close' ? 'Previous close: ' : ''}${symbols.length} ticker${symbols.length === 1 ? '' : 's'}.${pending.length ? ` ${pending.length} need${pending.length === 1 ? 's' : ''} review.` : latest.status === 'completed' ? ' All evidence exceptions are resolved.' : ''}`;
    return true;
  }

  async function refreshLatestRun() {
    if (refreshingRun || !liveMode || !client || !currentUser || isAnonymous()) return false;
    const latest = state.runs.at(-1);
    if (!latest?.runId) return false;
    refreshingRun = true;
    try {
      const { data, error } = await client.functions.invoke('run-stockbrief', { body: { action: 'run_status', run_id: latest.runId } });
      if (error || !data || data.run_status === 'failed') return false;
      if (!applyServerRunStatus(latest, data)) return false;
      persistState(); renderState();
      return true;
    } finally { refreshingRun = false; }
  }

  async function runLiveReport(symbols, idempotencyKey, scope) {
    if (!client || !currentUser) throw new Error('Sign in or continue anonymously before running a live report.');
    const { data, error } = await client.functions.invoke('run-stockbrief', { body: { symbols, report_scope: scope, idempotency_key: idempotencyKey, market_evidence: [], context_evidence: [] } });
    if (error) {
      let detail = null;
      try { detail = await error.context?.clone?.().json(); } catch { /* Keep the SDK error when the response has no JSON body. */ }
      const enriched = new Error(detail?.message || detail?.error || error.message);
      enriched.code = detail?.error || error.code;
      throw enriched;
    }
    return { ...data, evidenceMode: 'connected' };
  }

  async function runReport(scope) {
    if (state.paused) { setRunStatus('Reports are paused by the owner.'); return; }
    if (!formMatchesSaved() && !await saveWatchlist()) return;
    if (!hasSavedSymbols()) { setWatchlistMessage('Save at least one ticker first.', true); return; }
    const symbols = state.watchlist.symbols.slice();
    const invalid = invalidSymbols(symbols);
    if (invalid.length) { setRunStatus(invalidTickerMessage(invalid), true); return; }
    const idempotencyKey = runKeyInput.value.trim() || `SB-${crypto.randomUUID()}`;
    if (state.runs.some((run) => run.idempotencyKey === idempotencyKey)) { setRunStatus('That report key already exists. Clear it or use a new key.', true); return; }
    if (!await loadSkillContract()) return;
    setText('#run-status', liveMode && client ? `Loading ${scope === 'previous_close' ? 'previous-close' : 'live'} market data…` : 'Loading labeled market report fixtures…');
    runButton.disabled = true; previousButton.disabled = true;
    try {
      let result;
      if (liveMode && client) result = await runLiveReport(symbols, idempotencyKey, scope);
      else result = { status: 'completed', evidenceMode: 'demo', cards: fixtureCards(symbols, scope) };
      const cards = result.cards || cardsFromResult(result, symbols, scope);
      const packets = packetsFromResult(result, cards);
      const runId = result.run_id || `SB-${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}-${String(state.runs.length + 1).padStart(3, '0')}`;
      state.runs.push({ runId, idempotencyKey, createdAt: new Date().toISOString(), reportScope: scope, status: packets.length ? 'held_for_review' : (result.status || 'completed'), evidenceMode: result.evidenceMode || 'demo', cards, reviewPackets: packets, reviewPacket: packets[0] || null, statusMessage: `${scope === 'previous_close' ? 'Previous close: ' : ''}${symbols.length} ticker${symbols.length === 1 ? '' : 's'}.${packets.length ? ` ${packets.length} need${packets.length === 1 ? 's' : ''} review.` : ''}` });
      state.watchlist = { symbols };
      persistState(); runKeyInput.value = ''; renderState();
    } catch (error) { setRunStatus(friendlyReportError(error), true); }
    finally { runButton.disabled = false; previousButton.disabled = false; }
  }

  async function saveWatchlist(event) {
    event?.preventDefault();
    const symbols = normalizedSymbols();
    setWatchlistMessage('');
    if (!symbols.length) { setWatchlistMessage('Enter at least one ticker before saving.', true); return false; }
    const invalid = invalidSymbols(symbols);
    if (invalid.length) { setWatchlistMessage(invalidTickerMessage(invalid), true); return false; }
    if (liveMode && client) {
      if (!currentUser) { setWatchlistMessage('Sign in or continue anonymously before saving a live watchlist.', true); return false; }
      const payload = { user_id: currentUser.id, symbols, is_active: true, updated_at: new Date().toISOString() };
      const { data: existing, error: findError } = await client.from('watchlists').select('id').eq('user_id', currentUser.id).eq('is_active', true).maybeSingle();
      if (findError) { setWatchlistMessage(`Watchlist lookup failed: ${findError.message}`, true); return false; }
      const request = existing?.id ? client.from('watchlists').update(payload).eq('id', existing.id) : client.from('watchlists').insert(payload);
      const { error } = await request;
      if (error) { setWatchlistMessage(`Watchlist save failed: ${error.message}`, true); return false; }
    }
    state.watchlist = { symbols }; persistState(); renderMemory(); setWatchlistMessage(`Saved ${symbols.length} ticker${symbols.length === 1 ? '' : 's'}.`);
    return true;
  }

  function fillReviewDialog(packet, runId) {
    selectedReviewPacket = packet;
    selectedReviewSymbol = packet.symbol;
    const displayPacket = normalizeReviewPacket(packet);
    setText('#dialog-run-id', runId || displayPacket.run_id || 'Not started');
    setText('#dialog-review-symbol', displayPacket.symbol);
    setText('#dialog-review-reason', displayPacket.reason);
    setText('#dialog-review-type', displayPacket.exceptionType);
    setText('#dialog-review-quality', displayPacket.evidenceQuality);
    dialogEvidence.replaceChildren();
    const evidence = Array.isArray(displayPacket.evidence) ? displayPacket.evidence : [];
    if (!evidence.length) dialogEvidence.append(makeNode('p', 'muted', 'No qualifying article or evidence record was available.'));
    evidence.slice(0, 5).forEach((item) => {
      const row = makeNode('div', 'evidence-item');
      const claim = item.claim || item.summary || item.proposed_wording || 'Evidence item';
      if (item.source_url || item.url) {
        const link = makeNode('a', 'news-link', claim);
        link.href = item.source_url || item.url; link.target = '_blank'; link.rel = 'noreferrer'; row.append(link);
      } else row.append(makeNode('span', '', claim));
      if (item.published_at) row.append(makeNode('small', 'factor-time', formatDate(item.published_at)));
      dialogEvidence.append(row);
    });
    if (typeof reviewDialog.showModal === 'function') reviewDialog.showModal();
  }

  function openReview() {
    if (!reviewerAccess) return;
    const latest = state.runs.at(-1); const packets = latest?.reviewPackets || (latest?.reviewPacket ? [latest.reviewPacket] : []);
    const group = groupReviewPackets(packets).find((item) => item.symbol === selectedReviewSymbol) || groupReviewPackets(packets)[0];
    if (!group) return;
    selectedReviewGroup = group;
    fillReviewDialog(group.packets[0], latest.runId);
  }

  function openReviewGroup(group) {
    if (!group?.packets?.length) return;
    selectedReviewGroup = group;
    const packet = group.packets[0];
    fillReviewDialog(packet, packet.run_id);
  }

  async function decideReview(decision) {
    if (!reviewerAccess) { setRunStatus('Only Manu and Zoe can resolve evidence exceptions.', true); return; }
    const latest = state.runs.at(-1); const packets = latest?.reviewPackets || (latest?.reviewPacket ? [latest.reviewPacket] : []); const packet = selectedReviewPacket || packets.find((item) => item.symbol === selectedReviewSymbol && isPendingReviewPacket(item)) || packets.find(isPendingReviewPacket); if (!packet) return;
    let editedWording = '';
    if (decision === 'edited') {
      editedWording = window.prompt('Edit the possible-contributor wording. Keep it cautious and source-backed:', packet.proposedWording || '')?.trim() || '';
      if (!editedWording) return;
    }
    const decisionNote = decision === 'needs_more_evidence' ? 'More same-day, source-backed evidence is needed before including a contributor.' : '';
    if (client && currentUser && packet.packetId) {
      const { error } = await client.functions.invoke('run-stockbrief', { body: { action: 'review_decision', packet_id: packet.packetId, decision, edited_wording: editedWording, decision_note: decisionNote } });
      if (error) { setText('#run-status', `Review decision failed: ${error.message}`); return; }
    }
    packet.decision = decision; packet.decidedAt = new Date().toISOString(); packet.decidedBy = currentUser?.email || 'demo reviewer'; packet.editedWording = editedWording;
    const localPacket = packets.find((item) => packet.packetId ? item.packetId === packet.packetId : item === packet || (item.symbol === packet.symbol && isPendingReviewPacket(item))) || (packet.packetId ? null : packet);
    if (localPacket && localPacket !== packet) localPacket.decision = decision;
    const card = latest?.cards?.find((item) => item.symbol === packet.symbol);
    if (card && decision === 'approved') { card.held = false; card.reviewState = 'approved'; if (!card.contributing_factors?.length) card.contributing_factors = factorsFromEvidence(packet.evidence); }
    else if (card && decision === 'edited') { card.held = false; card.reviewState = 'edited'; card.copy = editedWording; if (!card.contributing_factors?.length) card.contributing_factors = factorsFromEvidence(packet.evidence); }
    else if (card && decision === 'rejected') { card.held = false; card.reviewState = 'rejected'; card.copy = 'The market movement is visible, but the available coverage was not strong enough to include a specific contributing factor.'; card.contributing_factors = []; }
    else if (card) card.reviewState = 'needs_more_evidence';
    const nextPacket = decision === 'needs_more_evidence' ? null : selectedReviewGroup?.packets.find((item) => item !== packet && isPendingReviewPacket(item));
    if (!latest || !localPacket) {
      await loadReviewerQueue();
      if (nextPacket) { fillReviewDialog(nextPacket, nextPacket.run_id); setText('#run-status', `Recorded for ${packet.symbol}. Reviewing the next exception for this ticker.`); return; }
      reviewDialog.close(); selectedReviewPacket = null; selectedReviewGroup = null; setText('#run-status', `Review decision recorded: ${decision.replaceAll('_', ' ')}.`); return;
    }
    const remaining = packets.filter(isPendingReviewPacket).length; latest.status = remaining ? 'held_for_review' : 'completed'; latest.statusMessage = remaining ? `${packet.symbol} needs more evidence. ${remaining} exception${remaining === 1 ? '' : 's'} remain.` : 'All evidence exceptions are resolved. Market facts remain available in the report.';
    state.lessons.push({ lesson: decision === 'approved' || decision === 'edited' ? 'Use same-day, source-backed factors only with qualified wording.' : 'Do not include this factor without stronger same-day evidence.', active: true, learnedFrom: latest.runId, outcome: decision, createdAt: new Date().toISOString() });
    persistState(); renderState();
    if (nextPacket) { fillReviewDialog(nextPacket, nextPacket.run_id || latest.runId); setText('#run-status', `Recorded for ${packet.symbol}. Reviewing the next exception for this ticker.`); return; }
    selectedReviewSymbol = null; selectedReviewPacket = null; selectedReviewGroup = null; reviewDialog.close();
    if (reviewerAccess && liveMode) loadReviewerQueue();
  }

  function downloadLatest() {
    const latest = state.runs.at(-1); if (!latest) { setText('#run-status', 'Run a report before downloading.'); return; }
    const lines = [`StockBrief report · ${latest.reportScope === 'previous_close' ? 'Previous close' : 'Live session'}`, `Run: ${latest.runId}`, `Created: ${formatDate(latest.createdAt)}`, ''];
    latest.cards.forEach((card) => { lines.push(`${card.symbol} · ${card.company || 'Market observation'}`, `Current / close: ${formatMoney(card.price)}`, `Open: ${formatMoney(card.open_price)}`, `Day high: ${formatMoney(card.high_price)}`, `Day low: ${formatMoney(card.low_price)}`, `After-hours: ${formatMoney(card.after_hours_price)} (${formatPercent(card.after_hours_percent_change)})`, `Change: ${formatPercent(card.percent_change)}`, `Explanation: ${card.copy || 'None'}`, 'Possible contributing factors:', ...(card.contributing_factors || []).map((factor) => `- ${factor.summary || factor.claim} ${factor.source_url || factor.url || ''}`), 'Headlines:', ...(card.headlines || []).map((item) => `- ${item.headline || item.claim} ${item.url || item.source_url || ''}`), ''); });
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }); const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `${latest.runId}-stockbrief.txt`; link.click(); URL.revokeObjectURL(link.href); setText('#run-status', 'Latest report downloaded.');
  }

  async function scheduleReport() {
    if (!liveMode || !client) { setText('#run-status', 'Email scheduling is available in live mode after account setup.'); return; }
    if (!currentUser?.email) { setRunStatus('Log in with an account email to send scheduled reports. Anonymous sessions cannot schedule email.', true); return; }
    const { data, error } = await client.functions.invoke('run-stockbrief', { body: { action: 'schedule_report', report_scope: 'live', timezone: 'America/Los_Angeles' } });
    if (error) { setText('#run-status', `Schedule failed: ${error.message}`); return; }
    if (data?.reasons?.includes('email_provider_required_for_delivery')) setText('#run-status', `Market-close schedule saved for ${currentUser.email}; connect the email provider and scheduler before delivery.`);
    else if (data?.reasons?.includes('provider_configured_cron_setup_required')) setText('#run-status', `Market-close schedule saved for ${currentUser.email}; delivery will be attempted during the next weekday market-close window.`);
    else setText('#run-status', `Market-close report scheduled for ${currentUser.email}.`);
  }

  async function emailCurrentReport() {
    if (!liveMode || !client) { setText('#run-status', 'Email delivery is available in live mode after account setup.'); return; }
    if (!currentUser?.email) { setRunStatus('Log in with an account email to email the current report. Anonymous sessions cannot send email.', true); return; }
    await refreshLatestRun();
    const latest = state.runs.at(-1);
    if (!latest) { setRunStatus('Run a report before emailing the current report.', true); return; }
    setRunStatus(`Preparing the current report email for ${currentUser.email}…`);
    scheduleButton.disabled = true;
    try {
      const { data, error } = await client.functions.invoke('run-stockbrief', { body: { action: 'send_report_now', run_id: latest.runId, report_scope: latest.reportScope || 'live', idempotency_key: `SB-EMAIL-${latest.runId}`, timezone: 'America/Los_Angeles' } });
      if (error) throw error;
      if (data?.status === 'held_for_review' || data?.reasons?.includes('review_required_before_email')) { setRunStatus('The current report was not emailed because an explanation still needs human review.', true); return; }
      if (data?.status === 'sent') { setRunStatus(`Current market-close report sent to ${currentUser.email}.`); return; }
      setRunStatus(data?.reasons?.join(', ') || 'The email provider did not accept the current report.', true);
    } catch (error) {
      let detail = null;
      try { detail = await error.context?.clone?.().json(); } catch { /* Keep the SDK error when the response has no JSON body. */ }
      const reason = detail?.reasons?.join(', ') || detail?.message || detail?.error || error.message || 'check the provider settings.';
      setRunStatus(`Email failed: ${reason}`, true);
    } finally {
      scheduleButton.disabled = false;
    }
  }

  function handleEmailAction() {
    if (emailActionSelect?.value === 'email_current') return emailCurrentReport();
    return scheduleReport();
  }

  function renderReviewerQueue() {
    if (!reviewerQueue) return;
    reviewerQueue.replaceChildren();
    if (!reviewerQueueState.length) { reviewerQueue.append(makeNode('p', 'muted', 'No pending exceptions. Normal reports continue automatically.')); return; }
    const groups = groupReviewPackets(reviewerQueueState);
    groups.forEach((group) => {
      const item = makeNode('article', 'review-queue-item');
      const title = makeNode('div', 'review-queue-title');
      title.append(makeNode('strong', '', group.symbol), makeNode('span', 'review-queue-count', `${group.count} pending`), makeNode('span', '', group.exceptionTypes.join(' · ') || 'evidence exception'));
      const summary = group.reasons.slice(0, 2).join(' ');
      const reason = makeNode('p', 'muted', summary || 'Evidence needs review before a contributing factor is included.');
      const button = makeNode('button', 'text-button', `Review ${group.symbol}`);
      button.type = 'button'; button.setAttribute('aria-label', `Review ${group.count} pending exception${group.count === 1 ? '' : 's'} for ${group.symbol}`); button.addEventListener('click', () => openReviewGroup(group));
      item.append(title, reason, button); reviewerQueue.append(item);
    });
  }

  async function loadReviewerQueue() {
    if (!reviewerAccess || !client || !currentUser || isAnonymous()) return;
    const { data, error } = await client.functions.invoke('run-stockbrief', { body: { action: 'review_queue' } });
    if (error) { setText('#reviewer-status', `Reviewer queue unavailable: ${error.message}`); return; }
    reviewerQueueState = Array.isArray(data?.packets) ? data.packets : [];
    const groupCount = groupReviewPackets(reviewerQueueState).length;
    setText('#reviewer-status', `${reviewerQueueState.length} pending exception${reviewerQueueState.length === 1 ? '' : 's'} across ${groupCount} ticker${groupCount === 1 ? '' : 's'}.`);
    renderReviewerQueue();
  }

  async function refreshReviewerAccess() {
    if (!reviewerPanel) return;
    if (!liveMode) {
      reviewerAccess = false;
      reviewerPanel.hidden = true;
      setReviewerVisibility(false);
      renderReviewCallout();
      return;
    }
    if (!client || !currentUser || isAnonymous()) {
      reviewerAccess = false; reviewerPanel.hidden = true; setReviewerVisibility(false); renderReviewCallout(); return;
    }
    const { data, error } = await client.functions.invoke('run-stockbrief', { body: { action: 'reviewer_status' } });
    reviewerAccess = !error && data?.is_reviewer === true;
    reviewerPanel.hidden = !reviewerAccess;
    setReviewerVisibility(reviewerAccess);
    setText('#reviewer-status', reviewerAccess ? `${data.display_name || 'Reviewer'} access enabled.` : 'Reviewer access is not enabled for this account.');
    if (reviewerAccess) await loadReviewerQueue();
    renderReviewCallout();
  }

  function showScreen() {
    const inWorkspace = client ? Boolean(currentUser) : (!liveMode && demoEntered);
    document.body.dataset.screen = inWorkspace ? 'workspace' : 'signin';
    document.body.dataset.mode = liveMode ? 'live' : 'demo';
    if (signinScreen) signinScreen.hidden = inWorkspace;
    if (workspaceScreen) workspaceScreen.hidden = !inWorkspace;
    signoutButton.hidden = !inWorkspace;
    if (inWorkspace) revealSelectedTab();
  }
  function enterDemo() { demoEntered = true; sessionStorage.setItem(DEMO_ENTRY_KEY, '1'); showScreen(); $('#main-content')?.focus(); }
  function leaveDemo() { demoEntered = false; sessionStorage.removeItem(DEMO_ENTRY_KEY); showScreen(); }

  function resetDemo() { state = cloneDefaultState(); localStorage.removeItem(storageKeyFor(currentUser?.id || null)); runKeyInput.value = ''; renderState(); setText('#run-status', 'Demo memory cleared.'); }
  async function refreshAuth() {
    if (!client) { currentUser = null; authState.textContent = liveMode ? 'Unavailable' : 'Demo'; authMessage.textContent = liveMode ? 'Live mode needs Supabase configuration.' : 'Demo mode. No sign-in needed.'; if (!liveMode) anonymousButton.textContent = 'Open demo'; await refreshReviewerAccess(); showScreen(); return; }
    const previousUserId = currentUser?.id || null;
    const { data } = await client.auth.getSession(); currentUser = data.session?.user || null;
    const nextUserId = currentUser?.id || null;
    if (previousUserId !== nextUserId) { state = loadState(storageKeyFor(nextUserId)); reviewerQueueState = []; selectedReviewSymbol = null; selectedReviewPacket = null; runKeyInput.value = ''; renderState(); }
    authState.textContent = currentUser ? (isAnonymous() ? 'Anonymous' : 'Signed in') : 'Signed out'; signoutButton.hidden = !currentUser; createAccountButton.hidden = Boolean(currentUser); anonymousButton.hidden = Boolean(currentUser); authForm.querySelector('.auth-submit').hidden = Boolean(currentUser); authForm.querySelector('#auth-email').disabled = Boolean(currentUser); authForm.querySelector('#auth-password').disabled = Boolean(currentUser); authMessage.textContent = currentUser ? (isAnonymous() ? 'Anonymous session: reports and downloads are available; email scheduling needs an account email.' : `Signed in as ${currentUser.email}.`) : 'Sign in, create an account, or continue anonymously.';
    showScreen();
    await refreshReviewerAccess();
    await refreshLatestRun();
  }
  async function signIn(event) { event.preventDefault(); if (!client) { authMessage.textContent = 'Demo mode does not require sign-in.'; return; } authMessage.textContent = 'Signing in…'; const { error } = await client.auth.signInWithPassword({ email: $('#auth-email').value.trim(), password: $('#auth-password').value }); await refreshAuth(); if (error) authMessage.textContent = `Sign-in failed: ${error.message}`; else authMessage.textContent = 'Signed in.'; }
  async function createAccount() { if (!client) { authMessage.textContent = 'Create an account in live mode.'; return; } const email = $('#auth-email').value.trim(); const password = $('#auth-password').value; if (!email || !password) { authMessage.textContent = 'Enter an email and password first.'; return; } const { data, error } = await client.auth.signUp({ email, password }); await refreshAuth(); authMessage.textContent = error ? `Account creation failed: ${error.message}` : (data.session ? 'Account created and signed in.' : 'Account created. Check your email if confirmation is required.'); }
  async function continueAnonymously() { if (!client) { if (!liveMode) { enterDemo(); return; } authMessage.textContent = 'Anonymous sessions are available in live mode.'; return; } authMessage.textContent = 'Starting anonymous session…'; const { error } = await client.auth.signInAnonymously(); await refreshAuth(); authMessage.textContent = error ? `Anonymous sign-in failed: ${error.message}` : 'Anonymous session started.'; }

  $('#mode-pill').textContent = liveMode ? 'Live' : 'Demo';
  marketTab?.addEventListener('click', () => setActiveView('market'));
  reviewerTab?.addEventListener('click', () => setActiveView('reviewer'));
  $('#watchlist-form').addEventListener('submit', saveWatchlist); symbolsInput.addEventListener('input', () => { setWatchlistMessage(''); renderTickerSuggestions(); }); symbolsInput.addEventListener('focus', renderTickerSuggestions); symbolsInput.addEventListener('keydown', (event) => { if (event.key === 'Escape') hideTickerSuggestions(); }); symbolsInput.addEventListener('blur', () => setTimeout(hideTickerSuggestions, 120));
  authForm.addEventListener('submit', signIn); createAccountButton.addEventListener('click', createAccount); anonymousButton.addEventListener('click', continueAnonymously); signoutButton.addEventListener('click', async () => { if (client) await client.auth.signOut(); else leaveDemo(); await refreshAuth(); });
  emailActionSelect?.addEventListener('change', () => { scheduleButton.setAttribute('aria-label', emailActionSelect.value === 'email_current' ? 'Email current report now' : 'Schedule next market-close report'); });
  runButton.addEventListener('click', () => runReport('live')); previousButton.addEventListener('click', () => runReport('previous_close')); downloadButton.addEventListener('click', downloadLatest); scheduleButton.addEventListener('click', handleEmailAction);
  reviewButton.addEventListener('click', openReview); $('#approve-button').addEventListener('click', () => decideReview('approved')); $('#edit-button').addEventListener('click', () => decideReview('edited')); $('#reject-button').addEventListener('click', () => decideReview('rejected')); $('#more-evidence-button').addEventListener('click', () => decideReview('needs_more_evidence')); reviewerRefresh?.addEventListener('click', loadReviewerQueue);
  $('#report-button').addEventListener('click', async () => {
    const latest = state.runs.at(-1);
    const note = window.prompt('Briefly describe the problem with this report:');
    if (!note?.trim()) return;
    if (!liveMode || !client || !currentUser) {
      state.reports.push({ runId: latest?.runId || null, note: note.trim(), createdAt: new Date().toISOString() });
      persistState(); setText('#run-status', 'Problem recorded in demo memory.'); return;
    }
    const { error } = await client.functions.invoke('run-stockbrief', { body: { action: 'report_problem', run_id: latest?.runId || null, note: note.trim() } });
    setText('#run-status', error ? `Problem report failed: ${error.message}` : 'Problem report recorded for this run.');
  });
  pauseButton.addEventListener('click', async () => {
    const nextPaused = !state.paused;
    if (liveMode && client && currentUser) {
      const { data, error } = await client.functions.invoke('run-stockbrief', { body: { action: 'set_pause', paused: nextPaused, reason: nextPaused ? 'Paused from the StockBrief dashboard.' : 'Resumed from the StockBrief dashboard.' } });
      if (error || data?.status === 'failed') { setText('#run-status', `Pause change failed: ${error?.message || data?.reasons?.join(', ') || 'reviewer access is required.'}`); return; }
    } else if (liveMode && !currentUser) {
      setText('#run-status', 'Sign in before changing the global pause switch.'); return;
    }
    state.paused = nextPaused; persistState(); renderState(); setText('#run-status', state.paused ? 'Reports are paused.' : 'Reports are resumed.');
  }); resetButton.addEventListener('click', resetDemo);
  if (client) client.auth.onAuthStateChange(() => refreshAuth());
  window.addEventListener('focus', () => { void refreshLatestRun(); });
  window.setInterval(() => { void refreshLatestRun(); }, 15000);
  setText('#window-value', `Current session, ${new Date().toLocaleString([], { timeZoneName: 'short' })}`); renderState(); refreshAuth(); loadSkillContract();
})();
