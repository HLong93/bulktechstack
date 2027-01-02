import '../index.css';
import { installMeasurement, pageView } from '../analytics/measurement';
import { rememberBar } from './languages';

// Static HTML owns this page. Only the two preferences need JavaScript.
const bar = document.querySelector<HTMLDetailsElement>('.language-bar');
if (bar) rememberBar(bar);

const themeButton = document.getElementById('landing-theme');
if (themeButton) {
  themeButton.hidden = false;
  themeButton.addEventListener('click', () => {
    const root = document.documentElement;
    const theme = root.dataset.theme === 'daylight' ? 'obsidian' : 'daylight';
    root.dataset.theme = theme;
    root.style.removeProperty('color-scheme');
    root.style.removeProperty('background-color');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'daylight' ? '#EFEFED' : '#090A0C');
    try { localStorage.setItem('bts_theme', theme); } catch { /* session only */ }
  });
}

installMeasurement();
pageView(location.pathname);

const fontsLink = document.getElementById('bts-fonts-css');
if (fontsLink && fontsLink.getAttribute('media') === 'print') {
  fontsLink.setAttribute('media', 'all');
}
