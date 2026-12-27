import { useState, useEffect, useMemo } from 'react';
import {
  FiCalendar,
  FiUser,
  FiUsers,
  FiCheck,
  FiTrendingUp,
  FiTag,
  FiClock,
} from 'react-icons/fi';
import {
  departureService,
  buildDefaultDeparturesForTour,
  getDepartureAvailableSeats,
  computeDepartureStatus,
} from '@core/services/departureService';
import { getEffectiveUnitPrice, roundMoney } from '@core/utils/pricing';
import { useCurrencyStore } from '@core/stores/currencyStore';
import { useI18nStore } from '@core/i18n/useI18nStore';

function formatDateRange(startIso, endIso, lang) {
  const locale = lang === 'ar' ? 'ar-EG' : 'en-US';
  const start = startIso ? new Date(startIso) : null;
  const end = endIso ? new Date(endIso) : null;
  if (!start || Number.isNaN(start.getTime())) return '—';

  const startLabel = start.toLocaleDateString(locale, {
    month: 'short',
    day: 'numeric',
  });
  if (!end || Number.isNaN(end.getTime())) {
    return `${startLabel}, ${start.getFullYear()}`;
  }
  const sameMonth =
    start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth();
  const endLabel = end.toLocaleDateString(
    locale,
    sameMonth
      ? { day: 'numeric', year: 'numeric' }
      : { month: 'short', day: 'numeric', year: 'numeric' }
  );
  return `${startLabel} → ${endLabel}`;
}

