import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { startSync } from './data/sync/run';
import { applyTheme, loadTheme } from './data/theme';
import './styles/index.css';

// Before the first paint, so the page never flashes in the wrong theme.
applyTheme(loadTheme());

// Does nothing unless this build was given a Supabase project.
startSync();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
