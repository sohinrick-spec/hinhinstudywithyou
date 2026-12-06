/* Show each update once without interrupting a quiz or a pending submission. */
let currentAppVersion =
  (typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '') ||
  document.currentScript?.dataset.appVersion ||
  '';
const announcedVersions = new Set();
window.__APP_STATE__ = { gameState: 'start' };

function showUpdatePrompt(version, note) {
  if (announcedVersions.has(version)) return;
  announcedVersions.add(version);
  document.getElementById('app-update-banner')?.remove();

  const banner = document.createElement('div');
  banner.id = 'app-update-banner';
  banner.className = 'app-update-notice';
  const text = document.createElement('div');
  text.setAttribute('role', 'status');
  text.textContent = `發現新版本（${version}）${note ? ' · ' + note : ''}`;
  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.textContent = '關閉';
  dismiss.onclick = () => banner.remove();
  banner.append(text, dismiss);

  const canReload = () => window.__APP_STATE__.gameState === 'start' && !window.__APP_PENDING_SUBMITS__;
  if (canReload()) {
    const update = document.createElement('button');
    update.type = 'button';
    update.textContent = '立即更新';
    update.onclick = () => {
      if (canReload()) location.reload();
      else banner.remove();
    };
    banner.append(update);
  }
  document.body.appendChild(banner);
  setTimeout(() => banner.remove(), 6000);
}

async function checkForUpdate() {
  try {
    const response = await fetch('./version.json', { cache: 'no-store' });
    if (!response.ok) return;
    const { version, releaseNote } = await response.json();
    if (typeof version !== 'string' || !version) return;
    if (!currentAppVersion) currentAppVersion = version;
    else if (version !== currentAppVersion) showUpdatePrompt(version, releaseNote);
  } catch (error) {
    console.warn('[版本檢查] 失敗:', error);
  }
}

setTimeout(checkForUpdate, 30000);
setInterval(checkForUpdate, 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) void checkForUpdate();
});
