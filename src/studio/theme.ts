import { useCallback, useEffect, useState } from 'react';

export type StudioTheme = 'dark' | 'light';

export const STUDIO_THEME_STORAGE_KEY = 'meocam_studio_theme_v1';

export function loadStudioTheme(): StudioTheme {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved = window.localStorage.getItem(STUDIO_THEME_STORAGE_KEY);
    return saved === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function applyStudioTheme(theme: StudioTheme): void {
  if (typeof document === 'undefined') return;
  const isDark = theme === 'dark';
  document.documentElement.classList.toggle('dark', isDark);
  document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
}

export function useStudioTheme() {
  const [theme, setTheme] = useState<StudioTheme>(() => loadStudioTheme());

  useEffect(() => {
    applyStudioTheme(theme);
    try {
      window.localStorage.setItem(STUDIO_THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota errors in restricted sandboxes
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  return { theme, setTheme, toggleTheme };
}
