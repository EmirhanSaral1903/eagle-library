import { useEffect, useState } from 'react';

export type ThemePref = 'system' | 'light' | 'dark';

export function applyTheme(pref: ThemePref) {
  const root = document.documentElement;
  if (pref === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', pref);
}

export function useTheme(): [ThemePref, (t: ThemePref) => void] {
  const [pref, setPref] = useState<ThemePref>(() => (localStorage.getItem('theme') as ThemePref) ?? 'system');
  useEffect(() => {
    applyTheme(pref);
    localStorage.setItem('theme', pref);
  }, [pref]);
  return [pref, setPref];
}
