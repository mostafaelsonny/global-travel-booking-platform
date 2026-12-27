import { fetchJson } from './httpClient';

const GEOCODING_BASE = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_BASE = 'https://api.open-meteo.com/v1/forecast';

// WMO Weather Interpretation Codes
const WMO_CODES = {
  0: { en: 'Clear Sky', ar: 'سماء صافية', icon: '☀️' },
  1: { en: 'Mainly Clear', ar: 'صافٍ غالباً', icon: '🌤️' },
  2: { en: 'Partly Cloudy', ar: 'غائم جزئياً', icon: '⛅' },
  3: { en: 'Overcast', ar: 'غائم كلياً', icon: '☁️' },
  45: { en: 'Foggy', ar: 'ضبابي', icon: '🌫️' },
  48: { en: 'Rime Fog', ar: 'ضباب كثيف', icon: '🌫️' },
  51: { en: 'Light Drizzle', ar: 'رذاذ خفيف', icon: '🌦️' },
  53: { en: 'Drizzle', ar: 'رذاذ متوسط', icon: '🌦️' },
  55: { en: 'Heavy Drizzle', ar: 'رذاذ كثيف', icon: '🌧️' },
  61: { en: 'Light Rain', ar: 'أمطار خفيفة', icon: '🌧️' },
  63: { en: 'Moderate Rain', ar: 'أمطار متوسطة', icon: '🌧️' },
  65: { en: 'Heavy Rain', ar: 'أمطار غزيرة', icon: '⛈️' },
  71: { en: 'Light Snow', ar: 'ثلوج خفيفة', icon: '🌨️' },
  73: { en: 'Moderate Snow', ar: 'ثلوج متوسطة', icon: '❄️' },
  75: { en: 'Heavy Snow', ar: 'ثلوج كثيفة', icon: '❄️' },
  80: { en: 'Rain Showers', ar: 'زخات مطر', icon: '🌦️' },
  81: { en: 'Moderate Showers', ar: 'زخات متوسطة', icon: '🌧️' },
  82: { en: 'Violent Showers', ar: 'زخات غزيرة', icon: '⛈️' },
  95: { en: 'Thunderstorm', ar: 'عاصفة رعدية', icon: '⛈️' },
  96: { en: 'Thunderstorm & Hail', ar: 'عاصفة رعدية مع برد', icon: '⛈️' },
  99: { en: 'Severe Thunderstorm', ar: 'عاصفة رعدية شديدة', icon: '⛈️' },
};

export function decodeWeatherCode(code) {
  return WMO_CODES[code] || { en: 'Variable', ar: 'متقلب', icon: '🌡️' };
}

export const weatherApi = {
  // Resolve city/place name to real latitude & longitude via Open-Meteo Geocoding
  async geocodeLocation(query) {
    if (!query) return null;
    try {
      const encoded = encodeURIComponent(query.trim());
      const data = await fetchJson(`${GEOCODING_BASE}?name=${encoded}&count=1&language=en&format=json`, {
        ttlMs: 24 * 60 * 60 * 1000,
      });
      const hit = data?.results?.[0];
      if (!hit) return null;
      return {
        name: hit.name,
        country: hit.country,
        lat: hit.latitude,
        lng: hit.longitude,
        timezone: hit.timezone,
      };
    } catch {
      return null;
    }
  },

  // Fetch real-time current weather + 5-day forecast for coordinates
  async getForecast(lat, lng) {
    if (lat == null || lng == null) return null;
    const url =
      `${FORECAST_BASE}?latitude=${lat}&longitude=${lng}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min` +
      `&forecast_days=5&timezone=auto`;

    const data = await fetchJson(url, { ttlMs: 15 * 60 * 1000 });
    if (!data?.current) return null;

    const currentCondition = decodeWeatherCode(data.current.weather_code);
    const daily = (data.daily?.time || []).map((date, idx) => ({
      date,
      max: Math.round(data.daily.temperature_2m_max[idx]),
      min: Math.round(data.daily.temperature_2m_min[idx]),
      condition: decodeWeatherCode(data.daily.weather_code[idx]),
    }));

    return {
      temperature: Math.round(data.current.temperature_2m),
      feelsLike: Math.round(data.current.apparent_temperature),
      humidity: data.current.relative_humidity_2m,
      windSpeed: Math.round(data.current.wind_speed_10m),
      condition: currentCondition,
      timezone: data.timezone,
      daily,
    };
  },
};
