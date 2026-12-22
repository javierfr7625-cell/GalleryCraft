import { useEffect, useState } from 'react';

export type Lang = 'en' | 'es';

const STORAGE_KEY = 'gallerycraft-lang';
const CHANGE_EVENT = 'gallerycraft:langchange';

export function getStoredLang(): Lang {
  if (typeof window === 'undefined') return 'en';
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    if (val === 'es' || val === 'en') return val;
  } catch {
    // ignore storage errors
  }
  return 'en';
}

export function setStoredLang(lang: Lang): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // ignore storage errors
  }
  document.documentElement.lang = lang;
  window.dispatchEvent(new CustomEvent<Lang>(CHANGE_EVENT, { detail: lang }));
}

export function useLang(): [Lang, (next: Lang) => void] {
  const [lang, setLang] = useState<Lang>('en');

  useEffect(() => {
    const current = getStoredLang();
    setLang(current);
    document.documentElement.lang = current;

    const onCustom = (event: Event) => {
      const detail = (event as CustomEvent<Lang>).detail;
      if (detail === 'en' || detail === 'es') setLang(detail);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) setLang(getStoredLang());
    };

    window.addEventListener(CHANGE_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return [lang, setStoredLang];
}
