import { create } from 'zustand';
import { translations } from './translations';

const STORAGE_KEY = 'sonny_travel_lang';

const getInitialLang = () => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'ar' || saved === 'en') return saved;
  } catch {
    // Ignore storage errors in private browsing
  }
  return 'en';
};

const applyDirection = (lang) => {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }
};

const initialLang = getInitialLang();
applyDirection(initialLang);

export const useI18nStore = create((set, get) => ({
  lang: initialLang,
  dir: initialLang === 'ar' ? 'rtl' : 'ltr',

  setLang: (lang) => {
    const normalized = lang === 'ar' ? 'ar' : 'en';
    applyDirection(normalized);
    try {
      localStorage.setItem(STORAGE_KEY, normalized);
    } catch {
      // Ignore storage quota errors
    }
    set({ lang: normalized, dir: normalized === 'ar' ? 'rtl' : 'ltr' });
  },

  toggleLang: () => {
    const next = get().lang === 'en' ? 'ar' : 'en';
    get().setLang(next);
  },

  t: (path, params = {}) => {
    const { lang } = get();
    const keys = path.split('.');
    let value = translations[lang];
    for (const k of keys) {
      value = value?.[k];
    }
    if (value === undefined) {
      // Fallback to English
      let fallback = translations.en;
      for (const k of keys) fallback = fallback?.[k];
      value = fallback ?? path;
    }
    if (typeof value === 'string') {
      return value.replace(/\{(\w+)\}/g, (_, key) =>
        params[key] !== undefined ? String(params[key]) : `{${key}}`
      );
    }
    return value;
  },
}));
