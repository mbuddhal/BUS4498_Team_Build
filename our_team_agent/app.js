(() => {
  'use strict';

  const STORAGE_KEY = 'stockbrief.market-reports.v1';
  const DEMO_FIXTURES = {
    AAPL: { company: 'Apple Inc.', price: 278.61, open_price: 276.42, high_price: 280.11, low_price: 275.88, comparison_price: 276.08, percent_change: 0.92, market_status: 'demo_live', copy: 'Price is higher than the previous close. No verified cause was found in the supplied context.', source: 'Synthetic classroom fixture', held: false, headlines: [{ headline: 'Apple fixture: product and services coverage', url: 'https://finnhub.io/' }] },
    MSFT: { company: 'Microsoft Corp.', price: 492.18, open_price: 490.02, high_price: 494.27, low_price: 488.91, comparison_price: 489.77, percent_change: 0.49, market_status: 'demo_live', copy: 'Price is modestly higher than the previous close. News context is informational only.', source: 'Synthetic classroom fixture', held: false, headlines: [{ headline: 'Microsoft fixture: business and cloud coverage', url: 'https://finnhub.io/' }] },
    NVDA: { company: 'NVIDIA Corp.', price: 183.42, open_price: 186.10, high_price: 187.33, low_price: 181.25, comparison_price: 185.64, percent_change: -1.20, market_status: 'demo_live', copy: 'The price moved lower. The cause question is held because the supplied context does not prove a cause.', source: 'Synthetic classroom fixture · no causal source', held: true, headlines: [] },
    AVGO: { company: 'Broadcom Inc.', price: 401.26, open_price: 398.84, high_price: 405.11, low_price: 396.72, comparison_price: 397.58, percent_change: 0.93, market_status: 'demo_live', copy: 'Price is higher than the previous close. No verified cause was found in the supplied context.', source: 'Synthetic classroom fixture', held: false, headlines: [{ headline: 'Broadcom fixture: semiconductor and infrastructure coverage', url: 'https://finnhub.io/' }] },
    MU: { company: 'Micron Technology, Inc.', price: 238.47, open_price: 235.91, high_price: 241.08, low_price: 234.66, comparison_price: 236.12, percent_change: 1.00, market_status: 'demo_live', copy: 'Price is higher than the previous close. News context is informational only.', source: 'Synthetic classroom fixture', held: false, headlines: [{ headline: 'Micron fixture: memory and semiconductor coverage', url: 'https://finnhub.io/' }] },
    TSLA: { company: 'Tesla, Inc.', price: 446.38, open_price: 449.20, high_price: 453.17, low_price: 441.05, comparison_price: 451.62, percent_change: -1.16, market_status: 'demo_live', copy: 'The price moved lower. The cause question is held because the supplied context does not prove a cause.', source: 'Synthetic classroom fixture · no causal source', held: true, headlines: [] },
  };
  const DEFAULT_STATE = { watchlist: { symbols: [] }, paused: false, runs: [], lessons: [], reports: [] };
  const config = window.STOCKBRIEF_CONFIG || { mode: 'demo' };
  const params = new URLSearchParams(window.location.search);
  const liveMode = params.get('mode') === 'live' || config.mode === 'live';
  const client = liveMode && window.supabase?.createClient && config.supabaseUrl && config.supabasePublishableKey
    ? window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey)
    : null;
  const $ = (selector) => document.querySelector(selector);
  const symbolsInput = $('#symbols');
  const runKeyInput = $('#run-key');
  const briefingList = $('#briefing-list');
  const reviewCallout = $('#review-callout');
  const pauseButton = $('#pause-button');
  const runButton = $('#run-button');
  const previousButton = $('#previous-button');
  const downloadButton = $('#download-button');
  const scheduleButton = $('#schedule-button');
  const reviewDialog = $('#review-dialog');
  const reviewButton = $('#review-button');
  const authForm = $('#auth-form');
  const authMessage = $('#auth-message');
  const watchlistMessage = $('#watchlist-message');
  const authState = $('#auth-state');
  const signoutButton = $('#signout-button');
  const createAccountButton = $('#create-account-button');
  const anonymousButton = $('#anonymous-button');
  const resetButton = $('#reset-button');
  let state = loadState();
  let currentUser = null;
  let skillContract = null;
  let selectedReviewSymbol = null;

  function cloneDefaultState() { return JSON.parse(JSON.stringify(DEFAULT_STATE)); }
  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      return saved ? { ...cloneDefaultState(), ...saved, watchlist: { ...cloneDefaultState().watchlist, ...(saved.watchlist || {}) } } : cloneDefaultState();
    } catch { return cloneDefaultState(); }
  }
  function persistState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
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
  function formatDate(value) { return value ? new Date(value).toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Unavailable'; }
  function formatMoney(value) { if (value === null || value === undefined || value === '') return '—'; const numeric = Number(value); return Number.isFinite(numeric) ? `$${numeric.toFixed(2)}` : '—'; }
  function formatPercent(value) { return Number.isFinite(Number(value)) ? `${Number(value) >= 0 ? '+' : ''}${Number(value).toFixed(2)}%` : '—'; }
  function makeNode(tag, className, value) { const node = document.createElement(tag); if (className) node.className = className; if (value !== undefined) node.textContent = value; return node; }
  function isAnonymous() { return Boolean(currentUser?.is_anonymous); }
  function hasSavedSymbols() { return Array.isArray(state.watchlist.symbols) && state.watchlist.symbols.length > 0; }
  function formMatchesSaved() { return JSON.stringify(normalizedSymbols()) === JSON.stringify(state.watchlist.symbols || []); }

  function renderRows(cards = []) {
    briefingList.replaceChildren();
    if (!cards.length) { briefingList.append(makeNode('p', 'muted', 'Save a watchlist, then run a report.')); return; }
    cards.forEach((card) => {
      const row = makeNode('article', 'briefing-row');
      const head = makeNode('div', 'briefing-head');
      const identity = makeNode('div');
      identity.append(makeNode('div', 'symbol', card.symbol));
      identity.append(makeNode('div', 'company', card.company || 'Market observation'));
      const status = card.reviewState === 'approved' ? 'Approved' : card.reviewState === 'rejected' ? 'Rejected' : card.held ? 'Review' : 'Ready';
      const move = makeNode('div', `move ${Number(card.percent_change) < 0 ? 'down' : ''}`, status);
      head.append(identity, move);
      const stats = makeNode('div', 'market-stats');
      [['Current / close', card.price], ['Open', card.open_price], ['Day high', card.high_price], ['Day low', card.low_price], ['Previous close', card.comparison_price], ['Change', formatPercent(card.percent_change)]].forEach(([label, value]) => {
        const item = makeNode('div', 'stat');
        item.append(makeNode('span', '', label), makeNode('strong', '', typeof value === 'string' && value.endsWith('%') ? value : formatMoney(value)));
        stats.append(item);
      });
      const details = makeNode('div', 'briefing-copy', card.copy || 'No explanation returned.');
      const meta = makeNode('div', 'source-link', `${card.reportScope === 'previous_close' ? 'Previous close' : 'Live session'} · ${card.market_status || 'market data'} · ${formatDate(card.observed_at)} · ${card.source || card.source_name || 'Source unavailable'}`);
      row.append(head, stats, details, meta);
      if (card.headlines?.length) {
        const news = makeNode('div', 'news-block');
        news.append(makeNode('strong', '', 'Related headlines'));
        const list = makeNode('ul', 'news-list');
        card.headlines.slice(0, 5).forEach((item) => {
          const li = makeNode('li');
          const link = makeNode('a', 'news-link', item.headline || item.claim || 'Open source article');
          link.href = item.url || item.source_url || '#'; link.target = '_blank'; link.rel = 'noreferrer';
          li.append(link); list.append(li);
        });
        news.append(list); row.append(news);
      } else row.append(makeNode('div', 'news-empty', 'No related headlines were returned for this report window.'));
      briefingList.append(row);
    });
    const latest = state.runs.at(-1);
    setText('#sources-value', `${latest?.evidenceMode === 'connected' ? 'Finnhub market data' : 'Labeled demo data'} · ${cards.length} symbol${cards.length === 1 ? '' : 's'}`);
  }

  function renderMemory() {
    const activeLessons = state.lessons.filter((lesson) => lesson.active !== false);
    setText('#watchlist-memory', `Saved symbols: ${state.watchlist.symbols.join(', ') || 'none'}`);
    setText('#lesson-memory', activeLessons.length ? `Active reviewer lessons: ${activeLessons.length}` : 'No reviewer lessons yet.');
    setText('#run-memory', `Reports remembered across sessions: ${state.runs.length}`);
    setText('#memory-status', activeLessons.length ? `${activeLessons.length} caution${activeLessons.length === 1 ? '' : 's'} will be checked on the next run.` : 'No active lessons yet.');
  }

  function renderReviewCallout() {
    const latest = state.runs.at(-1);
    const packets = latest?.reviewPackets || (latest?.reviewPacket ? [latest.reviewPacket] : []);
    const pending = packets.filter((packet) => !packet.decision);
    if (!pending.length) { reviewCallout.hidden = true; selectedReviewSymbol = null; return; }
    const packet = pending.find((item) => item.symbol === selectedReviewSymbol) || pending[0];
    selectedReviewSymbol = packet.symbol;
    reviewCallout.hidden = false;
    setText('#review-symbol', packet.symbol);
    setText('#review-reason', packet.reason);
    reviewButton.textContent = pending.length > 1 ? `Review ${packet.symbol} · ${pending.length} remaining` : `Review ${packet.symbol}`;
  }

  function renderState() {
    symbolsInput.value = state.watchlist.symbols.join(', ');
    pauseButton.setAttribute('aria-pressed', String(state.paused));
    pauseButton.textContent = state.paused ? 'Resume reports' : 'Pause reports';
    const latest = state.runs.at(-1);
    if (latest) { setText('#run-time', formatDate(latest.createdAt)); renderRows(latest.cards); setText('#run-status', latest.statusMessage); }
    else { setText('#run-time', 'No report yet'); renderRows([]); }
    renderReviewCallout(); renderMemory();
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
      return { symbol, company: market.company || 'Market observation', price: market.price, open_price: market.open_price, high_price: market.high_price, low_price: market.low_price, comparison_price: market.comparison_price, close_price: market.close_price, percent_change: market.percent_change, market_status: market.market_status, observed_at: market.observed_at, source: market.source_name || 'Finnhub Stock API', reportScope: scope, copy: item.explanation || 'No explanation returned.', held: item.support_status === 'held_for_review', headlines: contexts.get(symbol) || [], packet_id: packets.get(symbol)?.id || null };
    });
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
    if (!formMatchesSaved()) { setWatchlistMessage('Save the updated symbols before running a report.', true); return; }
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
      const packets = result.review_packets?.length ? result.review_packets.map((packet) => ({ packetId: packet.id || null, symbol: packet.symbol, reason: 'The available evidence does not support a verified causal explanation.', decision: packet.decision || null })) : cards.filter((card) => card.held).map((card) => ({ packetId: card.packet_id || null, symbol: card.symbol, reason: 'The available evidence does not support a verified causal explanation.', decision: null }));
      const runId = result.run_id || `SB-${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}-${String(state.runs.length + 1).padStart(3, '0')}`;
      state.runs.push({ runId, idempotencyKey, createdAt: new Date().toISOString(), reportScope: scope, status: packets.length ? 'held_for_review' : (result.status || 'completed'), evidenceMode: result.evidenceMode || 'demo', cards, reviewPackets: packets, reviewPacket: packets[0] || null, statusMessage: packets.length ? `${scope === 'previous_close' ? 'Previous-close' : 'Live'} report loaded with ${packets.length} explanation review item${packets.length === 1 ? '' : 's'}. Market facts are available now.` : `${scope === 'previous_close' ? 'Previous-close' : 'Live'} report loaded for ${symbols.length} symbol${symbols.length === 1 ? '' : 's'}.` });
      state.watchlist = { symbols };
      persistState(); runKeyInput.value = ''; renderState();
    } catch (error) { setRunStatus(friendlyReportError(error), true); }
    finally { runButton.disabled = false; previousButton.disabled = false; }
  }

  async function saveWatchlist(event) {
    event.preventDefault();
    const symbols = normalizedSymbols();
    setWatchlistMessage('');
    if (!symbols.length) { setWatchlistMessage('Enter at least one ticker before saving.', true); return; }
    const invalid = invalidSymbols(symbols);
    if (invalid.length) { setWatchlistMessage(invalidTickerMessage(invalid), true); return; }
    if (liveMode && client) {
      if (!currentUser) { setWatchlistMessage('Sign in or continue anonymously before saving a live watchlist.', true); return; }
      const payload = { user_id: currentUser.id, symbols, is_active: true, updated_at: new Date().toISOString() };
      const { data: existing, error: findError } = await client.from('watchlists').select('id').eq('user_id', currentUser.id).eq('is_active', true).maybeSingle();
      if (findError) { setWatchlistMessage(`Watchlist lookup failed: ${findError.message}`, true); return; }
      const request = existing?.id ? client.from('watchlists').update(payload).eq('id', existing.id) : client.from('watchlists').insert(payload);
      const { error } = await request;
      if (error) { setWatchlistMessage(`Watchlist save failed: ${error.message}`, true); return; }
    }
    state.watchlist = { symbols }; persistState(); renderMemory(); setWatchlistMessage(`Saved ${symbols.length} ticker${symbols.length === 1 ? '' : 's'}.`);
  }

  function openReview() {
    const latest = state.runs.at(-1); const packets = latest?.reviewPackets || (latest?.reviewPacket ? [latest.reviewPacket] : []);
    const packet = packets.find((item) => item.symbol === selectedReviewSymbol && !item.decision) || packets.find((item) => !item.decision); if (!packet) return;
    selectedReviewSymbol = packet.symbol; setText('#dialog-run-id', latest.runId); setText('#dialog-review-symbol', packet.symbol); setText('#dialog-review-reason', packet.reason); if (typeof reviewDialog.showModal === 'function') reviewDialog.showModal();
  }

  async function decideReview(decision) {
    const latest = state.runs.at(-1); const packets = latest?.reviewPackets || (latest?.reviewPacket ? [latest.reviewPacket] : []); const packet = packets.find((item) => item.symbol === selectedReviewSymbol && !item.decision) || packets.find((item) => !item.decision); if (!packet) return;
    if (client && currentUser && packet.packetId) { const { error } = await client.functions.invoke('run-stockbrief', { body: { action: 'review_decision', packet_id: packet.packetId, decision } }); if (error) { setText('#run-status', `Review decision failed: ${error.message}`); return; } }
    packet.decision = decision; packet.decidedAt = new Date().toISOString(); packet.decidedBy = currentUser?.email || 'demo reviewer';
    const card = latest.cards.find((item) => item.symbol === packet.symbol); if (card && decision === 'approved') { card.held = false; card.reviewState = 'approved'; } else if (card) card.reviewState = 'rejected';
    const remaining = packets.filter((item) => !item.decision).length; latest.status = remaining ? 'held_for_review' : 'completed'; latest.statusMessage = remaining ? `${packet.symbol} marked ${decision}. ${remaining} explanation review item${remaining === 1 ? '' : 's'} remain.` : 'All explanation review items are resolved. Market facts remain available in the report.';
    state.lessons.push({ lesson: decision === 'approved' ? 'Use qualified wording when market context does not prove causation.' : 'Keep unsupported causal explanations held for review.', active: true, learnedFrom: latest.runId, outcome: decision, createdAt: new Date().toISOString() });
    selectedReviewSymbol = null; persistState(); renderState(); reviewDialog.close();
  }

  function downloadLatest() {
    const latest = state.runs.at(-1); if (!latest) { setText('#run-status', 'Run a report before downloading.'); return; }
    const lines = [`StockBrief report · ${latest.reportScope === 'previous_close' ? 'Previous close' : 'Live session'}`, `Run: ${latest.runId}`, `Created: ${formatDate(latest.createdAt)}`, ''];
    latest.cards.forEach((card) => { lines.push(`${card.symbol} · ${card.company || 'Market observation'}`, `Current / close: ${formatMoney(card.price)}`, `Open: ${formatMoney(card.open_price)}`, `Day high: ${formatMoney(card.high_price)}`, `Day low: ${formatMoney(card.low_price)}`, `Previous close: ${formatMoney(card.comparison_price)}`, `Change: ${formatPercent(card.percent_change)}`, `Explanation: ${card.copy || 'None'}`, 'Headlines:', ...(card.headlines || []).map((item) => `- ${item.headline || item.claim} ${item.url || item.source_url || ''}`), ''); });
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }); const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `${latest.runId}-stockbrief.txt`; link.click(); URL.revokeObjectURL(link.href); setText('#run-status', 'Latest report downloaded.');
  }

  async function scheduleReport() {
    if (!liveMode || !client) { setText('#run-status', 'Email scheduling is available in live mode after account setup.'); return; }
    if (!currentUser?.email) { setRunStatus('Log in with an account email to send scheduled reports. Anonymous sessions cannot schedule email.', true); return; }
    const { data, error } = await client.functions.invoke('run-stockbrief', { body: { action: 'schedule_report', report_scope: 'live', timezone: 'America/Los_Angeles' } });
    if (error) { setText('#run-status', `Schedule failed: ${error.message}`); return; }
    if (data?.reasons?.includes('email_provider_required_for_delivery')) setText('#run-status', `Market-close schedule saved for ${currentUser.email}; connect the email provider and scheduler before delivery.`);
    else if (data?.reasons?.includes('provider_configured_cron_setup_required')) setText('#run-status', `Market-close schedule saved for ${currentUser.email}; the provider is configured, but the Supabase Cron processor still needs to be enabled.`);
    else setText('#run-status', `Market-close report scheduled for ${currentUser.email}.`);
  }

  function resetDemo() { state = cloneDefaultState(); localStorage.removeItem(STORAGE_KEY); runKeyInput.value = ''; renderState(); setText('#run-status', 'Demo memory cleared.'); }
  async function refreshAuth() {
    if (!client) { currentUser = null; authState.textContent = liveMode ? 'Unavailable' : 'Demo'; authMessage.textContent = liveMode ? 'Live mode needs Supabase configuration.' : 'Demo mode is active. Use the labeled fixtures without signing in.'; return; }
    const { data } = await client.auth.getSession(); currentUser = data.session?.user || null; authState.textContent = currentUser ? (isAnonymous() ? 'Anonymous' : 'Signed in') : 'Signed out'; signoutButton.hidden = !currentUser; createAccountButton.hidden = Boolean(currentUser); anonymousButton.hidden = Boolean(currentUser); authForm.querySelector('.auth-submit').hidden = Boolean(currentUser); authForm.querySelector('#auth-email').disabled = Boolean(currentUser); authForm.querySelector('#auth-password').disabled = Boolean(currentUser); authMessage.textContent = currentUser ? (isAnonymous() ? 'Anonymous session: reports and downloads are available; email scheduling needs an account email.' : `Signed in as ${currentUser.email}.`) : 'Sign in, create an account, or continue anonymously.';
  }
  async function signIn(event) { event.preventDefault(); if (!client) { authMessage.textContent = 'Demo mode does not require sign-in.'; return; } authMessage.textContent = 'Signing in…'; const { error } = await client.auth.signInWithPassword({ email: $('#auth-email').value.trim(), password: $('#auth-password').value }); await refreshAuth(); if (error) authMessage.textContent = `Sign-in failed: ${error.message}`; else authMessage.textContent = 'Signed in.'; }
  async function createAccount() { if (!client) { authMessage.textContent = 'Create an account in live mode.'; return; } const email = $('#auth-email').value.trim(); const password = $('#auth-password').value; if (!email || !password) { authMessage.textContent = 'Enter an email and password first.'; return; } const { data, error } = await client.auth.signUp({ email, password }); await refreshAuth(); authMessage.textContent = error ? `Account creation failed: ${error.message}` : (data.session ? 'Account created and signed in.' : 'Account created. Check your email if confirmation is required.'); }
  async function continueAnonymously() { if (!client) { authMessage.textContent = 'Anonymous sessions are available in live mode.'; return; } authMessage.textContent = 'Starting anonymous session…'; const { error } = await client.auth.signInAnonymously(); await refreshAuth(); authMessage.textContent = error ? `Anonymous sign-in failed: ${error.message}` : 'Anonymous session started.'; }

  $('#mode-pill').textContent = liveMode ? 'Live market reports' : 'Demo market reports';
  $('#watchlist-form').addEventListener('submit', saveWatchlist); symbolsInput.addEventListener('input', () => { setWatchlistMessage(''); });
  authForm.addEventListener('submit', signIn); createAccountButton.addEventListener('click', createAccount); anonymousButton.addEventListener('click', continueAnonymously); signoutButton.addEventListener('click', async () => { if (client) await client.auth.signOut(); await refreshAuth(); });
  runButton.addEventListener('click', () => runReport('live')); previousButton.addEventListener('click', () => runReport('previous_close')); downloadButton.addEventListener('click', downloadLatest); scheduleButton.addEventListener('click', scheduleReport);
  reviewButton.addEventListener('click', openReview); $('#approve-button').addEventListener('click', () => decideReview('approved')); $('#reject-button').addEventListener('click', () => decideReview('rejected'));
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
  setText('#window-value', `Current session · ${new Date().toLocaleString([], { timeZoneName: 'short' })}`); renderState(); refreshAuth(); loadSkillContract();
})();
