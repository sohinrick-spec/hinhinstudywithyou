import './styles/main.css';
import './ui-theme.css';
import './avatar-display.js';
import './styles/home.css';
import './version-check.js';
import 'virtual:hinhin-app';
import './notification.js';

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((error) => {
      console.warn('[PWA] Service worker registration failed:', error);
    });
  });
}
