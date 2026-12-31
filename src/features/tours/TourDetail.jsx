import { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  FiMapPin,
  FiStar,
  FiHeart,
  FiClock,
  FiUsers,
  FiCheck,
  FiChevronLeft,
  FiChevronRight,
  FiShield,
  FiAward,
  FiArrowRight,
  FiCalendar,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import AnimatedSection from '@shared/components/AnimatedSection';
import SmartImage from '@shared/components/SmartImage';
import { PageLoader } from '@shared/components/Loading';
import { useAuthStore } from '@core/stores/authStore';
import { useDestinationStore } from '@core/stores/destinationStore';
import { useCurrencyStore } from '@core/stores/currencyStore';
import { useI18nStore } from '@core/i18n/useI18nStore';
import {
  PACKAGE_TIERS,
  getDiscountPercent,
  calculateDetailedBookingPrice,
} from '@core/utils/pricing';
import {
  getTourCancellationPolicy,
  calculateCancellationRefund,
} from '@core/utils/cancellationPolicy';
import { getDepartureAvailableSeats } from '@core/services/departureService';
import { preloadImageUrl } from '@core/utils/imageOptimizer';
import DepartureCalendar from './components/DepartureCalendar';
import DestinationInsights from './components/DestinationInsights';
import TourReviews from './components/TourReviews';

const TIER_LIST = Object.values(PACKAGE_TIERS);

export default function TourDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, toggleWishlist, isInWishlist } = useAuthStore();
  const { tours, toursLoading, getTourById } = useDestinationStore();
  const formatPrice = useCurrencyStore((s) => s.formatPrice);
  const t = useI18nStore((s) => s.t);
  const lang = useI18nStore((s) => s.lang);
  const isAr = lang === 'ar';

  const [fetchedState, setFetchedState] = useState({ id: null, tour: null, notFound: false });
  const [imageState, setImageState] = useState({ id: null, index: 0 });
  const [departureState, setDepartureState] = useState({ id: null, departure: null });
  const [packageTier, setPackageTier] = useState('standard');
  const [guestBreakdown, setGuestBreakdown] = useState({ adults: 1, children: 0, infants: 0 });
  const [activeTab, setActiveTab] = useState('overview');
  const [nowMs] = useState(() => Date.now());

  const selectedImage = imageState.id === id ? imageState.index : 0;
  const setSelectedImage = (index) => setImageState({ id, index });

  const selectedDeparture = departureState.id === id ? departureState.departure : null;
  const handleSelectDeparture = useCallback(
    (dep) => {
      setDepartureState({ id, departure: dep || null });
    },
    [id]
  );

  const liveTour = useMemo(() => {
    const fromStore = tours.find((item) => item.id === id);
    if (fromStore) return fromStore;
    return fetchedState.id === id ? fetchedState.tour : null;
  }, [tours, id, fetchedState]);

  const notFound = fetchedState.id === id && fetchedState.notFound;

  useEffect(() => {
    if (toursLoading || tours.some((item) => item.id === id)) return;
    let active = true;
    getTourById(id).then((docData) => {
      if (!active) return;
      setFetchedState({ id, tour: docData || null, notFound: !docData });
    });
    return () => {
      active = false;
    };
  }, [id, tours, toursLoading, getTourById]);

  const allImages = useMemo(() => {
    if (!liveTour) return [];
    const raw = [
      liveTour.image,
      ...(Array.isArray(liveTour.gallery) ? liveTour.gallery : []),
    ];
    const seen = new Set();
    const unique = [];
    for (const item of raw) {
      if (typeof item !== 'string') continue;
      const trimmed = item.trim();
      if (!trimmed || seen.has(trimmed)) continue;
      seen.add(trimmed);
      unique.push(trimmed);
    }
    return unique;
  }, [liveTour]);

  const safeSelectedImage =
    allImages.length > 0 ? Math.min(selectedImage, allImages.length - 1) : 0;

  const goToPrevImage = useCallback(() => {
    if (allImages.length <= 1) return;
    setImageState((prev) => {
      const current = prev.id === id ? prev.index : 0;
      return { id, index: (current - 1 + allImages.length) % allImages.length };
    });
  }, [allImages.length, id]);

  const goToNextImage = useCallback(() => {
    if (allImages.length <= 1) return;
    setImageState((prev) => {
      const current = prev.id === id ? prev.index : 0;
      return { id, index: (current + 1) % allImages.length };
    });
  }, [allImages.length, id]);

  useEffect(() => {
    if (allImages.length <= 1) return;
    const onKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        e.target?.isContentEditable
      ) {
        return;
      }
      if (e.key === 'ArrowRight') {
        goToNextImage();
      } else if (e.key === 'ArrowLeft') {
        goToPrevImage();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [allImages.length, goToNextImage, goToPrevImage]);

  // Smart next-image preloading: preload ONLY the single upcoming gallery photo
  useEffect(() => {
    if (allImages.length <= 1) return;
    const nextUrl = allImages[(safeSelectedImage + 1) % allImages.length];
    if (nextUrl) {
      preloadImageUrl(nextUrl, 'hero');
    }
  }, [allImages, safeSelectedImage]);

  useEffect(() => {
    if (notFound) {
      navigate('/tours', { replace: true });
    }
  }, [notFound, navigate]);

  if (toursLoading && !liveTour) return <PageLoader />;
  if (!liveTour) return null;

  const tourSeatsLeft = Math.max(0, Math.floor(Number(liveTour.seatsLeft) || 0));
  const availableSeats = selectedDeparture
    ? selectedDeparture.isPersisted
      ? getDepartureAvailableSeats(selectedDeparture)
      : Math.min(getDepartureAvailableSeats(selectedDeparture), tourSeatsLeft)
    : tourSeatsLeft;

  const maxSeatedGuests = Math.min(availableSeats, 50);

  // Normalize breakdown against live available seats without setState inside render
  const effectiveAdults =
    maxSeatedGuests > 0 ? Math.min(Math.max(1, guestBreakdown.adults), maxSeatedGuests) : 1;
  const remainingSeatedForChildren = Math.max(0, maxSeatedGuests - effectiveAdults);
  const effectiveChildren =
    maxSeatedGuests > 0 ? Math.min(Math.max(0, guestBreakdown.children), remainingSeatedForChildren) : 0;
  const seatedCount = effectiveAdults + effectiveChildren;
  const maxInfants = Math.min(10, Math.max(0, 50 - seatedCount));
  const effectiveInfants = Math.min(Math.max(0, guestBreakdown.infants), maxInfants);

  const effectiveBreakdown = {
    adults: effectiveAdults,
    children: effectiveChildren,
    infants: effectiveInfants,
  };

  const activeTierConfig = PACKAGE_TIERS[packageTier] || PACKAGE_TIERS.standard;

  const pricing = calculateDetailedBookingPrice({
    tour: liveTour,
    departure: selectedDeparture,
    packageTier,
    guestBreakdown: effectiveBreakdown,
  });

  const discountPct = getDiscountPercent(liveTour);
  const includesList = Array.isArray(liveTour.includes) ? liveTour.includes : [];
  const itineraryList = Array.isArray(liveTour.itinerary) ? liveTour.itinerary : [];

  const travelDateIso = selectedDeparture?.startDate || null;
  const policy = getTourCancellationPolicy(liveTour);
  const refundPreview = calculateCancellationRefund({
    checkIn: travelDateIso || new Date(nowMs + 14 * 24 * 60 * 60 * 1000).toISOString(),
    totalPaid: pricing.total,
    policyType: policy.id,
    now: new Date(nowMs),
  });

  const freeCancelDeadlineText = refundPreview.freeCancelDeadlineIso
    ? new Date(refundPreview.freeCancelDeadlineIso).toLocaleDateString(
        isAr ? 'ar-EG' : 'en-US',
        { month: 'short', day: 'numeric', year: 'numeric' }
      )
    : null;

  const updateAdults = (delta) => {
    setGuestBreakdown((prev) => {
      const nextAdults = Math.max(1, Math.min(maxSeatedGuests, prev.adults + delta));
      const nextChildren = Math.min(prev.children, Math.max(0, maxSeatedGuests - nextAdults));
      return { ...prev, adults: nextAdults, children: nextChildren };
    });
  };

  const updateChildren = (delta) => {
    setGuestBreakdown((prev) => {
      const cap = Math.max(0, maxSeatedGuests - effectiveAdults);
      const nextChildren = Math.max(0, Math.min(cap, prev.children + delta));
      return { ...prev, adults: effectiveAdults, children: nextChildren };
    });
  };

  const updateInfants = (delta) => {
    setGuestBreakdown((prev) => {
      const nextInfants = Math.max(0, Math.min(maxInfants, prev.infants + delta));
      return { ...prev, infants: nextInfants };
    });
  };

  const handleContinueToCheckout = () => {
    if (!user) {
      toast.error(t('detail.signInToBook'));
      navigate('/login', { state: { from: location } });
      return;
    }
    if (!selectedDeparture || !travelDateIso) {
      toast.error(
        isAr ? 'يرجى اختيار موعد رحلة متاح أولاً.' : t('detail.selectDateFirst')
      );
      return;
    }
    if (availableSeats < seatedCount || availableSeats <= 0) {
      toast.error(t('detail.notEnoughSeats'));
      return;
    }

    navigate(`/checkout/${liveTour.id}`, {
      state: {
        departure: selectedDeparture,
        checkIn: travelDateIso,
        packageTier,
        guestBreakdown: effectiveBreakdown,
      },
    });
  };

  return (
    <div className="min-h-screen pt-20 pb-20">
      <div className="max-w-7xl mx-auto px-4">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 text-ink-muted hover:text-ink mt-6 mb-6 transition-colors text-sm font-medium cursor-pointer"
        >
          <FiChevronLeft /> {t('detail.back')}
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column */}
          <div className="lg:col-span-2 space-y-6">
            <AnimatedSection>
              <div className="rounded-2xl overflow-hidden relative h-[380px] md:h-[500px] bg-surface-subtle border border-line">
                <motion.div
                  key={safeSelectedImage}
                  initial={{ opacity: 0.4 }}
                  animate={{ opacity: 1 }}
                  className="w-full h-full"
                >
                  <SmartImage
                    src={allImages[safeSelectedImage] || ''}
                    alt={liveTour.title}
                    fallbackQuery={liveTour.city || liveTour.country || liveTour.title}
                    size="hero"
                    loading="eager"
                    fetchPriority="high"
                    className="w-full h-full object-cover"
                  />
                </motion.div>
                <div className="absolute inset-0 bg-gradient-to-t from-[#141210]/40 to-transparent pointer-events-none" />
                {allImages.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label={isAr ? 'الصورة السابقة' : 'Previous photo'}
                      onClick={goToPrevImage}
                      className="absolute start-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full photo-glass flex items-center justify-center hover:bg-white/25 transition-colors cursor-pointer"
                    >
                      <FiChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      aria-label={isAr ? 'الصورة التالية' : 'Next photo'}
                      onClick={goToNextImage}
                      className="absolute end-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full photo-glass flex items-center justify-center hover:bg-white/25 transition-colors cursor-pointer"
                    >
                      <FiChevronRight className="w-5 h-5" />
                    </button>
                    <div
                      aria-live="polite"
                      className="absolute bottom-4 end-4 px-3 py-1 rounded-full photo-glass text-xs font-semibold tabular-nums"
                    >
                      {safeSelectedImage + 1} / {allImages.length}
                    </div>
                  </>
                )}
                {user && (
                  <button
                    type="button"
                    aria-label="Toggle wishlist"
                    onClick={() => toggleWishlist(liveTour.id)}
                    className="absolute top-4 end-4 w-12 h-12 rounded-full photo-glass flex items-center justify-center hover:bg-white/25 transition-colors cursor-pointer"
                  >
                    <FiHeart
                      className={`w-5 h-5 ${
                        isInWishlist(liveTour.id) ? 'fill-[#E05D44] text-[#E05D44]' : 'text-[#FBF9F4]'
                      }`}
                    />
                  </button>
                )}
              </div>

              {allImages.length > 1 && (
                <div className="flex gap-3 mt-3 overflow-x-auto scrollbar-hide">
                  {allImages.map((img, i) => (
                    <button
                      key={img}
                      type="button"
                      onClick={() => setSelectedImage(i)}
                      aria-label={`${liveTour.title} ${i + 1}`}
                      aria-current={i === safeSelectedImage ? 'true' : undefined}
                      className={`shrink-0 w-20 h-16 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                        i === safeSelectedImage
                          ? 'border-brand'
                          : 'border-transparent opacity-65 hover:opacity-100'
                      }`}
                    >
                      <SmartImage
                        src={img}
                        alt={`${liveTour.title} ${i + 1}`}
                        fallbackQuery={liveTour.city || liveTour.country}
                        size="thumb"
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </AnimatedSection>

            {/* Header Info */}
            <AnimatedSection delay={0.08}>
              <div className="flex items-center gap-2 text-ink-muted text-xs uppercase tracking-[0.14em] font-semibold mb-2">
                <FiMapPin className="text-brand" />
                {liveTour.location}
              </div>
              <h1 className="text-3xl md:text-4xl font-display font-bold text-ink mb-3">
                {liveTour.title}
              </h1>
              <div className="flex flex-wrap items-center gap-4 mb-6 text-sm">
                <span className="flex items-center gap-1 text-gold">
                  <FiStar className="fill-gold" />
                  <b className="text-ink">{liveTour.rating || '5.0'}</b>
                  <span className="text-ink-muted">({liveTour.reviews || 0})</span>
                </span>
                {liveTour.duration && (
                  <span className="flex items-center gap-1 text-ink-secondary">
                    <FiClock className="text-brand" />
                    {liveTour.duration}
                  </span>
                )}
                <span className="flex items-center gap-1 text-ink-secondary">
                  <FiUsers className="text-brand" />
                  {availableSeats}/{selectedDeparture?.totalCapacity || liveTour.totalSeats || availableSeats}{' '}
                  {t('detail.seats')}
                </span>
                {liveTour.category && (
                  <span className="px-3 py-1 rounded-full bg-brand-soft text-xs text-brand font-semibold">
                    {t(`tours.categories.${liveTour.category}`) || liveTour.category}
                  </span>
                )}
                <span className="px-3 py-1 rounded-full bg-secondary-soft text-xs text-secondary font-semibold inline-flex items-center gap-1">
                  <FiShield className="w-3.5 h-3.5" />
                  {policy.label}
                </span>
              </div>
            </AnimatedSection>

            {/* Tabs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1.5 bg-surface-subtle border border-line rounded-2xl mb-6">
              {['overview', 'itinerary', 'insights', 'reviews'].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                    activeTab === tab
                      ? 'bg-brand text-brand-fg shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {t(`detail.tabs.${tab}`)}
                </button>
              ))}
            </div>

            {activeTab === 'overview' && (
              <AnimatedSection>
                <div className="editorial-card rounded-2xl p-6 md:p-8">
                  <p className="text-ink-secondary leading-relaxed mb-8">{liveTour.description}</p>
                  <h3 className="text-lg font-display font-bold text-ink mb-4">
                    {t('detail.whatsIncluded')}
                  </h3>
                  {includesList.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {includesList.map((item, i) => (
                        <div key={i} className="flex items-center gap-3 text-ink-secondary text-sm">
                          <span className="w-5 h-5 rounded-full bg-secondary-soft text-secondary flex items-center justify-center shrink-0">
                            <FiCheck className="w-3.5 h-3.5" />
                          </span>
                          {item}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-ink-muted text-sm">{t('detail.noIncludes')}</p>
                  )}
                </div>
              </AnimatedSection>
            )}

            {activeTab === 'itinerary' && (
              <AnimatedSection>
                {itineraryList.length > 0 ? (
                  <div className="space-y-3">
                    {itineraryList.map((day, i) => (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, x: -12 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: i * 0.05 }}
                        className="flex gap-4 editorial-card rounded-xl p-4 items-start"
                      >
                        <div className="w-9 h-9 rounded-full bg-brand-soft flex items-center justify-center text-brand font-bold text-sm shrink-0">
                          {i + 1}
                        </div>
                        <p className="text-ink-secondary pt-1.5 text-sm leading-relaxed">{day}</p>
                      </motion.div>
                    ))}
                  </div>
                ) : (
                  <p className="text-ink-muted text-sm editorial-card rounded-2xl p-6">
                    {t('detail.noItinerary')}
                  </p>
                )}
              </AnimatedSection>
            )}

            {activeTab === 'insights' && (
              <DestinationInsights city={liveTour.city} country={liveTour.country} />
            )}

            {activeTab === 'reviews' && <TourReviews tour={liveTour} />}
          </div>

          {/* Right Column - CRS Booking Sidebar */}
          <div className="lg:col-span-1">
            <AnimatedSection delay={0.12}>
              <div className="editorial-card rounded-3xl p-6 sticky top-24 space-y-5">
                {/* Dynamic Price Header */}
                <div className="flex items-start justify-between gap-2 pb-4 border-b border-line">
                  <div>
                    {discountPct > 0 && (
                      <span className="text-xs text-ink-faint line-through block">
                        {formatPrice(liveTour.price)}
                      </span>
                    )}
                    <div className="text-3xl font-display font-bold text-brand">
                      {formatPrice(pricing.basePrice)}
                      <span className="text-xs font-sans text-ink-muted font-normal">
                        {' '}
                        {isAr ? '/ للبالغ' : t('detail.perPerson')}
                      </span>
                    </div>
                    <p className="text-[11px] text-ink-muted mt-0.5">
                      {activeTierConfig.label}
                      {pricing.departureMultiplier !== 1
                        ? ` • ${
                            pricing.departureMultiplier > 1
                              ? `+${Math.round((pricing.departureMultiplier - 1) * 100)}%`
                              : `${Math.round((pricing.departureMultiplier - 1) * 100)}%`
                          }`
                        : ''}
                    </p>
                  </div>
                  {pricing.savings > 0 && (
                    <span className="px-3 py-1 rounded-full bg-brand-soft text-brand text-xs font-bold shrink-0">
                      {t('detail.save')} {formatPrice(pricing.savings)}
                    </span>
                  )}
                </div>

                {/* 1. Scheduled Departures Picker */}
                <DepartureCalendar
                  tour={liveTour}
                  selectedDeparture={selectedDeparture}
                  onSelectDeparture={handleSelectDeparture}
                  packageMultiplier={activeTierConfig.multiplier}
                  minSeatsRequired={seatedCount}
                />

                {/* 2. Package Tier Selector */}
                <div className="space-y-2.5 pt-3 border-t border-line">
                  <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-[0.14em] flex items-center gap-1.5">
                    <FiAward className="text-brand" />
                    {isAr ? 'فئة الباقة' : 'Package Tier'}
                  </label>

                  <div className="grid grid-cols-3 gap-2">
                    {TIER_LIST.map((tier) => {
                      const active = packageTier === tier.id;
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          onClick={() => setPackageTier(tier.id)}
                          aria-pressed={active}
                          className={`rounded-xl p-2.5 border text-start transition-all cursor-pointer ${
                            active
                              ? 'bg-brand-soft/55 border-brand text-ink ring-1 ring-brand/30'
                              : 'bg-surface border-line text-ink-secondary hover:border-line-strong'
                          }`}
                        >
                          <div className="text-xs font-bold text-ink truncate">
                            {tier.shortLabel}
                          </div>
                          <div
                            className={`text-[10px] font-semibold mt-0.5 ${
                              active ? 'text-brand' : 'text-ink-muted'
                            }`}
                          >
                            {tier.badge}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Selected tier perks */}
                  <div className="rounded-xl bg-surface-subtle/60 border border-line p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-ink">{activeTierConfig.label}</span>
                      <span className="text-[10px] font-mono font-semibold text-brand">
                        {activeTierConfig.multiplier.toFixed(2)}×
                      </span>
                    </div>
                    <p className="text-[11px] text-ink-muted leading-relaxed">
                      {activeTierConfig.description}
                    </p>
                    <ul className="space-y-1 pt-1">
                      {activeTierConfig.perks.map((perk, idx) => (
                        <li
                          key={idx}
                          className="text-[11px] text-ink-secondary flex items-start gap-1.5"
                        >
                          <FiCheck className="w-3.5 h-3.5 text-secondary shrink-0 mt-0.5" />
                          <span>{perk}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* 3. Traveler Breakdown Stepper */}
                <div className="space-y-2.5 pt-3 border-t border-line">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-[0.14em] flex items-center gap-1.5">
                      <FiUsers className="text-brand" />
                      {isAr ? 'تفاصيل المسافرين' : 'Travelers'}
                    </label>
                    <span className="text-[11px] text-ink-muted">
                      {isAr
                        ? `${seatedCount} من ${availableSeats} مقاعد`
                        : `${seatedCount} / ${availableSeats} seats`}
                    </span>
                  </div>

                  <div className="rounded-2xl border border-line bg-surface divide-y divide-line">
                    {/* Adults */}
                    <div className="flex items-center justify-between px-3.5 py-2.5">
                      <div>
                        <p className="text-xs font-bold text-ink">
                          {isAr ? 'بالغون (12+)' : 'Adults (12+)'}
                        </p>
                        <p className="text-[11px] text-ink-muted">
                          {formatPrice(pricing.basePrice)} {isAr ? 'للفرد' : 'each'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          aria-label="Decrease adults"
                          disabled={availableSeats === 0 || effectiveAdults <= 1}
                          onClick={() => updateAdults(-1)}
                          className="w-8 h-8 rounded-full editorial-pill flex items-center justify-center text-sm font-bold disabled:opacity-40 cursor-pointer"
                        >
                          -
                        </button>
                        <span className="w-6 text-center text-sm font-bold text-ink">
                          {effectiveAdults}
                        </span>
                        <button
                          type="button"
                          aria-label="Increase adults"
                          disabled={maxSeatedGuests === 0 || seatedCount >= maxSeatedGuests}
                          onClick={() => updateAdults(1)}
                          className="w-8 h-8 rounded-full editorial-pill flex items-center justify-center text-sm font-bold disabled:opacity-40 cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    {/* Children */}
                    <div className="flex items-center justify-between px-3.5 py-2.5">
                      <div>
                        <p className="text-xs font-bold text-ink">
                          {isAr ? 'أطفال (2–11)' : 'Children (2–11)'}
                        </p>
                        <p className="text-[11px] text-ink-muted">
                          {formatPrice(pricing.childUnitPrice)}{' '}
                          <span className="text-secondary font-semibold">
                            {isAr ? '(70% من السعر)' : '(70% rate)'}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          aria-label="Decrease children"
                          disabled={effectiveChildren <= 0}
                          onClick={() => updateChildren(-1)}
                          className="w-8 h-8 rounded-full editorial-pill flex items-center justify-center text-sm font-bold disabled:opacity-40 cursor-pointer"
                        >
                          -
                        </button>
                        <span className="w-6 text-center text-sm font-bold text-ink">
                          {effectiveChildren}
                        </span>
                        <button
                          type="button"
                          aria-label="Increase children"
                          disabled={maxSeatedGuests === 0 || seatedCount >= maxSeatedGuests}
                          onClick={() => updateChildren(1)}
                          className="w-8 h-8 rounded-full editorial-pill flex items-center justify-center text-sm font-bold disabled:opacity-40 cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    {/* Infants */}
                    <div className="flex items-center justify-between px-3.5 py-2.5">
                      <div>
                        <p className="text-xs font-bold text-ink">
                          {isAr ? 'رضّع (أقل من سنتين)' : 'Infants (Under 2)'}
                        </p>
                        <p className="text-[11px] text-secondary font-semibold">
                          {isAr ? 'مجاناً (على المقعد)' : 'Free (lap traveler)'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          aria-label="Decrease infants"
                          disabled={effectiveInfants <= 0}
                          onClick={() => updateInfants(-1)}
                          className="w-8 h-8 rounded-full editorial-pill flex items-center justify-center text-sm font-bold disabled:opacity-40 cursor-pointer"
                        >
                          -
                        </button>
                        <span className="w-6 text-center text-sm font-bold text-ink">
                          {effectiveInfants}
                        </span>
                        <button
                          type="button"
                          aria-label="Increase infants"
                          disabled={effectiveInfants >= maxInfants}
                          onClick={() => updateInfants(1)}
                          className="w-8 h-8 rounded-full editorial-pill flex items-center justify-center text-sm font-bold disabled:opacity-40 cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 4. Live Itemized Price Summary */}
                <div className="space-y-2.5 pt-3 border-t border-line text-xs">
                  <div className="flex justify-between text-ink-secondary">
                    <span>
                      {isAr
                        ? `${effectiveAdults} بالغ × ${formatPrice(pricing.basePrice)}`
                        : `${effectiveAdults} ${effectiveAdults === 1 ? 'Adult' : 'Adults'} × ${formatPrice(pricing.basePrice)}`}
                    </span>
                    <span className="text-ink font-semibold">
                      {formatPrice(pricing.adultsSubtotal, { decimals: 2 })}
                    </span>
                  </div>

                  {effectiveChildren > 0 && (
                    <div className="flex justify-between text-ink-secondary">
                      <span>
                        {isAr
                          ? `${effectiveChildren} طفل × ${formatPrice(pricing.childUnitPrice)}`
                          : `${effectiveChildren} ${effectiveChildren === 1 ? 'Child' : 'Children'} × ${formatPrice(pricing.childUnitPrice)}`}
                      </span>
                      <span className="text-ink font-semibold">
                        {formatPrice(pricing.childrenSubtotal, { decimals: 2 })}
                      </span>
                    </div>
                  )}

                  {effectiveInfants > 0 && (
                    <div className="flex justify-between text-ink-secondary">
                      <span>
                        {isAr
                          ? `${effectiveInfants} رضيع`
                          : `${effectiveInfants} ${effectiveInfants === 1 ? 'Infant' : 'Infants'}`}
                      </span>
                      <span className="text-secondary font-semibold">
                        {isAr ? 'مجاناً' : 'Free'}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between text-ink-muted">
                    <span>{t('detail.tax')} (12%)</span>
                    <span className="text-ink font-medium">
                      {formatPrice(pricing.tax, { decimals: 2 })}
                    </span>
                  </div>

                  <div className="flex justify-between text-ink-muted">
                    <span>{t('detail.serviceFee')}</span>
                    <span className="text-ink font-medium">
                      {formatPrice(pricing.serviceFee, { decimals: 2 })}
                    </span>
                  </div>

                  <div className="flex justify-between items-baseline font-bold text-base pt-2.5 border-t border-line">
                    <span className="text-ink">{t('detail.total')}</span>
                    <span className="text-brand font-display text-xl">
                      {formatPrice(pricing.total, { decimals: 2 })}
                    </span>
                  </div>
                </div>

                {/* 5. Continue to Checkout CTA */}
                <button
                  type="button"
                  onClick={handleContinueToCheckout}
                  disabled={availableSeats === 0 || !selectedDeparture}
                  className="w-full btn-premium py-4 px-5 rounded-full font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {availableSeats === 0 ? (
                    t('detail.soldOut')
                  ) : (
                    <>
                      <span>{isAr ? 'المتابعة إلى إتمام الحجز' : 'Continue to Checkout'}</span>
                      <FiArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                {availableSeats <= 5 && availableSeats > 0 && (
                  <p className="text-center text-brand text-xs font-semibold">
                    ⚡ {t('detail.remaining', { n: availableSeats })}
                  </p>
                )}

                {/* 6. Transparent Cancellation Policy Card */}
                <div className="rounded-2xl border border-secondary/25 bg-secondary-soft/70 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-secondary flex items-center gap-1.5">
                      <FiShield className="w-3.5 h-3.5 shrink-0" />
                      {policy.label}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-secondary">
                      {refundPreview.refundPercent === 100
                        ? isAr
                          ? 'إلغاء مجاني'
                          : 'Free Cancel'
                        : `${refundPreview.refundPercent}%`}
                    </span>
                  </div>
                  <p className="text-[11px] text-ink-secondary leading-relaxed">
                    {policy.shortDescription}
                  </p>
                  {freeCancelDeadlineText && (
                    <p className="text-[11px] text-secondary font-semibold flex items-center gap-1 pt-0.5">
                      <FiCalendar className="w-3 h-3 shrink-0" />
                      {isAr
                        ? `إلغاء مجاني حتى ${freeCancelDeadlineText}`
                        : `Free cancellation until ${freeCancelDeadlineText}`}
                    </p>
                  )}
                </div>
              </div>
            </AnimatedSection>
          </div>
        </div>
      </div>
    </div>
  );
}
