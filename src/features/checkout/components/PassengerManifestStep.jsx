import { useState, useEffect } from 'react';
import {
  FiUser,
  FiUsers,
  FiBookmark,
  FiMapPin,
  FiMessageSquare,
  FiArrowRight,
  FiAlertCircle,
  FiCheck,
} from 'react-icons/fi';
import { firestoreService } from '@core/firebase/firestore';
import { useI18nStore } from '@core/i18n/useI18nStore';

const DIETARY_OPTIONS = [
  { value: 'Standard', labelEn: 'Standard', labelAr: 'قياسي' },
  { value: 'Vegetarian', labelEn: 'Vegetarian', labelAr: 'نباتي' },
  { value: 'Vegan', labelEn: 'Vegan', labelAr: 'نباتي صرف' },
  { value: 'Halal', labelEn: 'Halal', labelAr: 'حلال' },
  { value: 'Gluten-Free', labelEn: 'Gluten-Free', labelAr: 'خالٍ من الجلوتين' },
];

export default function PassengerManifestStep({
  passengers,
  onChangePassengers,
  pickupLocation,
  onChangePickupLocation,
  specialRequests,
  onChangeSpecialRequests,
  user,
  defaultMeetingPoint,
  onNext,
}) {
  const lang = useI18nStore((s) => s.lang);
  const isAr = lang === 'ar';

  const [savedTravelers, setSavedTravelers] = useState([]);
  const [loadingSaved, setLoadingSaved] = useState(Boolean(user?.uid));
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (!user?.uid) return undefined;
    let active = true;
    firestoreService
      .getUserSavedTravelers(user.uid)
      .then((list) => {
        if (!active) return;
        setSavedTravelers(Array.isArray(list) ? list : []);
        setLoadingSaved(false);
      })
      .catch(() => {
        if (!active) return;
        setSavedTravelers([]);
        setLoadingSaved(false);
      });
    return () => {
      active = false;
    };
  }, [user?.uid]);

  const updatePassenger = (index, field, value) => {
    const next = passengers.map((item, idx) =>
      idx === index ? { ...item, [field]: value } : item
    );
    onChangePassengers(next);
    if (errors[index] && field === 'fullName' && value.trim().length >= 2) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy[index];
        return copy;
      });
    }
  };

  const applySavedTravelerToSlot = (slotIndex, traveler) => {
    if (!traveler) return;
    const validDietary = DIETARY_OPTIONS.some((opt) => opt.value === traveler.dietary)
      ? traveler.dietary
      : 'Standard';

    const next = passengers.map((item, idx) =>
      idx === slotIndex
        ? {
            ...item,
            fullName: traveler.fullName || item.fullName,
            passportOrId: traveler.passportOrId || '',
            dietary: validDietary,
          }
        : item
    );
    onChangePassengers(next);
    if (errors[slotIndex]) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy[slotIndex];
        return copy;
      });
    }
  };

  const getTypeLabel = (type) => {
    if (type === 'child') return isAr ? 'طفل' : 'Child';
    if (type === 'infant') return isAr ? 'رضيع' : 'Infant';
    return isAr ? 'بالغ' : 'Adult';
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const nextErrors = {};
    passengers.forEach((p, idx) => {
      if (!String(p.fullName || '').trim() || String(p.fullName || '').trim().length < 2) {
        nextErrors[idx] = isAr
          ? 'يرجى إدخال الاسم الكامل للمسافر (حرفان على الأقل).'
          : 'Please enter the traveler full name (at least 2 characters).';
      }
    });

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    onNext();
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {/* Header */}
      <div className="editorial-card rounded-3xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand mb-1">
              {isAr ? 'الخطوة 1 من 4' : 'Step 1 of 4'}
            </p>
            <h2 className="text-2xl font-display font-bold text-ink">
              {isAr ? 'بيانات المسافرين (كشف الركاب)' : 'Traveler Manifest'}
            </h2>
            <p className="text-sm text-ink-muted mt-1">
              {isAr
                ? 'أدخل أسماء المسافرين كما تظهر في جواز السفر أو الهوية لتأكيد التذاكر الإلكترونية.'
                : 'Enter traveler names exactly as they appear on passports or government IDs for e-ticket issuance.'}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-subtle border border-line text-xs font-semibold text-ink-secondary">
            <FiUsers className="w-3.5 h-3.5 text-brand" />
            {isAr
              ? `${passengers.length} مسافرين`
              : `${passengers.length} ${passengers.length === 1 ? 'Traveler' : 'Travelers'}`}
          </span>
        </div>

        {/* Saved Travelers Helper Bar */}
        {!loadingSaved && savedTravelers.length > 0 && (
          <div className="rounded-2xl border border-secondary/25 bg-secondary-soft/60 p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-secondary">
              <FiBookmark className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isAr
                  ? `لديك ${savedTravelers.length} مسافرين محفوظين — استخدم القائمة داخل كل بطاقة للتعبئة السريعة.`
                  : `You have ${savedTravelers.length} saved traveler profile${savedTravelers.length === 1 ? '' : 's'} — use quick-fill inside any card below.`}
              </span>
            </div>
          </div>
        )}

        {/* Dynamic Per-Passenger Cards */}
        <div className="space-y-4">
          {passengers.map((passenger, idx) => {
            const isLead = idx === 0;
            const slotError = errors[idx];
            return (
              <div
                key={`passenger-${idx}-${passenger.type}`}
                className={`rounded-2xl border p-4 sm:p-5 space-y-4 transition-colors ${
                  slotError
                    ? 'border-brand bg-brand-soft/15'
                    : 'border-line bg-surface-subtle/35'
                }`}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-full bg-brand-soft text-brand text-xs font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-ink">
                          {isLead
                            ? isAr
                              ? 'المسافر الرئيسي'
                              : 'Lead Traveler'
                            : isAr
                            ? `المسافر ${idx + 1}`
                            : `Traveler ${idx + 1}`}
                        </h3>
                        <span className="px-2 py-0.5 rounded-full bg-surface border border-line text-[10px] font-bold uppercase tracking-wider text-ink-secondary">
                          {getTypeLabel(passenger.type)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Fill from Saved Travelers Dropdown / Chips */}
                  {savedTravelers.length > 0 && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <select
                        aria-label={
                          isAr
                            ? `تعبئة المسافر ${idx + 1} من المحفوظين`
                            : `Fill traveler ${idx + 1} from saved profiles`
                        }
                        defaultValue=""
                        onChange={(e) => {
                          const found = savedTravelers.find((st) => st.id === e.target.value);
                          if (found) applySavedTravelerToSlot(idx, found);
                          e.target.value = '';
                        }}
                        className="editorial-input rounded-full px-3 py-1.5 text-xs font-medium cursor-pointer"
                      >
                        <option value="">
                          {isAr ? 'تعبئة من المسافرين المحفوظين...' : 'Fill from Saved Travelers...'}
                        </option>
                        {savedTravelers.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.fullName} ({getTypeLabel(st.type)})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Quick-fill chips if <= 4 saved travelers */}
                {savedTravelers.length > 0 && savedTravelers.length <= 4 && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] text-ink-muted">
                      {isAr ? 'تعبئة سريعة:' : 'Quick fill:'}
                    </span>
                    {savedTravelers.map((st) => {
                      const matched =
                        passenger.fullName?.trim().toLowerCase() ===
                        st.fullName?.trim().toLowerCase();
                      return (
                        <button
                          key={`${idx}-${st.id}`}
                          type="button"
                          onClick={() => applySavedTravelerToSlot(idx, st)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                            matched
                              ? 'bg-secondary-soft border-secondary/30 text-secondary'
                              : 'bg-surface border-line text-ink-secondary hover:border-brand hover:text-brand'
                          }`}
                        >
                          {matched && <FiCheck className="w-3 h-3" />}
                          {st.fullName}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  {/* Full Name */}
                  <div className="md:col-span-1">
                    <label
                      htmlFor={`passenger-name-${idx}`}
                      className="block text-[11px] font-semibold text-ink-muted uppercase tracking-[0.12em] mb-1.5"
                    >
                      {isAr ? 'الاسم الكامل *' : 'Full Name *'}
                    </label>
                    <div className="relative">
                      <FiUser className="w-3.5 h-3.5 text-ink-muted absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id={`passenger-name-${idx}`}
                        type="text"
                        required
                        value={passenger.fullName || ''}
                        onChange={(e) => updatePassenger(idx, 'fullName', e.target.value)}
                        placeholder={isAr ? 'الاسم كما في الجواز' : 'As shown on passport'}
                        className="w-full editorial-input rounded-xl ps-9 pe-3.5 py-2.5 text-sm"
                      />
                    </div>
                    {slotError && (
                      <p className="text-xs text-brand mt-1 flex items-center gap-1">
                        <FiAlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{slotError}</span>
                      </p>
                    )}
                  </div>

                  {/* Passport / National ID */}
                  <div>
                    <label
                      htmlFor={`passenger-passport-${idx}`}
                      className="block text-[11px] font-semibold text-ink-muted uppercase tracking-[0.12em] mb-1.5"
                    >
                      {isAr ? 'رقم الجواز أو الهوية' : 'Passport / ID Number'}
                    </label>
                    <input
                      id={`passenger-passport-${idx}`}
                      type="text"
                      value={passenger.passportOrId || ''}
                      onChange={(e) => updatePassenger(idx, 'passportOrId', e.target.value)}
                      placeholder={isAr ? 'اختياري (مثال: A1234567)' : 'Optional (e.g. A1234567)'}
                      maxLength={60}
                      className="w-full editorial-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
                    />
                  </div>

                  {/* Dietary Preference */}
                  <div>
                    <label
                      htmlFor={`passenger-dietary-${idx}`}
                      className="block text-[11px] font-semibold text-ink-muted uppercase tracking-[0.12em] mb-1.5"
                    >
                      {isAr ? 'تفضيلات الطعام' : 'Dietary Preference'}
                    </label>
                    <select
                      id={`passenger-dietary-${idx}`}
                      value={passenger.dietary || 'Standard'}
                      onChange={(e) => updatePassenger(idx, 'dietary', e.target.value)}
                      className="w-full editorial-input rounded-xl px-3.5 py-2.5 text-sm cursor-pointer"
                    >
                      {DIETARY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {isAr ? opt.labelAr : opt.labelEn}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Shared Pickup & Special Requests */}
      <div className="editorial-card rounded-3xl p-6 space-y-4">
        <h3 className="text-lg font-display font-bold text-ink">
          {isAr ? 'نقطة الاستقبال والطلبات الخاصة' : 'Pickup Logistics & Special Requests'}
        </h3>

        <div>
          <label
            htmlFor="checkout-pickup-hotel"
            className="block text-[11px] font-semibold text-ink-muted uppercase tracking-[0.12em] mb-1.5"
          >
            <span className="inline-flex items-center gap-1.5">
              <FiMapPin className="text-brand w-3.5 h-3.5" />
              {isAr ? 'الفندق أو نقطة الاستقبال' : 'Pickup Hotel / Meeting Point'}
            </span>
          </label>
          <input
            id="checkout-pickup-hotel"
            type="text"
            value={pickupLocation}
            onChange={(e) => onChangePickupLocation(e.target.value)}
            maxLength={220}
            placeholder={
              defaultMeetingPoint ||
              (isAr
                ? 'اسم الفندق أو العنوان للاستقبال (اختياري)'
                : 'Hotel name or concierge meeting point (optional)')
            }
            className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm"
          />
        </div>

        <div>
          <label
            htmlFor="checkout-special-requests"
            className="block text-[11px] font-semibold text-ink-muted uppercase tracking-[0.12em] mb-1.5"
          >
            <span className="inline-flex items-center gap-1.5">
              <FiMessageSquare className="text-brand w-3.5 h-3.5" />
              {isAr ? 'طلبات خاصة أو ملاحظات' : 'Special Requests & Concierge Notes'}
            </span>
          </label>
          <textarea
            id="checkout-special-requests"
            rows={3}
            value={specialRequests}
            onChange={(e) => onChangeSpecialRequests(e.target.value)}
            maxLength={1000}
            placeholder={
              isAr
                ? 'مثال: احتفال خاص، احتياجات تنقل، مقعد أطفال...'
                : 'e.g. Anniversary celebration, mobility assistance, child seat...'
            }
            className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm resize-none"
          />
        </div>
      </div>

      {/* Continue Button */}
      <div className="flex justify-end">
        <button
          type="submit"
          className="btn-premium px-8 py-3.5 rounded-full font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
        >
          <span>{isAr ? 'التالي: الإضافات وكود الخصم' : 'Continue to Extras & Promo'}</span>
          <FiArrowRight className="w-4 h-4" />
        </button>
      </div>
    </form>
  );
}
