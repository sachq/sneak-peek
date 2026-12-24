import { useState } from 'react';
import { applyTheme, loadTheme, saveTheme, type Theme } from '../data/theme';

/** The admin pages' theme and a way to switch it. The choice is remembered. */
export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState(loadTheme);
  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    saveTheme(next);
    applyTheme(next);
  };
  return [theme, toggle];
}
