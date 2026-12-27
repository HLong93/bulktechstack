import React from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { installMeasurement } from './analytics/measurement';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Missing #root mount element.');
}

installMeasurement();

createRoot(rootEl).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
