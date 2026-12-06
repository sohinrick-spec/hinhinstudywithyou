(() => {
  const KEY = 'bio_revise_dark_mode';
  const root = document.documentElement;
  const readTheme = () => {
    try { return localStorage.getItem(KEY) === 'true'; } catch (_) { return false; }
  };
  const applyTheme = (dark) => {
    root.classList.toggle('dark', Boolean(dark));
    try { localStorage.setItem(KEY, Boolean(dark) ? 'true' : 'false'); } catch (_) {}
  };
  const isEmbedded = (() => {
    try { return window.self !== window.top; } catch (_) { return true; }
  })();
  if (isEmbedded) root.classList.add('embedded-app');

  applyTheme(readTheme());
  window.addEventListener('storage', (event) => {
    if (event.key === KEY) root.classList.toggle('dark', event.newValue === 'true');
  });
  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin) return;
    if (event.data && event.data.type === 'hinhin-theme') {
      root.classList.toggle('dark', Boolean(event.data.isDark));
    }
  });
  const addSwitch = () => {
    if (isEmbedded || document.querySelector('.theme-switch')) return;
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'theme-switch';
    const update = () => {
      const dark = root.classList.contains('dark');
      button.textContent = dark ? '☀' : '☾';
      button.setAttribute('aria-pressed', String(dark));
      button.setAttribute('aria-label', dark ? '切換淺色模式' : '切換深色模式');
      button.title = dark ? '切換淺色模式' : '切換深色模式';
    };
    button.addEventListener('click', () => { applyTheme(!root.classList.contains('dark')); update(); });
    update(); document.body.appendChild(button);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addSwitch, { once: true });
  else addSwitch();
})();
