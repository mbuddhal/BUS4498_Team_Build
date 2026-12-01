(() => {
  'use strict';

  const STORAGE_KEY = 'stockbrief.demo.v2';
  const DEMO_FIXTURES = {
    AAPL: { company: 'Apple Inc.', change: '+1.84%', direction: 'up', copy: 'Price moved higher during the observation window. No verified cause was found in the supplied context.', source: 'Synthetic classroom fixture', held: false },
    MSFT: { company: 'Microsoft Corp.', change: '+0.62%', direction: 'up', copy: 'Price was modestly higher. No source-backed event was attached to this classroom observation.', source: 'Synthetic classroom fixture', held: false },
    NVDA: { company: 'NVIDIA Corp.', change: '-1.21%', direction: 'down', copy: 'Price moved lower. The cause question is held for human review rather than guessed.', source: 'Synthetic classroom fixture · no causal source', held: true },
  };
  const DEFAULT_STATE = {
    watchlist: { symbols: ['AAPL', 'MSFT', 'NVDA'], recipient: 'student@example.edu', schedule: 'close' },
    paused: false,
    runs: [],
    reviews: [],
    lessons: [],
    reports: [],
  };

  const config = window.STOCKBRIEF_CONFIG || { mode: 'demo' };
  const params = new URLSearchParams(window.location.search);
  const liveMode = params.get('mode') === 'live' || config.mode === 'live';
  const client = liveMode && window.supabase?.createClient && config.supabaseUrl && config.supabasePublishableKey
    ? window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey)
    : null;
  const $ = (selector) => document.querySelector(selector);
  const symbolsInput = $('#symbols');
  const recipientInput = $('#recipient');
  const scheduleInput = $('#schedule');
  const runKeyInput = $('#run-key');
  const runStatus = $('#run-status');
  const briefingList = $('#briefing-list');
  const reviewCallout = $('#review-callout');
  const pauseButton = $('#pause-button');
  const runButton = $('#run-button');
  const reviewDialog = $('#review-dialog');
  const authForm = $('#auth-form');
  const authMessage = $('#auth-message');
  const authState = $('#auth-state');
  const signoutButton = $('#signout-button');
  const resetButton = $('#reset-button');
  let state = loadState();
  let currentUser = null;
  let skillContract = null;

  function cloneDefaultState() { return JSON.parse(JSON.stringify(DEFAULT_STATE)); }

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      return saved ? { ...cloneDefaultState(), ...saved } : cloneDefaultState();
    } catch { return cloneDefaultState(); }
  }

  function persistState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }

  function setText(selector, value) {
    const node = $(selector);
    if (node) node.textContent = String(value);
  }

  function normalizedSymbols() { return symbolsInput.value.split(',').map((value) => value.trim().toUpperCase()).filter(Boolean).slice(0, 20); }

  function isEmail(value) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value); }

  function formatDate(value) { return new Date(value).toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }); }

  function makeNode(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }

  function renderRows(cards = []) {
    briefingList.replaceChildren();
    if (!cards.length) { briefingList.append(makeNode('p', 'muted', 'Add at least one symbol to begin.')); return; }
    cards.forEach((card) => {
      const row = makeNode('article', 'briefing-row');
      const identity = makeNode('div');
      identity.append(makeNode('div', 'symbol', card.symbol));
      identity.append(makeNode('div', 'company', card.company || (card.reviewState ? 'Reviewer decision recorded' : 'Watchlist symbol')));
      const details = makeNode('div');
      details.append(makeNode('div', 'briefing-copy', card.copy || card.explanation || 'No explanation returned.'));
      const source = card.source_url ? `${card.source_name || 'External source'} · ${formatDate(card.observed_at)}` : (card.source || 'No verified source');
      details.append(makeNode('div', 'source-link', source));
      const status = card.reviewState === 'approved' ? 'Approved' : card.held ? 'Review' : (card.percent_change !== undefined ? `${card.percent_change >= 0 ? '+' : ''}${card.percent_change}%` : (card.change || 'Ready'));
      const move = makeNode('div', `move ${card.direction === 'down' || card.held ? 'down' : ''}`, status);
      row.append(identity, details, move);
      briefingList.append(row);
    });
    setText('#sources-value', `${currentRunModeLabel()} · ${cards.length} symbol${cards.length === 1 ? '' : 's'}`);
  }

  function currentRunModeLabel() {
    const latest = state.runs.at(-1);
    if (latest?.evidenceMode === 'external') return 'External market tool';
    if (latest?.evidenceMode === 'partial_external') return 'External tool + fixture fallback';
    return 'Synthetic classroom fixtures';
  }

  function renderMemory() {
    const activeLessons = state.lessons.filter((lesson) => lesson.active !== false);
    setText('#watchlist-memory', `Saved watchlist: ${state.watchlist.symbols.join(', ') || 'none'} · ${state.watchlist.schedule} schedule`);
    setText('#lesson-memory', activeLessons.length ? `Active reviewer lessons: ${activeLessons.length}` : 'No reviewer lessons yet; the first held item can teach a caution.');
    setText('#run-memory', `Runs remembered across sessions: ${state.runs.length}`);
    setText('#memory-status', activeLessons.length ? `${activeLessons.length} active lesson${activeLessons.length === 1 ? '' : 's'} will be checked on the next run.` : 'No active lessons yet.');
  }

  function renderReviewCallout() {
    const latest = state.runs.at(-1);
    const packet = latest?.reviewPacket;
    if (!packet || packet.decision) { reviewCallout.hidden = true; return; }
    reviewCallout.hidden = false;
    setText('#review-symbol', packet.symbol);
    setText('#review-reason', packet.reason);
  }

  function renderState() {
    symbolsInput.value = state.watchlist.symbols.join(', ');
    recipientInput.value = state.watchlist.recipient;
    scheduleInput.value = state.watchlist.schedule;
    pauseButton.setAttribute('aria-pressed', String(state.paused));
    pauseButton.textContent = state.paused ? 'Resume runs' : 'Pause runs';
    const latest = state.runs.at(-1);
    if (latest) {
      setText('#run-time', formatDate(latest.createdAt));
      setText('#dialog-run-id', latest.runId);
      renderRows(latest.cards);
      setText('#run-status', latest.statusMessage);
    } else renderRows([]);
    renderReviewCallout();
    renderMemory();
  }

  async function loadSkillContract() {
    if (skillContract) return skillContract;
    try {
      const response = await fetch('./agent/skills/stockbrief-briefing/skill-contract.json', { cache: 'no-store' });
      if (!response.ok) throw new Error(`skill_${response.status}`);
      skillContract = await response.json();
      setText('#skill-status', `Loaded ${skillContract.name} v${skillContract.version} for every T6 run.`);
      return skillContract;
    } catch {
      setText('#skill-status', 'Skill contract unavailable. Use the local server or deployed link before running.');
      return null;
    }
  }

  function createDemoCards(symbols, externalResult) {
    const quotes = new Map((externalResult?.quotes || []).map((quote) => [quote.symbol, quote]));
    return symbols.map((symbol) => {
      const quote = quotes.get(symbol);
      if (quote) return { symbol, company: 'External market observation', percent_change: quote.percent_change, copy: `Observed ${quote.percent_change >= 0 ? 'higher' : 'lower'} over the available comparison window. No verified cause was found in the supplied context.`, source_name: quote.source_name, source_url: quote.source_url, observed_at: quote.observed_at, held: false, limitations: ['Context retrieval is not connected in demo mode.'] };
      const fixture = DEMO_FIXTURES[symbol];
      return fixture ? { symbol, ...fixture } : { symbol, company: 'Unresolved symbol', change: 'Held', copy: 'No market fixture or verified external observation is available. StockBrief holds the item instead of inventing data.', source: 'No verified source · held for review', held: true };
    });
  }

  async function runLiveCheck(symbols, idempotencyKey) {
    if (!client || !currentUser) throw new Error('Sign in before running a live check.');
    const { data, error } = await client.functions.invoke('run-stockbrief', { body: { symbols, recipient_email: recipientInput.value.trim(), idempotency_key: idempotencyKey, market_evidence: [], context_evidence: [] } });
    if (error) throw error;
    return { ...data, evidenceMode: 'connected' };
  }

  async function runCheck() {
    if (state.paused) { setText('#run-status', 'Runs are paused by the owner. Resume before starting a new check.'); return; }
    const symbols = normalizedSymbols();
    const recipient = recipientInput.value.trim();
    const idempotencyKey = runKeyInput.value.trim() || `SB-${crypto.randomUUID()}`;
    if (!symbols.length) { setText('#run-status', 'Enter at least one stock symbol.'); return; }
    if (!isEmail(recipient)) { setText('#run-status', 'Enter a valid briefing recipient before running.'); return; }
    if (state.runs.some((run) => run.idempotencyKey === idempotencyKey)) {
      const prior = state.runs.find((run) => run.idempotencyKey === idempotencyKey);
      setText('#run-status', `Duplicate run refused. Existing run ${prior.runId} remains the only result for this key.`);
      renderRows(prior.cards);
      return;
    }
    if (!await loadSkillContract()) return;
    const memoryApplied = state.lessons.filter((lesson) => lesson.active !== false).slice(-10).reverse();
    setText('#run-status', liveMode && client ? 'Calling the authenticated workflow…' : 'Checking the external market-data tool, then applying the briefing skill…');
    runButton.disabled = true;
    try {
      let result;
      if (liveMode && client) result = await runLiveCheck(symbols, idempotencyKey);
      else {
        const external = await window.StockBriefMarketTool.fetchQuotes(symbols);
        const cards = createDemoCards(symbols, external);
        result = { status: cards.some((card) => card.held) ? 'held_for_review' : 'completed', evidenceMode: external.mode, cards, toolFailures: external.failures, checkedAt: external.checked_at };
      }
      const runId = `SB-${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}-${String(state.runs.length + 1).padStart(3, '0')}`;
      const cards = result.cards || (result.briefing || []).map((item) => ({ symbol: item.symbol, copy: item.explanation || item.movement, source: item.citations?.join(' · ') || 'No verified source citation', held: item.support_status === 'held_for_review' }));
      const heldCard = cards.find((card) => card.held);
      state.watchlist = { symbols, recipient, schedule: scheduleInput.value };
      const evidenceMode = result.evidenceMode || 'connected';
      const fallbackNote = evidenceMode === 'unavailable' ? ' The external tool was attempted; labeled fixtures were used because the browser could not reach it.' : '';
      state.runs.push({ runId, idempotencyKey, createdAt: new Date().toISOString(), status: heldCard ? 'held_for_review' : (result.status || 'completed'), evidenceMode, toolFailures: result.toolFailures || [], cards, memoryApplied: memoryApplied.map((lesson) => lesson.lesson), checkedControls: ['skill_contract', 'freshness/source labels', 'duplicate key', 'non-advice wording', 'human review gate'], reviewPacket: heldCard ? { symbol: heldCard.symbol, reason: 'The available evidence does not support a verified causal explanation.', decision: null } : null, statusMessage: heldCard ? `Run ${runId} completed with a held item. The cause question must be reviewed by a person.${fallbackNote}` : `Run ${runId} completed. Evidence mode: ${evidenceMode}. No trading direction was produced.${fallbackNote}` });
      persistState();
      runKeyInput.value = idempotencyKey;
      renderState();
    } catch (error) { setText('#run-status', `Run failed safely: ${error.message || 'check the configured workflow.'}`); }
    finally { runButton.disabled = false; }
  }

  function saveWatchlist(event) {
    event.preventDefault();
    const symbols = normalizedSymbols();
    const recipient = recipientInput.value.trim();
    if (!symbols.length) { setText('#run-status', 'Enter at least one symbol before saving.'); return; }
    if (!isEmail(recipient)) { setText('#run-status', 'Watchlist not saved: enter a valid recipient email.'); return; }
    state.watchlist = { symbols, recipient, schedule: scheduleInput.value };
    persistState();
    renderMemory();
    setText('#run-status', 'Watchlist saved. It will be reused after the next session starts.');
  }

  function openReview() {
    const latest = state.runs.at(-1);
    if (!latest?.reviewPacket || latest.reviewPacket.decision) return;
    setText('#dialog-run-id', latest.runId);
    setText('#dialog-review-symbol', latest.reviewPacket.symbol);
    setText('#dialog-review-reason', latest.reviewPacket.reason);
    if (typeof reviewDialog.showModal === 'function') reviewDialog.showModal();
  }

  function decideReview(decision) {
    const latest = state.runs.at(-1);
    if (!latest?.reviewPacket || latest.reviewPacket.decision) return;
    latest.reviewPacket.decision = decision;
    latest.reviewPacket.decidedAt = new Date().toISOString();
    latest.reviewPacket.decidedBy = currentUser?.email || 'demo reviewer';
    const card = latest.cards.find((item) => item.symbol === latest.reviewPacket.symbol);
    if (decision === 'approved' && card) {
      card.held = false;
      card.reviewState = 'approved';
      latest.status = 'completed';
      latest.statusMessage = `Reviewer approved qualified wording for ${card.symbol}. No trade direction was approved.`;
      state.lessons.push({ lesson: 'When evidence lacks a causal source, state no verified cause and keep monitoring neutral.', active: true, learnedFrom: latest.runId, outcome: 'approved_qualified_wording', createdAt: new Date().toISOString() });
    } else {
      latest.status = 'evidence_stop';
      latest.statusMessage = 'Reviewer rejected the unsupported insight. No briefing containing that claim was sent.';
      state.lessons.push({ lesson: 'Keep unsupported causal explanations held for human review.', active: true, learnedFrom: latest.runId, outcome: 'rejected_unsupported_insight', createdAt: new Date().toISOString() });
    }
    persistState();
    renderState();
    reviewDialog.close();
  }

  function reportProblem() {
    const latest = state.runs.at(-1);
    const note = window.prompt('Describe the problem for the reviewer. This report does not change the run decision:');
    if (!note?.trim() || !latest) return;
    state.reports.push({ runId: latest.runId, note: note.trim(), reportedAt: new Date().toISOString() });
    persistState();
    setText('#run-status', `Problem report saved for ${latest.runId}. A reviewer must inspect it separately.`);
  }

  function resetDemo() {
    state = cloneDefaultState();
    localStorage.removeItem(STORAGE_KEY);
    runKeyInput.value = '';
    renderState();
    setText('#run-status', 'Demo memory cleared. This is the reset step between test cases.');
  }

  async function refreshAuth() {
    if (!client) { currentUser = null; authState.textContent = liveMode ? 'Unavailable' : 'Demo'; authMessage.textContent = liveMode ? 'Live configuration is incomplete. Use the demo link or configure Supabase first.' : 'Demo mode is active. Sign-in is only needed for the connected workflow.'; return; }
    const { data } = await client.auth.getSession();
    currentUser = data.session?.user || null;
    authState.textContent = currentUser ? 'Signed in' : 'Signed out';
    signoutButton.hidden = !currentUser;
    authForm.querySelector('.auth-submit').hidden = Boolean(currentUser);
    authForm.querySelector('#auth-email').disabled = Boolean(currentUser);
    authForm.querySelector('#auth-password').disabled = Boolean(currentUser);
    authMessage.textContent = currentUser ? `Signed in as ${currentUser.email}.` : 'Sign in with the Supabase test user before using live mode.';
  }

  async function signIn(event) {
    event.preventDefault();
    if (!client) {
      authMessage.textContent = liveMode
        ? 'Live sign-in is unavailable because the Supabase client is not configured.'
        : 'Demo mode does not use moderator sign-in. Save a watchlist and run the demo directly.';
      return;
    }
    authMessage.textContent = 'Signing in…';
    const { error } = await client.auth.signInWithPassword({ email: $('#auth-email').value.trim(), password: $('#auth-password').value });
    authMessage.textContent = error ? `Sign-in failed: ${error.message}` : 'Signed in.';
    await refreshAuth();
  }

  $('#mode-pill').textContent = liveMode ? 'Live connection' : 'Demo + external tool';
  $('#watchlist-form').addEventListener('submit', saveWatchlist);
  authForm.addEventListener('submit', signIn);
  signoutButton.addEventListener('click', async () => { if (client) await client.auth.signOut(); await refreshAuth(); });
  runButton.addEventListener('click', runCheck);
  $('#review-button').addEventListener('click', openReview);
  $('#approve-button').addEventListener('click', () => decideReview('approved'));
  $('#reject-button').addEventListener('click', () => decideReview('rejected'));
  $('#report-button').addEventListener('click', reportProblem);
  pauseButton.addEventListener('click', () => { state.paused = !state.paused; persistState(); renderState(); setText('#run-status', state.paused ? 'Runs are paused. No retrieval or delivery action can start.' : 'Runs are resumed.'); });
  resetButton.addEventListener('click', resetDemo);
  if (client) client.auth.onAuthStateChange(() => refreshAuth());
  setText('#window-value', `Current session · ${new Date().toLocaleString([], { timeZoneName: 'short' })}`);
  setText('#run-time', 'No run yet');
  setText('#sources-value', 'Awaiting first run');
  renderState();
  refreshAuth();
  loadSkillContract();
})();
