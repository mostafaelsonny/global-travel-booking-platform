import { fetchJson } from './httpClient';

// Direct 200 OK, zero-redirect, keyless CORS-enabled (Access-Control-Allow-Origin: *) FX APIs
const FRANKFURTER_V1_BASE = 'https://api.frankfurter.dev/v1';
const FALLBACK_FX_BASE = 'https://open.er-api.com/v6/latest';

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
    const targetCodes = SUPPORTED_CURRENCIES.filter((c) => c.code !== base).map((c) => c.code);
    const symbols = targetCodes.join(',');

    try {
      const data = await fetchJson(
        `${FRANKFURTER_V1_BASE}/latest?base=${encodeURIComponent(base)}&symbols=${encodeURIComponent(symbols)}`,
        { ttlMs: 30 * 60 * 1000, persist: true }
      );
      if (data?.rates && Object.keys(data.rates).length > 0) {
        return {
          base: data.base || base,
          date: data.date || new Date().toISOString().slice(0, 10),
          rates: { [base]: 1, ...data.rates },
        };
      }
    } catch {
      // Fall through to secondary CORS-enabled FX endpoint
    }

    const fallback = await fetchJson(`${FALLBACK_FX_BASE}/${encodeURIComponent(base)}`, {
      ttlMs: 30 * 60 * 1000,
      persist: true,
    });
    const filteredRates = { [base]: 1 };
    targetCodes.forEach((code) => {
      if (typeof fallback?.rates?.[code] === 'number') {
        filteredRates[code] = fallback.rates[code];
      }
    });

    return {
      base: fallback?.base_code || base,
      date: new Date().toISOString().slice(0, 10),
      rates: filteredRates,
    };
  },
};
