import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FiStar,
  FiSend,
  FiCheckCircle,
  FiShield,
  FiEdit3,
  FiCompass,
  FiRefreshCw,
  FiAward,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import { firestoreService } from '@core/firebase/firestore';
import { useDestinationStore } from '@core/stores/destinationStore';
import { useI18nStore } from '@core/i18n/useI18nStore';

const SUB_RATING_FIELDS = [
  { key: 'guide', labelEn: 'Guide & Storytelling', labelAr: 'المرشد السياحي' },
  { key: 'value', labelEn: 'Value for Money', labelAr: 'القيمة مقابل السعر' },
  { key: 'organization', labelEn: 'Organization & Logistics', labelAr: 'التنظيم واللوجستيات' },
  { key: 'hospitality', labelEn: 'Hospitality & Comfort', labelAr: 'الضيافة والراحة' },
];

const RATING_LABELS = {
  en: {
    5: 'Extraordinary',
    4: 'Memorable',
    3: 'Good',
    2: 'Fair',
    1: 'Needs Improvement',
  },
  ar: {
    5: 'تجربة استثنائية',
    4: 'رائعة جداً',
    3: 'جيدة',
    2: 'مقبولة',
    1: 'تحتاج لتحسين',
  },
};

const DEFAULT_SUB_RATINGS = {
  guide: 5,
  value: 5,
  organization: 5,
  hospitality: 5,
};

function clampRating(val) {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return 5;
  return Math.min(5, Math.max(1, n));
}

