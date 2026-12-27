import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useLocation, useNavigate, Link } from 'react-router-dom';
import {
  FiCheck,
  FiClock,
  FiRefreshCw,
  FiChevronLeft,
  FiCalendar,
  FiMapPin,
  FiShield,
  FiUser,
  FiAlertTriangle,
  FiTag,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import SmartImage from '@shared/components/SmartImage';
import { PageLoader } from '@shared/components/Loading';
import { useAuthStore } from '@core/stores/authStore';
import { useDestinationStore } from '@core/stores/destinationStore';
import { useBookingStore } from '@core/stores/bookingStore';
import { useCurrencyStore } from '@core/stores/currencyStore';
import { useI18nStore } from '@core/i18n/useI18nStore';
import {
  PACKAGE_TIERS,
  normalizeGuestBreakdown,
  calculateDetailedBookingPrice,
} from '@core/utils/pricing';
import {
  getTourCancellationPolicy,
  calculateCancellationRefund,
} from '@core/utils/cancellationPolicy';
import {
  departureService,
  buildDefaultDeparturesForTour,
  getDepartureAvailableSeats,
} from '@core/services/departureService';
import { getRemainingHoldSeconds } from '@core/services/holdService';
import PassengerManifestStep from './components/PassengerManifestStep';
import AddOnsStep from './components/AddOnsStep';
import PaymentStep from './components/PaymentStep';
import ConfirmationStep from './components/ConfirmationStep';

function buildInitialPassengers(breakdown, defaultLeadName = '') {
  const list = [];
  for (let i = 0; i < breakdown.adults; i += 1) {
    list.push({
      fullName: i === 0 ? defaultLeadName : '',
      type: 'adult',
      passportOrId: '',
      dietary: 'Standard',
    });
  }
  for (let i = 0; i < breakdown.children; i += 1) {
    list.push({
      fullName: '',
      type: 'child',
      passportOrId: '',
      dietary: 'Standard',
    });
  }
  for (let i = 0; i < breakdown.infants; i += 1) {
    list.push({
      fullName: '',
      type: 'infant',
      passportOrId: '',
      dietary: 'Standard',
    });
  }
  return list;
}

function formatCountdown(totalSeconds) {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatDateShort(iso, lang) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

const STEPS = [
  { id: 1, labelEn: 'Travelers (Manifest)', labelAr: 'المسافرون (الكشف)' },
  { id: 2, labelEn: 'Extras & Promo', labelAr: 'الإضافات والخصم' },
  { id: 3, labelEn: 'Secure Payment', labelAr: 'الدفع الآمن' },
  { id: 4, labelEn: 'Confirmed', labelAr: 'تم التأكيد' },
];

export default function CheckoutPage() {
  const { tourId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const { user, userProfile } = useAuthStore();
  const { tours, toursLoading, getTourById } = useDestinationStore();
  const formatPrice = useCurrencyStore((s) => s.formatPrice);
  const currency = useCurrencyStore((s) => s.currency);
  const lang = useI18nStore((s) => s.lang);
  const isAr = lang === 'ar';

  const navState = location.state || {};
  const initialBreakdown = useMemo(
    () => normalizeGuestBreakdown(navState.guestBreakdown, navState.guests || 1),
    [navState.guestBreakdown, navState.guests]
  );

  const [fetchedTourState, setFetchedTourState] = useState({
    id: null,
    tour: null,
    notFound: false,
  });
  const [fallbackDepartureState, setFallbackDepartureState] = useState({
    tourId: null,
    departure: null,
  });

  const [step, setStep] = useState(1);
  const [packageTier] = useState(
    navState.packageTier && PACKAGE_TIERS[navState.packageTier]
      ? navState.packageTier
      : 'standard'
  );
  const [guestBreakdown] = useState({
    adults: initialBreakdown.adults,
    children: initialBreakdown.children,
    infants: initialBreakdown.infants,
  });

  const [passengers, setPassengers] = useState(() =>
    buildInitialPassengers(
      initialBreakdown,
      userProfile?.name || user?.displayName || ''
    )
  );
  const [pickupLocation, setPickupLocation] = useState(
    navState.departure?.meetingPoint || ''
  );
  const [specialRequests, setSpecialRequests] = useState('');
  const [selectedAddOnIds, setSelectedAddOnIds] = useState([]);
  const [appliedPromo, setAppliedPromo] = useState(null);
  const [confirmedBooking, setConfirmedBooking] = useState(null);

  // Live Seat Hold State
  const [holdState, setHoldState] = useState({
    status: 'idle', // 'idle' | 'acquiring' | 'active' | 'error'
    hold: null,
    error: null,
    errorCode: null,
  });
  const [reholding, setReholding] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const activeHoldRef = useRef(null);
  const convertedRef = useRef(false);
  const acquiredKeyRef = useRef(null);

  const liveTour = useMemo(() => {
    const fromStore = tours.find((item) => item.id === tourId);
    if (fromStore) return fromStore;
    return fetchedTourState.id === tourId ? fetchedTourState.tour : null;
  }, [tours, tourId, fetchedTourState]);

  const notFound = fetchedTourState.id === tourId && fetchedTourState.notFound;

  // Redirect unauthenticated users cleanly
  useEffect(() => {
    if (!user) {
      navigate('/login', { state: { from: location }, replace: true });
    }
  }, [user, navigate, location]);

  // Fetch tour if not yet in store
  useEffect(() => {
    if (toursLoading || !tourId || tours.some((item) => item.id === tourId)) return;
    let active = true;
    getTourById(tourId).then((docData) => {
      if (!active) return;
      setFetchedTourState({ id: tourId, tour: docData || null, notFound: !docData });
    });
    return () => {
      active = false;
    };
  }, [tourId, tours, toursLoading, getTourById]);

  useEffect(() => {
    if (notFound) {
      navigate('/tours', { replace: true });
    }
  }, [notFound, navigate]);

  const selectedDeparture = useMemo(() => {
    if (navState.departure) return navState.departure;
    if (fallbackDepartureState.tourId === tourId) return fallbackDepartureState.departure;
    return null;
  }, [navState.departure, fallbackDepartureState, tourId]);

  // If user landed directly on /checkout/:tourId without navState.departure, resolve a departure
  useEffect(() => {
    if (navState.departure || !liveTour?.id) return undefined;
    let active = true;

    const resolveDefaultDeparture = async () => {
      try {
        const list = await departureService.getDeparturesForTour(liveTour.id);
        if (!active) return;
        const bookable = Array.isArray(list)
          ? list
              .filter((d) => d.status !== 'cancelled')
              .map((d) => ({ ...d, departureId: d.id, isPersisted: true }))
          : [];
        if (bookable.length > 0) {
          const picked =
            bookable.find((d) => getDepartureAvailableSeats(d) >= initialBreakdown.seatedGuests) ||
            bookable[0];
          setFallbackDepartureState({ tourId: liveTour.id, departure: picked });
          setPickupLocation((prev) => prev || picked.meetingPoint || '');
          return;
        }
      } catch {
        // Fallback below
      }
      if (!active) return;
      const generated = buildDefaultDeparturesForTour(liveTour, { count: 4 }).map((d) => ({
        ...d,
        departureId: null,
        isPersisted: false,
        priceMultiplier: 1.0,
      }));
      const picked = generated[0] || null;
      setFallbackDepartureState({ tourId: liveTour.id, departure: picked });
      if (picked?.meetingPoint) {
        setPickupLocation((prev) => prev || picked.meetingPoint);
      }
    };

    resolveDefaultDeparture();
    return () => {
      active = false;
    };
  }, [navState.departure, liveTour, initialBreakdown.seatedGuests]);

  const effectiveCheckIn =
    navState.checkIn || selectedDeparture?.startDate || new Date(nowMs + 7 * 86400000).toISOString();

  const resolvedDepartureId =
    selectedDeparture?.isPersisted === false
      ? null
      : selectedDeparture?.departureId ?? selectedDeparture?.id ?? null;

  const seatedSeats = Math.max(1, guestBreakdown.adults + guestBreakdown.children);

  // Acquire live 10-minute seat hold on mount once tour, user & departure are ready
  useEffect(() => {
    if (!user?.uid || !liveTour?.id || !selectedDeparture || confirmedBooking) return undefined;

    const key = `${user.uid}:${liveTour.id}:${resolvedDepartureId || 'tour-only'}:${seatedSeats}`;
    if (acquiredKeyRef.current === key) return undefined;
    acquiredKeyRef.current = key;

    let active = true;

    const runAcquire = async () => {
      try {
        const hold = await useBookingStore.getState().acquireHold({
          tourId: liveTour.id,
          departureId: resolvedDepartureId,
          userId: user.uid,
          seats: seatedSeats,
        });
        if (!active) {
          // Component unmounted mid-acquire: release immediately
          useBookingStore.getState().releaseHold(hold.id, user.uid).catch(() => {});
          return;
        }
        activeHoldRef.current = hold;
        setNowMs(Date.now());
        setHoldState({ status: 'active', hold, error: null, errorCode: null });
      } catch (err) {
        if (!active) return;
        activeHoldRef.current = null;
        setHoldState({
          status: 'error',
          hold: null,
          error: err?.message || 'Unable to place a temporary seat hold.',
          errorCode: err?.code || 'hold_error',
        });
      }
    };

    runAcquire();

    return () => {
      active = false;
    };
  }, [user?.uid, liveTour?.id, selectedDeparture, resolvedDepartureId, seatedSeats, confirmedBooking]);

  // Automatic releaseHold cleanup on unmount if not converted to a confirmed booking
  useEffect(() => {
    const uid = user?.uid || null;
    return () => {
      if (!convertedRef.current && activeHoldRef.current?.id) {
        const holdIdToRelease = activeHoldRef.current.id;
        activeHoldRef.current = null;
        useBookingStore
          .getState()
          .releaseHold(holdIdToRelease, uid)
          .catch(() => {});
      }
    };
  }, [user?.uid]);

  // 1-second countdown tick while hold is active & checkout not yet confirmed
  useEffect(() => {
    if (!holdState.hold || confirmedBooking) return undefined;
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [holdState.hold, confirmedBooking]);

  const handleRehold = async () => {
    if (!user?.uid || !liveTour?.id || reholding) return;
    setReholding(true);
    try {
      const hold = await useBookingStore.getState().acquireHold({
        tourId: liveTour.id,
        departureId: resolvedDepartureId,
        userId: user.uid,
        seats: seatedSeats,
      });
      activeHoldRef.current = hold;
      setNowMs(Date.now());
      setHoldState({ status: 'active', hold, error: null, errorCode: null });
      toast.success(
        isAr ? 'تم تجديد حجز المقاعد لمدة 10 دقائق!' : 'Seats re-held for another 10 minutes!'
      );
    } catch (err) {
      setHoldState({
        status: 'error',
        hold: null,
        error: err?.message || 'Unable to re-hold seats.',
        errorCode: err?.code || 'hold_error',
      });
      toast.error(err?.message || (isAr ? 'تعذر إعادة حجز المقاعد' : 'Could not re-hold seats'));
    } finally {
      setReholding(false);
    }
  };

  const handleToggleAddOn = (addonId) => {
    setSelectedAddOnIds((prev) =>
      prev.includes(addonId) ? prev.filter((id) => id !== addonId) : [...prev, addonId]
    );
  };

  const handleConfirmed = (booking) => {
    convertedRef.current = true;
    activeHoldRef.current = null;
    setConfirmedBooking(booking);
    setStep(4);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!user) return null;
  if ((toursLoading && !liveTour) || (!liveTour && !notFound)) return <PageLoader />;
  if (!liveTour) return null;

  const remainingHoldSeconds = holdState.hold
    ? getRemainingHoldSeconds(holdState.hold, nowMs)
    : 0;
  const holdExpired =
    !confirmedBooking && Boolean(holdState.hold) && remainingHoldSeconds <= 0;

  const pricingDeparture = resolvedDepartureId ? selectedDeparture : null;

  const prePromoPricing = calculateDetailedBookingPrice({
    tour: liveTour,
    departure: pricingDeparture,
    packageTier,
    guestBreakdown,
    selectedAddOnIds,
    promo: null,
  });

  const pricing = calculateDetailedBookingPrice({
    tour: liveTour,
    departure: pricingDeparture,
    packageTier,
    guestBreakdown,
    selectedAddOnIds,
    promo: appliedPromo,
  });

  const tierConfig = PACKAGE_TIERS[packageTier] || PACKAGE_TIERS.standard;
  const policy = getTourCancellationPolicy(liveTour);
  const refundPreview = calculateCancellationRefund({
    checkIn: effectiveCheckIn,
    totalPaid: pricing.total,
    policyType: policy.id,
    now: new Date(nowMs),
  });

  const policySnapshot = {
    policyType: policy.id,
    policyLabel: policy.label,
    shortDescription: policy.shortDescription,
    freeCancelDeadlineIso: refundPreview.freeCancelDeadlineIso,
  };

  const freeCancelDateText = refundPreview.freeCancelDeadlineIso
    ? formatDateShort(refundPreview.freeCancelDeadlineIso, lang)
    : null;

  return (
    <div className="min-h-screen pt-24 pb-20 px-4">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Top Back Link */}
        {step < 4 && (
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <Link
              to={`/tours/${liveTour.id}`}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink transition-colors"
            >
              <FiChevronLeft className="w-4 h-4" />
              <span>{isAr ? 'العودة لتفاصيل الرحلة' : 'Back to Tour Details'}</span>
            </Link>

            <span className="text-xs text-ink-muted">
              {isAr ? 'حجز آمن • نظام الحجز المركزي Sonny CRS' : 'Protected Checkout • Sonny Enterprise CRS'}
            </span>
          </div>
        )}

        {/* 4-Step Progress Header */}
        <div className="editorial-card rounded-3xl p-4 sm:p-5">
          <ol className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {STEPS.map((item) => {
              const isCompleted = step > item.id || (step === 4 && item.id === 4);
              const isActive = step === item.id;
              const canJump = step < 4 && item.id < step;

              return (
                <li key={item.id}>
                  <button
                    type="button"
                    disabled={!canJump}
                    onClick={() => {
                      if (canJump) setStep(item.id);
                    }}
                    className={`w-full flex items-center gap-3 p-2.5 rounded-2xl border text-start transition-all ${
                      isActive
                        ? 'bg-brand-soft/50 border-brand text-ink'
                        : isCompleted
                        ? 'bg-secondary-soft/60 border-secondary/25 text-ink cursor-pointer hover:border-secondary'
                        : 'bg-surface-subtle/40 border-line text-ink-muted'
                    } ${!canJump && !isActive ? 'cursor-default' : ''}`}
                  >
                    <span
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                        isActive
                          ? 'bg-brand text-brand-fg'
                          : isCompleted
                          ? 'bg-secondary text-brand-fg'
                          : 'bg-surface border border-line text-ink-muted'
                      }`}
                    >
                      {isCompleted && item.id < 4 ? <FiCheck className="w-4 h-4" /> : item.id}
                    </span>
                    <div className="min-w-0">
                      <span className="block text-[10px] uppercase tracking-[0.12em] font-semibold opacity-75">
                        {isAr ? `خطوة ${item.id}` : `Step ${item.id}`}
                      </span>
                      <span className="block text-xs sm:text-sm font-bold truncate">
                        {isAr ? item.labelAr : item.labelEn}
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>

        {/* Live 10-Minute Seat Hold Banner (Steps 1–3) */}
        {step < 4 && (
          <div>
            {holdState.hold && !holdExpired ? (
              <div className="rounded-2xl border border-secondary/30 bg-secondary-soft/75 px-5 py-3.5 flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-full bg-secondary text-brand-fg flex items-center justify-center shrink-0">
                    <FiClock className="w-4.5 h-4.5" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-ink">
                      {isAr
                        ? `تم حجز ${seatedSeats} مقاعد مؤقتاً لمدة ${formatCountdown(remainingHoldSeconds)}`
                        : `Seats reserved for ${formatCountdown(remainingHoldSeconds)}`}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      {isAr
                        ? 'مقاعدك محمية حصرياً لك حتى إتمام عملية الدفع.'
                        : `${seatedSeats} ${seatedSeats === 1 ? 'seat is' : 'seats are'} temporarily held exclusively for you while you complete checkout.`}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-lg font-bold px-3.5 py-1 rounded-full bg-surface border border-secondary/30 text-secondary">
                  {formatCountdown(remainingHoldSeconds)}
                </span>
              </div>
            ) : holdExpired ? (
              <div
                role="alert"
                className="rounded-2xl border border-brand/40 bg-brand-soft/45 px-5 py-3.5 flex items-center justify-between gap-3 flex-wrap"
              >
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-full bg-brand text-brand-fg flex items-center justify-center shrink-0">
                    <FiAlertTriangle className="w-4.5 h-4.5" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-ink">
                      {isAr ? 'انتهت مهلة حجز المقاعد المؤقت (00:00)' : 'Seat hold expired (00:00)'}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      {isAr
                        ? 'اضغط إعادة حجز المقاعد للتحقق من التوفر وحجز المقاعد مجدداً لمدة 10 دقائق.'
                        : 'Click Re-hold Seats to verify live availability and lock your seats for 10 more minutes.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={reholding}
                  onClick={handleRehold}
                  className="btn-premium px-5 py-2.5 rounded-full text-xs font-bold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  <FiRefreshCw className={`w-3.5 h-3.5 ${reholding ? 'animate-spin' : ''}`} />
                  <span>
                    {reholding
                      ? isAr
                        ? 'جاري التجديد...'
                        : 'Re-holding...'
                      : isAr
                      ? 'إعادة حجز المقاعد'
                      : 'Re-hold seats'}
                  </span>
                </button>
              </div>
            ) : holdState.status === 'error' ? (
              <div
                role="alert"
                className="rounded-2xl border border-brand/35 bg-brand-soft/35 px-5 py-3.5 flex items-center justify-between gap-3 flex-wrap"
              >
                <div className="flex items-center gap-3">
                  <FiAlertTriangle className="w-5 h-5 text-brand shrink-0" />
                  <div className="text-xs">
                    <p className="font-bold text-ink">
                      {holdState.errorCode === 'insufficient_seats'
                        ? isAr
                          ? 'المقاعد غير كافية لهذا الموعد'
                          : 'Insufficient seats for this departure'
                        : isAr
                        ? 'تنبيه الحجز المؤقت'
                        : 'Live Hold Notice'}
                    </p>
                    <p className="text-ink-secondary">{holdState.error}</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={reholding}
                  onClick={handleRehold}
                  className="px-4 py-2 rounded-full editorial-pill text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FiRefreshCw className={`w-3.5 h-3.5 ${reholding ? 'animate-spin' : ''}`} />
                  {isAr ? 'إعادة المحاولة' : 'Retry Hold'}
                </button>
              </div>
            ) : null}
          </div>
        )}

        {/* Main Content Area */}
        {step === 4 && confirmedBooking ? (
          <ConfirmationStep
            booking={confirmedBooking}
            tour={liveTour}
            departure={selectedDeparture}
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
            {/* Left 2 Columns: Active Step Form */}
            <div className="lg:col-span-2">
              {step === 1 && (
                <PassengerManifestStep
                  passengers={passengers}
                  onChangePassengers={setPassengers}
                  pickupLocation={pickupLocation}
                  onChangePickupLocation={setPickupLocation}
                  specialRequests={specialRequests}
                  onChangeSpecialRequests={setSpecialRequests}
                  user={user}
                  defaultMeetingPoint={selectedDeparture?.meetingPoint}
                  onNext={() => {
                    setStep(2);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />
              )}

              {step === 2 && (
                <AddOnsStep
                  selectedAddOnIds={selectedAddOnIds}
                  onToggleAddOn={handleToggleAddOn}
                  seatedGuests={seatedSeats}
                  appliedPromo={appliedPromo}
                  onApplyPromo={setAppliedPromo}
                  onRemovePromo={() => setAppliedPromo(null)}
                  subtotalBeforePromo={prePromoPricing.subtotal}
                  onBack={() => setStep(1)}
                  onNext={() => {
                    setStep(3);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />
              )}

              {step === 3 && (
                <PaymentStep
                  tour={liveTour}
                  departure={selectedDeparture}
                  checkIn={effectiveCheckIn}
                  packageTier={packageTier}
                  guestBreakdown={guestBreakdown}
                  passengers={passengers}
                  selectedAddOnIds={selectedAddOnIds}
                  appliedPromo={appliedPromo}
                  pickupLocation={pickupLocation}
                  specialRequests={specialRequests}
                  pricing={pricing}
                  policySnapshot={policySnapshot}
                  refundPreview={refundPreview}
                  activeHold={holdState.hold}
                  holdExpired={holdExpired}
                  reholding={reholding}
                  onRehold={handleRehold}
                  user={user}
                  onBack={() => setStep(2)}
                  onConfirmed={handleConfirmed}
                />
              )}
            </div>

            {/* Right Column: Sticky Itemized Ledger */}
            <aside className="lg:col-span-1">
              <div className="editorial-card rounded-3xl p-6 sticky top-24 space-y-5">
                {/* Tour Preview */}
                <div className="flex items-start gap-3.5 pb-4 border-b border-line">
                  <SmartImage
                    src={liveTour.image}
                    alt={liveTour.title}
                    fallbackQuery={liveTour.city || liveTour.country || liveTour.title}
                    className="w-20 h-20 rounded-2xl object-cover border border-line shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-brand flex items-center gap-1 truncate">
                      <FiMapPin className="w-3 h-3 shrink-0" />
                      {liveTour.location}
                    </p>
                    <h3 className="text-base font-display font-bold text-ink leading-snug line-clamp-2 mt-0.5">
                      {liveTour.title}
                    </h3>
                    <span className="inline-block mt-1.5 px-2.5 py-0.5 rounded-full bg-brand-soft text-brand text-[10px] font-bold">
                      {tierConfig.label}
                    </span>
                  </div>
                </div>

                {/* Departure Details */}
                <div className="space-y-2 text-xs pb-4 border-b border-line">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-muted flex items-center gap-1.5">
                      <FiCalendar className="w-3.5 h-3.5 text-brand" />
                      {isAr ? 'تاريخ الانطلاق' : 'Departure'}
                    </span>
                    <span className="font-bold text-ink">
                      {formatDateShort(effectiveCheckIn, lang)}
                    </span>
                  </div>
                  {selectedDeparture?.guideName && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ink-muted flex items-center gap-1.5">
                        <FiUser className="w-3.5 h-3.5 text-brand" />
                        {isAr ? 'المرشد' : 'Guide'}
                      </span>
                      <span className="font-semibold text-ink-secondary">
                        {selectedDeparture.guideName}
                      </span>
                    </div>
                  )}
                </div>

                {/* Itemized Ledger Lines */}
                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between text-ink-secondary">
                    <span>
                      {isAr
                        ? `${guestBreakdown.adults} بالغ × ${formatPrice(pricing.basePrice)}`
                        : `${guestBreakdown.adults} ${guestBreakdown.adults === 1 ? 'Adult' : 'Adults'} × ${formatPrice(pricing.basePrice)}`}
                    </span>
                    <span className="font-semibold text-ink">
                      {formatPrice(pricing.adultsSubtotal, { decimals: 2 })}
                    </span>
                  </div>

                  {guestBreakdown.children > 0 && (
                    <div className="flex justify-between text-ink-secondary">
                      <span>
                        {isAr
                          ? `${guestBreakdown.children} طفل × ${formatPrice(pricing.childUnitPrice)}`
                          : `${guestBreakdown.children} ${guestBreakdown.children === 1 ? 'Child' : 'Children'} × ${formatPrice(pricing.childUnitPrice)}`}
                      </span>
                      <span className="font-semibold text-ink">
                        {formatPrice(pricing.childrenSubtotal, { decimals: 2 })}
                      </span>
                    </div>
                  )}

                  {guestBreakdown.infants > 0 && (
                    <div className="flex justify-between text-ink-secondary">
                      <span>
                        {isAr
                          ? `${guestBreakdown.infants} رضيع`
                          : `${guestBreakdown.infants} ${guestBreakdown.infants === 1 ? 'Infant' : 'Infants'}`}
                      </span>
                      <span className="font-semibold text-secondary">
                        {isAr ? 'مجاناً' : 'Free'}
                      </span>
                    </div>
                  )}

                  {/* Selected Add-Ons */}
                  {pricing.addOns.length > 0 && (
                    <div className="pt-2 border-t border-line/70 space-y-1.5">
                      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink-muted">
                        {isAr ? 'الإضافات المختارة' : 'Selected Extras'}
                      </p>
                      {pricing.addOns.map((addon) => (
                        <div key={addon.id} className="flex justify-between gap-2 text-ink-secondary">
                          <span className="truncate">
                            {addon.label}
                            {addon.quantity > 1 ? ` ×${addon.quantity}` : ''}
                          </span>
                          <span className="font-semibold text-ink shrink-0">
                            {formatPrice(addon.total, { decimals: 2 })}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Promo Discount */}
                  {pricing.promoDiscount > 0 && (
                    <div className="flex justify-between items-center text-secondary font-semibold pt-2 border-t border-line/70">
                      <span className="flex items-center gap-1">
                        <FiTag className="w-3 h-3" />
                        {isAr ? 'خصم الكود' : 'Promo'} ({pricing.promoCode})
                      </span>
                      <span>-{formatPrice(pricing.promoDiscount, { decimals: 2 })}</span>
                    </div>
                  )}

                  {/* Tax & Service Fee */}
                  <div className="pt-2 border-t border-line/70 space-y-1.5">
                    <div className="flex justify-between text-ink-muted">
                      <span>{isAr ? 'الضرائب المحلية (12%)' : 'Destination Tax (12%)'}</span>
                      <span className="text-ink font-medium">
                        {formatPrice(pricing.tax, { decimals: 2 })}
                      </span>
                    </div>
                    <div className="flex justify-between text-ink-muted">
                      <span>{isAr ? 'رسوم الخدمة والكونسيرج' : 'Concierge Service Fee'}</span>
                      <span className="text-ink font-medium">
                        {formatPrice(pricing.serviceFee, { decimals: 2 })}
                      </span>
                    </div>
                  </div>

                  {/* Grand Total */}
                  <div className="pt-3 border-t border-line flex items-baseline justify-between">
                    <div>
                      <span className="text-sm font-bold text-ink block">
                        {isAr ? 'الإجمالي المستحق' : 'Total Due'}
                      </span>
                      {currency !== 'USD' && (
                        <span className="text-[10px] text-ink-muted">
                          ${pricing.total.toFixed(2)} USD
                        </span>
                      )}
                    </div>
                    <span className="text-2xl font-display font-bold text-brand">
                      {formatPrice(pricing.total, { decimals: 2 })}
                    </span>
                  </div>

                  {pricing.savings > 0 && (
                    <div className="rounded-xl bg-brand-soft/60 text-brand px-3 py-2 text-center font-bold text-xs">
                      {isAr
                        ? `أنت توفر ${formatPrice(pricing.savings, { decimals: 2 })} على هذا الحجز!`
                        : `You're saving ${formatPrice(pricing.savings, { decimals: 2 })} on this trip!`}
                    </div>
                  )}
                </div>

                {/* Cancellation Policy Summary */}
                <div className="rounded-2xl border border-secondary/25 bg-secondary-soft/60 p-3.5 space-y-1.5 text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-secondary">
                    <FiShield className="w-3.5 h-3.5 shrink-0" />
                    <span>{policy.label}</span>
                  </div>
                  <p className="text-[11px] text-ink-secondary leading-relaxed">
                    {policy.shortDescription}
                  </p>
                  {freeCancelDateText && (
                    <p className="text-[11px] font-semibold text-secondary">
                      {isAr
                        ? `إلغاء مجاني حتى ${freeCancelDateText}`
                        : `Free cancellation until ${freeCancelDateText}`}
                    </p>
                  )}
                </div>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
