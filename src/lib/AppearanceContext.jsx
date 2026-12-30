import React, { createContext, useContext, useEffect, useState } from 'react';
import { APPEARANCE_STORAGE_KEY, APPEARANCE_CHANGE_EVENT, THEMES, readAppearance, writeAppearance } from './appearance';
const AppearanceContext = createContext(null);

function resolveIsDark(colorMode) {
  if (colorMode === 'dark') return true;
  if (colorMode === 'light') return false;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
}

export function AppearanceProvider({ children }) {
  const [appearance, setAppearance] = useState(readAppearance);
  const [isDark, setIsDark] = useState(() => resolveIsDark(readAppearance().colorMode));

  useEffect(() => {
    const update = () => setAppearance(readAppearance());
    const storage = event => { if (!event.key || event.key === APPEARANCE_STORAGE_KEY) update(); };
    window.addEventListener(APPEARANCE_CHANGE_EVENT, update); window.addEventListener('storage', storage);
    return () => { window.removeEventListener(APPEARANCE_CHANGE_EVENT, update); window.removeEventListener('storage', storage); };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    [50,100,200,300,400,500,600,700,800,900,950].forEach((shade, index) => {
      const hex = THEMES[appearance.theme][index];
      root.style.setProperty(`--hv-color-${shade}`, [0,2,4].map(start => parseInt(hex.slice(start,start+2),16)).join(' '));
    });
    root.dataset.hvTexture = appearance.texture;
    root.dataset.hvFont = appearance.fontSize;
    root.dataset.hvMotion = appearance.reduceMotion ? 'reduced' : 'normal';
    root.dataset.hvContrast = appearance.highContrast ? 'high' : 'normal';
    root.dataset.hvColorMode = appearance.colorMode || 'light';

    const applyColorMode = () => {
      const nextDark = resolveIsDark(appearance.colorMode);
      setIsDark(nextDark);
      root.classList.toggle('dark', nextDark);
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) {
        meta.setAttribute('content', nextDark ? '#07110d' : `#${THEMES[appearance.theme][9]}`);
      }
    };

    applyColorMode();

    if (appearance.colorMode === 'system' && typeof window.matchMedia === 'function') {
      const mql = window.matchMedia('(prefers-color-scheme: dark)');
      mql.addEventListener?.('change', applyColorMode);
      return () => mql.removeEventListener?.('change', applyColorMode);
    }
  }, [appearance]);

  const toggleDarkMode = () => {
    const nextMode = isDark ? 'light' : 'dark';
    writeAppearance({ ...appearance, colorMode: nextMode });
  };

  return (
    <AppearanceContext.Provider value={{ appearance, isDark, saveAppearance: writeAppearance, toggleDarkMode }}>
      {children}
    </AppearanceContext.Provider>
  );
}
export const useAppearance = () => useContext(AppearanceContext);