export default function CompletedJourneyReviewCard({ booking, user, userProfile }) {
  const reviews = useDestinationStore((s) => s.reviews);
  const lang = useI18nStore((s) => s.lang);
  const isAr = lang === 'ar';

  const tourId = booking?.tourId;
  const uid = user?.uid;

  const existingReview = useMemo(() => {
    if (!tourId || !uid) return null;
    return reviews.find((r) => r.tourId === tourId && r.userId === uid) || null;
  }, [reviews, tourId, uid]);

  const [isEditing, setIsEditing] = useState(false);
  const [rating, setRating] = useState(5);
  const [subRatings, setSubRatings] = useState(DEFAULT_SUB_RATINGS);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isOwner = Boolean(user?.uid && booking?.userId === user.uid);

  const handleStartEdit = () => {
    if (!existingReview) return;
    setRating(clampRating(existingReview.rating));
    setSubRatings({
      guide: clampRating(existingReview.subRatings?.guide ?? 5),
      value: clampRating(existingReview.subRatings?.value ?? 5),
      organization: clampRating(existingReview.subRatings?.organization ?? 5),
      hospitality: clampRating(existingReview.subRatings?.hospitality ?? 5),
    });
    setComment(existingReview.comment || '');
    setIsEditing(true);
  };

  const handleSubRatingChange = (key, val) => {
    setSubRatings((prev) => ({
      ...prev,
      [key]: clampRating(val),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!user?.uid || !booking?.tourId || submitting) return;

    const cleanComment = comment.trim();
    if (cleanComment.length < 3) {
      toast.error(
        isAr
          ? 'يرجى كتابة تعليق لا يقل عن 3 أحرف حول تجربتك.'
          : 'Please write at least 3 characters about your experience.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const sanitizedSubRatings = {
        guide: clampRating(subRatings.guide),
        value: clampRating(subRatings.value),
        organization: clampRating(subRatings.organization),
        hospitality: clampRating(subRatings.hospitality),
      };

      if (existingReview && isEditing) {
        await firestoreService.update('reviews', existingReview.id, {
          rating: clampRating(rating),
          comment: cleanComment.slice(0, 1000),
          subRatings: sanitizedSubRatings,
          verifiedBooking: true,
        });
        toast.success(
          isAr ? 'تم تحديث تقييمك الموثّق بنجاح!' : 'Your verified review has been updated!'
        );
        setIsEditing(false);
      } else {
        await firestoreService.add('reviews', {
          tourId: booking.tourId,
          tourTitle: booking.tourTitle || 'Curated Journey',
          userId: user.uid,
          userName:
            userProfile?.name ||
            user.displayName ||
            user.email?.split('@')[0] ||
            'Traveler',
          rating: clampRating(rating),
          comment: cleanComment.slice(0, 1000),
          verifiedBooking: true,
          subRatings: sanitizedSubRatings,
        });
        toast.success(
          isAr
            ? 'شكراً لك! تم نشر تقييمك بشارة «مسافر موثّق».'
            : 'Thank you! Your Verified Traveler review is now live.'
        );
        setComment('');
      }
    } catch (err) {
      toast.error(
        err?.message ||
          (isAr ? 'تعذر إرسال التقييم حالياً.' : 'Unable to submit review right now.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const ratingLabel = (isAr ? RATING_LABELS.ar : RATING_LABELS.en)[rating] || '';

  return (
    <div
      id="review"
      className="editorial-card rounded-3xl p-5 sm:p-6 space-y-5 border-2 border-brand/25 relative overflow-hidden"
    >
      {/* Journey Completed Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-secondary-soft text-secondary flex items-center justify-center shrink-0">
            <FiAward className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-secondary-soft text-secondary border border-secondary/20 text-[11px] font-bold">
                <FiCheckCircle className="w-3 h-3" />
                {isAr ? 'رحلة مكتملة وموثّقة' : 'Completed Journey'}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-brand-soft text-brand text-[11px] font-bold">
                <FiShield className="w-3 h-3" />
                {isAr ? 'مؤهل لشارة مسافر موثّق' : 'Verified Traveler Eligible'}
              </span>
            </div>
            <h2 className="text-xl font-display font-bold text-ink mt-1.5">
              {existingReview && !isEditing
                ? isAr
                  ? 'تقييمك الموثّق لهذه الرحلة'
                  : 'Your Verified Journey Review'
                : isAr
                ? 'كيف كانت تجربتك في هذه الرحلة؟'
                : 'How Was Your Journey?'}
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              {existingReview && !isEditing
                ? isAr
                  ? 'تم نشر رأيك رسمياً على صفحة الرحلة بشارة المسافر الموثّق.'
                  : 'Published on the tour page with your Verified Traveler seal.'
                : isAr
                ? 'شارك تقييمك للمرشد والتنظيم والضيافة لمساعدة المسافرين القادمين.'
                : 'Rate your guide, logistics, and hospitality to guide future travelers.'}
            </p>
          </div>
        </div>

        {existingReview && !isEditing && isOwner && (
          <button
            type="button"
            onClick={handleStartEdit}
            className="px-3.5 py-2 rounded-full editorial-pill text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FiEdit3 className="w-3.5 h-3.5 text-brand" />
            {isAr ? 'تعديل التقييم' : 'Edit Review'}
          </button>
        )}
      </div>

      {/* Existing Published Review View */}
      {existingReview && !isEditing ? (
        <div className="rounded-2xl bg-surface-subtle border border-line p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <FiStar
                  key={star}
                  className={`w-5 h-5 ${
                    star <= existingReview.rating
                      ? 'text-gold fill-current'
                      : 'text-ink-faint'
                  }`}
                />
              ))}
              <span className="text-sm font-bold text-ink ml-1.5">
                {existingReview.rating}.0 / 5.0
              </span>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-secondary-soft text-secondary text-xs font-semibold">
              <FiCheckCircle className="w-3.5 h-3.5" />
              {isAr ? 'تقييم مسافر موثّق' : 'Verified Traveler Review'}
            </span>
          </div>

          <p className="text-sm text-ink leading-relaxed whitespace-pre-line">
            “{existingReview.comment}”
          </p>

          {existingReview.subRatings && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-line">
              {SUB_RATING_FIELDS.map((field) => {
                const val = existingReview.subRatings?.[field.key];
                if (!val) return null;
                return (
                  <div
                    key={field.key}
                    className="rounded-xl bg-surface-card border border-line px-3 py-2 text-xs"
                  >
                    <span className="block text-[10px] text-ink-muted truncate">
                      {isAr ? field.labelAr : field.labelEn}
                    </span>
                    <span className="font-bold text-ink inline-flex items-center gap-1 mt-0.5">
                      <FiStar className="w-3 h-3 text-gold fill-current" />
                      {val} / 5
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : isOwner ? (
        /* Interactive Review Submission Form */
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Overall Star Picker */}
          <div className="rounded-2xl bg-surface-subtle border border-line p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                {isAr ? 'التقييم العام للرحلة' : 'Overall Journey Rating'}
              </p>
              <p className="text-sm font-semibold text-brand mt-0.5">{ratingLabel}</p>
            </div>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  aria-label={`${star} stars`}
                  className="p-1.5 rounded-lg hover:bg-surface-card transition-transform hover:scale-110 cursor-pointer"
                >
                  <FiStar
                    className={`w-6 h-6 transition-colors ${
                      star <= rating ? 'text-gold fill-current' : 'text-ink-faint'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          {/* 4 Structured Sub-Ratings */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {SUB_RATING_FIELDS.map((field) => (
              <div
                key={field.key}
                className="rounded-2xl bg-surface border border-line px-4 py-3 flex items-center justify-between gap-2"
              >
                <span className="text-xs font-semibold text-ink-secondary">
                  {isAr ? field.labelAr : field.labelEn}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => handleSubRatingChange(field.key, star)}
                      aria-label={`${field.labelEn} ${star} stars`}
                      className="p-0.5 cursor-pointer"
                    >
                      <FiStar
                        className={`w-4 h-4 transition-colors ${
                          star <= subRatings[field.key]
                            ? 'text-gold fill-current'
                            : 'text-ink-faint'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Comment Textarea */}
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
              {isAr ? 'اكتب تجربتك وملاحظاتك' : 'Share Your Highlights & Impressions'}
            </label>
            <textarea
              rows={3}
              required
              minLength={3}
              maxLength={1000}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={
                isAr
                  ? 'ما أكثر ما أعجبك في الجولة، المرشد، أو التنظيم؟'
                  : 'What stood out most about the landmarks, your guide, or hospitality?'
              }
              className="editorial-input w-full px-4 py-3 rounded-2xl text-sm resize-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5">
            {isEditing && (
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                disabled={submitting}
                className="px-4 py-2.5 rounded-full editorial-pill text-xs font-semibold cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="btn-premium px-6 py-2.5 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <FiSend className="w-4 h-4" />
              {submitting
                ? isAr
                  ? 'جارٍ النشر...'
                  : 'Publishing...'
                : isEditing
                ? isAr
                  ? 'حفظ التقييم المعدّل'
                  : 'Save Updated Review'
                : isAr
                ? 'نشر التقييم الموثّق'
                : 'Publish Verified Review'}
            </button>
          </div>
        </form>
      ) : (
        <p className="text-xs text-ink-muted rounded-2xl bg-surface-subtle border border-line p-4">
          {isAr
            ? 'لم يقم المسافر بنشر تقييم لهذه الرحلة المكتملة بعد.'
            : 'The traveler has not submitted a review for this completed journey yet.'}
        </p>
      )}

      {/* Post-Journey Quick Actions */}
      <div className="pt-3 border-t border-line flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-ink-muted">
          {isAr
            ? 'هل ترغب بتكرار التجربة أو استكشاف وجهة جديدة؟'
            : 'Ready for your next chapter with Sonny Travel?'}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {booking.tourId && (
            <Link
              to={`/tours/${booking.tourId}`}
              className="px-4 py-2 rounded-full editorial-pill text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <FiRefreshCw className="w-3.5 h-3.5 text-brand" />
              {isAr ? 'احجز هذه الرحلة مجدداً' : 'Book Again'}
            </Link>
          )}
          <Link
            to="/tours"
            className="px-4 py-2 rounded-full border border-line-strong text-ink hover:border-brand hover:text-brand transition-colors text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <FiCompass className="w-3.5 h-3.5 text-secondary" />
            {isAr ? 'استكشاف وجهات جديدة' : 'Explore More Journeys'}
          </Link>
        </div>
      </div>
    </div>
  );
}
