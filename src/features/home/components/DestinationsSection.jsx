import { useState, useMemo, useCallback, memo } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import AnimatedSection from '@shared/components/AnimatedSection';
import SmartImage from '@shared/components/SmartImage';
import { Skeleton } from '@shared/components/Loading';
import { useDestinationStore } from '@core/stores/destinationStore';
import { useI18nStore } from '@core/i18n/useI18nStore';

const CONTINENTS = ['All', 'Europe', 'Asia', 'Africa', 'Americas', 'Oceania'];

const DestinationCard = memo(function DestinationCard({ ref, country, index, capitalLabel }) {
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.22, delay: Math.min(index * 0.025, 0.2) }}
      className="content-auto-card"
    >
      <Link
        to={`/tours?location=${encodeURIComponent(country.name)}`}
        className="group relative block h-52 md:h-64 rounded-2xl overflow-hidden bg-surface-card border border-line shadow-sm"
      >
        <SmartImage
          src=""
          fallbackQuery={country.capital || country.name}
          alt={`${country.capital}, ${country.name}`}
          size="card"
          className="w-full h-full object-cover transform group-hover:scale-105 transition-transform duration-700"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#141210]/90 via-[#141210]/25 to-transparent" />

        {country.flag && (
          <img
            src={country.flag}
            alt={country.flagAlt}
            className="absolute top-3 end-3 w-8 h-5 object-cover rounded shadow-md border border-white/30"
            loading="lazy"
            decoding="async"
          />
        )}

        <div className="absolute bottom-0 start-0 end-0 p-4">
          <h3 className="text-lg font-display font-bold text-[#FBF9F4] truncate">
            {country.name}
          </h3>
          <p className="text-xs text-[#E8E2D7] truncate">
            {capitalLabel}: {country.capital}
          </p>
          <p className="text-[11px] text-[#F0CF97] mt-0.5 font-medium">
            {country.currencyCode} · {country.continent}
          </p>
        </div>
      </Link>
    </motion.div>
  );
});

export default function DestinationsSection() {
  const countries = useDestinationStore((s) => s.countries);
  const countriesLoading = useDestinationStore((s) => s.countriesLoading);

  const lang = useI18nStore((s) => s.lang);
  const rawT = useI18nStore((s) => s.t);
  const t = useCallback(
    (path, params) => {
      void lang;
      return rawT(path, params);
    },
    [lang, rawT]
  );

  const [activeContinent, setActiveContinent] = useState('All');

  const filtered = useMemo(() => {
    const base =
      activeContinent === 'All'
        ? countries
        : countries.filter((c) => c.continent === activeContinent);
    return base.filter((c) => c.capital && c.capital !== 'N/A').slice(0, 8);
  }, [countries, activeContinent]);

  const capitalLabel = t('home.capital');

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

        {countriesLoading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <Skeleton key={n} className="h-52 md:h-64 rounded-2xl" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
            <AnimatePresence mode="popLayout">
              {filtered.map((country, i) => (
                <DestinationCard
                  key={country.id}
                  country={country}
                  index={i}
                  capitalLabel={capitalLabel}
                />
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>
    </section>
  );
}
