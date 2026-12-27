import { fetchJson } from './httpClient';

const REST_COUNTRIES_BASE = 'https://restcountries.com/v3.1';
const FIELDS = 'name,cca2,capital,region,subregion,population,flags,latlng,currencies,languages,timezones,maps';

// Normalize REST Countries response into a clean app model
function normalizeCountry(raw) {
  const currencyEntry = raw.currencies ? Object.entries(raw.currencies)[0] : null;
  const languages = raw.languages ? Object.values(raw.languages) : [];

  return {
    id: raw.cca2 || raw.name?.common,
    code: raw.cca2 || '',
    name: raw.name?.common || 'Unknown',
    officialName: raw.name?.official || raw.name?.common || 'Unknown',
    capital: Array.isArray(raw.capital) && raw.capital.length > 0 ? raw.capital[0] : 'N/A',
    continent: raw.region || 'Other',
    subregion: raw.subregion || '',
    population: raw.population || 0,
    flag: raw.flags?.svg || raw.flags?.png || '',
    flagAlt: raw.flags?.alt || `${raw.name?.common} flag`,
    lat: Array.isArray(raw.latlng) ? raw.latlng[0] : null,
    lng: Array.isArray(raw.latlng) ? raw.latlng[1] : null,
    currencyCode: currencyEntry ? currencyEntry[0] : 'USD',
    currencyName: currencyEntry ? currencyEntry[1]?.name : 'US Dollar',
    currencySymbol: currencyEntry ? currencyEntry[1]?.symbol || currencyEntry[0] : '$',
    languages,
    timezone: Array.isArray(raw.timezones) && raw.timezones.length > 0 ? raw.timezones[0] : 'UTC',
    mapUrl: raw.maps?.openStreetMaps || raw.maps?.googleMaps || '',
  };
}

export const countriesApi = {
  // Fetch all real countries from REST Countries (cached 1 hour)
  async getAllCountries() {
    const data = await fetchJson(`${REST_COUNTRIES_BASE}/all?fields=${FIELDS}`, {
      ttlMs: 60 * 60 * 1000,
    });
    return data
      .filter((c) => c.name?.common && c.region && c.region !== 'Antarctic')
      .map(normalizeCountry)
      .sort((a, b) => b.population - a.population);
  },

  // Lookup a specific country by name
  async getCountryByName(countryName) {
    if (!countryName) return null;
    try {
      const encoded = encodeURIComponent(countryName.trim());
      const data = await fetchJson(`${REST_COUNTRIES_BASE}/name/${encoded}?fields=${FIELDS}`, {
        ttlMs: 60 * 60 * 1000,
      });
      if (!Array.isArray(data) || data.length === 0) return null;
      const exact = data.find(
        (c) => c.name?.common?.toLowerCase() === countryName.trim().toLowerCase()
      );
      return normalizeCountry(exact || data[0]);
    } catch {
      return null;
    }
  },
};
