import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  FiUser,
  FiUsers,
  FiMail,
  FiShield,
  FiCalendar,
  FiSave,
  FiPlus,
  FiEdit2,
  FiTrash2,
  FiX,
  FiPhone,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import AnimatedSection from '@shared/components/AnimatedSection';
import { useAuthStore } from '@core/stores/authStore';
import { useI18nStore } from '@core/i18n/useI18nStore';
import { firestoreService } from '@core/firebase/firestore';

const EMPTY_TRAVELER_FORM = {
  id: null,
  fullName: '',
  type: 'adult',
  passportOrId: '',
  dietary: 'Standard',
  emergencyContact: '',
};

const DIETARY_OPTIONS = [
  { value: 'Standard', labelEn: 'Standard', labelAr: 'قياسي' },
  { value: 'Vegetarian', labelEn: 'Vegetarian', labelAr: 'نباتي' },
  { value: 'Vegan', labelEn: 'Vegan', labelAr: 'نباتي صرف' },
  { value: 'Halal', labelEn: 'Halal', labelAr: 'حلال' },
  { value: 'Gluten-Free', labelEn: 'Gluten-Free', labelAr: 'خالٍ من الجلوتين' },
];

export default function Profile() {
  const { user, userProfile, updateDisplayName } = useAuthStore();
  const t = useI18nStore((s) => s.t);
  const lang = useI18nStore((s) => s.lang);
  const isAr = lang === 'ar';

  const [name, setName] = useState(userProfile?.name || user?.displayName || '');
  const [saving, setSaving] = useState(false);

  // Saved Travelers CRUD state
  const [travelers, setTravelers] = useState([]);
  const [loadingTravelers, setLoadingTravelers] = useState(Boolean(user?.uid));
  const [formOpen, setFormOpen] = useState(false);
  const [travelerForm, setTravelerForm] = useState(EMPTY_TRAVELER_FORM);
  const [savingTraveler, setSavingTraveler] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    if (!user?.uid) return undefined;
    let active = true;
    firestoreService
      .getUserSavedTravelers(user.uid)
      .then((list) => {
        if (!active) return;
        setTravelers(Array.isArray(list) ? list : []);
        setLoadingTravelers(false);
      })
      .catch(() => {
        if (!active) return;
        setTravelers([]);
        setLoadingTravelers(false);
      });
    return () => {
      active = false;
    };
  }, [user?.uid]);

  if (!user) return null;

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateDisplayName(name);
      toast.success(t('profile.updated'));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const openAddTraveler = () => {
    setTravelerForm(EMPTY_TRAVELER_FORM);
    setFormOpen(true);
  };

  const openEditTraveler = (item) => {
    setTravelerForm({
      id: item.id,
      fullName: item.fullName || '',
      type: item.type || 'adult',
      passportOrId: item.passportOrId || '',
      dietary: item.dietary || 'Standard',
      emergencyContact: item.emergencyContact || '',
    });
    setFormOpen(true);
  };

  const closeTravelerForm = () => {
    setFormOpen(false);
    setTravelerForm(EMPTY_TRAVELER_FORM);
  };

  const handleSaveTraveler = async (e) => {
    e.preventDefault();
    const trimmedName = travelerForm.fullName.trim();
    if (trimmedName.length < 2) {
      toast.error(
        isAr
          ? 'يرجى إدخال الاسم الكامل للمسافر (حرفان على الأقل).'
          : 'Traveler full name must be at least 2 characters.'
      );
      return;
    }

    setSavingTraveler(true);
    try {
      const saved = await firestoreService.saveUserTraveler(user.uid, {
        ...travelerForm,
        fullName: trimmedName,
      });

      setTravelers((prev) => {
        const exists = prev.some((item) => item.id === saved.id);
        const updated = exists
          ? prev.map((item) => (item.id === saved.id ? { ...item, ...saved } : item))
          : [...prev, saved];
        return updated.sort((a, b) =>
          String(a.fullName || '').localeCompare(String(b.fullName || ''))
        );
      });

      toast.success(
        travelerForm.id
          ? isAr
            ? 'تم تحديث بيانات المسافر بنجاح.'
            : 'Saved traveler updated.'
          : isAr
          ? 'تم حفظ ملف المسافر بنجاح.'
          : 'Traveler profile saved.'
      );
      closeTravelerForm();
    } catch (err) {
      toast.error(
        err?.message || (isAr ? 'تعذر حفظ بيانات المسافر.' : 'Failed to save traveler profile.')
      );
    } finally {
      setSavingTraveler(false);
    }
  };

  const handleDeleteTraveler = async (travelerId) => {
    if (!travelerId || deletingId) return;
    setDeletingId(travelerId);
    try {
      await firestoreService.deleteUserTraveler(user.uid, travelerId);
      setTravelers((prev) => prev.filter((item) => item.id !== travelerId));
      if (travelerForm.id === travelerId) {
        closeTravelerForm();
      }
      toast.success(isAr ? 'تم حذف المسافر المحفوظ.' : 'Saved traveler removed.');
    } catch (err) {
      toast.error(
        err?.message || (isAr ? 'تعذر حذف المسافر.' : 'Failed to remove saved traveler.')
      );
    } finally {
      setDeletingId(null);
    }
  };

  const getTypeLabel = (type) => {
    if (type === 'child') return isAr ? 'طفل' : 'Child';
    if (type === 'infant') return isAr ? 'رضيع' : 'Infant';
    return isAr ? 'بالغ' : 'Adult';
  };

  return (
    <div className="min-h-screen pt-28 pb-16 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <AnimatedSection>
          <div className="editorial-card rounded-3xl p-8 text-center">
            <div className="w-24 h-24 mx-auto mb-4 rounded-full avatar-editorial flex items-center justify-center text-3xl font-bold">
              {(userProfile?.name || user.displayName || user.email || 'U')[0].toUpperCase()}
            </div>
            <h1 className="text-2xl font-display font-bold text-ink">
              {userProfile?.name || user.displayName || 'Traveler'}
            </h1>
            <p className="text-ink-muted text-sm">{user.email}</p>
            <span className="inline-block mt-3 px-3 py-1 rounded-full bg-brand-soft text-xs text-brand font-semibold capitalize">
              {userProfile?.role || 'user'}
            </span>
          </div>
        </AnimatedSection>

        <AnimatedSection delay={0.08}>
          <form onSubmit={handleSave} className="editorial-card rounded-2xl p-6 space-y-4">
            <h3 className="text-lg font-display font-bold text-ink mb-2">
              {t('profile.accountDetails')}
            </h3>

            <div className="p-3.5 rounded-xl bg-surface-subtle border border-line space-y-2">
              <label className="text-xs text-ink-muted flex items-center gap-2 font-medium">
                <FiUser className="text-brand" /> {t('profile.name')}
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full editorial-input rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div className="flex items-center gap-3 p-3.5 rounded-xl bg-surface-subtle border border-line">
              <FiMail className="text-brand" />
              <div>
                <p className="text-xs text-ink-muted">{t('profile.email')}</p>
                <p className="text-ink text-sm font-medium">{user.email}</p>
              </div>
            </div>

            <div className="flex items-center gap-3 p-3.5 rounded-xl bg-surface-subtle border border-line">
              <FiShield className="text-brand" />
              <div>
                <p className="text-xs text-ink-muted">{t('profile.role')}</p>
                <p className="text-ink text-sm font-medium capitalize">
                  {userProfile?.role || 'user'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 p-3.5 rounded-xl bg-surface-subtle border border-line">
              <FiCalendar className="text-brand" />
              <div>
                <p className="text-xs text-ink-muted">{t('profile.memberSince')}</p>
                <p className="text-ink text-sm font-medium">
                  {user.metadata?.creationTime
                    ? new Date(user.metadata.creationTime).toLocaleDateString()
                    : '—'}
                </p>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="btn-premium px-6 py-2.5 rounded-full text-sm font-semibold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <FiSave className="w-4 h-4" />
              {saving ? t('profile.saving') : t('profile.saveProfile')}
            </button>
          </form>
        </AnimatedSection>

        {/* Saved Travelers (Companions) Manager */}
        <AnimatedSection delay={0.1}>
          <div className="editorial-card rounded-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <h3 className="text-lg font-display font-bold text-ink flex items-center gap-2">
                  <FiUsers className="text-brand w-5 h-5" />
                  {isAr ? 'المسافرون المحفوظون (المرافقون)' : 'Saved Travelers (Companions)'}
                </h3>
                <p className="text-xs text-ink-muted mt-1">
                  {isAr
                    ? 'احفظ بيانات العائلة والمرافقين لتعبئة كشف المسافرين بنقرة واحدة أثناء الحجز.'
                    : 'Save family & companion profiles for one-click passenger manifest autofill at checkout.'}
                </p>
              </div>

              {!formOpen && (
                <button
                  type="button"
                  onClick={openAddTraveler}
                  className="btn-premium px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FiPlus className="w-3.5 h-3.5" />
                  <span>{isAr ? 'إضافة مسافر' : 'Add Traveler'}</span>
                </button>
              )}
            </div>

            {/* Add / Edit Traveler Form */}
            {formOpen && (
              <form
                onSubmit={handleSaveTraveler}
                className="rounded-2xl border border-brand/30 bg-surface-subtle/50 p-4 sm:p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-ink">
                    {travelerForm.id
                      ? isAr
                        ? 'تعديل بيانات المسافر'
                        : 'Edit Saved Traveler'
                      : isAr
                      ? 'إضافة مسافر جديد'
                      : 'New Companion Profile'}
                  </h4>
                  <button
                    type="button"
                    onClick={closeTravelerForm}
                    aria-label={isAr ? 'إغلاق النموذج' : 'Close form'}
                    className="w-8 h-8 rounded-full editorial-pill flex items-center justify-center cursor-pointer"
                  >
                    <FiX className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="saved-traveler-name"
                      className="block text-[11px] font-semibold text-ink-muted uppercase tracking-[0.12em] mb-1"
                    >
                      {isAr ? 'الاسم الكامل *' : 'Full Name *'}
                    </label>
                    <input
                      id="saved-traveler-name"
                      type="text"
                      required
                      maxLength={120}
                      value={travelerForm.fullName}
                      onChange={(e) =>
                        setTravelerForm((prev) => ({ ...prev, fullName: e.target.value }))
                      }
                      placeholder={isAr ? 'الاسم كما في الجواز' : 'Full name as on passport'}
                      className="w-full editorial-input rounded-xl px-3.5 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="saved-traveler-type"
                      className="block text-[11px] font-semibold text-ink-muted uppercase tracking-[0.12em] mb-1"
                    >
                      {isAr ? 'الفئة العمرية' : 'Traveler Type'}
                    </label>
                    <select
                      id="saved-traveler-type"
                      value={travelerForm.type}
                      onChange={(e) =>
                        setTravelerForm((prev) => ({ ...prev, type: e.target.value }))
                      }
                      className="w-full editorial-input rounded-xl px-3.5 py-2 text-sm cursor-pointer"
                    >
                      <option value="adult">{isAr ? 'بالغ (12+)' : 'Adult (12+)'}</option>
                      <option value="child">{isAr ? 'طفل (2–11)' : 'Child (2–11)'}</option>
                      <option value="infant">{isAr ? 'رضيع (<2)' : 'Infant (<2)'}</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="saved-traveler-passport"
                      className="block text-[11px] font-semibold text-ink-muted uppercase tracking-[0.12em] mb-1"
                    >
                      {isAr ? 'رقم الجواز أو الهوية' : 'Passport / ID Number'}
                    </label>
                    <input
                      id="saved-traveler-passport"
                      type="text"
                      maxLength={60}
                      value={travelerForm.passportOrId}
                      onChange={(e) =>
                        setTravelerForm((prev) => ({ ...prev, passportOrId: e.target.value }))
                      }
                      placeholder={isAr ? 'اختياري' : 'Optional'}
                      className="w-full editorial-input rounded-xl px-3.5 py-2 text-sm font-mono"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="saved-traveler-dietary"
                      className="block text-[11px] font-semibold text-ink-muted uppercase tracking-[0.12em] mb-1"
                    >
                      {isAr ? 'تفضيلات الطعام' : 'Dietary Preference'}
                    </label>
                    <select
                      id="saved-traveler-dietary"
                      value={travelerForm.dietary}
                      onChange={(e) =>
                        setTravelerForm((prev) => ({ ...prev, dietary: e.target.value }))
                      }
                      className="w-full editorial-input rounded-xl px-3.5 py-2 text-sm cursor-pointer"
                    >
                      {DIETARY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {isAr ? opt.labelAr : opt.labelEn}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="saved-traveler-emergency"
                      className="block text-[11px] font-semibold text-ink-muted uppercase tracking-[0.12em] mb-1"
                    >
                      {isAr ? 'جهة اتصال للطوارئ' : 'Emergency Contact'}
                    </label>
                    <input
                      id="saved-traveler-emergency"
                      type="text"
                      maxLength={160}
                      value={travelerForm.emergencyContact}
                      onChange={(e) =>
                        setTravelerForm((prev) => ({ ...prev, emergencyContact: e.target.value }))
                      }
                      placeholder={
                        isAr ? 'الاسم ورقم الهاتف (اختياري)' : 'Contact name & phone number (optional)'
                      }
                      className="w-full editorial-input rounded-xl px-3.5 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={closeTravelerForm}
                    disabled={savingTraveler}
                    className="px-4 py-2 rounded-full editorial-pill text-xs font-semibold cursor-pointer"
                  >
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={savingTraveler}
                    className="btn-premium px-5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <FiSave className="w-3.5 h-3.5" />
                    <span>
                      {savingTraveler
                        ? isAr
                          ? 'جاري الحفظ...'
                          : 'Saving...'
                        : travelerForm.id
                        ? isAr
                          ? 'حفظ التعديلات'
                          : 'Update Traveler'
                        : isAr
                        ? 'حفظ المسافر'
                        : 'Save Traveler'}
                    </span>
                  </button>
                </div>
              </form>
            )}

            {/* Saved Travelers List */}
            {loadingTravelers ? (
              <div className="space-y-2.5">
                <div className="h-16 rounded-2xl skeleton border border-line" />
                <div className="h-16 rounded-2xl skeleton border border-line" />
              </div>
            ) : travelers.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line-strong bg-surface-subtle/30 p-6 text-center space-y-2">
                <p className="text-sm font-semibold text-ink">
                  {isAr ? 'لا يوجد مسافرون محفوظون بعد' : 'No saved travelers yet'}
                </p>
                <p className="text-xs text-ink-muted">
                  {isAr
                    ? 'أضف أفراد العائلة أو رفقاء السفر لتسريع حجز رحلاتك القادمة.'
                    : 'Add companions here to speed up future tour reservations.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {travelers.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-line bg-surface-subtle/40 p-4 flex items-start justify-between gap-3 flex-wrap"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-ink">{item.fullName}</span>
                        <span className="px-2.5 py-0.5 rounded-full bg-brand-soft text-brand text-[10px] font-bold uppercase tracking-wider">
                          {getTypeLabel(item.type)}
                        </span>
                        {item.dietary && item.dietary !== 'Standard' && (
                          <span className="px-2.5 py-0.5 rounded-full bg-secondary-soft text-secondary text-[10px] font-semibold">
                            {item.dietary}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-4 flex-wrap text-xs text-ink-muted">
                        {item.passportOrId && (
                          <span className="font-mono">
                            {isAr ? 'الهوية/الجواز:' : 'ID/Passport:'} {item.passportOrId}
                          </span>
                        )}
                        {item.emergencyContact && (
                          <span className="inline-flex items-center gap-1">
                            <FiPhone className="w-3 h-3 text-brand" />
                            {item.emergencyContact}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditTraveler(item)}
                        aria-label={`Edit ${item.fullName}`}
                        className="w-8 h-8 rounded-full editorial-pill flex items-center justify-center text-ink-secondary hover:text-brand cursor-pointer"
                      >
                        <FiEdit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === item.id}
                        onClick={() => handleDeleteTraveler(item.id)}
                        aria-label={`Delete ${item.fullName}`}
                        className="w-8 h-8 rounded-full editorial-pill flex items-center justify-center text-ink-secondary hover:text-brand disabled:opacity-40 cursor-pointer"
                      >
                        <FiTrash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </AnimatedSection>

        <AnimatedSection delay={0.14} className="grid grid-cols-2 gap-4">
          <Link to="/bookings" className="editorial-card rounded-2xl p-5 text-center">
            <div className="text-2xl mb-1">📋</div>
            <p className="text-sm font-medium text-ink-secondary">{t('profile.myBookings')}</p>
          </Link>
          <Link to="/wishlist" className="editorial-card rounded-2xl p-5 text-center">
            <div className="text-2xl mb-1">❤️</div>
            <p className="text-sm font-medium text-ink-secondary">{t('nav.wishlist')}</p>
          </Link>
        </AnimatedSection>
      </div>
    </div>
  );
}
