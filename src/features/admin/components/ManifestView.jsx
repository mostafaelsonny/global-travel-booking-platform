import { useState, useMemo } from 'react';
import {
  FiUsers,
  FiDownload,
  FiPrinter,
  FiCalendar,
  FiMapPin,
  FiAlertCircle,
  FiSearch,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import { useI18nStore } from '@core/i18n/useI18nStore';

const ACTIVE_MANIFEST_STATUSES = new Set(['confirmed', 'checked_in', 'completed']);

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

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function getPassengerTypeLabel(type, isAr) {
  const normalized = String(type || 'adult').toLowerCase();
  if (normalized === 'child') return isAr ? 'طفل' : 'Child';
  if (normalized === 'infant') return isAr ? 'رضيع' : 'Infant';
  return isAr ? 'بالغ' : 'Adult';
}

function getPackageLabel(tier, isAr) {
  switch (String(tier || 'standard').toLowerCase()) {
    case 'deluxe':
      return isAr ? 'ديلوكس' : 'Deluxe';
    case 'private':
      return isAr ? 'خاص VIP' : 'Private';
    default:
      return isAr ? 'قياسي' : 'Standard';
  }
}

function getCheckInBadge(status, isAr) {
  switch (status) {
    case 'checked_in':
      return {
        label: isAr ? 'تم التسجيل' : 'Checked In',
        cls: 'bg-secondary-soft text-secondary border border-secondary/25',
      };
    case 'completed':
      return {
        label: isAr ? 'مكتمل' : 'Completed',
        cls: 'bg-brand-soft text-brand border border-brand/25',
      };
    default:
      return {
        label: isAr ? 'بانتظار الوصول' : 'Pending Check-In',
        cls: 'bg-surface-subtle text-ink-secondary border border-line',
      };
  }
}

export default function ManifestView({
  tours = [],
  bookings = [],
  departures = [],
}) {
  const lang = useI18nStore((s) => s.lang);
  const isAr = lang === 'ar';

  const [selectedTourId, setSelectedTourId] = useState('all');
  const [selectedDepartureId, setSelectedDepartureId] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const tourMap = useMemo(() => {
    const map = new Map();
    tours.forEach((t) => map.set(t.id, t));
    return map;
  }, [tours]);

  const departureMap = useMemo(() => {
    const map = new Map();
    departures.forEach((d) => map.set(d.id, d));
    return map;
  }, [departures]);

  const availableDepartures = useMemo(() => {
    const list =
      selectedTourId === 'all'
        ? departures
        : departures.filter((d) => d.tourId === selectedTourId);
    return list;
  }, [departures, selectedTourId]);

  const selectedDeparture =
    selectedDepartureId !== 'all'
      ? departureMap.get(selectedDepartureId) || null
      : null;

  // Match active bookings by selected tour / departure (or tour + date fallback)
  const matchingBookings = useMemo(() => {
    return bookings.filter((booking) => {
      if (!ACTIVE_MANIFEST_STATUSES.has(booking.status)) return false;

      if (selectedTourId !== 'all' && booking.tourId !== selectedTourId) {
        return false;
      }

      if (selectedDeparture) {
        if (booking.departureId && booking.departureId === selectedDeparture.id) {
          return true;
        }
        // Fallback match by same tour and same departure calendar day
        const depDay = String(selectedDeparture.startDate || '').slice(0, 10);
        const bookingDay = String(booking.checkIn || '').slice(0, 10);
        return (
          booking.tourId === selectedDeparture.tourId &&
          Boolean(depDay) &&
          depDay === bookingDay
        );
      }

      return true;
    });
  }, [bookings, selectedTourId, selectedDeparture]);

  // Expand each booking into individual passenger dispatch rows
  const manifestRows = useMemo(() => {
    const rows = [];
    const q = searchQuery.trim().toLowerCase();

    matchingBookings.forEach((booking) => {
      const bookingRef = booking.bookingRef || booking.id;
      const dep = booking.departureId
        ? departureMap.get(booking.departureId)
        : null;
      const tourTitle =
        booking.tourTitle ||
        tourMap.get(booking.tourId)?.title ||
        booking.tourId;
      const travelDate = dep?.startDate || booking.checkIn || '';
      const fallbackLeadName =
        booking.cardholderName ||
        booking.payment?.cardholderName ||
        booking.customerName ||
        (isAr ? `المسافر الرئيسي (${String(booking.userId || '').slice(0, 6)})` : `Lead Guest (${String(booking.userId || '').slice(0, 6)})`);

      const passengerList =
        Array.isArray(booking.passengers) && booking.passengers.length > 0
          ? booking.passengers
          : Array.from({ length: Math.max(1, Number(booking.guests) || 1) }).map(
              (_, idx) => ({
                fullName:
                  idx === 0
                    ? fallbackLeadName
                    : `${fallbackLeadName} #${idx + 1}`,
                type: 'adult',
                passportOrId: '',
                dietary: '',
                pickupHotel: booking.pickupLocation || '',
              })
            );

      passengerList.forEach((pax, idx) => {
        const dietaryParts = [pax.dietary, idx === 0 ? booking.specialRequests : '']
          .map((s) => String(s || '').trim())
          .filter(Boolean);

        const row = {
          rowKey: `${booking.id}-${idx}`,
          bookingId: booking.id,
          bookingRef,
          tourTitle,
          travelDate,
          guideName: dep?.guideName || '',
          passengerName: pax.fullName || fallbackLeadName,
          type: pax.type || 'adult',
          passportOrId: pax.passportOrId || '—',
          packageTier: booking.packageTier || 'standard',
          pickupHotel: pax.pickupHotel || booking.pickupLocation || '—',
          dietaryNotes: dietaryParts.join(' · ') || '—',
          hasDietaryAlert: dietaryParts.length > 0,
          paymentStatus: booking.paymentStatus || 'paid',
          checkInStatus: booking.status || 'confirmed',
        };

        if (q) {
          const hay = [
            row.bookingRef,
            row.passengerName,
            row.passportOrId,
            row.tourTitle,
            row.pickupHotel,
            row.dietaryNotes,
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return;
        }

        rows.push(row);
      });
    });

    return rows;
  }, [matchingBookings, departureMap, tourMap, searchQuery, isAr]);

  const stats = useMemo(() => {
    const adults = manifestRows.filter((r) => r.type === 'adult').length;
    const children = manifestRows.filter((r) => r.type === 'child').length;
    const infants = manifestRows.filter((r) => r.type === 'infant').length;
    const checkedIn = manifestRows.filter(
      (r) => r.checkInStatus === 'checked_in' || r.checkInStatus === 'completed'
    ).length;
    const dietaryAlerts = manifestRows.filter((r) => r.hasDietaryAlert).length;
    return {
      total: manifestRows.length,
      adults,
      children,
      infants,
      checkedIn,
      dietaryAlerts,
    };
  }, [manifestRows]);

  const handleExportCsv = () => {
    if (manifestRows.length === 0) {
      toast.error(
        isAr ? 'لا توجد بيانات مسافرين للتصدير' : 'No passengers to export'
      );
      return;
    }

    const headers = [
      'Booking Ref',
      'Tour',
      'Departure Date',
      'Passenger Name',
      'Type',
      'Passport/ID',
      'Package',
      'Pickup Hotel',
      'Dietary / Notes',
      'Payment Status',
      'Check-In Status',
    ];

    const csvLines = [
      headers.map(escapeCsvCell).join(','),
      ...manifestRows.map((row) =>
        [
          row.bookingRef,
          row.tourTitle,
          formatShortDate(row.travelDate, 'en'),
          row.passengerName,
          getPassengerTypeLabel(row.type, false),
          row.passportOrId,
          getPackageLabel(row.packageTier, false),
          row.pickupHotel,
          row.dietaryNotes,
          row.paymentStatus,
          row.checkInStatus,
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];

    // UTF-8 BOM ensures Arabic text opens cleanly in Microsoft Excel
    const csvContent = `\uFEFF${csvLines.join('\r\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    const slug = selectedDeparture ? selectedDeparture.id : selectedTourId;
    link.href = url;
    link.download = `sonny-travel-manifest-${slug}-${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    toast.success(
      isAr
        ? `تم تصدير كشف بـ ${manifestRows.length} مسافر (CSV)`
        : `Exported ${manifestRows.length} passengers to CSV`
    );
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <div className="editorial-card rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
        <div>
          <h2 className="text-lg font-display font-bold text-ink flex items-center gap-2">
            <FiUsers className="text-brand" />
            {isAr
              ? 'كشف المسافرين وتوجيه المرشدين'
              : 'Passenger Manifest & Guide Dispatch'}
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">
            {isAr
              ? 'تجميع الحجوزات المؤكدة والمُسجلة لكل رحلة وموعد مغادرة مع التصدير والطباعة.'
              : 'Consolidated dispatch roster for all confirmed, checked-in, and completed reservations.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="btn-premium px-4 py-2.5 rounded-full text-xs font-semibold flex items-center gap-2 cursor-pointer"
          >
            <FiDownload className="w-4 h-4" />
            {isAr ? 'تصدير CSV (يدعم العربية)' : 'Export CSV'}
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="editorial-pill px-4 py-2.5 rounded-full text-xs font-semibold flex items-center gap-2 cursor-pointer"
          >
            <FiPrinter className="w-4 h-4 text-brand" />
            {isAr ? 'طباعة الكشف' : 'Print Manifest'}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 print:hidden">
        <div>
          <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1 block">
            {isAr ? 'تصفية حسب الرحلة' : 'Filter by Tour'}
          </label>
          <select
            value={selectedTourId}
            onChange={(e) => {
              setSelectedTourId(e.target.value);
              setSelectedDepartureId('all');
            }}
            className="w-full editorial-input rounded-xl px-3.5 py-2.5 text-xs"
          >
            <option value="all" className="bg-surface-card text-ink">
              {isAr ? 'جميع الرحلات' : 'All Tours'}
            </option>
            {tours.map((t) => (
              <option key={t.id} value={t.id} className="bg-surface-card text-ink">
                {t.title}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1 block">
            {isAr ? 'تصفية حسب موعد المغادرة' : 'Filter by Departure Slot'}
          </label>
          <select
            value={selectedDepartureId}
            onChange={(e) => setSelectedDepartureId(e.target.value)}
            className="w-full editorial-input rounded-xl px-3.5 py-2.5 text-xs"
          >
            <option value="all" className="bg-surface-card text-ink">
              {isAr
                ? `جميع المواعيد (${availableDepartures.length})`
                : `All Upcoming Departures (${availableDepartures.length})`}
            </option>
            {availableDepartures.map((dep) => (
              <option key={dep.id} value={dep.id} className="bg-surface-card text-ink">
                {formatShortDate(dep.startDate, lang)} —{' '}
                {dep.tourTitle || tourMap.get(dep.tourId)?.title || dep.tourId} (
                {dep.guideName || 'Guide'})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider mb-1 block">
            {isAr ? 'بحث في الكشف' : 'Search Roster'}
          </label>
          <div className="relative">
            <FiSearch className="absolute start-3.5 top-1/2 -translate-y-1/2 text-ink-muted w-4 h-4" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isAr
                  ? 'اسم المسافر، رقم الحجز، الفندق...'
                  : 'Passenger name, ref, hotel, notes...'
              }
              className="w-full editorial-input rounded-xl ps-10 pe-3.5 py-2.5 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Dispatch Summary Strip */}
      <div className="editorial-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div>
            <span className="text-ink-muted block">
              {isAr ? 'إجمالي المسافرين' : 'Total Passengers'}
            </span>
            <span className="text-lg font-display font-bold text-ink">
              {stats.total}
            </span>
          </div>
          <div className="h-7 w-px bg-line hidden sm:block" />
          <div className="flex flex-wrap gap-2">
            <span className="px-2.5 py-1 rounded-full bg-surface-subtle border border-line text-ink-secondary font-semibold">
              {stats.adults} {isAr ? 'بالغ' : 'Adults'}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-surface-subtle border border-line text-ink-secondary font-semibold">
              {stats.children} {isAr ? 'طفل' : 'Children'}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-surface-subtle border border-line text-ink-secondary font-semibold">
              {stats.infants} {isAr ? 'رضيع' : 'Infants'}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-secondary-soft text-secondary font-semibold">
              {stats.checkedIn}/{stats.total} {isAr ? 'تم تسجيلهم' : 'Checked In'}
            </span>
            {stats.dietaryAlerts > 0 && (
              <span className="px-2.5 py-1 rounded-full bg-brand-soft text-brand font-semibold inline-flex items-center gap-1">
                <FiAlertCircle className="w-3.5 h-3.5" />
                {stats.dietaryAlerts}{' '}
                {isAr ? 'ملاحظات غذائية/خاصة' : 'Special / Dietary Notes'}
              </span>
            )}
          </div>
        </div>

        {selectedDeparture && (
          <div className="flex flex-wrap items-center gap-3 text-xs text-ink-secondary">
            <span className="inline-flex items-center gap-1">
              <FiCalendar className="text-brand" />
              {formatShortDate(selectedDeparture.startDate, lang)}
            </span>
            <span className="inline-flex items-center gap-1">
              <FiUsers className="text-secondary" />
              {selectedDeparture.guideName}
            </span>
            <span className="inline-flex items-center gap-1">
              <FiMapPin className="text-brand" />
              {selectedDeparture.meetingPoint}
            </span>
          </div>
        )}
      </div>

      {/* Manifest Table */}
      {manifestRows.length === 0 ? (
        <div className="editorial-card rounded-2xl p-10 text-center text-ink-muted">
          <FiUsers className="w-8 h-8 mx-auto mb-2 text-brand opacity-70" />
          <p className="text-sm font-semibold text-ink">
            {isAr
              ? 'لا يوجد مسافرون نشطون لهذا الاختيار'
              : 'No active passengers found for this selection'}
          </p>
          <p className="text-xs text-ink-muted mt-1">
            {isAr
              ? 'جرّب اختيار جميع الرحلات أو موعد مغادرة آخر.'
              : 'Try selecting All Tours or another departure date.'}
          </p>
        </div>
      ) : (
        <div className="editorial-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-start border-collapse">
              <thead>
                <tr className="bg-surface-subtle border-b border-line text-[11px] uppercase tracking-wider text-ink-muted">
                  <th className="py-3 px-4 text-start font-semibold">
                    {isAr ? 'رقم الحجز' : 'Booking Ref'}
                  </th>
                  <th className="py-3 px-4 text-start font-semibold">
                    {isAr ? 'اسم المسافر' : 'Passenger Name'}
                  </th>
                  <th className="py-3 px-4 text-start font-semibold">
                    {isAr ? 'الفئة' : 'Type'}
                  </th>
                  <th className="py-3 px-4 text-start font-semibold">
                    {isAr ? 'الجواز / الهوية' : 'Passport / ID'}
                  </th>
                  <th className="py-3 px-4 text-start font-semibold">
                    {isAr ? 'الباقة' : 'Package'}
                  </th>
                  <th className="py-3 px-4 text-start font-semibold">
                    {isAr ? 'فندق التوصيل' : 'Pickup Hotel'}
                  </th>
                  <th className="py-3 px-4 text-start font-semibold">
                    {isAr ? 'ملاحظات غذائية / خاصة' : 'Dietary / Notes'}
                  </th>
                  <th className="py-3 px-4 text-start font-semibold">
                    {isAr ? 'الدفع' : 'Payment'}
                  </th>
                  <th className="py-3 px-4 text-start font-semibold">
                    {isAr ? 'حالة التسجيل' : 'Check-In'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-xs">
                {manifestRows.map((row) => {
                  const checkBadge = getCheckInBadge(row.checkInStatus, isAr);
                  return (
                    <tr
                      key={row.rowKey}
                      className="hover:bg-surface-subtle/60 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-bold text-ink whitespace-nowrap">
                        <div>{row.bookingRef}</div>
                        <div className="text-[10px] font-sans font-normal text-ink-muted truncate max-w-[150px]">
                          {row.tourTitle}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-semibold text-ink whitespace-nowrap">
                        {row.passengerName}
                      </td>
                      <td className="py-3 px-4 text-ink-secondary whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-full bg-surface-subtle border border-line text-[11px] font-medium">
                          {getPassengerTypeLabel(row.type, isAr)}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-ink-secondary whitespace-nowrap">
                        {row.passportOrId}
                      </td>
                      <td className="py-3 px-4 text-ink-secondary whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-full bg-brand-soft text-brand text-[11px] font-semibold">
                          {getPackageLabel(row.packageTier, isAr)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-ink-secondary max-w-[180px] truncate">
                        {row.pickupHotel}
                      </td>
                      <td className="py-3 px-4 max-w-[200px]">
                        {row.hasDietaryAlert ? (
                          <span className="text-brand font-medium">
                            {row.dietaryNotes}
                          </span>
                        ) : (
                          <span className="text-ink-muted">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                            row.paymentStatus === 'paid'
                              ? 'bg-secondary-soft text-secondary'
                              : 'bg-brand-soft text-brand'
                          }`}
                        >
                          {row.paymentStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${checkBadge.cls}`}
                        >
                          {checkBadge.label}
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
