import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import '../template.css';
import './styles/fonts.css';
import './styles/app-forms.css';
import './styles/brand-name.css';
import './styles/route-tracking-link.css';
import './styles/auth-floating.css';

const storedTheme = window.localStorage.getItem('app-theme');
document.documentElement.dataset.theme = storedTheme === 'light' ? 'light' : 'dark';

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(<App />);
