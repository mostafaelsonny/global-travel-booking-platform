import { create } from 'zustand';
import { currencyApi, SUPPORTED_CURRENCIES } from '../api/currencyApi';

const STORAGE_KEY = 'sonny_travel_currency';

const getInitialCurrency = () => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (SUPPORTED_CURRENCIES.some((c) => c.code === saved)) return saved;
  } catch {
    // Ignore storage errors
  }
  return 'USD';
};

export const useCurrencyStore = create((set, get) => ({
  currency: getInitialCurrency(),
  rates: { USD: 1 },
  rateDate: null,
  loading: false,
  currencies: SUPPORTED_CURRENCIES,

  fetchRates: async () => {
    if (get().loading) return;
    set({ loading: true });
    try {
      const { rates, date } = await currencyApi.getRates('USD');
      set({ rates, rateDate: date, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  setCurrency: (code) => {
    if (!SUPPORTED_CURRENCIES.some((c) => c.code === code)) return;
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch {
      // Ignore storage errors
    }
    set({ currency: code });
  },

  convert: (usdAmount) => {
    const { currency, rates } = get();
    const rate = rates[currency] || 1;
    return (Number(usdAmount) || 0) * rate;
  },

  formatPrice: (usdAmount, { decimals = 0 } = {}) => {
    const { currency, rates } = get();
    const meta = SUPPORTED_CURRENCIES.find((c) => c.code === currency) || SUPPORTED_CURRENCIES[0];
    const rate = rates[currency] || 1;
    const converted = (Number(usdAmount) || 0) * rate;
    const formatted = converted.toLocaleString(undefined, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    return `${meta.symbol}${formatted}`;
  },
}));
