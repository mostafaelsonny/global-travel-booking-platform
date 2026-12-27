import { useState, useEffect, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FiCalendar,
  FiPlus,
  FiEdit2,
  FiTrash2,
  FiRefreshCw,
  FiUsers,
  FiMapPin,
  FiX,
  FiSave,
  FiZap,
  FiSlash,
  FiCheckCircle,
  FiSearch,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import {
  departureService,
  getDepartureAvailableSeats,
} from '@core/services/departureService';
import { useI18nStore } from '@core/i18n/useI18nStore';
import { LoadingSpinner } from '@shared/components/Loading';

const STATUS_OPTIONS = ['all', 'open', 'limited', 'sold_out', 'cancelled'];

const EMPTY_FORM = {
  tourId: '',
  startDate: '',
  endDate: '',
  guideName: '',
  meetingPoint: '',
  totalCapacity: 18,
  priceMultiplier: 1.0,
  status: 'open',
};

function toDateInputValue(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function formatShortDate(isoString, lang) {
  if (!isoString) return '—';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getStatusBadge(status, isAr) {
  switch (status) {
    case 'open':
      return {
        label: isAr ? 'متاح' : 'Open',
        cls: 'bg-secondary-soft text-secondary border border-secondary/20',
      };
    case 'limited':
      return {
        label: isAr ? 'مقاعد محدودة' : 'Limited',
        cls: 'bg-brand-soft text-brand border border-brand/25',
      };
    case 'sold_out':
      return {
        label: isAr ? 'مكتمل' : 'Sold Out',
        cls: 'bg-surface-subtle text-ink-muted border border-line-strong',
      };
    case 'cancelled':
      return {
        label: isAr ? 'ملغي' : 'Cancelled',
        cls: 'bg-red-500/12 text-red-600 dark:text-red-400 border border-red-500/25',
      };
    default:
      return {
        label: status || 'Open',
        cls: 'bg-surface-subtle text-ink-muted border border-line',
      };
  }
}

export default function DeparturesManager({
  tours = [],
  onDeparturesChange,
}) {
  const lang = useI18nStore((s) => s.lang);
  const isAr = lang === 'ar';

  const [departures, setDepartures] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tourFilter, setTourFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [generateTourId, setGenerateTourId] = useState('');
  const [generating, setGenerating] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [editingDep, setEditingDep] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const tourMap = useMemo(() => {
    const map = new Map();
    tours.forEach((tour) => map.set(tour.id, tour));
    return map;
  }, [tours]);

  const loadDepartures = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) {
        setRefreshing(true);
      }
      try {
        const list = await departureService.getAllDepartures();
        setDepartures(list);
        onDeparturesChange?.(list);
      } catch (err) {
        toast.error(
          err?.message ||
            (isAr ? 'فشل تحميل مواعيد المغادرة' : 'Failed to load departures')
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAr, onDeparturesChange]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await departureService.getAllDepartures();
        if (!cancelled) {
          setDepartures(list);
          onDeparturesChange?.(list);
        }
      } catch (err) {
        if (!cancelled) {
          toast.error(
            err?.message ||
              (isAr ? 'فشل تحميل مواعيد المغادرة' : 'Failed to load departures')
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAr, onDeparturesChange]);

  const effectiveGenerateTourId = generateTourId || tours[0]?.id || '';

  const filteredDepartures = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return departures.filter((dep) => {
      if (tourFilter !== 'all' && dep.tourId !== tourFilter) return false;
      if (statusFilter !== 'all' && dep.status !== statusFilter) return false;
      if (q) {
        const title = (
          dep.tourTitle ||
          tourMap.get(dep.tourId)?.title ||
          ''
        ).toLowerCase();
        const guide = String(dep.guideName || '').toLowerCase();
        const meeting = String(dep.meetingPoint || '').toLowerCase();
        if (!title.includes(q) && !guide.includes(q) && !meeting.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [departures, tourFilter, statusFilter, searchQuery, tourMap]);

  const summary = useMemo(() => {
    const open = departures.filter((d) => d.status === 'open').length;
    const limited = departures.filter((d) => d.status === 'limited').length;
    const soldOut = departures.filter((d) => d.status === 'sold_out').length;
    const cancelled = departures.filter((d) => d.status === 'cancelled').length;
    const totalSeats = departures
      .filter((d) => d.status !== 'cancelled')
      .reduce((acc, d) => acc + (Number(d.totalCapacity) || 0), 0);
    const usedSeats = departures
      .filter((d) => d.status !== 'cancelled')
      .reduce(
        (acc, d) =>
          acc + (Number(d.bookedSeats) || 0) + (Number(d.heldSeats) || 0),
        0
      );
    return { open, limited, soldOut, cancelled, totalSeats, usedSeats };
  }, [departures]);

  const openCreateModal = () => {
    const defaultTour =
      (tourFilter !== 'all' ? tourMap.get(tourFilter) : tours[0]) || null;
    const start = new Date();
    start.setDate(start.getDate() + 14);
    const end = new Date(start.getTime() + 4 * 24 * 60 * 60 * 1000);

    setEditingDep(null);
    setForm({
      tourId: defaultTour?.id || '',
      startDate: start.toISOString().slice(0, 10),
      endDate: end.toISOString().slice(0, 10),
      guideName: 'Elena Papadopoulos',
      meetingPoint: defaultTour
        ? `${defaultTour.city || defaultTour.location || 'City Center'} — Sonny Travel Lounge`
        : 'Main Concierge Lounge',
      totalCapacity: Number(defaultTour?.totalSeats) || 18,
      priceMultiplier: 1.0,
      status: 'open',
    });
    setShowModal(true);
  };

  const openEditModal = (dep) => {
    setEditingDep(dep);
    setForm({
      tourId: dep.tourId || '',
      startDate: toDateInputValue(dep.startDate),
      endDate: toDateInputValue(dep.endDate),
      guideName: dep.guideName || '',
      meetingPoint: dep.meetingPoint || '',
      totalCapacity: Number(dep.totalCapacity) || 18,
      priceMultiplier: Number(dep.priceMultiplier) || 1.0,
      status: dep.status || 'open',
    });
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.tourId) {
      toast.error(isAr ? 'اختر رحلة أولاً' : 'Please select a tour');
      return;
    }
    if (!form.startDate) {
      toast.error(isAr ? 'اختر تاريخ المغادرة' : 'Start date is required');
      return;
    }

    const selectedTour = tourMap.get(form.tourId);
    setSaving(true);
    try {
      const basePayload = {
        tourId: form.tourId,
        tourTitle:
          selectedTour?.title || editingDep?.tourTitle || 'Curated Experience',
        startDate: `${form.startDate}T09:00:00.000Z`,
        guideName: form.guideName.trim() || 'Elena Papadopoulos',
        meetingPoint: form.meetingPoint.trim() || 'Main Concierge Lounge',
        totalCapacity: Number(form.totalCapacity) || 18,
        priceMultiplier: Number(form.priceMultiplier) || 1.0,
        status: form.status === 'cancelled' ? 'cancelled' : 'open',
      };
      if (form.endDate) {
        basePayload.endDate = `${form.endDate}T18:00:00.000Z`;
      }

      if (editingDep) {
        await departureService.updateDeparture(editingDep.id, basePayload);
        toast.success(
          isAr ? 'تم تحديث موعد المغادرة بنجاح' : 'Departure updated successfully'
        );
      } else {
        await departureService.createDeparture(basePayload);
        toast.success(
          isAr ? 'تم إنشاء موعد المغادرة بنجاح' : 'Scheduled departure created'
        );
      }
      setShowModal(false);
      setEditingDep(null);
      await loadDepartures({ silent: true });
    } catch (err) {
      toast.error(
        err?.message ||
          (isAr ? 'تعذر حفظ موعد المغادرة' : 'Failed to save departure')
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (dep) => {
    const nextStatus = dep.status === 'cancelled' ? 'open' : 'cancelled';
    setBusyId(dep.id);
    try {
      await departureService.updateDeparture(dep.id, { status: nextStatus });
      toast.success(
        nextStatus === 'cancelled'
          ? isAr
            ? 'تم إلغاء موعد المغادرة'
            : 'Departure marked as cancelled'
          : isAr
          ? 'تم إعادة فتح موعد المغادرة'
          : 'Departure reopened'
      );
      await loadDepartures({ silent: true });
    } catch (err) {
      toast.error(err?.message || 'Failed to update status');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (dep) => {
    const confirmMsg = isAr
      ? `هل تريد حذف موعد المغادرة لرحلة "${dep.tourTitle || dep.tourId}"؟`
      : `Delete departure for "${dep.tourTitle || dep.tourId}" on ${formatShortDate(dep.startDate, 'en')}?`;
    if (!window.confirm(confirmMsg)) return;

    setBusyId(dep.id);
    try {
      await departureService.deleteDeparture(dep.id);
      toast.success(isAr ? 'تم حذف الموعد' : 'Departure deleted');
      await loadDepartures({ silent: true });
    } catch (err) {
      toast.error(err?.message || 'Failed to delete departure');
    } finally {
      setBusyId(null);
    }
  };

  const handleGenerateSix = async () => {
    const targetTour = tourMap.get(effectiveGenerateTourId);
    if (!targetTour) {
      toast.error(
        isAr ? 'يرجى اختيار رحلة أولاً' : 'Please select a tour first'
      );
      return;
    }

    setGenerating(true);
    try {
      const created = await departureService.generateDeparturesForTour(
        targetTour,
        { count: 6 }
      );
      toast.success(
        isAr
          ? `تم توليد ${created.length} مواعيد قادمة لرحلة ${targetTour.title}`
          : `Generated ${created.length} upcoming departures for ${targetTour.title}`
      );
      await loadDepartures({ silent: true });
    } catch (err) {
      toast.error(
        err?.message ||
          (isAr ? 'فشل توليد المواعيد' : 'Failed to generate departures')
      );
    } finally {
      setGenerating(false);
    }
  };

  if (loading) {
    return <LoadingSpinner />;
  }

  return (
    <div className="space-y-6">
      {/* Top Action & Bulk Generator Bar */}
      <div className="editorial-card rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-display font-bold text-ink flex items-center gap-2">
            <FiCalendar className="text-brand" />
            {isAr
              ? 'إدارة المواعيد والمقاعد الحية'
              : 'Live Departures & Seat Inventory'}
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">
            {isAr
              ? `${summary.open} متاح · ${summary.limited} محدود · ${summary.soldOut} مكتمل · ${summary.usedSeats}/${summary.totalSeats} مقعد محجوز`
              : `${summary.open} open · ${summary.limited} limited · ${summary.soldOut} sold out · ${summary.usedSeats}/${summary.totalSeats} seats allocated`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 bg-surface-subtle border border-line rounded-full px-3 py-1.5">
            <select
              value={effectiveGenerateTourId}
              onChange={(e) => setGenerateTourId(e.target.value)}
              aria-label={isAr ? 'اختر رحلة لتوليد المواعيد' : 'Select tour to generate departures'}
              className="bg-transparent text-xs font-medium text-ink focus:outline-none max-w-[180px] truncate"
            >
              {tours.map((t) => (
                <option key={t.id} value={t.id} className="bg-surface-card text-ink">
                  {t.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={generating || !effectiveGenerateTourId}
              onClick={handleGenerateSix}
              className="px-3 py-1.5 rounded-full bg-secondary-soft text-secondary hover:opacity-90 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <FiZap className="w-3.5 h-3.5" />
              {generating
                ? isAr
                  ? 'جاري التوليد...'
                  : 'Generating...'
                : isAr
                ? 'توليد 6 مواعيد قادمة'
                : 'Generate 6 Upcoming Departures'}
            </button>
          </div>

          <button
            type="button"
            disabled={refreshing}
            onClick={() => loadDepartures({ silent: true })}
            className="editorial-pill px-3.5 py-2.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <FiRefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {isAr ? 'تحديث' : 'Refresh'}
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="btn-premium px-4 py-2.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <FiPlus className="w-4 h-4" />
            {isAr ? 'موعد مغادرة جديد' : 'New Departure'}
          </button>
        </div>
      </div>

      {/* Filters Row */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1 sm:flex-initial">
            <FiSearch className="absolute start-3.5 top-1/2 -translate-y-1/2 text-ink-muted w-4 h-4" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isAr ? 'ابحث بالرحلة أو المرشد...' : 'Search tour, guide, lounge...'
              }
              className="w-full editorial-input rounded-full ps-10 pe-4 py-2 text-xs"
            />
          </div>

          <select
            value={tourFilter}
            onChange={(e) => setTourFilter(e.target.value)}
            className="editorial-input rounded-full px-3.5 py-2 text-xs max-w-[240px]"
          >
            <option value="all" className="bg-surface-card text-ink">
              {isAr ? 'جميع الرحلات' : 'All Tours'} ({tours.length})
            </option>
            {tours.map((tour) => (
              <option key={tour.id} value={tour.id} className="bg-surface-card text-ink">
                {tour.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-surface-subtle border border-line rounded-full p-1">
          {STATUS_OPTIONS.map((st) => {
            const labels = {
              all: isAr ? 'الكل' : 'All',
              open: isAr ? 'متاح' : 'Open',
              limited: isAr ? 'محدود' : 'Limited',
              sold_out: isAr ? 'مكتمل' : 'Sold Out',
              cancelled: isAr ? 'ملغي' : 'Cancelled',
            };
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  statusFilter === st
                    ? 'bg-brand text-brand-fg shadow-sm'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {labels[st]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Departures List */}
      {filteredDepartures.length === 0 ? (
        <div className="editorial-card rounded-2xl p-10 text-center text-ink-muted">
          <FiCalendar className="w-8 h-8 mx-auto mb-2 text-brand opacity-70" />
          <p className="text-sm font-semibold text-ink">
            {isAr
              ? 'لا توجد مواعيد مغادرة مطابقة للتصفية'
              : 'No departures match the current filters'}
          </p>
          <p className="text-xs text-ink-muted mt-1">
            {isAr
              ? 'يمكنك إنشاء موعد جديد أو توليد 6 مواعيد قادمة لأي رحلة.'
              : 'Create a custom departure or generate 6 upcoming slots for any tour above.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredDepartures.map((dep) => {
            const totalCap = Math.max(1, Number(dep.totalCapacity) || 1);
            const booked = Math.max(0, Number(dep.bookedSeats) || 0);
            const held = Math.max(0, Number(dep.heldSeats) || 0);
            const allocated = Math.min(totalCap, booked + held);
            const occupancyPct = Math.round((allocated / totalCap) * 100);
            const available = getDepartureAvailableSeats(dep);
            const badge = getStatusBadge(dep.status, isAr);
            const multiplier = Number(dep.priceMultiplier) || 1.0;
            const tourTitle =
              dep.tourTitle || tourMap.get(dep.tourId)?.title || dep.tourId;

            return (
              <div
                key={dep.id}
                className={`editorial-card rounded-2xl p-5 flex flex-col justify-between gap-4 ${
                  dep.status === 'cancelled' ? 'opacity-75' : ''
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-ink truncate">
                          {tourTitle}
                        </h3>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="text-xs text-ink-muted mt-1 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 font-medium text-ink-secondary">
                          <FiCalendar className="w-3.5 h-3.5 text-brand" />
                          {formatShortDate(dep.startDate, lang)} →{' '}
                          {formatShortDate(dep.endDate, lang)}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-brand-soft text-brand font-bold text-[11px]">
                          {multiplier.toFixed(2)}x
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === dep.id}
                        title={
                          dep.status === 'cancelled'
                            ? isAr
                              ? 'إعادة فتح الموعد'
                              : 'Reopen departure'
                            : isAr
                            ? 'إلغاء الموعد'
                            : 'Cancel departure'
                        }
                        onClick={() => handleToggleStatus(dep)}
                        className="w-8 h-8 rounded-full editorial-pill flex items-center justify-center text-ink-secondary hover:text-brand cursor-pointer disabled:opacity-50"
                      >
                        {dep.status === 'cancelled' ? (
                          <FiCheckCircle className="w-4 h-4 text-secondary" />
                        ) : (
                          <FiSlash className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === dep.id}
                        title={isAr ? 'تعديل الموعد' : 'Edit departure'}
                        onClick={() => openEditModal(dep)}
                        className="w-8 h-8 rounded-full editorial-pill flex items-center justify-center text-brand cursor-pointer disabled:opacity-50"
                      >
                        <FiEdit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busyId === dep.id}
                        title={isAr ? 'حذف الموعد' : 'Delete departure'}
                        onClick={() => handleDelete(dep)}
                        className="w-8 h-8 rounded-full bg-red-500/10 flex items-center justify-center text-red-600 dark:text-red-400 hover:bg-red-500/20 cursor-pointer disabled:opacity-50"
                      >
                        <FiTrash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Guide & Meeting Point */}
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-ink-muted">
                    <div className="flex items-center gap-1.5 bg-surface-subtle rounded-xl px-3 py-2 border border-line">
                      <FiUsers className="w-3.5 h-3.5 text-secondary shrink-0" />
                      <span className="truncate">
                        <strong className="text-ink-secondary">
                          {isAr ? 'المرشد:' : 'Guide:'}
                        </strong>{' '}
                        {dep.guideName || '—'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 bg-surface-subtle rounded-xl px-3 py-2 border border-line">
                      <FiMapPin className="w-3.5 h-3.5 text-brand shrink-0" />
                      <span className="truncate">
                        {dep.meetingPoint || '—'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Visual Occupancy Bar */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-ink-secondary">
                      {isAr ? 'نسبة الإشغال' : 'Occupancy'}:{' '}
                      <span className="text-ink">
                        {booked} {isAr ? 'محجوز' : 'booked'}
                        {held > 0
                          ? ` + ${held} ${isAr ? 'معلّق' : 'held'}`
                          : ''}{' '}
                        / {totalCap}
                      </span>
                    </span>
                    <span className="font-bold text-brand">
                      {occupancyPct}% · {available}{' '}
                      {isAr ? 'متبقي' : 'left'}
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-surface-subtle overflow-hidden border border-line">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        dep.status === 'cancelled'
                          ? 'bg-ink-faint'
                          : occupancyPct >= 90
                          ? 'bg-brand'
                          : 'bg-secondary'
                      }`}
                      style={{ width: `${Math.min(100, occupancyPct)}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <AnimatePresence>
        {showModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          >
            <motion.div
              initial={{ scale: 0.95, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 12 }}
              className="editorial-card rounded-3xl p-6 md:p-7 w-full max-w-xl my-8"
            >
              <div className="flex items-center justify-between mb-5">
                <h3 className="text-xl font-display font-bold text-ink">
                  {editingDep
                    ? isAr
                      ? 'تعديل موعد المغادرة'
                      : 'Edit Scheduled Departure'
                    : isAr
                    ? 'إضافة موعد مغادرة جديد'
                    : 'Schedule New Departure'}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    setEditingDep(null);
                  }}
                  className="w-8 h-8 rounded-full editorial-pill flex items-center justify-center cursor-pointer"
                >
                  <FiX />
                </button>
              </div>

              <form onSubmit={handleSave} className="space-y-4">
                <div>
                  <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1 block">
                    {isAr ? 'الرحلة' : 'Tour'}
                  </label>
                  <select
                    value={form.tourId}
                    disabled={Boolean(editingDep)}
                    onChange={(e) => {
                      const nextTour = tourMap.get(e.target.value);
                      setForm((prev) => ({
                        ...prev,
                        tourId: e.target.value,
                        totalCapacity:
                          Number(nextTour?.totalSeats) || prev.totalCapacity,
                        meetingPoint: nextTour
                          ? `${nextTour.city || nextTour.location || 'City Center'} — Sonny Travel Lounge`
                          : prev.meetingPoint,
                      }));
                    }}
                    className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm disabled:opacity-60"
                  >
                    <option value="" className="bg-surface-card text-ink">
                      {isAr ? 'اختر رحلة...' : 'Select a tour...'}
                    </option>
                    {tours.map((tour) => (
                      <option key={tour.id} value={tour.id} className="bg-surface-card text-ink">
                        {tour.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1 block">
                      {isAr ? 'تاريخ البداية' : 'Start Date'}
                    </label>
                    <input
                      type="date"
                      required
                      value={form.startDate}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, startDate: e.target.value }))
                      }
                      className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1 block">
                      {isAr ? 'تاريخ النهاية' : 'End Date'}
                    </label>
                    <input
                      type="date"
                      value={form.endDate}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, endDate: e.target.value }))
                      }
                      className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1 block">
                      {isAr ? 'اسم المرشد السياحي' : 'Lead Guide Name'}
                    </label>
                    <input
                      type="text"
                      required
                      value={form.guideName}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, guideName: e.target.value }))
                      }
                      placeholder="Elena Papadopoulos"
                      className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1 block">
                      {isAr ? 'الحالة' : 'Status'}
                    </label>
                    <select
                      value={form.status === 'cancelled' ? 'cancelled' : 'open'}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, status: e.target.value }))
                      }
                      className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm"
                    >
                      <option value="open" className="bg-surface-card text-ink">
                        {isAr ? 'مفتوح (تلقائي حسب المقاعد)' : 'Active (Auto from seats)'}
                      </option>
                      <option value="cancelled" className="bg-surface-card text-ink">
                        {isAr ? 'ملغي' : 'Cancelled'}
                      </option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1 block">
                      {isAr ? 'السعة الإجمالية (مقاعد)' : 'Total Capacity (Seats)'}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      required
                      value={form.totalCapacity}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          totalCapacity: Number(e.target.value),
                        }))
                      }
                      className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1 block">
                      {isAr ? 'معامل السعر الموسمي (0.5 - 3.0)' : 'Seasonal Multiplier (0.5x – 3.0x)'}
                    </label>
                    <input
                      type="number"
                      min={0.5}
                      max={3.0}
                      step={0.05}
                      required
                      value={form.priceMultiplier}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          priceMultiplier: Number(e.target.value),
                        }))
                      }
                      className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1 block">
                    {isAr ? 'نقطة التجمع' : 'Meeting Point'}
                  </label>
                  <input
                    type="text"
                    value={form.meetingPoint}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, meetingPoint: e.target.value }))
                    }
                    placeholder="City Center — Sonny Travel Private Lounge"
                    className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm"
                  />
                </div>

                <div className="flex gap-3 pt-4 border-t border-line">
                  <button
                    type="button"
                    onClick={() => {
                      setShowModal(false);
                      setEditingDep(null);
                    }}
                    className="flex-1 py-2.5 rounded-full editorial-pill text-sm font-medium cursor-pointer"
                  >
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 py-2.5 rounded-full btn-premium text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <FiSave />
                    {saving
                      ? isAr
                        ? 'جاري الحفظ...'
                        : 'Saving...'
                      : editingDep
                      ? isAr
                        ? 'حفظ التغييرات'
                        : 'Update Departure'
                      : isAr
                      ? 'إنشاء الموعد'
                      : 'Create Departure'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
