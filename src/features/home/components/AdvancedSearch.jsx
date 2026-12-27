import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FiSearch, FiMapPin, FiCalendar, FiDollarSign } from 'react-icons/fi';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { useI18nStore } from '@core/i18n/useI18nStore';
import { useCurrencyStore } from '@core/stores/currencyStore';

export default function AdvancedSearch() {
  const t = useI18nStore((s) => s.t);
  const formatPrice = useCurrencyStore((s) => s.formatPrice);
  const [location, setLocation] = useState('');
  const [checkIn, setCheckIn] = useState(null);
  const [checkOut, setCheckOut] = useState(null);
  const [minPrice, setMinPrice] = useState(0);
  const [maxPrice, setMaxPrice] = useState(8000);
  const navigate = useNavigate();

  const handleSearch = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (location.trim()) params.set('location', location.trim());
    if (checkIn) params.set('checkIn', checkIn.toISOString());
    if (checkOut) params.set('checkOut', checkOut.toISOString());
    if (minPrice > 0) params.set('minPrice', String(minPrice));
    if (maxPrice < 8000) params.set('maxPrice', String(maxPrice));
    navigate(`/tours?${params.toString()}`);
  };

  return (
    <div className="relative -mt-20 z-20 max-w-5xl mx-auto px-4">
      <motion.form
        onSubmit={handleSearch}
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, delay: 0.2 }}
        className="editorial-card rounded-3xl p-6 md:p-8"
      >
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="space-y-2">
            <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-[0.14em] flex items-center gap-1.5">
              <FiMapPin className="text-brand" /> {t('search.location')}
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={t('search.locationPlaceholder')}
              className="w-full editorial-input rounded-xl px-4 py-3 text-sm"
            />
          </div>

          <div className="space-y-2">
            <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-[0.14em] flex items-center gap-1.5">
              <FiCalendar className="text-brand" /> {t('search.checkIn')}
            </label>
            <DatePicker
              selected={checkIn}
              onChange={(date) => {
                setCheckIn(date);
                if (checkOut && date && checkOut < date) setCheckOut(null);
              }}
              placeholderText={t('search.selectDate')}
              className="w-full editorial-input rounded-xl px-4 py-3 text-sm"
              minDate={new Date()}
            />
          </div>

          <div className="space-y-2">
            <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-[0.14em] flex items-center gap-1.5">
              <FiCalendar className="text-brand" /> {t('search.checkOut')}
            </label>
            <DatePicker
              selected={checkOut}
              onChange={setCheckOut}
              placeholderText={t('search.selectDate')}
              className="w-full editorial-input rounded-xl px-4 py-3 text-sm"
              minDate={checkIn || new Date()}
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              className="w-full btn-premium rounded-xl py-3.5 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <FiSearch className="w-4 h-4" />
              <span>{t('search.search')}</span>
            </button>
          </div>
        </div>

        {/* Dual Min / Max Price Range */}
        <div className="mt-5 pt-4 border-t border-line grid grid-cols-1 sm:grid-cols-2 gap-5 items-center">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-[0.14em] flex items-center gap-1.5">
                <FiDollarSign className="text-brand" /> {t('search.minPrice')}
              </label>
              <span className="text-xs text-brand font-bold">{formatPrice(minPrice)}</span>
            </div>
            <input
              type="range"
              min="0"
              max="7500"
              step="100"
              value={minPrice}
              onChange={(e) => {
                const val = Number(e.target.value);
                setMinPrice(val);
                if (val > maxPrice) setMaxPrice(val);
              }}
              className="w-full accent-brand"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-[0.14em] flex items-center gap-1.5">
                <FiDollarSign className="text-brand" /> {t('search.maxPrice')}
              </label>
              <span className="text-xs text-brand font-bold">{formatPrice(maxPrice)}</span>
            </div>
            <input
              type="range"
              min="500"
              max="8000"
              step="100"
              value={maxPrice}
              onChange={(e) => {
                const val = Number(e.target.value);
                setMaxPrice(val);
                if (val < minPrice) setMinPrice(val);
              }}
              className="w-full accent-brand"
            />
          </div>
        </div>
      </motion.form>
    </div>
  );
}