export default function DepartureCalendar({
  tour,
  selectedDeparture,
  onSelectDeparture,
  packageMultiplier = 1,
  minSeatsRequired = 1,
}) {
  const formatPrice = useCurrencyStore((s) => s.formatPrice);
  const lang = useI18nStore((s) => s.lang);
  const isAr = lang === 'ar';

  const tourId = tour?.id || null;
  const [fetchState, setFetchState] = useState({
    tourId: null,
    departures: [],
    isFallback: false,
  });

  useEffect(() => {
    if (!tourId) return undefined;
    let active = true;

    const loadDepartures = async () => {
      try {
        const remote = await departureService.getDeparturesForTour(tourId);
        if (!active) return;

        if (Array.isArray(remote) && remote.length > 0) {
          const normalized = remote
            .filter((dep) => dep.status !== 'cancelled')
            .map((dep) => ({
              ...dep,
              departureId: dep.id,
              isPersisted: true,
            }));

          if (normalized.length > 0) {
            setFetchState({ tourId, departures: normalized, isFallback: false });
            const firstAvailable =
              normalized.find(
                (dep) => dep.status !== 'sold_out' && getDepartureAvailableSeats(dep) > 0
              ) || normalized[0];
            if (firstAvailable && onSelectDeparture) {
              onSelectDeparture(firstAvailable);
            }
            return;
          }
        }

        const fallback = buildDefaultDeparturesForTour(tour, { count: 6 }).map((dep) => ({
          ...dep,
          departureId: null,
          isPersisted: false,
          priceMultiplier: 1.0,
        }));
        setFetchState({ tourId, departures: fallback, isFallback: true });
        const firstFallback =
          fallback.find((dep) => getDepartureAvailableSeats(dep) > 0) || fallback[0] || null;
        if (firstFallback && onSelectDeparture) {
          onSelectDeparture(firstFallback);
        }
      } catch {
        if (!active) return;
        const fallback = buildDefaultDeparturesForTour(tour, { count: 6 }).map((dep) => ({
          ...dep,
          departureId: null,
          isPersisted: false,
          priceMultiplier: 1.0,
        }));
        setFetchState({ tourId, departures: fallback, isFallback: true });
        const firstFallback =
          fallback.find((dep) => getDepartureAvailableSeats(dep) > 0) || fallback[0] || null;
        if (firstFallback && onSelectDeparture) {
          onSelectDeparture(firstFallback);
        }
      }
    };

    loadDepartures();
    return () => {
      active = false;
    };
    // We intentionally key on tourId so changing selections or parent callbacks does not refetch Firestore
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourId]);

  const loading = Boolean(tourId) && fetchState.tourId !== tourId;
  const departures = useMemo(
    () => (fetchState.tourId === tourId ? fetchState.departures : []),
    [fetchState, tourId]
  );
  const isFallback = fetchState.tourId === tourId ? fetchState.isFallback : false;

  const baseUnitPrice = getEffectiveUnitPrice(tour);
  const tourSeatsLeft = Math.max(0, Math.floor(Number(tour?.seatsLeft) || 0));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-[0.14em] flex items-center gap-1.5">
          <FiCalendar className="text-brand" />
          {isAr ? 'مواعيد الرحلات المتاحة' : 'Scheduled Departures'}
        </label>
        {!loading && departures.length > 0 && (
          <span
            className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full border ${
              isFallback
                ? 'bg-surface-subtle text-ink-muted border-line'
                : 'bg-secondary-soft text-secondary border-secondary/20'
            }`}
          >
            {isFallback
              ? isAr
                ? 'مواعيد مجدولة'
                : 'Scheduled Dates'
              : isAr
              ? `${departures.length} مواعيد مباشرة`
              : `${departures.length} Live Dates`}
          </span>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-2.5">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="h-24 rounded-2xl skeleton border border-line" />
          ))}
        </div>
      ) : departures.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface-subtle/50 p-4 text-center text-xs text-ink-muted">
          {isAr
            ? 'لا توجد مواعيد متاحة حالياً لهذه الرحلة.'
            : 'No scheduled departures are currently available for this tour.'}
        </div>
      ) : (
        <div className="space-y-2.5 max-h-[310px] overflow-y-auto pe-1">
          {departures.map((dep) => {
            const rawAvailable = getDepartureAvailableSeats(dep);
            const availableSeats = dep.isPersisted
              ? rawAvailable
              : Math.min(rawAvailable, tourSeatsLeft);
            const computedStatus = dep.isPersisted
              ? computeDepartureStatus(dep.totalCapacity, dep.bookedSeats, dep.heldSeats, dep.status)
              : availableSeats <= 0
              ? 'sold_out'
              : availableSeats <= Math.max(3, Math.ceil((Number(dep.totalCapacity) || 12) * 0.25))
              ? 'limited'
              : 'open';

            const isSoldOut = computedStatus === 'sold_out' || availableSeats <= 0;
            const insufficientForParty = !isSoldOut && availableSeats < minSeatsRequired;
            const isSelected = selectedDeparture?.id === dep.id;

            const multiplier =
              Number.isFinite(Number(dep.priceMultiplier)) && Number(dep.priceMultiplier) > 0
                ? Number(dep.priceMultiplier)
                : 1;
            const pctDelta = Math.round((multiplier - 1) * 100);
            const adultPrice = roundMoney(baseUnitPrice * multiplier * packageMultiplier);

            const statusConfig =
              computedStatus === 'sold_out'
                ? {
                    label: isAr ? 'مكتمل' : 'Sold Out',
                    cls: 'bg-surface-subtle text-ink-faint border-line',
                  }
                : computedStatus === 'limited'
                ? {
                    label: isAr ? 'مقاعد محدودة' : 'Limited',
                    cls: 'bg-brand-soft text-brand border-brand/25',
                  }
                : {
                    label: isAr ? 'متاح' : 'Open',
                    cls: 'bg-secondary-soft text-secondary border-secondary/25',
                  };

            return (
              <button
                key={dep.id}
                type="button"
                disabled={isSoldOut}
                onClick={() => onSelectDeparture?.(dep)}
                aria-pressed={isSelected}
                className={`w-full text-start rounded-2xl p-3.5 border transition-all ${
                  isSoldOut
                    ? 'bg-surface-subtle/40 border-line opacity-55 cursor-not-allowed'
                    : isSelected
                    ? 'bg-brand-soft/45 border-brand shadow-sm cursor-pointer ring-1 ring-brand/30'
                    : 'bg-surface border-line hover:border-line-strong hover:bg-surface-subtle/40 cursor-pointer'
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-bold text-ink leading-snug">
                        {formatDateRange(dep.startDate, dep.endDate, lang)}
                      </span>
                      {isSelected && (
                        <span className="w-4.5 h-4.5 rounded-full bg-brand text-brand-fg inline-flex items-center justify-center shrink-0">
                          <FiCheck className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-ink-muted flex items-center gap-1.5 mt-0.5 truncate">
                      <FiUser className="w-3 h-3 text-brand shrink-0" />
                      <span className="truncate">
                        {isAr ? 'المرشد:' : 'Guide:'} {dep.guideName || 'Sonny Concierge'}
                      </span>
                    </p>
                  </div>

                  <div className="text-end shrink-0">
                    <div className="text-sm font-display font-bold text-brand">
                      {formatPrice(adultPrice)}
                    </div>
                    <div className="text-[10px] text-ink-muted">
                      {isAr ? '/ للبالغ' : '/ adult'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-line/70">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusConfig.cls}`}
                    >
                      {statusConfig.label}
                    </span>

                    {pctDelta > 0 ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-brand-soft text-brand">
                        <FiTrendingUp className="w-2.5 h-2.5" />
                        {isAr ? `ذروة +${pctDelta}%` : `Peak +${pctDelta}%`}
                      </span>
                    ) : pctDelta < 0 ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-secondary-soft text-secondary">
                        <FiTag className="w-2.5 h-2.5" />
                        {isAr ? `توفير ${pctDelta}%` : `Saver ${pctDelta}%`}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-surface-subtle text-ink-muted">
                        <FiClock className="w-2.5 h-2.5" />
                        {isAr ? 'سعر قياسي' : 'Standard'}
                      </span>
                    )}
                  </div>

                  <span
                    className={`text-[11px] font-semibold flex items-center gap-1 ${
                      isSoldOut
                        ? 'text-ink-faint'
                        : insufficientForParty
                        ? 'text-brand'
                        : 'text-ink-secondary'
                    }`}
                  >
                    <FiUsers className="w-3 h-3 text-brand" />
                    {isSoldOut
                      ? isAr
                        ? '0 مقاعد'
                        : '0 seats left'
                      : isAr
                      ? `${availableSeats} مقاعد متبقية`
                      : `${availableSeats} ${availableSeats === 1 ? 'seat' : 'seats'} left`}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
