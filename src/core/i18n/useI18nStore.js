import { create } from 'zustand';
import { translations } from './translations.js';

export const STORAGE_KEY = 'sonny_travel_lang';

const normalizeLang = (lang) => (lang === 'ar' ? 'ar' : 'en');

const getInitialLang = () => {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'ar' || saved === 'en') return saved;
    }
  } catch {
    // Ignore storage errors in private browsing or restricted environments
  }
  return 'en';
};

const applyDirection = (lang) => {
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }
};

const resolveKey = (dict, path) => {
  if (typeof path !== 'string' || !path) return undefined;
  const keys = path.split('.');
  let value = dict;
  for (const k of keys) {
    if (value == null || typeof value !== 'object') return undefined;
    value = value[k];
  }
  return value;
};

export const createTranslator = (lang) => {
  const activeLang = normalizeLang(lang);
  return (path, params = {}) => {
    let value = resolveKey(translations[activeLang], path);
    if (value === undefined && activeLang !== 'en') {
      value = resolveKey(translations.en, path);
    }
    if (value === undefined) {
      return path;
    }
    if (typeof value === 'string') {
      return value.replace(/\{(\w+)\}/g, (_, key) =>
        params && params[key] !== undefined ? String(params[key]) : `{${key}}`
      );
    }
    return value;
  };
};

const initialLang = getInitialLang();
applyDirection(initialLang);

export const useI18nStore = create((set, get) => ({
  lang: initialLang,
  dir: initialLang === 'ar' ? 'rtl' : 'ltr',
  t: createTranslator(initialLang),

  setLang: (lang) => {
    const normalized = normalizeLang(lang);
    applyDirection(normalized);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, normalized);
      }
    } catch {
      // Ignore storage quota errors
    }
    set({
      lang: normalized,
      dir: normalized === 'ar' ? 'rtl' : 'ltr',
      t: createTranslator(normalized),
    });
  },

  toggleLang: () => {
    const next = get().lang === 'en' ? 'ar' : 'en';
    get().setLang(next);
  },
}));
