import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FiX,
  FiChevronLeft,
  FiChevronRight,
  FiSearch,
  FiExternalLink,
  FiMapPin,
  FiArrowRight,
} from 'react-icons/fi';
import AnimatedSection from '@shared/components/AnimatedSection';
import SmartImage from '@shared/components/SmartImage';
import { LoadingSpinner } from '@shared/components/Loading';
import { wikiMediaApi } from '@core/api/wikiMediaApi';
import { useI18nStore } from '@core/i18n/useI18nStore';
import { useDestinationStore } from '@core/stores/destinationStore';
import { preloadImageUrl } from '@core/utils/imageOptimizer';

const GALLERY_BATCH_SIZE = 16;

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

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findMatchingTourForPhoto(photo, tours) {
  if (!photo || !Array.isArray(tours) || tours.length === 0) return null;

  const photoTitle = normalizeText(photo.title);
  const photoCity = normalizeText(
    photo.city || (photo.location ? String(photo.location).split(',')[0] : '')
  );
  const photoCountry = normalizeText(
    photo.country ||
      (photo.location && String(photo.location).includes(',')
        ? String(photo.location).split(',').slice(-1)[0]
        : '')
  );
  const photoLocation = normalizeText(photo.location);

  let bestTour = null;
  let bestScore = 0;

  for (const tour of tours) {
    if (!tour?.id) continue;
    const tourTitle = normalizeText(tour.title);
    const tourCity = normalizeText(tour.city);
    const tourCountry = normalizeText(tour.country);
    const tourLocation = normalizeText(tour.location);

    let score = 0;

    if (photoTitle && tourTitle) {
      if (tourTitle === photoTitle) {
        score += 100;
      } else if (photoTitle.length >= 4 && tourTitle.includes(photoTitle)) {
        score += 80;
      } else if (tourTitle.length >= 4 && photoTitle.includes(tourTitle)) {
        score += 70;
      }
    }

    if (photoCity && tourCity) {
      if (tourCity === photoCity) {
        score += 65;
      } else if (photoCity.length >= 3 && (tourCity.includes(photoCity) || photoCity.includes(tourCity))) {
        score += 45;
      }
    }

    if (photoCity && photoCity.length >= 3 && tourLocation.includes(photoCity)) {
      score += 35;
    }

    if (photoTitle && photoTitle.length >= 4 && tourLocation.includes(photoTitle)) {
      score += 30;
    }

    if (photoLocation && tourCity && tourCity.length >= 3 && photoLocation.includes(tourCity)) {
      score += 30;
    }

    if (photoCountry && tourCountry && tourCountry === photoCountry) {
      score += 20;
    } else if (photoCountry && photoCountry.length >= 3 && tourLocation.includes(photoCountry)) {
      score += 15;
    }

    if (score > 0) {
      // Slight tie-breaker favoring featured or higher-rated tours
      if (tour.featured) score += 2;
      score += (Number(tour.rating) || 0) * 0.1;

      if (score > bestScore) {
        bestScore = score;
        bestTour = tour;
      }
    }
  }

  return bestTour;
}

