import React from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import './index.css';
import './components/runs-on-what-guide.css';
import './components/wappalyzer-guide.css';
import './components/csv-batch-planner.css';
import { homePaths, translationAt } from './i18n/home';
import { installMeasurement, pageView } from './analytics/measurement';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Missing #root mount element.');
}

installMeasurement();

const fontsLink = document.getElementById('bts-fonts-css');
if (fontsLink && fontsLink.getAttribute('media') === 'print') {
  fontsLink.setAttribute('media', 'all');
}

const lang = translationAt(window.location.pathname);
if (lang) {
  const { Landing } = await import('./i18n/Landing');
  hydrateRoot(rootEl, <Landing lang={lang} />);
  pageView(homePaths[lang]);
} else {
  const { default: App } = await import('./App');
  createRoot(rootEl).render(<React.StrictMode><App /></React.StrictMode>);
}
