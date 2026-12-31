import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  useI18nStore,
  createTranslator,
  STORAGE_KEY,
} from '../src/core/i18n/useI18nStore.js';
import { translations } from '../src/core/i18n/translations.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, val) => {
      map.set(key, String(val));
    },
    removeItem: (key) => {
      map.delete(key);
    },
    clear: () => {
      map.clear();
    },
  };
}

function flattenKeys(obj, prefix = '') {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      Object.assign(out, flattenKeys(v, key));
    } else {
      out[key] = v;
    }
  }
  return out;
}

describe('i18n Store — Instant Zero-Refresh AR ↔ EN Reactivity', () => {
  const originalDocument = globalThis.document;
  const originalLocalStorage = globalThis.localStorage;
  let mockDocumentElement;
  let mockStorage;

  beforeEach(() => {
    mockDocumentElement = { lang: '', dir: '' };
    mockStorage = createMemoryStorage();
    globalThis.document = { documentElement: mockDocumentElement };
    globalThis.localStorage = mockStorage;
    useI18nStore.getState().setLang('en');
  });

  afterEach(() => {
    if (originalDocument === undefined) {
      delete globalThis.document;
    } else {
      globalThis.document = originalDocument;
    }
    if (originalLocalStorage === undefined) {
      delete globalThis.localStorage;
    } else {
      globalThis.localStorage = originalLocalStorage;
    }
  });

  it('produces a brand-new `t` function reference immediately on toggleLang() and setLang()', () => {
    const tEn1 = useI18nStore.getState().t;
    assert.equal(useI18nStore.getState().lang, 'en');
    assert.equal(useI18nStore.getState().dir, 'ltr');

    // Toggle EN -> AR
    useI18nStore.getState().toggleLang();
    const tAr = useI18nStore.getState().t;
    assert.equal(useI18nStore.getState().lang, 'ar');
    assert.equal(useI18nStore.getState().dir, 'rtl');
    assert.equal(Object.is(tEn1, tAr), false);
    assert.notEqual(tEn1, tAr);

    // Toggle AR -> EN
    useI18nStore.getState().toggleLang();
    const tEn2 = useI18nStore.getState().t;
    assert.equal(useI18nStore.getState().lang, 'en');
    assert.equal(useI18nStore.getState().dir, 'ltr');
    assert.equal(Object.is(tAr, tEn2), false);

    // Direct setLang('ar') then setLang('en')
    useI18nStore.getState().setLang('ar');
    const tArDirect = useI18nStore.getState().t;
    assert.notEqual(tEn2, tArDirect);

    useI18nStore.getState().setLang('en');
    const tEnDirect = useI18nStore.getState().t;
    assert.notEqual(tArDirect, tEnDirect);
  });

  it('notifies Zustand subscribers to `s => s.t` synchronously on toggleLang() with translated strings', () => {
    // Mirrors React's `const t = useI18nStore((s) => s.t)` subscription semantics (Object.is check)
    let prevT = useI18nStore.getState().t;
    const renders = [];

    const unsubscribe = useI18nStore.subscribe((state) => {
      if (!Object.is(prevT, state.t)) {
        prevT = state.t;
        renders.push({
          home: state.t('nav.home'),
          heroTitle: state.t('hero.titleLine1'),
          footerRights: state.t('footer.rights'),
        });
      }
    });

    try {
      // First toggle: EN -> AR (synchronous, zero refresh)
      useI18nStore.getState().toggleLang();
      assert.equal(renders.length, 1);
      assert.deepEqual(renders[0], {
        home: translations.ar.nav.home,
        heroTitle: translations.ar.hero.titleLine1,
        footerRights: translations.ar.footer.rights,
      });

      // Second toggle: AR -> EN (synchronous, zero refresh)
      useI18nStore.getState().toggleLang();
      assert.equal(renders.length, 2);
      assert.deepEqual(renders[1], {
        home: translations.en.nav.home,
        heroTitle: translations.en.hero.titleLine1,
        footerRights: translations.en.footer.rights,
      });
    } finally {
      unsubscribe();
    }
  });

  it('updates documentElement.lang, documentElement.dir, and localStorage synchronously', () => {
    useI18nStore.getState().setLang('ar');
    assert.equal(mockDocumentElement.lang, 'ar');
    assert.equal(mockDocumentElement.dir, 'rtl');
    assert.equal(mockStorage.getItem(STORAGE_KEY), 'ar');

    useI18nStore.getState().setLang('en');
    assert.equal(mockDocumentElement.lang, 'en');
    assert.equal(mockDocumentElement.dir, 'ltr');
    assert.equal(mockStorage.getItem(STORAGE_KEY), 'en');

    // Invalid languages normalize safely to English / LTR
    useI18nStore.getState().setLang('fr');
    assert.equal(useI18nStore.getState().lang, 'en');
    assert.equal(useI18nStore.getState().dir, 'ltr');
    assert.equal(mockDocumentElement.lang, 'en');
    assert.equal(mockDocumentElement.dir, 'ltr');
  });

  it('interpolates parameters cleanly across both EN and AR (including 0 and missing params)', () => {
    const tEn = createTranslator('en');
    const tAr = createTranslator('ar');

    assert.equal(
      tEn('tours.subtitle', { count: 42 }),
      '42 real-time tours available across global destinations'
    );
    assert.equal(
      tAr('tours.subtitle', { count: 42 }),
      '42 رحلة حقيقية متاحة عبر الوجهات العالمية'
    );

    // Numeric zero must interpolate as "0", not fall back to placeholder
    assert.equal(tEn('profile.savedCount', { count: 0 }), '0 saved tours');
    assert.equal(tAr('profile.savedCount', { count: 0 }), '0 رحلة محفوظة');

    // Multi-parameter interpolation
    assert.equal(
      tEn('gallery.resultsFor', { count: 12, query: 'Kyoto' }),
      '12 iconic landmarks for "Kyoto"'
    );
    assert.equal(
      tAr('gallery.resultsFor', { count: 12, query: 'Kyoto' }),
      '12 معلم شهير للبحث "Kyoto"'
    );

    // Missing or null params leave placeholders intact without throwing
    assert.equal(tEn('tours.onlyLeft'), 'Only {n} left!');
    assert.equal(tEn('tours.onlyLeft', null), 'Only {n} left!');
  });

  it('handles fallback behavior, non-string payloads, and binds each translator deterministically', () => {
    const tEn = createTranslator('en');
    const tAr = createTranslator('ar');

    // Unknown key returns the key path itself
    assert.equal(tEn('nonexistent.deep.key'), 'nonexistent.deep.key');
    assert.equal(tAr('nonexistent.deep.key'), 'nonexistent.deep.key');

    // Empty or invalid path handled safely
    assert.equal(tEn(''), '');
    assert.equal(tEn(null), null);

    // Array values (e.g. about.values / about.pillars) returned directly
    const enValues = tEn('about.values');
    const arValues = tAr('about.values');
    assert.equal(Array.isArray(enValues), true);
    assert.equal(Array.isArray(arValues), true);
    assert.equal(enValues.length, arValues.length);
    assert.notEqual(enValues[0].title, arValues[0].title);

    // Missing Arabic key falls back to English
    translations.en.__testFallbackKey = 'English Fallback Value';
    try {
      assert.equal(tAr('__testFallbackKey'), 'English Fallback Value');
    } finally {
      delete translations.en.__testFallbackKey;
    }

    // Old translator closure stays deterministic after store toggles (no tearing)
    const capturedEn = useI18nStore.getState().t;
    useI18nStore.getState().setLang('ar');
    assert.equal(capturedEn('nav.home'), translations.en.nav.home);
    assert.equal(useI18nStore.getState().t('nav.home'), translations.ar.nav.home);
  });

  it('maintains 100% key and placeholder parity between English and Arabic dictionaries', () => {
    const enFlat = flattenKeys(translations.en);
    const arFlat = flattenKeys(translations.ar);

    const onlyInEn = Object.keys(enFlat).filter((k) => !(k in arFlat));
    const onlyInAr = Object.keys(arFlat).filter((k) => !(k in enFlat));

    assert.deepEqual(onlyInEn, [], `Keys missing from Arabic: ${onlyInEn.join(', ')}`);
    assert.deepEqual(onlyInAr, [], `Keys missing from English: ${onlyInAr.join(', ')}`);

    for (const key of Object.keys(enFlat)) {
      const enVal = enFlat[key];
      const arVal = arFlat[key];
      assert.equal(typeof arVal, typeof enVal, `Type mismatch for key "${key}"`);
      if (typeof enVal === 'string') {
        const enPlaceholders = [...enVal.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
        const arPlaceholders = [...arVal.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
        assert.deepEqual(
          arPlaceholders,
          enPlaceholders,
          `Placeholder mismatch for key "${key}"`
        );
      } else if (Array.isArray(enVal)) {
        assert.equal(arVal.length, enVal.length, `Array length mismatch for key "${key}"`);
      }
    }
  });
});
