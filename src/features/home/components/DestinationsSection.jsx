import { useState, useMemo, memo } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import AnimatedSection from '@shared/components/AnimatedSection';
import SmartImage from '@shared/components/SmartImage';
import { Skeleton } from '@shared/components/Loading';
import { useDestinationStore } from '@core/stores/destinationStore';
import { useI18nStore } from '@core/i18n/useI18nStore';
import { buildTopDestinations } from '@core/utils/search';

const CONTINENTS = ['All', 'Europe', 'Asia', 'Africa', 'Americas', 'Oceania'];

const DestinationCard = memo(function DestinationCard({
  ref,
  destination,
  index,
  capitalLabel,
  isAr,
  t,
}) {
  const tourCountLabel = isAr
    ? destination.tourCount === 1
      ? 'رحلة واحدة'
      : `${destination.tourCount} رحلات`
    : `${destination.tourCount} ${destination.tourCount === 1 ? 'Tour' : 'Tours'}`;

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.22, delay: Math.min(index * 0.025, 0.2) }}
      className="perf-card-item"
    >
      <Link
        to={`/tours?location=${encodeURIComponent(destination.searchQuery)}`}
        className="group relative block h-52 md:h-64 rounded-2xl overflow-hidden bg-surface-card border border-line shadow-sm"
      >
        <SmartImage
          src={destination.image}
          fallbackQuery={destination.fallbackQuery || destination.capital || destination.name}
          alt={`${destination.capital}, ${destination.name}`}
          size="card"
          className="w-full h-full object-cover transform group-hover:scale-105 transition-transform duration-700"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#141210]/90 via-[#141210]/25 to-transparent" />

        <span className="absolute top-3 start-3 px-2.5 py-1 rounded-full photo-glass text-[11px] font-bold text-[#FBF9F4]">
          {tourCountLabel}
        </span>

        {destination.flag && (
          <img
            src={destination.flag}
            alt={destination.flagAlt}
            className="absolute top-3 end-3 w-8 h-5 object-cover rounded shadow-md border border-white/30"
            loading="lazy"
            decoding="async"
          />
        )}

        <div className="absolute bottom-0 start-0 end-0 p-4">
          <h3 className="text-lg font-display font-bold text-[#FBF9F4] truncate">
            {destination.name}
          </h3>
          <p className="text-xs text-[#E8E2D7] truncate">
            {capitalLabel}: {destination.capital}
          </p>
          <p className="text-[11px] text-[#F0CF97] mt-0.5 font-medium">
            {destination.currencyCode} · {t(`home.continents.${destination.continent}`) || destination.continent}
          </p>
        </div>
      </Link>
    </motion.div>
  );
});

export default function DestinationsSection() {
  const tours = useDestinationStore((s) => s.tours);
  const toursLoading = useDestinationStore((s) => s.toursLoading);
  const countries = useDestinationStore((s) => s.countries);

  const lang = useI18nStore((s) => s.lang);
  const t = useI18nStore((s) => s.t);
  const isAr = lang === 'ar';

  const [activeContinent, setActiveContinent] = useState('All');

  const filtered = useMemo(
    () => buildTopDestinations(tours, countries, activeContinent, 8),
    [tours, countries, activeContinent]
  );

  const capitalLabel = t('home.capital');
  const isLoading = toursLoading && tours.length === 0;

  return (
    <section className="py-24 px-4 bg-surface-alt border-y border-line">
      <div className="max-w-7xl mx-auto">
        <AnimatedSection className="text-center mb-12">
          <span className="text-brand text-xs font-semibold uppercase tracking-[0.22em]">
            {t('home.worldwide')}
          </span>
          <h2 className="text-4xl md:text-5xl font-display font-bold text-ink mt-3 mb-4">
            {t('home.topDestinations')}{' '}
            <span className="italic font-medium text-gradient">{t('home.destinationsWord')}</span>
          </h2>
          <p className="text-ink-muted text-base md:text-lg max-w-2xl mx-auto">
            {t('home.destinationsSubtitle')}
          </p>
        </AnimatedSection>

        {/* Continent Filter */}
        <AnimatedSection delay={0.08} className="flex flex-wrap justify-center gap-2 mb-12">
          {CONTINENTS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setActiveContinent(c)}
              className={`px-5 py-2 rounded-full text-sm font-medium transition-all duration-200 cursor-pointer ${
                activeContinent === c ? 'btn-premium' : 'editorial-pill'
              }`}
            >
              {t(`home.continents.${c}`)}
            </button>
          ))}
        </AnimatedSection>

        {isLoading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <Skeleton key={n} className="h-52 md:h-64 rounded-2xl" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
            <AnimatePresence mode="popLayout">
              {filtered.map((destination, i) => (
                <DestinationCard
                  key={destination.id}
                  destination={destination}
                  index={i}
                  capitalLabel={capitalLabel}
                  isAr={isAr}
                  t={t}
                />
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>
    </section>
  );
}
