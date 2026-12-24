export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'sneak-peek:theme';

/** The stored choice, or null when there is none or it is not a known theme. */
export function parseTheme(value: unknown): Theme | null {
  return value === 'light' || value === 'dark' ? value : null;
}

/** The admin's choice; until they make one, the system's light or dark setting. */
export function loadTheme(): Theme {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(STORAGE_KEY);
  } catch {
    // Storage can be blocked; fall back to the system setting.
  }
  return (
    parseTheme(stored) ??
    (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
  );
}

export function saveTheme(theme: Theme): void {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // The choice still applies until the page is closed.
  }
}

/** Themes the whole page, including dialogs, which are drawn outside the app's root. */
export function applyTheme(theme: Theme): void {
  document.documentElement.classList.toggle('dark', theme === 'dark');
}
