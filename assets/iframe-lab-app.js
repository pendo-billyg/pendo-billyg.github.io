/* ============================================================
IFRAME LAB: embedded app (runs inside the iframe)
Mimics the osapiens Reporting Cockpit bundle: the iframe starts on
its index, then routes client-side to ?route= and ?route=dashboard,
telling the parent shell about each route change.
Boot mode is handed over by the shell in sessionStorage so the
iframe URL stays clean for Pendo page rules.
============================================================ */
(function () {
  const BOOT_KEY = 'iframe-lab-boot';
  const view = document.getElementById('ifl-app-view');
  const tabs = document.getElementById('ifl-app-tabs');

  const VIEWS = {
    '': '<p class="ifl-app-loading">Routing&hellip;</p>',
    dashboard: `
      <h1 class="ifl-app-title">Dashboard</h1>
      <div class="ifl-app-cards">
        <div class="ifl-app-card" id="rc-entities"><span>Entities</span><strong>1</strong></div>
        <div class="ifl-app-card" id="rc-setup"><span>Set up</span><strong>26</strong></div>
        <div class="ifl-app-card" id="rc-assign"><span>Assign</span><strong>26</strong></div>
        <div class="ifl-app-card" id="rc-collection"><span>Start data collection</span><strong>1</strong></div>
      </div>
      <div class="ifl-app-panel" id="rc-change-logs">
        <p class="ifl-app-panel-title">Change logs</p>
        <p>Entity roll-up created (esrs2026:Setup-1) Material topics</p>
        <p>Entity roll-up created (esrs2026:SBM-3) Impacts, risks and opportunities</p>
      </div>`,
    settings: `
      <h1 class="ifl-app-title">Settings</h1>
      <div class="ifl-app-panel" id="rc-settings">
        <p class="ifl-app-panel-title">Reporting period</p>
        <p>2026</p>
      </div>`
  };

  function currentRoute() {
    const r = new URLSearchParams(location.search).get('route');
    return r === null ? null : r;
  }

  function tellParent(route) {
    try {
      window.parent.postMessage({ source: 'iframe-lab-app', type: 'route', route: route, url: location.href }, location.origin);
    } catch (e) {}
  }

  function render(route) {
    view.innerHTML = VIEWS[route] !== undefined ? VIEWS[route] : '<p>Unknown route</p>';
    tabs.querySelectorAll('a').forEach(a => a.classList.toggle('active', a.dataset.route === route));
    tellParent(route);
  }

  function go(route, replace) {
    const url = new URL(location.href);
    url.searchParams.set('route', route);
    history[replace ? 'replaceState' : 'pushState']({ route: route }, '', url.pathname + url.search);
    render(route);
  }

  tabs.addEventListener('click', e => {
    const a = e.target.closest('a[data-route]');
    if (!a) return;
    e.preventDefault();
    go(a.dataset.route, false);
  });

  window.addEventListener('popstate', () => {
    const r = currentRoute();
    render(r === null ? '' : r);
  });

  // Boot
  let boot = 'shell';
  try { boot = sessionStorage.getItem(BOOT_KEY) || 'shell'; } catch (e) {}

  const initial = currentRoute();
  if (initial !== null) {
    // Reloaded on a route, or loaded directly by the shell in "direct" mode
    render(initial);
  } else if (boot === 'direct') {
    go('dashboard', true);
  } else {
    // osapiens-style: index -> / -> /dashboard with small gaps, all client-side
    tellParent(null);
    setTimeout(() => go('', false), 150);
    setTimeout(() => go('dashboard', false), 650);
  }
})();
