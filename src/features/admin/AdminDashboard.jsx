import { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FiPlus,
  FiEdit2,
  FiTrash2,
  FiMap,
  FiDollarSign,
  FiX,
  FiSave,
  FiCalendar,
  FiMail,
  FiCheck,
  FiImage,
  FiRefreshCw,
  FiSearch,
  FiUsers,
  FiShield,
  FiTag,
  FiActivity,
  FiCheckCircle,
  FiCompass,
  FiExternalLink,
  FiClipboard,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import AnimatedSection from '@shared/components/AnimatedSection';
import SmartImage from '@shared/components/SmartImage';
import { LoadingSpinner } from '@shared/components/Loading';
import { firestoreService } from '@core/firebase/firestore';
import { wikiMediaApi } from '@core/api/wikiMediaApi';
import { syncLiveToursCatalog } from '@core/api/catalogSyncService';
import { useDestinationStore } from '@core/stores/destinationStore';
import { useCurrencyStore } from '@core/stores/currencyStore';
import { useI18nStore } from '@core/i18n/useI18nStore';
import { validateTourInput, getEffectiveUnitPrice } from '@core/utils/pricing';
import DeparturesManager from './components/DeparturesManager';
import ManifestView from './components/ManifestView';
import CheckInScanner from './components/CheckInScanner';
import PromoManager from './components/PromoManager';
import AuditLogView from './components/AuditLogView';

const CONTINENTS = ['Europe', 'Asia', 'Africa', 'North America', 'South America', 'Oceania'];
const CATEGORIES = ['Cultural', 'Adventure', 'Beach', 'Luxury', 'Wellness'];
const ACTIVE_REVENUE_STATUSES = new Set(['confirmed', 'checked_in', 'completed']);
const BOOKING_STATUS_FILTERS = ['all', 'confirmed', 'checked_in', 'completed', 'no_show', 'cancelled'];

const DEFAULT_FORM = {
  title: '',
  location: '',
  country: '',
  city: '',
  continent: 'Europe',
  category: 'Cultural',
  price: 1500,
  afterDiscount: 0,
  duration: '5 Days / 4 Nights',
  description: '',
  image: '',
  rating: 4.8,
  reviews: 0,
  seatsLeft: 20,
  totalSeats: 20,
  featured: false,
  includesText: '',
  itineraryText: '',
  galleryText: '',
};

const toLines = (text) =>
  String(text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

function formatShortDate(iso, lang) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getBookingStatusBadge(status, isAr) {
  switch (status) {
    case 'confirmed':
      return {
        label: isAr ? 'مؤكد' : 'Confirmed',
        cls: 'bg-secondary-soft text-secondary border border-secondary/20',
      };
    case 'checked_in':
      return {
        label: isAr ? 'تم التسجيل' : 'Checked In',
        cls: 'bg-brand-soft text-brand border border-brand/25',
      };
    case 'completed':
      return {
        label: isAr ? 'مكتمل' : 'Completed',
        cls: 'bg-secondary-soft text-secondary border border-secondary/35',
      };
    case 'no_show':
      return {
        label: isAr ? 'لم يحضر' : 'No-Show',
        cls: 'bg-surface-subtle text-ink-secondary border border-line-strong',
      };
    case 'cancelled':
      return {
        label: isAr ? 'ملغي' : 'Cancelled',
        cls: 'bg-red-500/12 text-red-600 dark:text-red-400 border border-red-500/25',
      };
    default:
      return {
        label: status || 'Confirmed',
        cls: 'bg-surface-subtle text-ink-muted border border-line',
      };
  }
}

function getCheckInLabel(status, isAr) {
  switch (status) {
    case 'checked_in':
      return { label: isAr ? 'وصل ✓' : 'Checked In', cls: 'text-secondary font-bold' };
    case 'completed':
      return { label: isAr ? 'رحلة مكتملة ✓' : 'Completed', cls: 'text-brand font-bold' };
    case 'no_show':
      return { label: isAr ? 'عدم حضور' : 'No-Show', cls: 'text-ink-muted font-semibold' };
    case 'cancelled':
      return { label: isAr ? 'ملغي' : 'Cancelled', cls: 'text-red-600 dark:text-red-400 font-semibold' };
    default:
      return { label: isAr ? 'بانتظار الوصول' : 'Pending', cls: 'text-ink-secondary font-medium' };
  }
}

export default function AdminDashboard() {
  const { tours, toursLoading } = useDestinationStore();
  const formatPrice = useCurrencyStore((s) => s.formatPrice);
  const t = useI18nStore((s) => s.t);
  const lang = useI18nStore((s) => s.lang);
  const isAr = lang === 'ar';

  const [bookings, setBookings] = useState([]);
  const [messages, setMessages] = useState([]);
  const [departures, setDepartures] = useState([]);
  const [promoCount, setPromoCount] = useState(0);

  const [showForm, setShowForm] = useState(false);
  const [editingTour, setEditingTour] = useState(null);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [fetchingImg, setFetchingImg] = useState(false);
  const [syncingLive, setSyncingLive] = useState(false);
  const [syncProgress, setSyncProgress] = useState(null);

  const [tourFilter, setTourFilter] = useState('');
  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingStatusFilter, setBookingStatusFilter] = useState('all');
  const [activeTab, setActiveTab] = useState('tours');

  useEffect(() => {
    const unsubBookings = firestoreService.onSnapshot('bookings', (data) => {
      const sorted = [...data].sort(
        (a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)
      );
      setBookings(sorted);
    });

    const unsubMessages = firestoreService.onSnapshot('messages', (data) => {
      const sorted = [...data].sort(
        (a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)
      );
      setMessages(sorted);
    });

    const unsubDepartures = firestoreService.onSnapshot('departures', (data) => {
      const sorted = [...data].sort((a, b) =>
        String(a.startDate || '').localeCompare(String(b.startDate || ''))
      );
      setDepartures(sorted);
    });

    const unsubPromos = firestoreService.onSnapshot('promoCodes', (data) => {
      setPromoCount(data.filter((p) => p.active !== false).length);
    });

    return () => {
      unsubBookings();
      unsubMessages();
      unsubDepartures();
      unsubPromos();
    };
  }, []);

  const handleDeparturesChange = useCallback((list) => {
    if (Array.isArray(list)) {
      setDepartures(list);
    }
  }, []);

  const analytics = useMemo(() => {
    const activeBookings = bookings.filter((b) => ACTIVE_REVENUE_STATUSES.has(b.status));
    const confirmedBookings = bookings.filter((b) => b.status === 'confirmed');
    const checkedInCount = bookings.filter(
      (b) => b.status === 'checked_in' || b.status === 'completed'
    ).length;
    const totalRevenue = activeBookings.reduce(
      (sum, b) => sum + (Number(b.pricing?.total) || 0),
      0
    );
    const avgOrder = activeBookings.length ? totalRevenue / activeBookings.length : 0;

    const activeDeparturesCount = departures.filter(
      (d) => d.status !== 'cancelled'
    ).length;

    const totalSeats = tours.reduce((sum, item) => sum + (Number(item.totalSeats) || 0), 0);
    const seatsLeft = tours.reduce((sum, item) => sum + (Number(item.seatsLeft) || 0), 0);
    const occupancy = totalSeats > 0 ? Math.round(((totalSeats - seatsLeft) / totalSeats) * 100) : 0;

    const avgRating = tours.length
      ? (tours.reduce((sum, item) => sum + (Number(item.rating) || 0), 0) / tours.length).toFixed(1)
      : '0.0';

    const unreadMessages = messages.filter((m) => !m.read).length;

    return {
      activeBookingsCount: activeBookings.length,
      confirmedCount: confirmedBookings.length,
      checkedInCount,
      activeDeparturesCount,
      totalRevenue,
      avgOrder,
      occupancy,
      avgRating,
      unreadMessages,
    };
  }, [tours, bookings, messages, departures]);

  const statCards = [
    {
      icon: FiMap,
      label: t('admin.stats.totalTours'),
      value: tours.length,
      color: 'text-brand',
      bg: 'bg-brand-soft',
    },
    {
      icon: FiCompass,
      label: isAr ? 'مواعيد نشطة' : 'Active Departures',
      value: analytics.activeDeparturesCount,
      color: 'text-secondary',
      bg: 'bg-secondary-soft',
    },
    {
      icon: FiCalendar,
      label: t('admin.stats.totalBookings'),
      value: analytics.activeBookingsCount,
      color: 'text-brand',
      bg: 'bg-brand-soft',
    },
    {
      icon: FiCheckCircle,
      label: isAr ? 'تم تسجيل وصولهم' : 'Checked-In',
      value: analytics.checkedInCount,
      color: 'text-secondary',
      bg: 'bg-secondary-soft',
    },
    {
      icon: FiDollarSign,
      label: t('admin.stats.totalRevenue'),
      value: formatPrice(analytics.totalRevenue),
      color: 'text-gold',
      bg: 'bg-brand-soft',
    },
    {
      icon: FiMail,
      label: t('admin.stats.unreadMessages'),
      value: `${analytics.unreadMessages}/${messages.length}`,
      color: 'text-brand',
      bg: 'bg-brand-soft',
    },
  ];

  const opsTabs = [
    {
      id: 'tours',
      label: isAr ? 'الرحلات' : 'Tours',
      icon: FiMap,
      badge: tours.length,
    },
    {
      id: 'departures',
      label: isAr ? 'المواعيد' : 'Departures',
      icon: FiCalendar,
      badge: analytics.activeDeparturesCount,
    },
    {
      id: 'manifests',
      label: isAr ? 'الكشوفات' : 'Manifests',
      icon: FiUsers,
      badge: analytics.activeBookingsCount,
    },
    {
      id: 'checkin',
      label: isAr ? 'مسح QR' : 'QR Check-In',
      icon: FiShield,
      badge: analytics.confirmedCount,
    },
    {
      id: 'bookings',
      label: isAr ? 'الحجوزات' : 'Bookings',
      icon: FiClipboard,
      badge: bookings.length,
    },
    {
      id: 'promos',
      label: isAr ? 'أكواد الخصم' : 'Promo Codes',
      icon: FiTag,
      badge: promoCount,
    },
    {
      id: 'audit',
      label: isAr ? 'سجل التدقيق' : 'Audit Log',
      icon: FiActivity,
      badge: null,
    },
    {
      id: 'messages',
      label: isAr ? 'الرسائل' : 'Messages',
      icon: FiMail,
      badge: analytics.unreadMessages,
    },
  ];

  const openCreateModal = () => {
    setEditingTour(null);
    setForm(DEFAULT_FORM);
    setShowForm(true);
  };

  const handleEdit = (tour) => {
    setEditingTour(tour);
    setForm({
      title: tour.title || '',
      location: tour.location || '',
      country: tour.country || '',
      city: tour.city || '',
      continent: tour.continent || 'Europe',
      category: tour.category || 'Cultural',
      price: Number(tour.price) || 0,
      afterDiscount: Number(tour.afterDiscount) || 0,
      duration: tour.duration || '',
      description: tour.description || '',
      image: tour.image || '',
      rating: Number(tour.rating) || 4.8,
      reviews: Number(tour.reviews) || 0,
      seatsLeft: Number(tour.seatsLeft) || 0,
      totalSeats: Number(tour.totalSeats) || 20,
      featured: Boolean(tour.featured),
      includesText: Array.isArray(tour.includes) ? tour.includes.join('\n') : '',
      itineraryText: Array.isArray(tour.itinerary) ? tour.itinerary.join('\n') : '',
      galleryText: Array.isArray(tour.gallery) ? tour.gallery.join('\n') : '',
    });
    setShowForm(true);
  };

  const handleAutoFetchImage = async () => {
    const query = form.city || form.country || form.location || form.title;
    if (!query.trim()) {
      toast.error(t('admin.form.validationRequired'));
      return;
    }
    setFetchingImg(true);
    try {
      const url = await wikiMediaApi.getDestinationPhoto(query);
      if (url) {
        setForm((prev) => ({ ...prev, image: url }));
        toast.success(isAr ? 'تم جلب الصورة من ويكيميديا!' : 'Photo loaded from Wikimedia!');
      } else {
        toast.error(
          isAr ? 'لم يتم العثور على صورة لهذا الموقع.' : 'No Wikimedia photo found for this location.'
        );
      }
    } finally {
      setFetchingImg(false);
    }
  };

  const handleSave = async () => {
    const validation = validateTourInput(form);
    if (!validation.valid) {
      if (validation.errors.includes('afterDiscount')) {
        toast.error(t('admin.form.validationDiscount'));
      } else if (validation.errors.includes('seatsLeft')) {
        toast.error(t('admin.form.validationSeats'));
      } else {
        toast.error(t('admin.form.validationRequired'));
      }
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        location: form.location.trim(),
        country: form.country.trim(),
        city: form.city.trim(),
        continent: form.continent,
        category: form.category,
        price: Number(form.price),
        afterDiscount: Number(form.afterDiscount) > 0 ? Number(form.afterDiscount) : null,
        duration: form.duration.trim(),
        description: form.description.trim(),
        image: form.image.trim(),
        rating: Number(form.rating) || 4.8,
        reviews: Number(form.reviews) || 0,
        seatsLeft: Number(form.seatsLeft),
        totalSeats: Number(form.totalSeats),
        featured: Boolean(form.featured),
        includes: toLines(form.includesText),
        itinerary: toLines(form.itineraryText),
        gallery: toLines(form.galleryText),
      };

      if (editingTour) {
        await firestoreService.update('tours', editingTour.id, payload);
        toast.success(t('admin.form.updated'));
      } else {
        await firestoreService.add('tours', payload);
        toast.success(t('admin.form.saved'));
      }

      setShowForm(false);
      setEditingTour(null);
      setForm(DEFAULT_FORM);
    } catch (error) {
      toast.error(error.message || 'Failed to save tour');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTour = async (id) => {
    if (!window.confirm(t('admin.form.deleteConfirm'))) return;
    try {
      await firestoreService.delete('tours', id);
      toast.success(t('admin.form.deleted'));
    } catch (error) {
      toast.error(error.message || 'Failed to delete tour');
    }
  };

  const handleMarkMessageRead = async (id) => {
    try {
      await firestoreService.update('messages', id, { read: true });
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handleDeleteMessage = async (id) => {
    try {
      await firestoreService.delete('messages', id);
    } catch (error) {
      toast.error(error.message);
    }
  };

  const filteredAdminTours = useMemo(() => {
    const q = tourFilter.trim().toLowerCase();
    if (!q) return tours;
    return tours.filter(
      (tour) =>
        tour.title?.toLowerCase().includes(q) ||
        tour.location?.toLowerCase().includes(q) ||
        tour.country?.toLowerCase().includes(q) ||
        tour.continent?.toLowerCase().includes(q) ||
        tour.category?.toLowerCase().includes(q)
    );
  }, [tours, tourFilter]);

  const filteredBookings = useMemo(() => {
    const q = bookingSearch.trim().toLowerCase();
    return bookings.filter((b) => {
      if (bookingStatusFilter !== 'all' && b.status !== bookingStatusFilter) {
        return false;
      }
      if (q) {
        const hay = [
          b.bookingRef,
          b.id,
          b.tourTitle,
          b.userId,
          b.packageTier,
          b.cardholderName || b.payment?.cardholderName,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bookings, bookingStatusFilter, bookingSearch]);

  const handleSyncLiveTours = async () => {
    setSyncingLive(true);
    setSyncProgress({ completed: 0, total: 60, synced: 0, currentTitle: 'Initializing...' });
    try {
      const result = await syncLiveToursCatalog({
        onProgress: (progress) => setSyncProgress(progress),
      });
      toast.success(
        `Synced ${result.synced}/${result.total} live iconic tours from Wikipedia & REST Countries into Firestore!`
      );
      if (result.failed > 0) {
        toast.error(`${result.failed} tours could not be synced.`);
      }
    } catch (error) {
      toast.error(error.message || 'Failed to sync tours to Firestore');
    } finally {
      setSyncingLive(false);
      setSyncProgress(null);
    }
  };

  return (
    <div className="min-h-screen pt-28 pb-20 px-4">
      <div className="max-w-7xl mx-auto">
        <AnimatedSection>
          <div className="flex flex-wrap items-center justify-between gap-4 mb-8 print:hidden">
            <div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-brand mb-1">
                <FiCompass className="w-3.5 h-3.5" />
                {isAr
                  ? 'مركز العمليات والتوجيه الميداني'
                  : 'Operations & Dispatch Command Center'}
              </span>
              <h1 className="text-3xl font-display font-bold text-ink">{t('admin.title')}</h1>
              <p className="text-ink-muted text-sm">{t('admin.subtitle')}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={syncingLive}
                onClick={handleSyncLiveTours}
                className="editorial-pill px-4 py-3 rounded-full text-sm font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <FiRefreshCw className={`text-brand ${syncingLive ? 'animate-spin' : ''}`} />
                {syncingLive && syncProgress
                  ? `Syncing ${syncProgress.completed}/${syncProgress.total}...`
                  : syncingLive
                  ? 'Syncing Live APIs...'
                  : isAr
                  ? 'مزامنة الكتالوج الحي'
                  : 'Sync Live Tours'}
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="btn-premium px-5 py-3 rounded-full font-semibold text-sm flex items-center gap-2 cursor-pointer"
              >
                <FiPlus /> {t('admin.addTrip')}
              </button>
            </div>
          </div>
        </AnimatedSection>

        {/* Live Sync Progress Banner */}
        {syncingLive && syncProgress && (
          <div className="editorial-card rounded-2xl p-4 mb-6 border-brand/40 print:hidden">
            <div className="flex items-center justify-between text-xs font-semibold text-ink mb-2">
              <span>
                Syncing live catalog: <span className="text-brand">{syncProgress.currentTitle}</span>
              </span>
              <span>
                {syncProgress.synced} synced · {syncProgress.completed}/{syncProgress.total}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-surface-subtle overflow-hidden">
              <div
                className="h-full bg-brand transition-all duration-300"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((syncProgress.completed / Math.max(1, syncProgress.total)) * 100)
                  )}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Live Operations KPI Header */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5 mb-4 print:hidden">
          {statCards.map((s, i) => (
            <AnimatedSection key={s.label} delay={i * 0.04} variant="scale">
              <div className="editorial-card rounded-2xl p-4 h-full">
                <div className={`w-9 h-9 rounded-xl ${s.bg} flex items-center justify-center mb-2.5`}>
                  <s.icon className={`w-4 h-4 ${s.color}`} />
                </div>
                <div className="text-xl font-display font-bold text-ink truncate">{s.value}</div>
                <div className="text-[11px] text-ink-muted mt-0.5 truncate">{s.label}</div>
              </div>
            </AnimatedSection>
          ))}
        </div>

        {/* Micro-Analytics Strip */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-ink-muted bg-surface-subtle border border-line rounded-2xl px-4 py-2.5 mb-6 print:hidden">
          <span>
            {t('admin.avgOrder')}:{' '}
            <strong className="text-ink">{formatPrice(analytics.avgOrder)}</strong>
          </span>
          <span>
            {t('admin.occupancy')}:{' '}
            <strong className="text-ink">{analytics.occupancy}%</strong>
          </span>
          <span>
            {t('admin.avgRating')}:{' '}
            <strong className="text-gold">{analytics.avgRating} ★</strong>
          </span>
        </div>

        {/* Responsive Horizontal Operations Navigation Tabs */}
        <div className="overflow-x-auto scrollbar-hide mb-6 print:hidden">
          <div className="inline-flex min-w-full sm:min-w-0 items-center gap-1.5 p-1.5 bg-surface-subtle border border-line rounded-2xl">
            {opsTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                    isActive
                      ? 'bg-brand text-brand-fg shadow-sm'
                      : 'text-ink-muted hover:text-ink hover:bg-surface/60'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                  {tab.badge !== null && tab.badge !== undefined && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isActive
                          ? 'bg-black/15 text-brand-fg'
                          : 'bg-surface border border-line text-ink-secondary'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab 1: Tours CRUD */}
        {activeTab === 'tours' && (
          toursLoading ? (
            <LoadingSpinner />
          ) : tours.length === 0 ? (
            <div className="editorial-card rounded-2xl p-10 text-center text-ink-muted">
              {t('admin.noTours')}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="relative max-w-md">
                <FiSearch className="absolute start-4 top-1/2 -translate-y-1/2 text-ink-muted" />
                <input
                  type="text"
                  value={tourFilter}
                  onChange={(e) => setTourFilter(e.target.value)}
                  placeholder={
                    isAr
                      ? 'ابحث بالاسم، المدينة، الدولة، القارة...'
                      : 'Filter tours by title, city, country, continent...'
                  }
                  className="w-full editorial-input rounded-full ps-11 pe-4 py-2.5 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 gap-3">
                {filteredAdminTours.map((tour, i) => (
                  <motion.div
                    key={tour.id}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: Math.min(i * 0.015, 0.2) }}
                    className="editorial-card rounded-2xl p-4 flex flex-col md:flex-row items-center gap-4"
                  >
                    <SmartImage
                      src={tour.image}
                      alt={tour.title}
                      fallbackQuery={tour.city || tour.country || tour.title}
                      className="w-full md:w-20 h-16 object-cover rounded-xl shrink-0"
                    />
                    <div className="flex-1 min-w-0 text-center md:text-start">
                      <h3 className="text-sm font-bold text-ink truncate">{tour.title}</h3>
                      <p className="text-xs text-ink-muted">
                        {tour.location} · {tour.category} · {tour.continent}
                      </p>
                    </div>
                    <div className="text-center md:text-end">
                      <p className="text-sm font-bold text-brand">
                        {formatPrice(getEffectiveUnitPrice(tour))}
                      </p>
                      <p className="text-xs text-ink-muted">
                        {tour.seatsLeft}/{tour.totalSeats} {t('detail.seats')}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        aria-label="Edit tour"
                        onClick={() => handleEdit(tour)}
                        className="w-9 h-9 rounded-full editorial-pill flex items-center justify-center text-brand cursor-pointer"
                      >
                        <FiEdit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Delete tour"
                        onClick={() => handleDeleteTour(tour.id)}
                        className="w-9 h-9 rounded-full bg-red-500/10 flex items-center justify-center text-red-600 dark:text-red-400 hover:bg-red-500/20 cursor-pointer"
                      >
                        <FiTrash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          )
        )}

        {/* Tab 2: Departures Manager */}
        {activeTab === 'departures' && (
          <DeparturesManager
            tours={tours}
            onDeparturesChange={handleDeparturesChange}
          />
        )}

        {/* Tab 3: Passenger Manifests */}
        {activeTab === 'manifests' && (
          <ManifestView
            tours={tours}
            bookings={bookings}
            departures={departures}
          />
        )}

        {/* Tab 4: QR Check-In Scanner */}
        {activeTab === 'checkin' && (
          <CheckInScanner bookings={bookings} departures={departures} />
        )}

        {/* Tab 5: Upgraded Bookings Table */}
        {activeTab === 'bookings' && (
          <div className="space-y-4">
            <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
              <div className="relative max-w-md flex-1">
                <FiSearch className="absolute start-4 top-1/2 -translate-y-1/2 text-ink-muted" />
                <input
                  type="text"
                  value={bookingSearch}
                  onChange={(e) => setBookingSearch(e.target.value)}
                  placeholder={
                    isAr
                      ? 'ابحث برقم الحجز، اسم الرحلة، العميل...'
                      : 'Search by booking ref, tour, guest, tier...'
                  }
                  className="w-full editorial-input rounded-full ps-11 pe-4 py-2 text-xs"
                />
              </div>

              <div className="flex flex-wrap gap-1.5 bg-surface-subtle border border-line rounded-full p-1">
                {BOOKING_STATUS_FILTERS.map((st) => {
                  const label =
                    st === 'all'
                      ? isAr
                        ? 'الكل'
                        : 'All'
                      : getBookingStatusBadge(st, isAr).label;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setBookingStatusFilter(st)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                        bookingStatusFilter === st
                          ? 'bg-brand text-brand-fg shadow-sm'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredBookings.length === 0 ? (
              <div className="editorial-card rounded-2xl p-10 text-center text-ink-muted">
                {t('admin.noBookings')}
              </div>
            ) : (
              <div className="editorial-card rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-start border-collapse">
                    <thead>
                      <tr className="bg-surface-subtle border-b border-line text-[11px] uppercase tracking-wider text-ink-muted">
                        <th className="py-3 px-4 text-start font-semibold">
                          {isAr ? 'المرجع والرحلة' : 'Ref & Tour'}
                        </th>
                        <th className="py-3 px-4 text-start font-semibold">
                          {isAr ? 'الحالة' : 'Status'}
                        </th>
                        <th className="py-3 px-4 text-start font-semibold">
                          {isAr ? 'الباقة' : 'Package Tier'}
                        </th>
                        <th className="py-3 px-4 text-start font-semibold">
                          {isAr ? 'المسافرون' : 'Guests'}
                        </th>
                        <th className="py-3 px-4 text-start font-semibold">
                          {isAr ? 'الدفع' : 'Payment'}
                        </th>
                        <th className="py-3 px-4 text-start font-semibold">
                          {isAr ? 'تسجيل الوصول' : 'Check-In'}
                        </th>
                        <th className="py-3 px-4 text-end font-semibold">
                          {isAr ? 'التذكرة' : 'Ticket'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line text-xs">
                      {filteredBookings.map((b) => {
                        const statusBadge = getBookingStatusBadge(b.status, isAr);
                        const checkInfo = getCheckInLabel(b.status, isAr);
                        const travelerCount = b.totalTravelers || b.guests || 1;
                        return (
                          <tr
                            key={b.id}
                            className="hover:bg-surface-subtle/60 transition-colors"
                          >
                            <td className="py-3.5 px-4">
                              <div className="font-bold text-ink truncate max-w-[240px]">
                                {b.tourTitle}
                              </div>
                              <div className="text-[11px] text-ink-muted font-mono mt-0.5">
                                {b.bookingRef || b.id.slice(0, 12)} ·{' '}
                                <span className="font-sans">
                                  {formatShortDate(b.checkIn, lang)}
                                </span>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${statusBadge.cls}`}
                              >
                                {statusBadge.label}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span className="px-2.5 py-0.5 rounded-full bg-brand-soft text-brand text-[11px] font-semibold capitalize">
                                {b.packageTier || 'standard'}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap text-ink-secondary font-medium">
                              {travelerCount} {t('profile.guestsLabel')}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <div className="font-bold text-brand">
                                {formatPrice(b.pricing?.total || 0, { decimals: 2 })}
                              </div>
                              <div className="text-[10px] uppercase font-semibold text-ink-muted">
                                {b.paymentStatus || 'paid'}
                                {b.paymentBrand ? ` · ${b.paymentBrand}` : ''}
                                {b.paymentLast4 || b.payment?.last4
                                  ? ` •••• ${b.paymentLast4 || b.payment?.last4}`
                                  : ''}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span className={checkInfo.cls}>{checkInfo.label}</span>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap text-end">
                              <Link
                                to={`/bookings/${b.id}`}
                                className="editorial-pill px-3 py-1.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1"
                              >
                                <FiExternalLink className="w-3 h-3 text-brand" />
                                {isAr ? 'فتح' : 'View'}
                              </Link>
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
        )}

        {/* Tab 6: Promo Codes Manager */}
        {activeTab === 'promos' && <PromoManager />}

        {/* Tab 7: Audit Log */}
        {activeTab === 'audit' && <AuditLogView />}

        {/* Tab 8: Messages Inbox */}
        {activeTab === 'messages' && (
          messages.length === 0 ? (
            <div className="editorial-card rounded-2xl p-10 text-center text-ink-muted">
              {t('admin.noMessages')}
            </div>
          ) : (
            <div className="space-y-3">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`editorial-card rounded-2xl p-5 ${
                    msg.read ? 'opacity-80' : 'border-brand/50'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                    <div>
                      <h3 className="text-sm font-bold text-ink">{msg.subject}</h3>
                      <p className="text-xs text-ink-muted">
                        {msg.name} ({msg.email})
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {!msg.read && (
                        <button
                          type="button"
                          onClick={() => handleMarkMessageRead(msg.id)}
                          className="px-3 py-1 rounded-full bg-secondary-soft text-secondary text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <FiCheck /> {t('admin.markRead')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteMessage(msg.id)}
                        className="px-3 py-1 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-semibold hover:bg-red-500/20 cursor-pointer"
                      >
                        {t('admin.deleteMsg')}
                      </button>
                    </div>
                  </div>
                  <p className="text-sm text-ink-secondary leading-relaxed">{msg.message}</p>
                </div>
              ))}
            </div>
          )
        )}
      </div>

      {/* Add / Edit Tour Modal */}
      <AnimatePresence>
        {showForm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          >
            <motion.div
              initial={{ scale: 0.95, y: 16 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 16 }}
              className="editorial-card rounded-3xl p-6 md:p-8 w-full max-w-2xl max-h-[90vh] overflow-y-auto my-8"
            >
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-display font-bold text-ink">
                  {editingTour ? t('admin.form.editTitle') : t('admin.form.addTitle')}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setEditingTour(null);
                  }}
                  className="w-8 h-8 rounded-full editorial-pill flex items-center justify-center cursor-pointer"
                >
                  <FiX />
                </button>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[
                    { key: 'title', label: t('admin.form.title'), type: 'text' },
                    { key: 'location', label: t('admin.form.location'), type: 'text' },
                    { key: 'country', label: t('admin.form.country'), type: 'text' },
                    { key: 'city', label: t('admin.form.city'), type: 'text' },
                    { key: 'duration', label: t('admin.form.duration'), type: 'text' },
                    { key: 'price', label: t('admin.form.price'), type: 'number' },
                    { key: 'afterDiscount', label: t('admin.form.afterDiscount'), type: 'number' },
                    { key: 'totalSeats', label: t('admin.form.totalSeats'), type: 'number' },
                    { key: 'seatsLeft', label: t('admin.form.seatsLeft'), type: 'number' },
                  ].map((f) => (
                    <div key={f.key}>
                      <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1 block">
                        {f.label}
                      </label>
                      <input
                        type={f.type}
                        value={form[f.key] ?? ''}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            [f.key]: f.type === 'number' ? Number(e.target.value) : e.target.value,
                          })
                        }
                        className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm"
                      />
                    </div>
                  ))}

                  <div>
                    <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1 block">
                      {t('admin.form.continent')}
                    </label>
                    <select
                      value={form.continent}
                      onChange={(e) => setForm({ ...form, continent: e.target.value })}
                      className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm"
                    >
                      {CONTINENTS.map((c) => (
                        <option key={c} value={c} className="bg-surface-card text-ink">
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1 block">
                      {t('admin.form.category')}
                    </label>
                    <select
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                      className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c} className="bg-surface-card text-ink">
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider">
                      {t('admin.form.image')}
                    </label>
                    <button
                      type="button"
                      disabled={fetchingImg}
                      onClick={handleAutoFetchImage}
                      className="text-xs text-brand font-semibold hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <FiImage className="w-3.5 h-3.5" />
                      {fetchingImg ? t('admin.form.fetchingImage') : t('admin.form.fetchWikiImage')}
                    </button>
                  </div>
                  <input
                    type="url"
                    value={form.image ?? ''}
                    onChange={(e) => setForm({ ...form, image: e.target.value })}
                    placeholder="https://..."
                    className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1 block">
                    {t('admin.form.description')}
                  </label>
                  <textarea
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    rows={3}
                    className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1 block">
                      {t('admin.form.includes')}
                    </label>
                    <textarea
                      value={form.includesText}
                      onChange={(e) => setForm({ ...form, includesText: e.target.value })}
                      rows={3}
                      className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm resize-none"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1 block">
                      {t('admin.form.itinerary')}
                    </label>
                    <textarea
                      value={form.itineraryText}
                      onChange={(e) => setForm({ ...form, itineraryText: e.target.value })}
                      rows={3}
                      className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm resize-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1 block">
                    {t('admin.form.gallery')}
                  </label>
                  <textarea
                    value={form.galleryText}
                    onChange={(e) => setForm({ ...form, galleryText: e.target.value })}
                    rows={2}
                    placeholder="https://..."
                    className="w-full editorial-input rounded-xl px-4 py-2.5 text-sm resize-none"
                  />
                </div>

                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.featured}
                    onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                    className="accent-brand w-4 h-4"
                  />
                  <span className="text-sm text-ink-secondary">{t('admin.form.featured')}</span>
                </label>

                <div className="flex gap-3 pt-4 border-t border-line">
                  <button
                    type="button"
                    onClick={() => {
                      setShowForm(false);
                      setEditingTour(null);
                    }}
                    className="flex-1 py-3 rounded-full editorial-pill font-medium cursor-pointer"
                  >
                    {t('admin.form.cancel')}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSave}
                    className="flex-1 py-3 rounded-full btn-premium font-semibold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <FiSave />
                    {editingTour ? t('admin.form.update') : t('admin.form.save')}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
