/* ============================================================
IFRAME LAB: portal shell (top frame)
- Loads the embedded app in a same-origin iframe
- Mirrors the iframe route into its own URL (?app-route-hash=%2Fdashboard)
- Polls the Pendo agent in BOTH frames and logs which guide shows,
  with seenReason, autoOrdering positions and lastGuideStepSeen
============================================================ */
(function () {
  const LOG_KEY = 'iframe-lab-log';
  const BOOT_KEY = 'iframe-lab-boot';
  const GUIDES_KEY = 'iframe-lab-guides';
  const DEFAULT_GUIDES = {
    a: 'jbJ-ByvrdXOT7yRadNiAg67wOlY', // RC - InApp Guide 1 - Dashboard Welcome (copy)
    b: 'BYctX2SgI1pgTWJkoNWxHyEvdZE'  // RC - InApp Guide 2 - Dashboard Guide (copy)
  };

  const opts = window.IFRAME_LAB || { agent: 'both', boot: 'shell' };
  const $ = id => document.getElementById(id);
  const iframe = $('ifl-iframe');
  const logEl = $('ifl-log');
  const t0 = performance.now();

  // ---------- storage helpers (wrapped: storage can throw) ----------
  const store = {
    get(k, s) { try { return (s || localStorage).getItem(k); } catch (e) { return null; } },
    set(k, v, s) { try { (s || localStorage).setItem(k, v); } catch (e) {} }
  };

  // ---------- log ----------
  let lines = [];
  try { lines = JSON.parse(store.get(LOG_KEY, sessionStorage) || '[]'); } catch (e) { lines = []; }

  function stamp() {
    const d = new Date();
    return d.toISOString().slice(11, 23) + 'Z  +' + ((performance.now() - t0) / 1000).toFixed(2) + 's';
  }
  function log(msg) {
    lines.push(stamp() + '  ' + msg);
    if (lines.length > 400) lines = lines.slice(-400);
    store.set(LOG_KEY, JSON.stringify(lines), sessionStorage);
    logEl.textContent = lines.join('\n');
    logEl.scrollTop = logEl.scrollHeight;
  }
  logEl.textContent = lines.length ? lines.join('\n') : '(nothing logged yet)';

  // ---------- controls ----------
  let guides = DEFAULT_GUIDES;
  try { guides = Object.assign({}, DEFAULT_GUIDES, JSON.parse(store.get(GUIDES_KEY) || '{}')); } catch (e) {}
  $('ifl-guide-a').value = guides.a;
  $('ifl-guide-b').value = guides.b;
  ['a', 'b'].forEach(k => {
    $('ifl-guide-' + k).addEventListener('change', e => {
      guides[k] = e.target.value.trim();
      store.set(GUIDES_KEY, JSON.stringify(guides));
      log('[lab] Guide ' + k.toUpperCase() + ' set to ' + guides[k]);
    });
  });

  $('ifl-agent').value = opts.agent;
  $('ifl-boot').value = opts.boot;

  function reloadWith(changes) {
    const url = new URL(location.href);
    url.searchParams.delete('app-route-hash');
    url.hash = '';
    Object.keys(changes).forEach(k => url.searchParams.set(k, changes[k]));
    location.href = url.toString();
  }
  $('ifl-agent').addEventListener('change', e => reloadWith({ agent: e.target.value }));
  $('ifl-boot').addEventListener('change', e => reloadWith({ boot: e.target.value }));
  $('ifl-reload-page').addEventListener('click', () => reloadWith({}));
  $('ifl-reload-iframe').addEventListener('click', () => { log('[lab] reloading iframe only'); loadIframe(); });
  $('ifl-clear').addEventListener('click', () => { lines = []; store.set(LOG_KEY, '[]', sessionStorage); logEl.textContent = '(nothing logged yet)'; });
  $('ifl-copy').addEventListener('click', () => {
    const text = lines.join('\n');
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject())
      .then(() => log('[lab] log copied'))
      .catch(() => log('[lab] copy failed, select the log and copy manually'));
  });

  // ---------- iframe + route mirroring ----------
  function loadIframe() {
    store.set(BOOT_KEY, opts.boot, sessionStorage);
    iframe.src = opts.boot === 'direct' ? 'iframe-lab-app.html?route=dashboard' : 'iframe-lab-app.html';
  }

  window.addEventListener('message', e => {
    if (e.origin !== location.origin || !e.data || e.data.source !== 'iframe-lab-app') return;
    const route = e.data.route;
    log('[iframe] route -> ' + (route === null ? '(index)' : '/' + route) + '   ' + e.data.url.replace(location.origin, ''));
    // Mirror the route into the shell URL, like the osapiens portal does
    const url = new URL(location.href);
    if (route) url.searchParams.set('app-route-hash', '/' + route);
    else url.searchParams.delete('app-route-hash');
    url.hash = '/web/portal?application=iframe-lab-app';
    history.replaceState(history.state, '', url.toString());
  });

  // ---------- Pendo inspection ----------
  function inspect(win) {
    const out = { loaded: false };
    let p;
    try { p = win.pendo; } catch (e) { out.error = 'cross-origin'; return out; }
    if (!p || typeof p.getVersion !== 'function') return out;
    out.loaded = true;
    const safe = f => { try { return f(); } catch (e) { return undefined; } };
    out.version = safe(() => p.getVersion());
    out.visitor = safe(() => p.getVisitorId());
    out.url = safe(() => win.location.pathname + win.location.search);
    const order = safe(() => p.autoOrdering) || [];
    out.idxA = order.indexOf(guides.a);
    out.idxB = order.indexOf(guides.b);
    const all = safe(() => p.guides) || [];
    out.guideCount = all.length;
    const nameOf = id => { const g = all.find(x => x.id === id); return g ? g.name : (id === guides.a ? 'Guide A' : id === guides.b ? 'Guide B' : id); };
    out.shown = all.filter(g => safe(() => g.isShown && g.isShown())).map(g => g.name);
    const l = safe(() => p.lastGuideStepSeen) || {};
    out.last = l.guideId ? nameOf(l.guideId) + ' | ' + l.state + (l.seenReason ? ' | ' + l.seenReason : '') : '-';
    out.lastKey = l.guideId ? [l.guideId, l.guideStepId, l.state, l.seenReason].join('|') : '';
    return out;
  }

  function renderStatus(el, s, label) {
    if (!s.loaded) {
      el.innerHTML = '<dt>Agent</dt><dd>' + (s.error || (label === 'shell' && opts.agent === 'iframe' ? 'not loaded (iframe only mode)' : 'not loaded yet')) + '</dd>';
      return;
    }
    const idx = n => n === -1 ? '-1 (not in payload)' : String(n);
    el.innerHTML =
      '<dt>Agent</dt><dd>' + s.version + '</dd>' +
      '<dt>Visitor</dt><dd>' + (s.visitor || '(anonymous)') + '</dd>' +
      '<dt>URL</dt><dd>' + s.url + '</dd>' +
      '<dt>Guides loaded</dt><dd>' + s.guideCount + '</dd>' +
      '<dt>autoOrdering A / B</dt><dd>' + idx(s.idxA) + ' / ' + idx(s.idxB) + '</dd>' +
      '<dt>Showing</dt><dd>' + (s.shown.length ? s.shown.join(', ') : '-') + '</dd>' +
      '<dt>lastGuideStepSeen</dt><dd>' + s.last + '</dd>';
  }

  const prev = { shell: {}, iframe: {} };
  function diff(label, s) {
    const p = prev[label];
    if (s.loaded && !p.loaded) log('[' + label + '] agent ready ' + s.version + ', visitor ' + (s.visitor || '(anonymous)'));
    if (s.loaded) {
      const ord = s.idxA + '/' + s.idxB;
      if (ord !== p.ord) log('[' + label + '] autoOrdering A=' + s.idxA + ' B=' + s.idxB + '  (' + s.guideCount + ' guides, ' + s.url + ')');
      const shown = s.shown.join(', ');
      if (shown !== p.shown) log('[' + label + '] showing: ' + (shown || '(none)'));
      if (s.lastKey !== p.lastKey && s.lastKey) log('[' + label + '] lastGuideStepSeen: ' + s.last);
      p.ord = ord; p.shown = shown; p.lastKey = s.lastKey;
    }
    p.loaded = s.loaded;
  }

  function tick() {
    const shell = inspect(window);
    let inner = { loaded: false };
    try { if (iframe.contentWindow) inner = inspect(iframe.contentWindow); } catch (e) { inner = { loaded: false, error: 'not reachable' }; }
    renderStatus($('ifl-status-shell'), shell, 'shell');
    renderStatus($('ifl-status-iframe'), inner, 'iframe');
    diff('shell', shell);
    diff('iframe', inner);
  }

  // ---------- go ----------
  log('---- page load: agent=' + opts.agent + ', boot=' + opts.boot + ' ----');
  loadIframe();
  setInterval(tick, 250);
  tick();
})();
