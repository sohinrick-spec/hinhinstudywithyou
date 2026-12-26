(() => {
  const syncSwitchState = () => {
    const btn = document.querySelector('.theme-switch');
    if (!btn) return;
    const dark = document.documentElement.classList.contains('dark');
    const icon = dark ? '☀' : '☾';
    const label = dark ? '切換淺色模式' : '切換深色模式';
    if (btn.textContent !== icon) btn.textContent = icon;
    btn.setAttribute('aria-pressed', String(dark));
    btn.setAttribute('aria-label', label);
    btn.title = label;
  };

  // Keep theme button icon & aria in sync across click, cross-tab storage, and postMessage updates
  new MutationObserver(syncSwitchState).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class']
  });

  if (document.body?.classList?.contains('simulation-library')) return;

  const scriptEl = document.currentScript;
  const resolveHubUrl = () => {
    try {
      if (scriptEl && scriptEl.src) return new URL('index.html', scriptEl.src).href;
    } catch (_) {}
    const path = location.pathname;
    const marker = '/apps/simulation/';
    const idx = path.indexOf(marker);
    if (idx !== -1) {
      const rest = path.slice(idx + marker.length);
      const depth = rest.split('/').length - 1;
      return '../'.repeat(depth) + 'index.html';
    }
    return 'index.html';
  };

  const dockThemeSwitch = (container) => {
    const move = () => {
      const btn = document.querySelector('.theme-switch');
      if (!btn || !container) return false;
      btn.classList.add('sim-theme-docked');
      if (btn.parentElement !== container) container.appendChild(btn);
      syncSwitchState();
      return true;
    };
    if (move()) return;
    const obs = new MutationObserver(() => {
      if (move()) obs.disconnect();
    });
    obs.observe(document.body, { childList: true });
    setTimeout(() => obs.disconnect(), 4000);
  };

  const init = () => {
    syncSwitchState();
    if (document.body.classList.contains('simulation-library')) return;
    if (document.getElementById('hinhin-sim-bar')) return;

    // E1 simulators already provide a clean <header> with a back link; dock the theme switch inline.
    const existingHeaderBack = document.querySelector('main > header a[href="index.html"], header a.tag[href="index.html"]');
    if (existingHeaderBack) {
      const header = existingHeaderBack.closest('header');
      const tag = header.querySelector('.tag');
      let actions = header.querySelector('.sim-header-actions');
      if (!actions) {
        actions = document.createElement('div');
        actions.className = 'sim-header-actions';
        if (tag) {
          tag.parentNode.insertBefore(actions, tag);
          actions.appendChild(tag);
        } else {
          header.appendChild(actions);
        }
      }
      dockThemeSwitch(actions);
      return;
    }

    const bar = document.createElement('div');
    bar.id = 'hinhin-sim-bar';
    bar.setAttribute('role', 'navigation');
    bar.setAttribute('aria-label', '模擬器導覽');

    const back = document.createElement('a');
    back.className = 'hinhin-back-link';
    back.href = resolveHubUrl();
    back.textContent = '← 返回模擬器目錄';

    const brand = document.createElement('span');
    brand.className = 'hinhin-bar-brand';
    brand.textContent = '軒軒陪你溫Bio · 模擬實驗室';

    const right = document.createElement('span');
    right.className = 'hinhin-bar-right';

    bar.append(back, brand, right);
    document.body.prepend(bar);
    document.documentElement.classList.add('has-hinhin-sim-bar');
    dockThemeSwitch(right);
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
