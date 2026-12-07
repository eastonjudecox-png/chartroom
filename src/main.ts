import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import './styles/app.css';
import { config } from './config';
import { AccountStore } from './storage/store';
import { App } from './ui/app';

const root = document.documentElement;
root.style.setProperty('--accent', config.colors.accent);
root.style.setProperty('--accent-strong', config.colors.accentStrong);
root.style.setProperty('--ink', config.colors.ink);
root.style.setProperty('--navy', config.colors.navy);
root.style.setProperty('--bg', config.colors.paper);
root.style.setProperty('--down', config.colors.down);

const actionSearch = new URLSearchParams(location.search);
if (actionSearch.get('oobCode') && actionSearch.get('mode') && !location.pathname.endsWith('auth-action.html')) {
  location.replace(`${import.meta.env.BASE_URL}auth-action.html${location.search}`);
}

const mount = document.querySelector<HTMLElement>('#app');
if (!mount) throw new Error('Missing #app');

const store = new AccountStore(localStorage);
new App(mount, store).start();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL });
  });
}
