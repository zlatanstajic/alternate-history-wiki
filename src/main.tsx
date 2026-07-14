import React from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import App from './App';
import { LangProvider } from './i18n/LangContext';
import { ThemeProvider } from './theme/ThemeContext';
import './styles/style.css';

const root = document.getElementById('root')!;

if (root.hasChildNodes()) {
  hydrateRoot(
    root,
    <ThemeProvider>
      <LangProvider>
        <App />
      </LangProvider>
    </ThemeProvider>
  );
} else {
  createRoot(root).render(
    <React.StrictMode>
      <ThemeProvider>
        <LangProvider>
          <App />
        </LangProvider>
      </ThemeProvider>
    </React.StrictMode>
  );
}
