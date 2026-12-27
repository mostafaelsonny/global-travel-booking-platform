import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  FiActivity,
  FiRefreshCw,
  FiSearch,
  FiClock,
  FiUser,
  FiHash,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import { firestoreService } from '@core/firebase/firestore';
import { useI18nStore } from '@core/i18n/useI18nStore';
import { LoadingSpinner } from '@shared/components/Loading';

const ACTION_FILTERS = [
  'all',
  'booking_created',
  'booking_rescheduled',
  'booking_cancelled',
  'booking_checked_in',
  'booking_completed',
  'booking_no_show',
  'passengers_updated',
];

/**
 * Normalize raw audit log action names (e.g. `booking_status_updated` +
 * `metadata.nextStatus` or `booking_passengers_updated`) into semantic action keys.
 */
function resolveNormalizedAction(log) {
  const raw = String(log?.action || '').trim();
  if (raw === 'booking_status_updated') {
    const next = String(log?.metadata?.nextStatus || '').trim();
    if (next === 'checked_in') return 'booking_checked_in';
    if (next === 'completed') return 'booking_completed';
    if (next === 'no_show') return 'booking_no_show';
  }
  if (raw === 'booking_passengers_updated') {
    return 'passengers_updated';
  }
  return raw || 'unknown';
}

function getActionMeta(actionKey, isAr) {
  switch (actionKey) {
    case 'booking_created':
      return {
        label: isAr ? 'إنشاء حجز' : 'Booking Created',
        cls: 'bg-secondary-soft text-secondary border border-secondary/25',
      };
    case 'booking_rescheduled':
      return {
        label: isAr ? 'تعديل الموعد' : 'Rescheduled',
        cls: 'bg-brand-soft text-brand border border-brand/25',
      };
    case 'booking_cancelled':
      return {
        label: isAr ? 'إلغاء حجز' : 'Cancelled',
        cls: 'bg-red-500/12 text-red-600 dark:text-red-400 border border-red-500/25',
      };
    case 'booking_checked_in':
      return {
        label: isAr ? 'تسجيل وصول' : 'Checked In',
        cls: 'bg-secondary-soft text-secondary border border-secondary/30',
      };
    case 'booking_completed':
      return {
        label: isAr ? 'رحلة مكتملة' : 'Completed',
        cls: 'bg-brand-soft text-brand border border-brand/30',
      };
    case 'booking_no_show':
      return {
        label: isAr ? 'عدم حضور' : 'No-Show',
        cls: 'bg-surface-subtle text-ink-secondary border border-line-strong',
      };
    case 'passengers_updated':
      return {
        label: isAr ? 'تحديث المسافرين' : 'Passengers Updated',
        cls: 'bg-surface-subtle text-ink border border-line-strong',
      };
    default:
      return {
        label: actionKey,
        cls: 'bg-surface-subtle text-ink-muted border border-line',
      };
  }
}

