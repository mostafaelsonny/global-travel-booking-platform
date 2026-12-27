import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FiStar, FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import AnimatedSection from '@shared/components/AnimatedSection';
import { useDestinationStore } from '@core/stores/destinationStore';
import { useI18nStore } from '@core/i18n/useI18nStore';

export default function TestimonialsSection() {
  const reviews = useDestinationStore((s) => s.reviews);
  const t = useI18nStore((s) => s.t);
  const [current, setCurrent] = useState(0);

  const featuredReviews = useMemo(
    () => reviews.filter((r) => Number(r.rating) >= 4 && r.comment).slice(0, 6),
    [reviews]
  );

  const safeIndex = featuredReviews.length > 0 ? current % featuredReviews.length : 0;
  const activeReview = featuredReviews[safeIndex];

  return (
    <section className="py-24 px-4 bg-surface-alt border-y border-line">
      <div className="max-w-4xl mx-auto">
        <AnimatedSection className="text-center mb-14">
          <span className="text-brand text-xs font-semibold uppercase tracking-[0.22em]">
            {t('home.testimonialsLabel')}
          </span>
          <h2 className="text-4xl md:text-5xl font-display font-bold text-ink mt-3">
            {t('home.testimonialsTitle')}{' '}
            <span className="italic font-medium text-gradient">{t('home.testimonialsHighlight')}</span>
          </h2>
        </AnimatedSection>

        {!activeReview ? (
          <div className="editorial-card rounded-3xl p-10 text-center text-ink-muted">
            {t('home.noReviewsHome')}
          </div>
        ) : (
          <div className="relative">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeReview.id}
                initial={{ opacity: 0, x: 30 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -30 }}
                transition={{ duration: 0.3 }}
                className="editorial-card rounded-3xl p-8 md:p-12 text-center"
              >
                <div className="flex justify-center mb-5 gap-1">
                  {Array.from({ length: Math.min(5, Math.max(1, Number(activeReview.rating) || 5)) }).map(
                    (_, i) => (
                      <FiStar key={i} className="w-5 h-5 text-gold fill-gold" />
                    )
                  )}
                </div>
                <p className="text-xl md:text-2xl font-display italic text-ink leading-relaxed mb-8">
                  &ldquo;{activeReview.comment}&rdquo;
                </p>
                <div className="w-12 h-12 mx-auto mb-3 rounded-full avatar-editorial flex items-center justify-center font-bold text-sm">
                  {(activeReview.userName || 'T').slice(0, 2).toUpperCase()}
                </div>
                <div className="text-ink font-semibold text-sm">
                  {activeReview.userName || 'Verified Traveler'}
                </div>
                {activeReview.tourTitle && (
                  <div className="text-xs text-ink-muted mt-0.5">{activeReview.tourTitle}</div>
                )}
              </motion.div>
            </AnimatePresence>

            {featuredReviews.length > 1 && (
              <div className="flex justify-center gap-3 mt-8">
                <button
                  type="button"
                  aria-label="Previous review"
                  onClick={() =>
                    setCurrent((p) => (p === 0 ? featuredReviews.length - 1 : p - 1))
                  }
                  className="w-10 h-10 rounded-full editorial-pill flex items-center justify-center cursor-pointer"
                >
                  <FiChevronLeft />
                </button>
                <button
                  type="button"
                  aria-label="Next review"
                  onClick={() => setCurrent((p) => (p + 1) % featuredReviews.length)}
                  className="w-10 h-10 rounded-full editorial-pill flex items-center justify-center cursor-pointer"
                >
                  <FiChevronRight />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
