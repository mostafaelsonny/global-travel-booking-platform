import { fetchJson } from './httpClient';

const FRANKFURTER_BASE = 'https://api.frankfurter.app';

export const SUPPORTED_CURRENCIES = [
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'GBP', symbol: '£', name: 'British Pound' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen' },
  { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar' },
  { code: 'CHF', symbol: 'CHF ', name: 'Swiss Franc' },
  { code: 'TRY', symbol: '₺', name: 'Turkish Lira' },
];

export const currencyApi = {
  // Live ECB exchange rates anchored to USD (cached 30 minutes)
  async getRates(base = 'USD') {
    const targets = SUPPORTED_CURRENCIES.filter((c) => c.code !== base)
      .map((c) => c.code)
      .join(',');

    const data = await fetchJson(`${FRANKFURTER_BASE}/latest?from=${base}&to=${targets}`, {
      ttlMs: 30 * 60 * 1000,
    });

    return {
      base: data.base || base,
      date: data.date || new Date().toISOString().slice(0, 10),
      rates: { [base]: 1, ...(data.rates || {}) },
    };
  },
};
