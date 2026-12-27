import { useState, useEffect } from 'react';
import { FiWind, FiDroplet, FiGlobe, FiMapPin, FiExternalLink, FiBookOpen } from 'react-icons/fi';
import { countriesApi } from '@core/api/countriesApi';
import { weatherApi } from '@core/api/weatherApi';
import { wikiMediaApi } from '@core/api/wikiMediaApi';
import { attractionsApi } from '@core/api/attractionsApi';
import { useI18nStore } from '@core/i18n/useI18nStore';
import { LoadingSpinner } from '@shared/components/Loading';

export default function DestinationInsights({ city, country }) {
  const { lang, t } = useI18nStore();
  const [loading, setLoading] = useState(true);
  const [countryInfo, setCountryInfo] = useState(null);
  const [weather, setWeather] = useState(null);
  const [wiki, setWiki] = useState(null);
  const [attractions, setAttractions] = useState([]);

  useEffect(() => {
    let active = true;

    async function loadLiveIntel() {
      setLoading(true);
      const placeQuery = city || country;

      const [cData, geo, wikiData] = await Promise.all([
        countriesApi.getCountryByName(country),
        weatherApi.geocodeLocation(placeQuery),
        wikiMediaApi.getPlaceSummary(placeQuery),
      ]);

      if (!active) return;
      setCountryInfo(cData);
      setWiki(wikiData);

      const lat = geo?.lat ?? cData?.lat;
      const lng = geo?.lng ?? cData?.lng;

      if (lat != null && lng != null) {
        const [forecast, pois] = await Promise.all([
          weatherApi.getForecast(lat, lng),
          attractionsApi.getNearbyAttractions(lat, lng, 8000, 8),
        ]);
        if (!active) return;
        setWeather(forecast);
        setAttractions(pois);
      }

      setLoading(false);
    }

    loadLiveIntel();
    return () => {
      active = false;
    };
  }, [city, country]);

  if (loading) {
    return (
      <div className="editorial-card rounded-2xl p-8 text-center">
        <LoadingSpinner />
        <p className="text-sm text-ink-muted">{t('detail.insights.loading')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Live Open-Meteo Weather */}
      {weather && (
        <div className="editorial-card rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <h3 className="text-lg font-display font-bold text-ink">
                {t('detail.insights.liveWeather')}
              </h3>
              <p className="text-xs text-ink-muted">{city || country} · Open-Meteo Real-Time</p>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-4xl" aria-hidden="true">{weather.condition.icon}</span>
              <div>
                <div className="text-3xl font-bold text-ink">{weather.temperature}°C</div>
                <div className="text-xs text-brand font-semibold">
                  {weather.condition[lang] || weather.condition.en}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 mb-6 text-xs">
            <div className="bg-surface-subtle rounded-xl p-3 flex items-center gap-2 border border-line">
              <span className="text-ink-muted">{t('detail.insights.feelsLike')}:</span>
              <strong className="text-ink">{weather.feelsLike}°C</strong>
            </div>
            <div className="bg-surface-subtle rounded-xl p-3 flex items-center gap-2 border border-line">
              <FiDroplet className="text-brand" />
              <span className="text-ink-muted">{t('detail.insights.humidity')}:</span>
              <strong className="text-ink">{weather.humidity}%</strong>
            </div>
            <div className="bg-surface-subtle rounded-xl p-3 flex items-center gap-2 border border-line">
              <FiWind className="text-brand" />
              <span className="text-ink-muted">{t('detail.insights.wind')}:</span>
              <strong className="text-ink">{weather.windSpeed} km/h</strong>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-2">
            {weather.daily.map((day) => (
              <div key={day.date} className="bg-surface-subtle rounded-xl p-3 text-center border border-line">
                <div className="text-[11px] text-ink-muted mb-1">
                  {new Date(day.date).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', {
                    weekday: 'short',
                  })}
                </div>
                <div className="text-xl mb-1">{day.condition.icon}</div>
                <div className="text-xs font-bold text-ink">
                  {day.max}° <span className="text-ink-muted font-normal">{day.min}°</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live REST Countries Facts */}
      {countryInfo && (
        <div className="editorial-card rounded-2xl p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div className="flex items-center gap-3">
              {countryInfo.flag && (
                <img
                  src={countryInfo.flag}
                  alt={countryInfo.flagAlt}
                  className="w-10 h-7 object-cover rounded border border-line"
                />
              )}
              <div>
                <h3 className="text-lg font-display font-bold text-ink">
                  {t('detail.insights.countryFacts')}
                </h3>
                <p className="text-xs text-ink-muted">{countryInfo.officialName}</p>
              </div>
            </div>
            {countryInfo.mapUrl && (
              <a
                href={countryInfo.mapUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-brand font-semibold hover:underline flex items-center gap-1"
              >
                <FiGlobe /> {t('detail.insights.openMap')} <FiExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
            <div className="bg-surface-subtle rounded-xl p-3 border border-line">
              <p className="text-xs text-ink-muted">{t('detail.insights.capital')}</p>
              <p className="font-semibold text-ink">{countryInfo.capital}</p>
            </div>
            <div className="bg-surface-subtle rounded-xl p-3 border border-line">
              <p className="text-xs text-ink-muted">{t('detail.insights.currency')}</p>
              <p className="font-semibold text-ink">
                {countryInfo.currencyCode} ({countryInfo.currencySymbol})
              </p>
            </div>
            <div className="bg-surface-subtle rounded-xl p-3 border border-line">
              <p className="text-xs text-ink-muted">{t('detail.insights.languages')}</p>
              <p className="font-semibold text-ink truncate">
                {countryInfo.languages.slice(0, 2).join(', ') || '—'}
              </p>
            </div>
            <div className="bg-surface-subtle rounded-xl p-3 border border-line">
              <p className="text-xs text-ink-muted">{t('detail.insights.timezone')}</p>
              <p className="font-semibold text-ink">{countryInfo.timezone}</p>
            </div>
          </div>
        </div>
      )}

      {/* Wikipedia Destination Summary */}
      {wiki?.extract && (
        <div className="editorial-card rounded-2xl p-6">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-lg font-display font-bold text-ink flex items-center gap-2">
              <FiBookOpen className="text-brand" /> {t('detail.insights.wikiSummary')}
            </h3>
            {wiki.pageUrl && (
              <a
                href={wiki.pageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-brand font-semibold hover:underline flex items-center gap-1"
              >
                Wikipedia <FiExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
          <p className="text-sm text-ink-secondary leading-relaxed">{wiki.extract}</p>
        </div>
      )}

      {/* Real Nearby Landmarks */}
      <div className="editorial-card rounded-2xl p-6">
        <h3 className="text-lg font-display font-bold text-ink mb-4 flex items-center gap-2">
          <FiMapPin className="text-brand" /> {t('detail.insights.nearbyAttractions')}
        </h3>
        {attractions.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {attractions.map((poi) => (
              <a
                key={poi.id}
                href={poi.mapUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-surface-subtle border border-line hover:border-line-strong transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink truncate">{poi.name}</p>
                  <p className="text-xs text-ink-muted capitalize">{poi.type}</p>
                </div>
                <FiExternalLink className="w-4 h-4 text-brand shrink-0" />
              </a>
            ))}
          </div>
        ) : (
          <p className="text-sm text-ink-muted">{t('detail.insights.noAttractions')}</p>
        )}
      </div>
    </div>
  );
}
