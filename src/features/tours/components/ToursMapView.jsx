import { useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { FiMapPin, FiNavigation } from 'react-icons/fi';
import { useCurrencyStore } from '@core/stores/currencyStore';
import { useI18nStore } from '@core/i18n/useI18nStore';
import { getEffectiveUnitPrice } from '@core/utils/pricing';
import { getTourCancellationPolicy } from '@core/utils/cancellationPolicy';

// Real geographic coordinates [lat, lng] covering all major cities & landmarks across the 76-tour catalog
const CITY_COORDINATES = {
  // Europe
  paris: [48.8566, 2.3522],
  rome: [41.9028, 12.4964],
  santorini: [36.4618, 25.3753],
  oia: [36.4618, 25.3753],
  barcelona: [41.3874, 2.1686],
  athens: [37.9838, 23.7275],
  zermatt: [46.0207, 7.7491],
  matterhorn: [46.0207, 7.7491],
  istanbul: [41.0082, 28.9784],
  cappadocia: [38.6431, 34.8289],
  goreme: [38.6431, 34.8289],
  venice: [45.4408, 12.3155],
  amalfi: [40.634, 14.6027],
  positano: [40.6281, 14.485],
  florence: [43.7696, 11.2558],
  dubrovnik: [42.6507, 18.0944],
  prague: [50.0755, 14.4378],
  hallstatt: [47.5622, 13.6493],
  vienna: [48.2082, 16.3738],
  bruges: [51.2093, 3.2247],
  edinburgh: [55.9533, -3.1883],
  london: [51.5072, -0.1276],
  lisbon: [38.7223, -9.1393],
  porto: [41.1579, -8.6291],
  geiranger: [62.1008, 7.2059],
  reykjavik: [64.1466, -21.9426],
  normandy: [48.6361, -1.5115],
  'mont-saint-michel': [48.6361, -1.5115],
  amsterdam: [52.3676, 4.9041],
  zurich: [47.3769, 8.5417],
  interlaken: [46.6863, 7.8632],
  mykonos: [37.4467, 25.3289],
  granada: [37.1773, -3.5986],
  seville: [37.3891, -5.9845],
  madrid: [40.4168, -3.7038],
  milan: [45.4642, 9.19],
  naples: [40.8518, 14.2681],
  dublin: [53.3498, -6.2603],
  stockholm: [59.3293, 18.0686],
  oslo: [59.9139, 10.7522],
  copenhagen: [55.6761, 12.5683],
  budapest: [47.4979, 19.0402],
  krakow: [50.0647, 19.945],
  munich: [48.1351, 11.582],
  berlin: [52.52, 13.405],

  // Asia & Middle East
  tokyo: [35.6762, 139.6503],
  fuji: [35.3606, 138.7274],
  'mount fuji': [35.3606, 138.7274],
  kyoto: [35.0116, 135.7681],
  osaka: [34.6937, 135.5023],
  agra: [27.1767, 78.0081],
  jaipur: [26.9124, 75.7873],
  delhi: [28.6139, 77.209],
  dubai: [25.2048, 55.2708],
  'abu dhabi': [24.4539, 54.3773],
  petra: [30.3285, 35.4444],
  'wadi rum': [29.5765, 35.4194],
  amman: [31.9454, 35.9284],
  'siem reap': [13.3633, 103.8564],
  angkor: [13.4125, 103.867],
  beijing: [39.9042, 116.4074],
  shanghai: [31.2304, 121.4737],
  singapore: [1.3521, 103.8198],
  male: [4.1755, 73.5093],
  'malé': [4.1755, 73.5093],
  maldives: [3.2028, 73.2207],
  bali: [-8.4095, 115.1889],
  ubud: [-8.5069, 115.2625],
  'ha long': [20.9101, 107.1839],
  halong: [20.9101, 107.1839],
  hanoi: [21.0278, 105.8342],
  yogyakarta: [-7.7956, 110.3695],
  borobudur: [-7.6079, 110.2038],
  seoul: [37.5665, 126.978],
  busan: [35.1796, 129.0756],
  bangkok: [13.7563, 100.5018],
  phuket: [7.8804, 98.3923],
  chiang: [18.7883, 98.9853],
  kathmandu: [27.7172, 85.324],
  samarkand: [39.6542, 66.9597],
  doha: [25.2854, 51.531],
  muscat: [23.588, 58.3829],
  alula: [26.6084, 37.9232],
  'hong kong': [22.3193, 114.1694],
  taipei: [25.033, 121.5654],

  // Africa
  giza: [29.9792, 31.1342],
  cairo: [30.0444, 31.2357],
  luxor: [25.6872, 32.6396],
  aswan: [24.0889, 32.8998],
  sharm: [27.9158, 34.33],
  'cape town': [-33.9249, 18.4241],
  livingstone: [-17.8419, 25.8543],
  'victoria falls': [-17.9243, 25.8572],
  serengeti: [-2.3333, 34.8333],
  marrakesh: [31.6295, -7.9811],
  marrakech: [31.6295, -7.9811],
  chefchaouen: [35.1688, -5.2636],
  fes: [34.0181, -5.0078],
  casablanca: [33.5731, -7.5898],
  zanzibar: [-6.1659, 39.2026],
  nairobi: [-1.2921, 36.8219],
  'masai mara': [-1.4061, 35.0186],
  windhoek: [-22.5609, 17.0658],
  sossusvlei: [-24.7274, 15.3424],
  kigali: [-1.9441, 30.0619],
  kruger: [-23.9884, 31.5547],

  // Americas
  cusco: [-13.5319, -71.9675],
  'machu picchu': [-13.1631, -72.545],
  lima: [-12.0464, -77.0428],
  rio: [-22.9068, -43.1729],
  'rio de janeiro': [-22.9068, -43.1729],
  iguazu: [-25.6953, -54.4367],
  iguassu: [-25.6953, -54.4367],
  uyuni: [-20.1338, -67.4891],
  patagonia: [-50.9423, -73.4068],
  'torres del paine': [-50.9423, -73.4068],
  'el calafate': [-50.3379, -72.2648],
  galapagos: [-0.9538, -90.9656],
  'galápagos': [-0.9538, -90.9656],
  yucatan: [20.6843, -88.5678],
  'yucatán': [20.6843, -88.5678],
  cancun: [21.1619, -86.8515],
  tulum: [20.2114, -87.4654],
  'chichen itza': [20.6843, -88.5678],
  'mexico city': [19.4326, -99.1332],
  'new york': [40.7128, -74.006],
  'grand canyon': [36.1069, -112.1129],
  'san francisco': [37.7749, -122.4194],
  banff: [51.1784, -115.5708],
  vancouver: [49.2827, -123.1207],
  toronto: [43.6532, -79.3832],
  'buenos aires': [-34.6037, -58.3816],
  santiago: [-33.4489, -70.6693],
  cartagena: [10.391, -75.4794],
  havana: [23.1136, -82.3666],
  'costa rica': [9.7489, -83.7534],
  arenal: [10.4626, -84.7032],
  miami: [25.7617, -80.1918],
  hawaii: [20.7984, -156.3319],
  maui: [20.7984, -156.3319],
  yellowstone: [44.428, -110.5885],
  yosemite: [37.8651, -119.5383],

  // Oceania
  sydney: [-33.8688, 151.2093],
  melbourne: [-37.8136, 144.9631],
  'milford sound': [-44.6414, 167.8974],
  queenstown: [-45.0312, 168.6626],
  auckland: [-36.8485, 174.7633],
  'bora bora': [-16.5004, -151.7415],
  tahiti: [-17.6509, -149.426],
  uluru: [-25.3444, 131.0369],
  'great barrier reef': [-18.2871, 147.6992],
  cairns: [-16.9186, 145.7781],
  fiji: [-17.7134, 178.065],
};

// Country centroid fallback when city is not explicitly matched
const COUNTRY_COORDINATES = {
  france: [46.2276, 2.2137],
  italy: [41.8719, 12.5674],
  greece: [39.0742, 21.8243],
  spain: [40.4637, -3.7492],
  switzerland: [46.8182, 8.2275],
  turkey: [38.9637, 35.2433],
  croatia: [45.1, 15.2],
  'czech republic': [49.8175, 15.473],
  czechia: [49.8175, 15.473],
  austria: [47.5162, 14.5501],
  belgium: [50.5039, 4.4699],
  'united kingdom': [55.3781, -3.436],
  scotland: [56.4907, -4.2026],
  uk: [55.3781, -3.436],
  portugal: [39.3999, -8.2245],
  norway: [60.472, 8.4689],
  iceland: [64.9631, -19.0208],
  germany: [51.1657, 10.4515],
  netherlands: [52.1326, 5.2913],
  ireland: [53.1424, -7.6921],
  sweden: [60.1282, 18.6435],
  denmark: [56.2639, 9.5018],
  hungary: [47.1625, 19.5033],
  poland: [51.9194, 19.1451],
  japan: [36.2048, 138.2529],
  india: [20.5937, 78.9629],
  'united arab emirates': [23.4241, 53.8478],
  uae: [23.4241, 53.8478],
  jordan: [30.5852, 36.2384],
  cambodia: [12.5657, 104.991],
  china: [35.8617, 104.1954],
  singapore: [1.3521, 103.8198],
  maldives: [3.2028, 73.2207],
  indonesia: [-0.7893, 113.9213],
  vietnam: [14.0583, 108.2772],
  'south korea': [35.9078, 127.7669],
  korea: [35.9078, 127.7669],
  thailand: [15.87, 100.9925],
  nepal: [28.3949, 84.124],
  oman: [21.4735, 55.9754],
  qatar: [25.3548, 51.1839],
  'saudi arabia': [23.8859, 45.0792],
  egypt: [26.8206, 30.8025],
  'south africa': [-30.5595, 22.9375],
  zambia: [-13.1339, 27.8493],
  zimbabwe: [-19.0154, 29.1549],
  tanzania: [-6.369, 34.8888],
  morocco: [31.7917, -7.0926],
  kenya: [-0.0236, 37.9062],
  namibia: [-22.9576, 18.4904],
  rwanda: [-1.9403, 29.8739],
  peru: [-9.19, -75.0152],
  brazil: [-14.235, -51.9253],
  argentina: [-38.4161, -63.6167],
  bolivia: [-16.2902, -63.5887],
  chile: [-35.6751, -71.543],
  ecuador: [-1.8312, -78.1834],
  mexico: [23.6345, -102.5528],
  'united states': [37.0902, -95.7129],
  usa: [37.0902, -95.7129],
  canada: [56.1304, -106.3468],
  colombia: [4.5709, -74.2973],
  'costa rica': [9.7489, -83.7534],
  cuba: [21.5218, -77.7812],
  australia: [-25.2744, 133.7751],
  'new zealand': [-40.9006, 174.886],
  'french polynesia': [-17.6797, -149.4068],
  fiji: [-17.7134, 178.065],
};

const CONTINENT_COORDINATES = {
  europe: [48.5, 11.0],
  asia: [28.0, 96.0],
  africa: [2.0, 20.0],
  'north america': [41.0, -98.0],
  'south america': [-16.0, -60.0],
  americas: [10.0, -78.0],
  oceania: [-25.0, 142.0],
};

function normalizeGeoKey(str) {
  return String(str || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesGeoToken(haystack, key) {
  if (!haystack || !key) return false;
  const pattern = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(key)}(?:$|[^a-z0-9])`);
  return pattern.test(haystack);
}

const CITY_ENTRIES = Object.entries(CITY_COORDINATES)
  .map(([key, coords]) => [normalizeGeoKey(key), coords])
  .sort((a, b) => b[0].length - a[0].length);

const COUNTRY_ENTRIES = Object.entries(COUNTRY_COORDINATES)
  .map(([key, coords]) => [normalizeGeoKey(key), coords])
  .sort((a, b) => b[0].length - a[0].length);

function resolveTourCoordinates(tour) {
  // Prefer explicit lat/lng if stored on tour doc
  const explicitLat = Number(tour?.lat ?? tour?.coordinates?.lat);
  const explicitLng = Number(tour?.lng ?? tour?.coordinates?.lng);
  if (
    Number.isFinite(explicitLat) &&
    Number.isFinite(explicitLng) &&
    (explicitLat !== 0 || explicitLng !== 0)
  ) {
    return [explicitLat, explicitLng];
  }

  const cityKey = normalizeGeoKey(tour?.city);
  if (cityKey && CITY_COORDINATES[cityKey]) {
    return CITY_COORDINATES[cityKey];
  }

  // Search city/landmark tokens inside city, location, or title (longest keys first, word-boundary safe)
  const haystack = normalizeGeoKey(
    `${tour?.city || ''} ${tour?.location || ''} ${tour?.title || ''}`
  );
  for (const [key, coords] of CITY_ENTRIES) {
    if (matchesGeoToken(haystack, key)) {
      return coords;
    }
  }

  // Fallback to country centroid
  const countryKey = normalizeGeoKey(tour?.country);
  if (countryKey && COUNTRY_COORDINATES[countryKey]) {
    return COUNTRY_COORDINATES[countryKey];
  }
  const countryHaystack = normalizeGeoKey(`${tour?.country || ''} ${tour?.location || ''}`);
  for (const [key, coords] of COUNTRY_ENTRIES) {
    if (matchesGeoToken(countryHaystack, key)) {
      return coords;
    }
  }

  // Final fallback to continent centroid
  const continentKey = normalizeGeoKey(tour?.continent);
  if (continentKey && CONTINENT_COORDINATES[continentKey]) {
    return CONTINENT_COORDINATES[continentKey];
  }

  return [25.0, 15.0];
}

function getPolicyBadgeInfo(tour, t) {
  const policy = getTourCancellationPolicy(tour);
  const id = typeof policy === 'string' ? policy : policy?.id;
  if (id === 'flexible') {
    return {
      id: 'flexible',
      label: t('crs.freeCancelBadge'),
      isFlexible: true,
    };
  }
  if (id === 'strict') {
    return {
      id: 'strict',
      label: t('crs.strictPolicyBadge'),
      isFlexible: false,
    };
  }
  return {
    id: 'moderate',
    label: t('crs.moderatePolicyBadge'),
    isFlexible: false,
  };
}

export default function ToursMapView({ tours = [] }) {
  const navigate = useNavigate();
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersLayerRef = useRef(null);

  const currency = useCurrencyStore((s) => s.currency);
  const rate = useCurrencyStore((s) => s.rates[s.currency] || 1);
  const rawFormatPrice = useCurrencyStore((s) => s.formatPrice);
  const formatPrice = useCallback(
    (amount, opts) => {
      void currency;
      void rate;
      return rawFormatPrice(amount, opts);
    },
    [currency, rate, rawFormatPrice]
  );

  const lang = useI18nStore((s) => s.lang);
  const rawT = useI18nStore((s) => s.t);
  const t = useCallback(
    (path, params) => {
      void lang;
      return rawT(path, params);
    },
    [lang, rawT]
  );

  // Resolve coordinates & gently spread markers sharing identical coordinates
  const positionedTours = useMemo(() => {
    const coordGroups = new Map();
    const resolved = tours.map((tour) => {
      const coords = resolveTourCoordinates(tour);
      const key = `${coords[0].toFixed(3)},${coords[1].toFixed(3)}`;
      const idx = coordGroups.get(key) || 0;
      coordGroups.set(key, idx + 1);
      return { tour, baseCoords: coords, groupKey: key, groupIndex: idx };
    });

    return resolved.map((item) => {
      const totalInGroup = coordGroups.get(item.groupKey) || 1;
      if (totalInGroup <= 1) {
        return { tour: item.tour, coords: item.baseCoords };
      }
      const angle = (2 * Math.PI * item.groupIndex) / totalInGroup;
      const radius = 0.045;
      return {
        tour: item.tour,
        coords: [
          item.baseCoords[0] + Math.cos(angle) * radius,
          item.baseCoords[1] + Math.sin(angle) * radius,
        ],
      };
    });
  }, [tours]);

  // Initialize Leaflet map safely under React 19 StrictMode
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return undefined;

    // Guard against stale Leaflet container ID during StrictMode remounts
    if (container._leaflet_id) {
      delete container._leaflet_id;
    }

    const map = L.map(container, {
      center: [24, 15],
      zoom: 2,
      minZoom: 2,
      maxZoom: 16,
      scrollWheelZoom: true,
      worldCopyJump: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);

    const markersLayer = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    markersLayerRef.current = markersLayer;

    // Delegated navigation click handler for popup "Explore Tour" buttons
    const handleContainerClick = (event) => {
      const target = event.target.closest?.('[data-explore-tour-id]');
      if (!target) return;
      event.preventDefault();
      const tourId = target.getAttribute('data-explore-tour-id');
      if (tourId) {
        navigate(`/tours/${encodeURIComponent(tourId)}`);
      }
    };

    container.addEventListener('click', handleContainerClick);

    // Ensure tiles size correctly after CSS transitions settle
    const resizeTimer = setTimeout(() => {
      map.invalidateSize();
    }, 120);

    return () => {
      clearTimeout(resizeTimer);
      container.removeEventListener('click', handleContainerClick);
      markersLayer.clearLayers();
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
    };
  }, [navigate]);

  // Render editorial price-pill markers & popups whenever tours, currency, or language change
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    if (positionedTours.length === 0) {
      map.setView([24, 15], 2);
      return;
    }

    const bounds = [];

    positionedTours.forEach(({ tour, coords }) => {
      const unitPrice = getEffectiveUnitPrice(tour);
      const formattedPrice = formatPrice(unitPrice, { decimals: 0 });
      const soldOut = Number(tour.seatsLeft) <= 0;
      const policy = getPolicyBadgeInfo(tour, t);

      const icon = L.divIcon({
        className: 'sonny-map-marker-wrapper',
        html: `<button type="button" class="sonny-price-pill${soldOut ? ' is-sold-out' : ''}" aria-label="${escapeHtml(
          `${tour.title} - ${formattedPrice}`
        )}">${escapeHtml(formattedPrice)}</button>`,
        iconSize: [0, 0],
        iconAnchor: [34, 16],
        popupAnchor: [0, -18],
      });

      const seatsText = soldOut
        ? escapeHtml(t('tours.soldOut'))
        : escapeHtml(t('crs.mapSeatsLeft', { n: Number(tour.seatsLeft) || 0 }));

      const imageHtml = tour.image
        ? `<img src="${escapeHtml(tour.image)}" alt="${escapeHtml(tour.title)}" class="sonny-popup-img" loading="lazy" />`
        : `<div class="sonny-popup-img sonny-popup-img-fallback">${escapeHtml(tour.city || tour.country || 'Tour')}</div>`;

      const popupHtml = `
        <div class="sonny-map-popup">
          <div class="sonny-popup-media">
            ${imageHtml}
            <span class="sonny-popup-policy ${policy.isFlexible ? 'is-flexible' : 'is-moderate'}">
              ${escapeHtml(policy.label)}
            </span>
          </div>
          <div class="sonny-popup-body">
            <div class="sonny-popup-location">${escapeHtml(tour.location || tour.country || '')}</div>
            <h4 class="sonny-popup-title">${escapeHtml(tour.title)}</h4>
            <div class="sonny-popup-meta">
              <span class="sonny-popup-rating">★ ${escapeHtml(tour.rating || '5.0')} <small>(${escapeHtml(
        tour.reviews || 0
      )})</small></span>
              <span class="sonny-popup-seats ${soldOut ? 'is-sold-out' : ''}">${seatsText}</span>
            </div>
            <div class="sonny-popup-footer">
              <span class="sonny-popup-price">${escapeHtml(formattedPrice)}</span>
              <button
                type="button"
                data-explore-tour-id="${escapeHtml(tour.id)}"
                class="sonny-popup-cta"
              >
                ${escapeHtml(t('crs.mapExploreTour'))}
              </button>
            </div>
          </div>
        </div>
      `;

      const marker = L.marker(coords, { icon }).bindPopup(popupHtml, {
        maxWidth: 280,
        minWidth: 250,
        className: 'sonny-editorial-popup',
        closeButton: true,
      });

      marker.on('mouseover', () => {
        if (window.matchMedia?.('(hover: hover)').matches) {
          marker.openPopup();
        }
      });

      marker.addTo(layer);
      bounds.push(coords);
    });

    if (bounds.length === 1) {
      map.setView(bounds[0], 7, { animate: true });
    } else if (bounds.length > 1) {
      map.fitBounds(L.latLngBounds(bounds), {
        padding: [42, 42],
        maxZoom: 11,
        animate: true,
      });
    }
  }, [positionedTours, formatPrice, t]);

  const handleResetView = useCallback(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (positionedTours.length === 0) {
      map.setView([24, 15], 2, { animate: true });
      return;
    }
    const bounds = positionedTours.map((p) => p.coords);
    if (bounds.length === 1) {
      map.setView(bounds[0], 7, { animate: true });
    } else {
      map.fitBounds(L.latLngBounds(bounds), { padding: [42, 42], maxZoom: 11, animate: true });
    }
  }, [positionedTours]);

  return (
    <div className="editorial-card rounded-3xl overflow-hidden border border-line">
      <style>{`
        .sonny-map-marker-wrapper {
          background: transparent !important;
          border: none !important;
        }
        .sonny-price-pill {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          white-space: nowrap;
          padding: 5px 11px;
          border-radius: 999px;
          background: var(--surface-elevated);
          color: var(--ink-primary);
          border: 1.5px solid var(--brand-primary);
          font-size: 12px;
          font-weight: 700;
          letter-spacing: -0.01em;
          box-shadow: 0 6px 18px -6px rgba(24, 22, 19, 0.35);
          cursor: pointer;
          transition: transform 0.18s ease, background-color 0.18s ease, color 0.18s ease;
        }
        .sonny-price-pill:hover {
          background: var(--brand-primary);
          color: var(--brand-primary-fg);
          transform: translateY(-2px) scale(1.06);
          z-index: 600;
        }
        .sonny-price-pill.is-sold-out {
          border-color: var(--ink-muted);
          color: var(--ink-muted);
          opacity: 0.85;
        }
        .sonny-editorial-popup .leaflet-popup-content-wrapper {
          background: var(--surface-elevated);
          color: var(--ink-primary);
          border: 1px solid var(--border-strong);
          border-radius: 18px;
          padding: 0;
          overflow: hidden;
          box-shadow: var(--shadow-card-hover);
        }
        .sonny-editorial-popup .leaflet-popup-tip {
          background: var(--surface-elevated);
          border: 1px solid var(--border-strong);
        }
        .sonny-editorial-popup .leaflet-popup-content {
          margin: 0;
          width: 264px !important;
        }
        .sonny-editorial-popup a.leaflet-popup-close-button {
          top: 8px;
          right: 8px;
          width: 24px;
          height: 24px;
          border-radius: 999px;
          background: rgba(16, 15, 13, 0.55);
          color: #fbf9f4 !important;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 16px;
          line-height: 1;
        }
        .sonny-popup-media {
          position: relative;
          height: 128px;
          background: var(--surface-subtle);
          overflow: hidden;
        }
        .sonny-popup-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .sonny-popup-img-fallback {
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 12px;
          color: var(--ink-muted);
        }
        .sonny-popup-policy {
          position: absolute;
          bottom: 8px;
          left: 8px;
          padding: 3px 9px;
          border-radius: 999px;
          font-size: 10px;
          font-weight: 700;
          backdrop-filter: blur(8px);
        }
        .sonny-popup-policy.is-flexible {
          background: rgba(30, 77, 69, 0.9);
          color: #fbf9f4;
        }
        .sonny-popup-policy.is-moderate {
          background: rgba(24, 22, 19, 0.72);
          color: #fbf9f4;
        }
        .sonny-popup-body {
          padding: 12px 14px 14px;
        }
        .sonny-popup-location {
          font-size: 10px;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          color: var(--ink-muted);
          margin-bottom: 3px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .sonny-popup-title {
          font-family: var(--font-display);
          font-size: 15px;
          font-weight: 700;
          color: var(--ink-primary);
          margin: 0 0 8px;
          line-height: 1.25;
        }
        .sonny-popup-meta {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 11px;
          color: var(--ink-secondary);
          margin-bottom: 10px;
        }
        .sonny-popup-rating {
          color: var(--brand-gold);
          font-weight: 600;
        }
        .sonny-popup-rating small {
          color: var(--ink-muted);
          font-weight: 400;
        }
        .sonny-popup-seats.is-sold-out {
          color: #b8502c;
          font-weight: 700;
        }
        .sonny-popup-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding-top: 10px;
          border-top: 1px solid var(--border-subtle);
        }
        .sonny-popup-price {
          font-size: 16px;
          font-weight: 700;
          color: var(--brand-primary);
        }
        .sonny-popup-cta {
          padding: 6px 13px;
          border-radius: 999px;
          border: none;
          background: var(--brand-primary);
          color: var(--brand-primary-fg);
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
          transition: background-color 0.2s ease, transform 0.2s ease;
        }
        .sonny-popup-cta:hover {
          background: var(--brand-primary-hover);
          transform: translateY(-1px);
        }
      `}</style>

      {/* Editorial Map Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-surface-alt border-b border-line">
        <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-ink">
          <span className="w-7 h-7 rounded-full bg-brand-soft text-brand flex items-center justify-center shrink-0">
            <FiMapPin className="w-3.5 h-3.5" />
          </span>
          <span>{t('crs.mapShowing', { count: positionedTours.length })}</span>
        </div>

        <button
          type="button"
          onClick={handleResetView}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full editorial-pill text-xs font-medium cursor-pointer"
        >
          <FiNavigation className="w-3.5 h-3.5 text-brand" />
          <span>{t('crs.mapFitAll')}</span>
        </button>
      </div>

      {/* Interactive Leaflet Map Container */}
      <div className="relative h-[540px] sm:h-[600px] w-full bg-surface-subtle">
        <div
          ref={mapContainerRef}
          className="w-full h-full z-0"
          role="region"
          aria-label={t('crs.viewMap')}
        />
        {positionedTours.length === 0 && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-surface/75 backdrop-blur-xs pointer-events-none">
            <p className="px-5 py-3 rounded-2xl editorial-card text-sm text-ink-muted">
              {t('crs.mapNoTours')}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
