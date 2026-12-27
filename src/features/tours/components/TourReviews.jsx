import { useState, useMemo, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { FiStar, FiSend, FiCheckCircle, FiShield } from 'react-icons/fi';
import toast from 'react-hot-toast';
import { firestoreService } from '@core/firebase/firestore';
import { useAuthStore } from '@core/stores/authStore';
import { useDestinationStore } from '@core/stores/destinationStore';
import { useI18nStore } from '@core/i18n/useI18nStore';

const VERIFIED_BOOKING_STATUSES = new Set(['confirmed', 'checked_in', 'completed']);

const SUB_RATING_KEYS = ['guide', 'value', 'organization', 'hospitality'];

const DEFAULT_SUB_RATINGS = {
  guide: 5,
  value: 5,
  organization: 5,
  hospitality: 5,
};

function clampRating(val) {
  const num = Math.round(Number(val));
  if (!Number.isFinite(num)) return 5;
  return Math.min(5, Math.max(1, num));
}

export default function TourReviews({ tour }) {
  const { user, userProfile } = useAuthStore();
  const reviews = useDestinationStore((s) => s.reviews);
  const lang = useI18nStore((s) => s.lang);
  const rawT = useI18nStore((s) => s.t);
  const t = useCallback(
    (path, params) => {
      void lang;
      return rawT(path, params);
    },
    [lang, rawT]
  );

  const [rating, setRating] = useState(5);
  const [subRatings, setSubRatings] = useState(DEFAULT_SUB_RATINGS);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [verificationState, setVerificationState] = useState({ key: '', verified: false });

  const verificationKey = user?.uid && tour?.id ? `${user.uid}:${tour.id}` : '';

  // Verify whether the signed-in user has a confirmed, checked-in, or completed booking for this tour
  useEffect(() => {
    if (!user?.uid || !tour?.id) return undefined;
    let active = true;
    const key = `${user.uid}:${tour.id}`;

    const checkBookingVerification = async () => {
      try {
        let userBookings = [];
        try {
          userBookings = await firestoreService.query('bookings', [
            { field: 'userId', operator: '==', value: user.uid },
            { field: 'tourId', operator: '==', value: tour.id },
          ]);
        } catch {
          // Fallback if composite index is absent: query by userId and filter client-side
          const allUserBookings = await firestoreService.query('bookings', [
            { field: 'userId', operator: '==', value: user.uid },
          ]);
          userBookings = allUserBookings.filter((b) => b.tourId === tour.id);
        }

        const hasVerifiedBooking = userBookings.some((b) =>
          VERIFIED_BOOKING_STATUSES.has(String(b.status || '').toLowerCase())
        );

        if (active) {
          setVerificationState({ key, verified: hasVerifiedBooking });
        }
      } catch {
        if (active) {
          setVerificationState({ key, verified: false });
        }
      }
    };

    checkBookingVerification();

    return () => {
      active = false;
    };
  }, [user?.uid, tour?.id]);

  const isVerifiedTraveler = Boolean(
    verificationKey && verificationState.key === verificationKey && verificationState.verified
  );

  const tourReviews = useMemo(
    () => reviews.filter((r) => r.tourId === tour.id),
    [reviews, tour.id]
  );

  const verifiedCount = useMemo(
    () => tourReviews.filter((r) => r.verifiedBooking === true).length,
    [tourReviews]
  );

  const displayedReviews = useMemo(
    () => (verifiedOnly ? tourReviews.filter((r) => r.verifiedBooking === true) : tourReviews),
    [tourReviews, verifiedOnly]
  );

  // Aggregate sub-rating averages across all reviews that include subRatings
  const aggregateSubRatings = useMemo(() => {
    const totals = { guide: 0, value: 0, organization: 0, hospitality: 0 };
    const counts = { guide: 0, value: 0, organization: 0, hospitality: 0 };
    let reviewsWithSubRatings = 0;

    tourReviews.forEach((r) => {
      const sr = r?.subRatings;
      if (!sr || typeof sr !== 'object') return;
      let countedThisReview = false;
      SUB_RATING_KEYS.forEach((key) => {
        const val = Number(sr[key]);
        if (Number.isFinite(val) && val >= 1 && val <= 5) {
          totals[key] += val;
          counts[key] += 1;
          countedThisReview = true;
        }
      });
      if (countedThisReview) reviewsWithSubRatings += 1;
    });

    if (reviewsWithSubRatings === 0) return null;

    return {
      count: reviewsWithSubRatings,
      items: SUB_RATING_KEYS.map((key) => ({
        key,
        average: counts[key] > 0 ? totals[key] / counts[key] : 0,
      })),
    };
  }, [tourReviews]);

  const handleSubRatingChange = (key, value) => {
    setSubRatings((prev) => ({
      ...prev,
      [key]: clampRating(value),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!user) return;
    if (comment.trim().length < 3) {
      toast.error(t('detail.reviews.commentTooShort'));
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        tourId: tour.id,
        tourTitle: tour.title,
        userId: user.uid,
        userName: userProfile?.name || user.displayName || user.email?.split('@')[0] || 'Traveler',
        rating: clampRating(rating),
        comment: comment.trim(),
        verifiedBooking: isVerifiedTraveler,
        subRatings: {
          guide: clampRating(subRatings.guide),
          value: clampRating(subRatings.value),
          organization: clampRating(subRatings.organization),
          hospitality: clampRating(subRatings.hospitality),
        },
      };

      await firestoreService.add('reviews', payload);
      setComment('');
      setRating(5);
      setSubRatings(DEFAULT_SUB_RATINGS);
      toast.success(t('detail.reviews.success'));
    } catch (err) {
      toast.error(err.message || 'Failed to submit review');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Aggregate Sub-Ratings Breakdown */}
      {aggregateSubRatings && (
        <div className="editorial-card rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base sm:text-lg font-display font-bold text-ink">
                {t('crs.reviews.aggregateTitle')}
              </h3>
              <p className="text-xs text-ink-muted">
                {t('crs.reviews.basedOn', { count: aggregateSubRatings.count })}
              </p>
            </div>
            {verifiedCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary-soft text-secondary border border-secondary/20 text-xs font-semibold">
                <FiCheckCircle className="w-3.5 h-3.5" />
                {verifiedCount} {t('crs.reviews.verifiedTraveler')}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {aggregateSubRatings.items.map(({ key, average }) => {
              const pct = Math.min(100, Math.max(0, (average / 5) * 100));
              return (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="font-medium text-ink-secondary">
                      {t(`crs.reviews.${key}`)}
                    </span>
                    <span className="font-bold text-ink">
                      {average.toFixed(1)}
                      <span className="text-ink-muted font-normal"> / 5.0</span>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-surface-subtle overflow-hidden">
                    <div
                      className="h-full rounded-full bg-brand transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Write a Review Form */}
      {user ? (
        <form onSubmit={handleSubmit} className="editorial-card rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-display font-bold text-ink">
              {t('detail.reviews.writeTitle')}
            </h3>
            {isVerifiedTraveler && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary-soft text-secondary border border-secondary/20 text-xs font-semibold">
                <FiShield className="w-3.5 h-3.5" />
                {t('crs.reviews.verifiedTraveler')}
              </span>
            )}
          </div>

          {isVerifiedTraveler && (
            <p className="text-xs text-secondary bg-secondary-soft/60 border border-secondary/15 rounded-xl px-3.5 py-2.5">
              {t('crs.reviews.verifiedEligibility')}
            </p>
          )}

          {/* Overall Rating */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-ink-muted">
              {t('detail.reviews.ratingLabel')}:
            </span>
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                aria-label={`${star} stars`}
                onClick={() => setRating(star)}
                className="p-1 cursor-pointer"
              >
                <FiStar
                  className={`w-5 h-5 transition-colors ${
                    star <= rating ? 'text-gold fill-gold' : 'text-ink-faint'
                  }`}
                />
              </button>
            ))}
          </div>

          {/* Sub-Ratings Input Grid */}
          <div className="p-4 rounded-xl bg-surface-subtle/70 border border-line space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              {t('crs.reviews.subRatingsTitle')}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SUB_RATING_KEYS.map((key) => (
                <div
                  key={key}
                  className="flex items-center justify-between gap-2 bg-surface-card rounded-lg px-3 py-2 border border-line"
                >
                  <span className="text-xs font-medium text-ink">{t(`crs.reviews.${key}`)}</span>
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((val) => (
                      <button
                        key={val}
                        type="button"
                        aria-label={`${t(`crs.reviews.${key}`)} ${val} stars`}
                        onClick={() => handleSubRatingChange(key, val)}
                        className="p-0.5 cursor-pointer"
                      >
                        <FiStar
                          className={`w-3.5 h-3.5 transition-colors ${
                            val <= subRatings[key] ? 'text-gold fill-gold' : 'text-ink-faint'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={3}
            maxLength={1000}
            required
            placeholder={t('detail.reviews.commentPlaceholder')}
            className="w-full editorial-input rounded-xl px-4 py-3 text-sm resize-none"
          />

          <button
            type="submit"
            disabled={submitting}
            className="btn-premium px-6 py-2.5 rounded-full text-sm font-semibold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <FiSend className="w-4 h-4" />
            {submitting ? t('detail.reviews.submitting') : t('detail.reviews.submit')}
          </button>
        </form>
      ) : (
        <div className="editorial-card rounded-2xl p-5 flex items-center justify-between gap-4">
          <p className="text-sm text-ink-secondary">{t('detail.reviews.signInPrompt')}</p>
          <Link to="/login" className="btn-premium px-5 py-2 rounded-full text-xs font-semibold shrink-0">
            {t('nav.signIn')}
          </Link>
        </div>
      )}

      {/* Filter Header (All vs Verified Only) */}
      {tourReviews.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-ink-muted">
            {t('tours.showing')}{' '}
            <span className="font-semibold text-ink">{displayedReviews.length}</span>{' '}
            {t('tours.of')} <span className="font-semibold text-ink">{tourReviews.length}</span>
          </p>

          <button
            type="button"
            aria-pressed={verifiedOnly}
            onClick={() => setVerifiedOnly((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer border ${
              verifiedOnly
                ? 'bg-secondary text-[#FBF9F4] border-secondary shadow-sm'
                : 'bg-secondary-soft text-secondary border-secondary/20 hover:border-secondary/50'
            }`}
          >
            <FiCheckCircle className="w-3.5 h-3.5" />
            <span>
              {t('crs.reviews.verifiedOnly')} ({verifiedCount})
            </span>
          </button>
        </div>
      )}

      {/* Reviews List */}
      {displayedReviews.length > 0 ? (
        <div className="space-y-4">
          {displayedReviews.map((r) => {
            const dateStr = r.createdAt?.seconds
              ? new Date(r.createdAt.seconds * 1000).toLocaleDateString()
              : '';
            const hasSubRatings =
              r.subRatings &&
              typeof r.subRatings === 'object' &&
              SUB_RATING_KEYS.some((k) => Number.isFinite(Number(r.subRatings[k])));

            return (
              <div key={r.id} className="editorial-card rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="w-10 h-10 rounded-full avatar-editorial flex items-center justify-center text-sm font-bold shrink-0">
                    {(r.userName || 'T').slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-ink font-semibold text-sm">{r.userName}</p>
                      {r.verifiedBooking === true && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-secondary-soft text-secondary border border-secondary/20 text-[11px] font-semibold">
                          <FiCheckCircle className="w-3 h-3" />
                          {t('crs.reviews.verifiedTraveler')}
                        </span>
                      )}
                    </div>
                    {dateStr && <p className="text-xs text-ink-muted">{dateStr}</p>}
                  </div>
                  <div className="ms-auto flex gap-0.5">
                    {Array.from({ length: Math.min(5, Math.max(1, Number(r.rating) || 5)) }).map(
                      (_, j) => (
                        <FiStar key={j} className="w-3.5 h-3.5 text-gold fill-gold" />
                      )
                    )}
                  </div>
                </div>

                <p className="text-ink-secondary text-sm leading-relaxed">{r.comment}</p>

                {hasSubRatings && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line">
                    {SUB_RATING_KEYS.map((key) => {
                      const val = Number(r.subRatings[key]);
                      if (!Number.isFinite(val) || val < 1 || val > 5) return null;
                      return (
                        <span
                          key={key}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-subtle text-[11px] text-ink-secondary"
                        >
                          <span>{t(`crs.reviews.${key}`)}:</span>
                          <strong className="text-ink">{val}/5</strong>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-ink-muted text-center py-8 editorial-card rounded-2xl text-sm">
          {verifiedOnly && tourReviews.length > 0
            ? t('crs.reviews.noVerifiedYet')
            : t('detail.reviews.empty')}
        </p>
      )}
    </div>
  );
}