export default function Gallery() {
  const lang = useI18nStore((s) => s.lang);
  const t = useI18nStore((s) => s.t);
  const isAr = lang === 'ar';
  const tours = useDestinationStore((s) => s.tours);

  const [mode, setMode] = useState({ type: 'continent', value: 'All' });
  const [inputValue, setInputValue] = useState('');
  const [galleryState, setGalleryState] = useState({ key: '', photos: [] });
  const [batchState, setBatchState] = useState({ key: '', count: GALLERY_BATCH_SIZE });
  const [brokenIds, setBrokenIds] = useState(() => new Set());
  const [selected, setSelected] = useState(null);
  const loadMoreRef = useRef(null);

  const activeKey = `${mode.type}:${mode.value}`;
  const loading = galleryState.key !== activeKey;
  const visibleCount = batchState.key === activeKey ? batchState.count : GALLERY_BATCH_SIZE;

  const photos = useMemo(
    () => galleryState.photos.filter((p) => !brokenIds.has(p.id)),
    [galleryState.photos, brokenIds]
  );

  const visiblePhotos = useMemo(
    () => photos.slice(0, visibleCount),
    [photos, visibleCount]
  );

  const hasMore = visiblePhotos.length < photos.length;
  const remainingCount = Math.max(0, photos.length - visiblePhotos.length);

  const matchedTour = useMemo(
    () => findMatchingTourForPhoto(selected, tours),
    [selected, tours]
  );

  const handleLoadMore = useCallback(() => {
    setBatchState((prev) => ({
      key: activeKey,
      count: (prev.key === activeKey ? prev.count : GALLERY_BATCH_SIZE) + GALLERY_BATCH_SIZE,
    }));
  }, [activeKey]);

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

  // Progressive infinite batching: reveal +16 cards as the user scrolls near the bottom
  useEffect(() => {
    if (loading || !hasMore) return;
    const node = loadMoreRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          handleLoadMore();
        }
      },
      { rootMargin: '320px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [loading, hasMore, handleLoadMore]);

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

  // Preload only the single next Lightbox hero image for instant stepping
  useEffect(() => {
    if (!selected || photos.length <= 1) return;
    const idx = photos.findIndex((p) => p.id === selected.id);
    if (idx === -1) return;
    const nextPhoto = photos[(idx + 1) % photos.length];
    if (nextPhoto?.url) {
      preloadImageUrl(nextPhoto.url, 'hero');
    }
  }, [selected, photos]);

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
                ? isAr
                  ? `عرض ${visiblePhotos.length} من ${photos.length} معلم بارز لـ "${mode.value}"`
                  : `Showing ${visiblePhotos.length} of ${photos.length} iconic landmarks for "${mode.value}"`
                : isAr
                ? `عرض ${visiblePhotos.length} من ${photos.length} معلم عالمي مختار · ${getContinentLabel(mode.value)}`
                : `Showing ${visiblePhotos.length} of ${photos.length} curated iconic landmarks · ${getContinentLabel(mode.value)}`}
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
          <>
            <div className="columns-2 md:columns-3 lg:columns-4 gap-4 space-y-4">
              {visiblePhotos.map((photo, i) => (
                <div
                  key={photo.id}
                  onClick={() => setSelected(photo)}
                  className="perf-gallery-item relative rounded-2xl overflow-hidden cursor-pointer group break-inside-avoid bg-surface-subtle border border-line transition-transform duration-300 hover:scale-[1.015]"
                >
                  <SmartImage
                    src={photo.url}
                    alt={photo.title}
                    fallbackQuery={photo.title || photo.location}
                    size="card"
                    loading={i < 4 ? 'eager' : 'lazy'}
                    fetchPriority={i < 4 ? 'high' : undefined}
                    onError={() => handleImageError(photo.id)}
                    className="w-full object-cover group-hover:scale-105 transition-transform duration-700"
                    style={{ height: `${210 + (i % 3) * 65}px` }}
                  />
                  {photo.continent && (
                    <span className="absolute top-3 start-3 px-2.5 py-0.5 rounded-full photo-glass text-[10px] font-semibold uppercase tracking-wider opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                      {getContinentLabel(photo.continent)}
                    </span>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#141210]/85 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />
                  <div className="absolute bottom-0 start-0 end-0 p-4 translate-y-full group-hover:translate-y-0 transition-transform duration-300">
                    <h3 className="text-[#FBF9F4] text-sm font-display font-bold line-clamp-1">
                      {photo.title}
                    </h3>
                    <p className="text-xs text-[#F0CF97] truncate flex items-center gap-1 mt-0.5">
                      <FiMapPin className="w-3 h-3 shrink-0" />
                      {photo.location || photo.credit}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {hasMore && (
              <div ref={loadMoreRef} className="mt-10 flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={handleLoadMore}
                  className="btn-premium px-7 py-3 rounded-full text-sm font-semibold cursor-pointer"
                >
                  {isAr
                    ? `عرض المزيد (${remainingCount} متبقي)`
                    : `Load More (${remainingCount} remaining)`}
                </button>
              </div>
            )}
          </>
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
              className="absolute start-4 w-10 h-10 rounded-full photo-glass flex items-center justify-center hover:bg-white/20 z-10 cursor-pointer"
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
              className="absolute end-4 w-10 h-10 rounded-full photo-glass flex items-center justify-center hover:bg-white/20 z-10 cursor-pointer"
            >
              <FiChevronRight />
            </button>
            <motion.div
              initial={{ scale: 0.94 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.94 }}
              onClick={(e) => e.stopPropagation()}
              className="max-w-4xl max-h-[90vh] text-center"
            >
              <SmartImage
                src={selected.url}
                alt={selected.title}
                fallbackQuery={selected.title || selected.location}
                size="hero"
                loading="eager"
                fetchPriority="high"
                className="w-[min(88vw,860px)] h-[46vh] sm:h-[54vh] md:h-[60vh] object-contain rounded-2xl mx-auto bg-transparent"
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

                <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                  {matchedTour && (
                    <Link
                      to={`/tours/${matchedTour.id}`}
                      onClick={() => setSelected(null)}
                      className="btn-premium inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold"
                    >
                      <span>
                        {isAr ? 'استكشف واحجز هذه الرحلة' : 'Explore & Book This Journey'}
                      </span>
                      <FiArrowRight className="w-4 h-4" />
                    </Link>
                  )}

                  {selected.pageUrl && (
                    <a
                      href={selected.pageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full photo-glass text-xs text-[#F0CF97] hover:bg-white/15 transition-colors"
                    >
                      {isAr ? 'ويكيبيديا' : 'Wikipedia'} <FiExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                <p className="text-[11px] text-[#8E8579] mt-3">{t('gallery.keyboardHint')}</p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
