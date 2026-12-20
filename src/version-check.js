// The app publishes eligibility after React commits each screen transition.
let homeReady = false;
let checking = false;
let navigating = false;

function canUpdate() {
  return homeReady && !document.hidden && navigator.onLine !== false &&
    !document.querySelector('[data-cat-menu][open], dialog[open]');
}

// Clean up any cache-busting query param from a previous reload.
try {
  const currentUrl = new URL(location.href);
  if (currentUrl.searchParams.has('appVersion')) {
    currentUrl.searchParams.delete('appVersion');
    history.replaceState(null, '', currentUrl.href);
  }
} catch (_) {}

function applyAppUpdate(version) {
  if (navigating) return;
  const url = new URL(location.href);
  if (url.searchParams.get('appVersion') === version) return;
  url.searchParams.set('appVersion', version);
  navigating = true;
  location.replace(url.href);
}
window.__applyAppUpdate = applyAppUpdate;

async function checkForUpdate() {
  if (!canUpdate() || checking || navigating) return;
  checking = true;
  try {
    const response = await fetch('./version.json', { cache: 'no-store' });
    if (!response.ok) return;
    const { version, releaseNote } = await response.json();
    if (!/^\d{4}\.\d{2}\.\d{2}\.v\d+$/.test(version) ||
        version.localeCompare(__APP_VERSION__, 'en', {numeric:true}) <= 0 || !canUpdate()) return;

    window.dispatchEvent(new CustomEvent('app-update-available', { detail: { version, releaseNote: releaseNote || '' } }));
  } catch (error) {
    console.warn('[版本檢查] 失敗:', error);
  } finally {
    checking = false;
  }
}

window.addEventListener('home-update-state', event => {
  homeReady = event.detail === true;
  if (homeReady) void checkForUpdate();
});
window.addEventListener('online', checkForUpdate);
window.addEventListener('pageshow', () => {
  navigating = false;
  void checkForUpdate();
});
setInterval(checkForUpdate, 5 * 60 * 1000);
document.addEventListener('visibilitychange', checkForUpdate);
