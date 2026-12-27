import { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FiX, FiChevronLeft, FiChevronRight, FiSearch, FiExternalLink, FiMapPin } from 'react-icons/fi';
import AnimatedSection from '@shared/components/AnimatedSection';
import { LoadingSpinner } from '@shared/components/Loading';
import { wikiMediaApi } from '@core/api/wikiMediaApi';
import { useI18nStore } from '@core/i18n/useI18nStore';

const CONTINENT_TABS = [
  'All',
  'Europe',
  'Asia',
  'Africa',
  'North America',
  'South America',
  'Oceania',
];

const EXTRA_CONTINENT_LABELS = {
  'North America': { en: 'North America', ar: 'أمريكا الشمالية' },
  'South America': { en: 'South America', ar: 'أمريكا الجنوبية' },
};

const QUICK_SEARCH_LANDMARKS = [
  'Santorini',
  'Kyoto',
  'Petra',
  'Machu Picchu',
  'Giza Pyramids',
  'Bora Bora',
  'Swiss Alps',
  'Venice',
];

export default function Gallery() {
  const { lang, t } = useI18nStore();
  const [mode, setMode] = useState({ type: 'continent', value: 'All' });
  const [inputValue, setInputValue] = useState('');
  const [galleryState, setGalleryState] = useState({ key: '', photos: [] });
  const [brokenIds, setBrokenIds] = useState(() => new Set());
  const [selected, setSelected] = useState(null);

  const activeKey = `${mode.type}:${mode.value}`;
  const loading = galleryState.key !== activeKey;

  const photos = useMemo(
    () => galleryState.photos.filter((p) => !brokenIds.has(p.id)),
    [galleryState.photos, brokenIds]
  );

  useEffect(() => {
    let active = true;
    const loader =
      mode.type === 'continent'
        ? wikiMediaApi.getLandmarkGallery(mode.value)
        : wikiMediaApi.searchTravelPhotos(mode.value, 24);

    loader
      .then((results) => {
        if (!active) return;
        setGalleryState({ key: activeKey, photos: Array.isArray(results) ? results : [] });
      })
      .catch(() => {
        if (!active) return;
        setGalleryState({ key: activeKey, photos: [] });
      });

    return () => {
      active = false;
    };
  }, [mode.type, mode.value, activeKey]);

  const navigateLightbox = useCallback(
    (dir) => {
      if (!selected || photos.length === 0) return;
      const idx = photos.findIndex((p) => p.id === selected.id);
      if (idx === -1) return;
      const next =
        dir === 'next' ? (idx + 1) % photos.length : (idx - 1 + photos.length) % photos.length;
      setSelected(photos[next]);
    },
    [selected, photos]
  );

  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setSelected(null);
      if (e.key === 'ArrowRight') navigateLightbox('next');
      if (e.key === 'ArrowLeft') navigateLightbox('prev');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selected, navigateLightbox]);

  const handleSearch = (e) => {
    e.preventDefault();
    if (inputValue.trim()) {
      setMode({ type: 'search', value: inputValue.trim() });
    }
  };

  const handleImageError = useCallback((photoId) => {
    setBrokenIds((prev) => {
      if (prev.has(photoId)) return prev;
      const next = new Set(prev);
      next.add(photoId);
      return next;
    });
  }, []);

  const getContinentLabel = (continent) => {
    if (EXTRA_CONTINENT_LABELS[continent]) {
      return EXTRA_CONTINENT_LABELS[continent][lang] || EXTRA_CONTINENT_LABELS[continent].en;
    }
    return t(`home.continents.${continent}`);
  };

  return (
    <div className="min-h-screen pt-28 pb-20 px-4">
      <div className="max-w-7xl mx-auto">
        <AnimatedSection className="text-center mb-10">
          <span className="text-brand text-xs font-semibold uppercase tracking-[0.22em]">
            {t('gallery.badge')}
          </span>
          <h1 className="text-4xl md:text-6xl font-display font-bold text-ink mt-3 mb-4">
            {t('gallery.title')}{' '}
            <span className="italic font-medium text-gradient">{t('gallery.titleHighlight')}</span>
          </h1>
          <p className="text-ink-muted text-base md:text-lg max-w-2xl mx-auto">
            {t('gallery.subtitle')}
          </p>
        </AnimatedSection>

        <form onSubmit={handleSearch} className="max-w-xl mx-auto flex gap-2 mb-5">
          <div className="relative flex-1">
            <FiSearch className="absolute start-4 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder={t('gallery.searchPlaceholder')}
              className="w-full editorial-input rounded-full ps-11 pe-4 py-3 text-sm"
            />
          </div>
          <button
            type="submit"
            className="btn-premium px-6 py-3 rounded-full text-sm font-semibold cursor-pointer"
          >
            {t('gallery.searchBtn')}
          </button>
        </form>

        {/* Quick iconic landmark search suggestions */}
        <div className="flex flex-wrap justify-center gap-1.5 mb-6">
          {QUICK_SEARCH_LANDMARKS.map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => {
                setInputValue(term);
                setMode({ type: 'search', value: term });
              }}
              className="px-3 py-1 rounded-full text-xs text-ink-muted hover:text-ink bg-surface-subtle border border-line transition-colors cursor-pointer"
            >
              {term}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap justify-center gap-2 mb-8">
          {CONTINENT_TABS.map((continent) => {
            const isActive = mode.type === 'continent' && mode.value === continent;
            return (
              <button
                key={continent}
                type="button"
                onClick={() => {
                  setMode({ type: 'continent', value: continent });
                  setInputValue('');
                }}
                className={`px-4 py-2 rounded-full text-xs sm:text-sm font-medium transition-all cursor-pointer ${
                  isActive ? 'btn-premium' : 'editorial-pill'
                }`}
              >
                {getContinentLabel(continent)}
              </button>
            );
          })}
        </div>

        {!loading && photos.length > 0 && (
          <div className="flex items-center justify-between text-xs text-ink-muted mb-5 px-1">
            <span>
              {mode.type === 'search'
                ? `${photos.length} iconic landmarks for "${mode.value}"`
                : `${photos.length} curated iconic landmarks · ${getContinentLabel(mode.value)}`}
            </span>
          </div>
        )}

        {loading ? (
          <div className="py-20 text-center">
            <LoadingSpinner size="lg" />
            <p className="text-ink-muted text-sm">{t('gallery.loading')}</p>
          </div>
        ) : photos.length === 0 ? (
          <div className="text-center py-20 editorial-card rounded-3xl text-ink-muted">
            {t('gallery.empty')}
          </div>
        ) : (
          <div className="columns-2 md:columns-3 lg:columns-4 gap-4 space-y-4">
            {photos.map((photo, i) => (
              <AnimatedSection key={photo.id} delay={Math.min(i * 0.025, 0.25)}>
                <motion.div
                  whileHover={{ scale: 1.015 }}
                  onClick={() => setSelected(photo)}
                  className="relative rounded-2xl overflow-hidden cursor-pointer group break-inside-avoid bg-surface-subtle border border-line"
                >
                  <img
                    src={photo.url}
                    alt={photo.title}
                    loading="lazy"
                    decoding="async"
                    onError={() => handleImageError(photo.id)}
                    className="w-full object-cover group-hover:scale-105 transition-transform duration-700"
                    style={{ height: `${210 + (i % 3) * 65}px` }}
                  />
                  {photo.continent && (
                    <span className="absolute top-3 start-3 px-2.5 py-0.5 rounded-full photo-glass text-[10px] font-semibold uppercase tracking-wider opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                      {getContinentLabel(photo.continent)}
                    </span>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#141210]/85 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                  <div className="absolute bottom-0 start-0 end-0 p-4 translate-y-full group-hover:translate-y-0 transition-transform duration-300">
                    <h3 className="text-[#FBF9F4] text-sm font-display font-bold line-clamp-1">
                      {photo.title}
                    </h3>
                    <p className="text-xs text-[#F0CF97] truncate flex items-center gap-1 mt-0.5">
                      <FiMapPin className="w-3 h-3 shrink-0" />
                      {photo.location || photo.credit}
                    </p>
                  </div>
                </motion.div>
              </AnimatedSection>
            ))}
          </div>
        )}
      </div>

      {/* Lightbox */}
      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-[#100F0D]/95 flex items-center justify-center p-4"
            onClick={() => setSelected(null)}
          >
            <button
              type="button"
              aria-label="Close lightbox"
              onClick={() => setSelected(null)}
              className="absolute top-6 end-6 w-10 h-10 rounded-full photo-glass flex items-center justify-center hover:bg-white/20 z-10 cursor-pointer"
            >
              <FiX />
            </button>
            <button
              type="button"
              aria-label="Previous image"
              onClick={(e) => {
                e.stopPropagation();
                navigateLightbox('prev');
              }}
              className="absolute start-4 w-10 h-10 rounded-full photo-glass flex items-center justify-center hover:bg-white/20 cursor-pointer"
            >
              <FiChevronLeft />
            </button>
            <button
              type="button"
              aria-label="Next image"
              onClick={(e) => {
                e.stopPropagation();
                navigateLightbox('next');
              }}
              className="absolute end-4 w-10 h-10 rounded-full photo-glass flex items-center justify-center hover:bg-white/20 cursor-pointer"
            >
              <FiChevronRight />
            </button>
            <motion.div
              initial={{ scale: 0.94 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.94 }}
              onClick={(e) => e.stopPropagation()}
              className="max-w-4xl max-h-[88vh] text-center"
            >
              <img
                src={selected.url}
                alt={selected.title}
                className="max-w-full max-h-[65vh] object-contain rounded-2xl mx-auto"
              />
              <div className="mt-4 max-w-2xl mx-auto">
                <h3 className="text-lg font-display font-bold text-[#FBF9F4]">{selected.title}</h3>
                {selected.location && (
                  <p className="text-xs text-[#F0CF97] mt-0.5">
                    {selected.location}
                    {selected.continent ? ` · ${getContinentLabel(selected.continent)}` : ''}
                  </p>
                )}
                {selected.description && (
                  <p className="text-xs text-[#C7BEB2] mt-2 line-clamp-3">{selected.description}</p>
                )}
                {selected.pageUrl && (
                  <a
                    href={selected.pageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-[#F0CF97] hover:underline mt-2"
                  >
                    Wikipedia <FiExternalLink className="w-3 h-3" />
                  </a>
                )}
                <p className="text-[11px] text-[#8E8579] mt-2">{t('gallery.keyboardHint')}</p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