function formatTimestamp(ts, lang) {
  if (!ts) return '—';
  const dateObj =
    typeof ts === 'object' && typeof ts.seconds === 'number'
      ? new Date(ts.seconds * 1000)
      : new Date(ts);
  if (Number.isNaN(dateObj.getTime())) return '—';
  return dateObj.toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function summarizeMetadata(metadata) {
  if (!metadata || typeof metadata !== 'object') return '—';
  const parts = [];
  if (metadata.totalTravelers !== undefined) {
    parts.push(`${metadata.totalTravelers} travelers`);
  } else if (metadata.guests !== undefined) {
    parts.push(`${metadata.guests} guests`);
  }
  if (metadata.packageTier) parts.push(`tier: ${metadata.packageTier}`);
  if (metadata.totalUsd !== undefined) {
    parts.push(`$${Number(metadata.totalUsd).toLocaleString('en-US')}`);
  }
  if (metadata.promoCode) parts.push(`promo: ${metadata.promoCode}`);
  if (metadata.previousStatus && metadata.nextStatus) {
    parts.push(`${metadata.previousStatus} → ${metadata.nextStatus}`);
  }
  if (metadata.refundStatus) {
    const pct = metadata.percent !== undefined ? ` (${metadata.percent}%)` : '';
    parts.push(`${metadata.refundStatus}${pct}`);
  }
  if (metadata.newCheckIn) {
    parts.push(`new date: ${String(metadata.newCheckIn).slice(0, 10)}`);
  }
  if (metadata.passengerCount !== undefined) {
    parts.push(`${metadata.passengerCount} pax`);
  }
  if (parts.length > 0) return parts.join(' · ');

  const entries = Object.entries(metadata)
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .slice(0, 3)
    .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`);
  return entries.length > 0 ? entries.join(' · ') : '—';
}

export default function AuditLogView() {
  const lang = useI18nStore((s) => s.lang);
  const isAr = lang === 'ar';

  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionFilter, setActionFilter] = useState('all');
  const [searchRef, setSearchRef] = useState('');

  const loadLogs = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) setRefreshing(true);
      try {
        const items = await firestoreService.getAuditLogs(100);
        setLogs(items);
      } catch (err) {
        toast.error(
          err?.message ||
            (isAr ? 'فشل تحميل سجل التدقيق' : 'Failed to fetch audit logs')
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAr]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const items = await firestoreService.getAuditLogs(100);
        if (!cancelled) setLogs(items);
      } catch (err) {
        if (!cancelled) {
          toast.error(
            err?.message ||
              (isAr ? 'فشل تحميل سجل التدقيق' : 'Failed to fetch audit logs')
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAr]);

  const filteredLogs = useMemo(() => {
    const q = searchRef.trim().toLowerCase();
    return logs.filter((log) => {
      const normalized = resolveNormalizedAction(log);
      if (actionFilter !== 'all' && normalized !== actionFilter) {
        return false;
      }
      if (q) {
        const hay = [
          log.bookingRef,
          log.entityId,
          log.actorUid,
          log.tourId,
          log.departureId,
          normalized,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, actionFilter, searchRef]);

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="editorial-card rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-display font-bold text-ink flex items-center gap-2">
            <FiActivity className="text-brand" />
            {isAr
              ? 'سجل التدقيق والعمليات غير القابل للتعديل'
              : 'Immutable Operational Audit Trail'}
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">
            {isAr
              ? `آخر ${logs.length} عملية موثّقة على الحجوزات والمواعيد وتسجيل الوصول.`
              : `Showing the latest ${logs.length} append-only booking, check-in, and dispatch events.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px]">
            <FiSearch className="absolute start-3.5 top-1/2 -translate-y-1/2 text-ink-muted w-4 h-4" />
            <input
              type="text"
              value={searchRef}
              onChange={(e) => setSearchRef(e.target.value)}
              placeholder={
                isAr ? 'ابحث برقم الحجز ST-...' : 'Search by bookingRef (ST-...)...'
              }
              className="w-full editorial-input rounded-full ps-10 pe-4 py-2 text-xs"
            />
          </div>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => loadLogs({ silent: true })}
            className="editorial-pill px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <FiRefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {isAr ? 'تحديث' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Action Filter Pills */}
      <div className="flex flex-wrap gap-1.5 bg-surface-subtle border border-line rounded-2xl p-1.5">
        {ACTION_FILTERS.map((key) => {
          const label =
            key === 'all'
              ? isAr
                ? `الكل (${logs.length})`
                : `All (${logs.length})`
              : getActionMeta(key, isAr).label;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActionFilter(key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                actionFilter === key
                  ? 'bg-brand text-brand-fg shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Audit Table */}
      {filteredLogs.length === 0 ? (
        <div className="editorial-card rounded-2xl p-10 text-center text-ink-muted text-sm">
          {isAr
            ? 'لا توجد سجلات مطابقة لمعايير التصفية.'
            : 'No audit log entries match the selected filters.'}
        </div>
      ) : (
        <div className="editorial-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-start border-collapse">
              <thead>
                <tr className="bg-surface-subtle border-b border-line text-[11px] uppercase tracking-wider text-ink-muted">
                  <th className="py-3 px-4 text-start font-semibold">
                    {isAr ? 'التوقيت' : 'Timestamp'}
                  </th>
                  <th className="py-3 px-4 text-start font-semibold">
                    {isAr ? 'الإجراء' : 'Action'}
                  </th>
                  <th className="py-3 px-4 text-start font-semibold">
                    {isAr ? 'رقم الحجز' : 'Booking Ref'}
                  </th>
                  <th className="py-3 px-4 text-start font-semibold">
                    {isAr ? 'المنفّذ (UID)' : 'Actor UID'}
                  </th>
                  <th className="py-3 px-4 text-start font-semibold">
                    {isAr ? 'الرحلة / الموعد' : 'Tour / Departure'}
                  </th>
                  <th className="py-3 px-4 text-start font-semibold">
                    {isAr ? 'ملخص التفاصيل' : 'Metadata Summary'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-xs">
                {filteredLogs.map((log) => {
                  const normalized = resolveNormalizedAction(log);
                  const badge = getActionMeta(normalized, isAr);
                  return (
                    <tr
                      key={log.id}
                      className="hover:bg-surface-subtle/60 transition-colors"
                    >
                      <td className="py-3 px-4 whitespace-nowrap text-ink-muted">
                        <span className="inline-flex items-center gap-1.5">
                          <FiClock className="w-3.5 h-3.5 text-brand" />
                          {formatTimestamp(log.createdAt, lang)}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono font-bold text-ink">
                        <span className="inline-flex items-center gap-1">
                          <FiHash className="w-3 h-3 text-ink-muted" />
                          {log.bookingRef || log.entityId?.slice(0, 10) || '—'}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-ink-secondary">
                        <span className="inline-flex items-center gap-1">
                          <FiUser className="w-3 h-3 text-secondary" />
                          {log.actorUid
                            ? `${log.actorUid.slice(0, 10)}…`
                            : '—'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-ink-secondary max-w-[200px]">
                        <div className="truncate font-mono text-[11px]">
                          {log.tourId || '—'}
                        </div>
                        {log.departureId && (
                          <div className="truncate font-mono text-[10px] text-ink-muted">
                            {log.departureId}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-ink-secondary max-w-[260px]">
                        <span className="line-clamp-2">
                          {summarizeMetadata(log.metadata)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
