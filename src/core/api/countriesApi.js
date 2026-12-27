import { fetchJson } from './httpClient';

// Free, keyless, direct 200 OK (zero-redirect) CORS-enabled (Access-Control-Allow-Origin: *) country datasets.
// Primary: jsDelivr world-countries CDN (99.99% global CDN uptime, direct 200 OK + ACAO: *).
// Fallback: GitHub raw mirror (direct 200 OK + ACAO: *).
const PRIMARY_COUNTRIES_URL = 'https://cdn.jsdelivr.net/npm/world-countries@5/countries.json';
const FALLBACK_COUNTRIES_URL = 'https://raw.githubusercontent.com/mledoze/countries/master/countries.json';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

let normalizedCountriesPromise = null;
let normalizedCountriesCache = null;
let normalizedCountriesExpiresAt = 0;

function extractCurrency(rawCurrencies) {
  if (Array.isArray(rawCurrencies) && rawCurrencies.length > 0) {
    const first = rawCurrencies[0];
    return {
      code: first?.code || 'USD',
      name: first?.name || 'US Dollar',
      symbol: first?.symbol || first?.code || '$',
    };
  }
  if (rawCurrencies && typeof rawCurrencies === 'object') {
    const entry = Object.entries(rawCurrencies)[0];
    if (entry) {
      return {
        code: entry[0] || 'USD',
        name: entry[1]?.name || 'US Dollar',
        symbol: entry[1]?.symbol || entry[0] || '$',
      };
    }
  }
  return { code: 'USD', name: 'US Dollar', symbol: '$' };
}

function extractLanguages(rawLanguages) {
  if (Array.isArray(rawLanguages)) {
    return rawLanguages.map((l) => (typeof l === 'string' ? l : l?.name)).filter(Boolean);
  }
  if (rawLanguages && typeof rawLanguages === 'object') {
    return Object.values(rawLanguages).filter((v) => typeof v === 'string' && v.trim());
  }
  return [];
}

// Normalizes both APICountries and world-countries (mledoze) records into a single clean model
function normalizeCountry(raw) {
  const code = String(raw.cca2 || raw.alpha2Code || '').toUpperCase();
  const commonName = typeof raw.name === 'string' ? raw.name : raw.name?.common || 'Unknown';
  const officialName =
    typeof raw.name === 'string'
      ? raw.nativeName || raw.name
      : raw.name?.official || raw.name?.common || 'Unknown';

  const capital = Array.isArray(raw.capital)
    ? raw.capital[0] || 'N/A'
    : typeof raw.capital === 'string' && raw.capital.trim()
    ? raw.capital.trim()
    : 'N/A';

  const lat = Array.isArray(raw.latlng) && Number.isFinite(raw.latlng[0]) ? raw.latlng[0] : null;
  const lng = Array.isArray(raw.latlng) && Number.isFinite(raw.latlng[1]) ? raw.latlng[1] : null;

  const flagFromCode = code ? `https://flagcdn.com/${code.toLowerCase()}.svg` : '';
  const flag = raw.flags?.svg || raw.flags?.png || flagFromCode;
  const currency = extractCurrency(raw.currencies);
  const languages = extractLanguages(raw.languages);

  const fallbackOsmMap =
    lat !== null && lng !== null
      ? `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=5/${lat}/${lng}`
      : '';

  return {
    id: code || commonName,
    code,
    name: commonName,
    officialName,
    capital,
    continent: raw.region || 'Other',
    subregion: raw.subregion || '',
    population: Number(raw.population) || 0,
    flag,
    flagAlt: raw.flags?.alt || `${commonName} flag`,
    lat,
    lng,
    currencyCode: currency.code,
    currencyName: currency.name,
    currencySymbol: currency.symbol,
    languages,
    timezone: Array.isArray(raw.timezones) && raw.timezones.length > 0 ? raw.timezones[0] : 'UTC',
    mapUrl: raw.maps?.openStreetMaps || raw.maps?.googleMaps || fallbackOsmMap,
  };
}

async function fetchRawCountries() {
  try {
    const primary = await fetchJson(PRIMARY_COUNTRIES_URL, {
      ttlMs: CACHE_TTL_MS,
      persist: true,
      timeoutMs: 8000,
    });
    if (Array.isArray(primary) && primary.length > 50) {
      return primary;
    }
  } catch {
    // Fall through to CDN mirror
  }

  const fallback = await fetchJson(FALLBACK_COUNTRIES_URL, {
    ttlMs: CACHE_TTL_MS,
    persist: true,
    timeoutMs: 10000,
  });
  return Array.isArray(fallback) ? fallback : [];
}

export const countriesApi = {
  // Fetch all real countries from free CORS-enabled APIs (cached 24 hours)
  async getAllCountries() {
    if (normalizedCountriesCache && Date.now() < normalizedCountriesExpiresAt) {
      return normalizedCountriesCache;
    }
    if (normalizedCountriesPromise) {
      return normalizedCountriesPromise;
    }

    normalizedCountriesPromise = fetchRawCountries()
      .then((data) => {
        const list = data
          .map(normalizeCountry)
          .filter((c) => c.name && c.name !== 'Unknown' && c.continent && c.continent !== 'Antarctic')
          .sort((a, b) => b.population - a.population);

        if (list.length > 0) {
          normalizedCountriesCache = list;
          normalizedCountriesExpiresAt = Date.now() + CACHE_TTL_MS;
        }
        return list;
      })
      .finally(() => {
        normalizedCountriesPromise = null;
      });

    return normalizedCountriesPromise;
  },

  // Lookup a specific country by name using the cached global dataset (zero extra CORS calls)
  async getCountryByName(countryName) {
    if (!countryName) return null;
    try {
      const target = countryName.trim().toLowerCase();
      const countries = await this.getAllCountries();
      if (!countries.length) return null;

      return (
        countries.find((c) => c.name.toLowerCase() === target) ||
        countries.find((c) => c.officialName.toLowerCase() === target) ||
        countries.find((c) => c.name.toLowerCase().includes(target) || target.includes(c.name.toLowerCase())) ||
        null
      );
    } catch {
      return null;
    }
  },
};
