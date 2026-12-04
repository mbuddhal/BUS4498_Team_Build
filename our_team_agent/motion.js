/* StockBrief motion layer. Presentation only: it reads the page, never the app's state.
 * - Sign-in: a ridgeline "market surface" background and a one-time headline reveal.
 * - Workspace: a glider that slides between ticker tabs. Nothing else moves.
 * - Lenis smooths scrolling. All of it is skipped under prefers-reduced-motion. */
(() => {
  'use strict';

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => reduced.matches;
  const root = document.documentElement;
  const token = (name) => getComputedStyle(root).getPropertyValue(name).trim();

  /* Smooth scrolling */
  if (window.Lenis && !still()) {
    try { window.stockbriefLenis = new window.Lenis({ autoRaf: true, lerp: 0.12, anchors: true }); }
    catch { /* Native scrolling stays if Lenis cannot start. */ }
  }

  /* Keyboard-driven changes never animate; pointer-driven ones may. */
  window.addEventListener('keydown', () => { document.body.dataset.input = 'keyboard'; }, true);
  window.addEventListener('pointerdown', () => { document.body.dataset.input = 'pointer'; }, true);

  /* Sign-in background: stacked price ridges, nearest rows brightest */
  function startRidges() {
    const canvas = document.getElementById('bg-threads');
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;
    const accent = token('--color-accent') || 'green';
    const paper = token('--color-paper') || 'black';
    const ROWS = 30;
    let width = 0; let height = 0; let frame = 0; let running = false;
    let pointerX = 0.62; let easedX = 0.62; let pointerOn = 0; let easedOn = 0;

    /* Smooth value noise: enough structure to read as price action, cheap enough for every frame. */
    const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
    const smooth = (v) => v * v * (3 - 2 * v);
    function noise(x, y) {
      const xi = Math.floor(x); const yi = Math.floor(y); const xf = smooth(x - xi); const yf = smooth(y - yi);
      const top = hash(xi, yi) + (hash(xi + 1, yi) - hash(xi, yi)) * xf;
      const bottom = hash(xi, yi + 1) + (hash(xi + 1, yi + 1) - hash(xi, yi + 1)) * xf;
      return top + (bottom - top) * yf;
    }
    function resize() {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth; height = window.innerHeight;
      canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    function draw(time) {
      const t = time / 1000;
      easedX += (pointerX - easedX) * 0.05; easedOn += (pointerOn - easedOn) * 0.05;
      ctx.clearRect(0, 0, width, height);
      const top = height * 0.6; const span = height * 0.46; const step = Math.max(6, width / 180);
      for (let row = 0; row < ROWS; row += 1) {
        const depth = row / (ROWS - 1);
        const baseY = top + span * depth * depth * 0.55 + span * depth * 0.45;
        const amplitude = height * (0.07 + 0.2 * depth);
        ctx.beginPath();
        ctx.moveTo(-step, height + 2);
        for (let x = -step; x <= width + step; x += step) {
          const u = x / width;
          const centre = Math.exp(-((u - 0.6) ** 2) / 0.07);
          const cursor = Math.exp(-((u - easedX) ** 2) / 0.012) * easedOn * 0.6;
          const n = noise(u * 5.5 + row * 0.35 + t * 0.12, row * 0.42 - t * 0.2);
          const detail = noise(u * 22 + t * 0.3, row * 1.7) * 0.18;
          const lift = Math.pow(n, 2.4) + detail * centre;
          ctx.lineTo(x, baseY - amplitude * (0.12 + centre + cursor) * lift);
        }
        ctx.lineTo(width + step, height + 2);
        ctx.closePath();
        ctx.globalAlpha = 1; ctx.fillStyle = paper; ctx.fill();
        ctx.globalAlpha = 0.08 + 0.55 * depth * depth; ctx.strokeStyle = accent; ctx.lineWidth = 1; ctx.lineJoin = 'round'; ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    function loop(time) { draw(time); frame = requestAnimationFrame(loop); }
    function sync() {
      const onSignin = document.body.dataset.screen !== 'workspace';
      const shouldRun = onSignin && !still() && !document.hidden;
      if (shouldRun && !running) { running = true; frame = requestAnimationFrame(loop); }
      if (!shouldRun && running) { running = false; cancelAnimationFrame(frame); }
      if (!shouldRun && onSignin) draw(20000);
    }
    window.addEventListener('resize', () => { resize(); if (!running) draw(20000); });
    window.addEventListener('pointermove', (event) => { pointerX = event.clientX / Math.max(width, 1); pointerOn = 1; }, { passive: true });
    document.addEventListener('pointerleave', () => { pointerOn = 0; });
    document.addEventListener('visibilitychange', sync);
    reduced.addEventListener('change', sync);
    resize(); sync();
    return sync;
  }

  /* Sign-in headline: words rise in one after another */
  function prepareReveal() {
    const heading = document.querySelector('.signin-intro h1');
    if (heading && !heading.querySelector('.word')) {
      const words = heading.textContent.trim().split(/\s+/);
      heading.setAttribute('aria-label', words.join(' '));
      heading.replaceChildren();
      words.forEach((word, index) => {
        const span = document.createElement('span');
        span.className = 'word'; span.textContent = word; span.style.setProperty('--i', index);
        span.setAttribute('aria-hidden', 'true');
        heading.append(span, ' ');
      });
    }
    document.querySelectorAll('.signin-intro .lead, .signin-panel').forEach((node, index) => {
      node.setAttribute('data-rise', ''); node.style.setProperty('--i', index);
    });
    root.classList.add('js-motion');
  }
  function playReveal() {
    document.body.classList.remove('is-in');
    const show = () => document.body.classList.add('is-in');
    requestAnimationFrame(() => requestAnimationFrame(show));
    setTimeout(show, 120);
  }

  /* Ticker tabs: a glider slides to the selected stock (pointer only) */
  const strip = document.getElementById('ticker-rail');
  let gliderX = null;
  function placeGlider() {
    if (!strip || strip.querySelector('.tab-glider')) return;
    const selected = strip.querySelector('[role="tab"][aria-selected="true"]');
    if (!selected || !selected.offsetWidth) { strip.classList.remove('has-glider'); return; }
    strip.classList.add('has-glider');
    const glider = document.createElement('span');
    glider.className = 'tab-glider'; glider.setAttribute('aria-hidden', 'true');
    const targetX = selected.offsetLeft;
    const slide = gliderX !== null && gliderX !== targetX && !still() && document.body.dataset.input !== 'keyboard';
    glider.style.setProperty('--w', `${selected.offsetWidth}px`);
    glider.style.setProperty('--x', `${slide ? gliderX : targetX}px`);
    strip.prepend(glider);
    if (slide) requestAnimationFrame(() => { glider.classList.add('is-moving'); glider.style.setProperty('--x', `${targetX}px`); });
    gliderX = targetX;
  }
  function resetGlider() { gliderX = null; strip?.querySelector('.tab-glider')?.remove(); placeGlider(); }

  /* Wiring: follow what the app renders */
  prepareReveal();
  const syncRidges = startRidges();
  if (strip) new MutationObserver(placeGlider).observe(strip, { childList: true });
  let lastScreen = null;
  function onScreen() {
    const screen = document.body.dataset.screen;
    if (screen === lastScreen) return;
    const firstLoad = lastScreen === null;
    lastScreen = screen;
    if (screen !== 'signin') resetGlider();
    else if (!firstLoad || !document.body.classList.contains('is-in')) playReveal();
    syncRidges?.();
    window.stockbriefLenis?.scrollTo(0, { immediate: true });
  }
  new MutationObserver(onScreen).observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });
  onScreen();
  window.addEventListener('resize', resetGlider);
})();
