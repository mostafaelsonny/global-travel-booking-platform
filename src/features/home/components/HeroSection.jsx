import { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { FiArrowRight } from 'react-icons/fi';
import { MdFlight } from 'react-icons/md';
import { useDestinationStore } from '@core/stores/destinationStore';
import { useI18nStore } from '@core/i18n/useI18nStore';
import { wikiMediaApi } from '@core/api/wikiMediaApi';
import SmartImage from '@shared/components/SmartImage';

// Match SmartImage size="hero" URL normalization so preloaded images hit browser cache
function optimizeHeroSlideUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.hostname === 'images.unsplash.com' && parsed.pathname.startsWith('/photo-')) {
      const existingWidth = Number(parsed.searchParams.get('w'));
      if (!parsed.searchParams.has('w')) {
        parsed.searchParams.set('auto', 'format');
        parsed.searchParams.set('fit', 'crop');
        parsed.searchParams.set('w', '1440');
        parsed.searchParams.set('q', '75');
      } else if (Number.isFinite(existingWidth) && existingWidth > 1440) {
        parsed.searchParams.set('w', '1440');
        if (!parsed.searchParams.has('auto')) parsed.searchParams.set('auto', 'format');
        if (!parsed.searchParams.has('q')) parsed.searchParams.set('q', '75');
      }
      return parsed.toString();
    }
    if (parsed.hostname === 'upload.wikimedia.org' && /\/\d+px-/.test(parsed.pathname)) {
      parsed.pathname = parsed.pathname.replace(/\/\d+px-/, '/1280px-');
      return parsed.toString();
    }
    return rawUrl;
  } catch {
    return rawUrl;
  }
}

export default function HeroSection() {
  const lang = useI18nStore((s) => s.lang);
  const rawT = useI18nStore((s) => s.t);
  const t = useCallback(
    (path, params) => {
      void lang;
      return rawT(path, params);
    },
    [lang, rawT]
  );

  const featuredTours = useDestinationStore((s) => s.featuredTours);
  const toursLoading = useDestinationStore((s) => s.toursLoading);
  const [wikiSlides, setWikiSlides] = useState([]);
  const [current, setCurrent] = useState(0);

  const tourSlides = useMemo(
    () =>
      featuredTours
        .filter((tour) => Boolean(tour.image))
        .slice(0, 4)
        .map((tour) => ({ url: tour.image, title: tour.title })),
    [featuredTours]
  );

  // Only hit Wikimedia fallback gallery if Firestore has fewer than 2 featured slide images
  useEffect(() => {
    if (toursLoading || tourSlides.length >= 2) return;
    let active = true;
    wikiMediaApi.getLandmarkGallery('All').then((photos) => {
      if (active && photos.length > 0) {
        setWikiSlides(photos.slice(0, 5).map((p) => ({ url: p.url, title: p.title })));
      }
    });
    return () => {
      active = false;
    };
  }, [toursLoading, tourSlides.length]);

  const slides = tourSlides.length >= 2 ? tourSlides : wikiSlides;

  useEffect(() => {
    if (slides.length <= 1) return;
    const interval = setInterval(() => {
      setCurrent((prev) => (prev + 1) % slides.length);
    }, 6000);
    return () => clearInterval(interval);
  }, [slides.length]);

  const activeIndex = slides.length > 0 ? current % slides.length : 0;
  const activeSlide = slides[activeIndex];
  const nextSlideUrl =
    slides.length > 1 ? slides[(activeIndex + 1) % slides.length]?.url || '' : '';

  // Preload the next slide image cleanly so hero transitions never stutter
  useEffect(() => {
    if (!nextSlideUrl || typeof Image === 'undefined') return;
    const preloader = new Image();
    preloader.decoding = 'async';
    preloader.src = optimizeHeroSlideUrl(nextSlideUrl);
  }, [nextSlideUrl]);

  return (
    <section className="relative h-[92vh] min-h-[660px] overflow-hidden bg-[#141210]">
      {/* Live Dynamic Photography */}
      <AnimatePresence mode="wait">
        {activeSlide ? (
          <motion.div
            key={activeSlide.url}
            initial={{ opacity: 0, scale: 1.05 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.1 }}
            className="absolute inset-0"
          >
            <SmartImage
              src={activeSlide.url}
              alt={activeSlide.title}
              fallbackQuery={activeSlide.title}
              size="hero"
              loading="eager"
              fetchPriority={current === 0 ? 'high' : 'auto'}
              className="w-full h-full object-cover"
            />
          </motion.div>
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#2a1d17] via-[#171411] to-[#1a2623]" />
        )}
      </AnimatePresence>

      {/* Warm Cinema Vignette — transitions cleanly into active Light or Dark surface */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#141210]/65 via-[#141210]/35 to-[#141210]/70" />
      <div
        className="absolute inset-x-0 bottom-0 h-40 pointer-events-none"
        style={{ background: 'linear-gradient(to top, var(--hero-fade), transparent)' }}
      />

      {/* Editorial Content */}
      <div className="relative z-10 h-full flex flex-col justify-center items-center text-center px-4 max-w-5xl mx-auto pb-12">
        <motion.div
          initial={{ opacity: 0, y: 26 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
        >
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full photo-glass mb-7">
            <MdFlight className="text-[#E4B56A] rotate-45" />
            <span className="text-xs uppercase tracking-[0.2em] font-semibold text-[#FBF9F4]">
              {t('hero.badge')}
            </span>
          </div>

          <h1 className="text-5xl md:text-7xl lg:text-8xl font-display font-semibold text-[#FBF9F4] leading-[1.05] tracking-tight mb-6">
            <span className="block">{t('hero.titleLine1')}</span>
            <span className="italic font-normal text-[#F0CF97]">{t('hero.titleLine2')}</span>
          </h1>

          <p className="text-base md:text-lg text-[#F4EFE6]/85 max-w-2xl mx-auto mb-10 leading-relaxed font-light">
            {t('hero.subtitle')}
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              to="/tours"
              className="btn-premium px-8 py-4 rounded-full font-semibold text-base flex items-center gap-3 group"
            >
              {t('hero.exploreTours')}
              <FiArrowRight className="group-hover:translate-x-1 transition-transform" />
            </Link>
            <Link
              to="/about"
              className="px-8 py-4 rounded-full photo-glass hover:bg-white/20 text-[#FBF9F4] font-medium text-base transition-all"
            >
              {t('hero.learnMore')}
            </Link>
          </div>
        </motion.div>

        {/* Slide Indicators */}
        {slides.length > 1 && (
          <div className="absolute bottom-28 flex gap-2">
            {slides.map((slide, i) => (
              <button
                key={slide.url}
                type="button"
                aria-label={`Slide ${i + 1}`}
                onClick={() => setCurrent(i)}
                className={`h-1.5 rounded-full transition-all duration-500 cursor-pointer ${
                  i === activeIndex ? 'w-9 bg-[#F0CF97]' : 'w-2 bg-white/40'
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
