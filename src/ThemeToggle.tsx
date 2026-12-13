import { useEffect, useState } from 'react';

export function ThemeToggle() {
  const [dark, setDark] = useState(() => {
    const theme = document.documentElement.dataset.theme;
    return theme ? theme === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    const preference = window.matchMedia('(prefers-color-scheme: dark)');
    function onSystemChange(event: MediaQueryListEvent) {
      if (!document.documentElement.dataset.theme) setDark(event.matches);
    }
    preference.addEventListener('change', onSystemChange);
    return () => preference.removeEventListener('change', onSystemChange);
  }, []);

  function toggle() {
    const theme = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    setDark(!dark);
    try {
      localStorage.setItem('eventline-theme', theme);
    } catch {
      // The current page can still use the selected theme.
    }
  }

  return (
    <button type="button" className="button secondary theme-toggle" aria-pressed={dark} onClick={toggle}>
      <span className="theme-glyph" aria-hidden="true">◐</span>
      Dark mode
    </button>
  );
}
