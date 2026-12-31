// Enterprise image URL optimization, responsive srcSet generation, and bounded LRU preloading.

// Official Wikimedia Foundation thumbnail bucket widths (https://w.wiki/GHai).
// Requesting non-bucket widths like 320px or 640px returns HTTP 400 on thumb.wikimedia.org.
export const WIKIMEDIA_STANDARD_WIDTHS = [250, 330, 500, 960, 1280, 1920];

export const IMAGE_SIZE_WIDTHS = {
  thumb: 330,
  card: 500,
  hero: 1280,
};

export const RESPONSIVE_SRCSET_WIDTHS = {
  thumb: [250, 330, 500],
  card: [330, 500, 960],
  hero: [500, 960, 1280],
};

export function snapWikimediaWidth(width) {
  const numeric = Math.round(Number(width));
  if (!Number.isFinite(numeric) || numeric <= 0) return IMAGE_SIZE_WIDTHS.card;
  let closest = WIKIMEDIA_STANDARD_WIDTHS[0];
  let minDiff = Math.abs(numeric - closest);
  for (const bucket of WIKIMEDIA_STANDARD_WIDTHS) {
    const diff = Math.abs(numeric - bucket);
    if (diff < minDiff) {
      minDiff = diff;
      closest = bucket;
    }
  }
  return closest;
}

export const DEFAULT_IMAGE_SIZES = {
  thumb: '(max-width: 640px) 80px, 120px',
  card: '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw',
  hero: '(max-width: 1280px) 100vw, 1280px',
};

const WIKIMEDIA_THUMB_HOSTS = new Set(['upload.wikimedia.org', 'thumb.wikimedia.org']);
const WIKIMEDIA_THUMB_SEGMENT_RE = /^((?:[a-z0-9]+-)*)\d+px-/i;
const SPECIAL_FILEPATH_RE = /^\/wiki\/Special:FilePath\/.+/i;

function isWikimediaUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    return (
      WIKIMEDIA_THUMB_HOSTS.has(parsed.hostname) ||
      (parsed.hostname === 'commons.wikimedia.org' && SPECIAL_FILEPATH_RE.test(parsed.pathname))
    );
  } catch {
    return false;
  }
}

const MAX_PRELOAD_CACHE_SIZE = 120;
const MAX_CONCURRENT_PRELOADS = 4;
const MAX_PRELOAD_QUEUE_SIZE = 24;

export function createLruCache(maxSize = 120) {
  const limit = Math.max(1, Number(maxSize) || 120);
  const store = new Map();

  return {
    get(key) {
      if (!store.has(key)) return undefined;
      const value = store.get(key);
      store.delete(key);
      store.set(key, value);
      return value;
    },
    has(key) {
      return store.has(key);
    },
    set(key, value) {
      if (store.has(key)) {
        store.delete(key);
      } else if (store.size >= limit) {
        const oldestKey = store.keys().next().value;
        if (oldestKey !== undefined) store.delete(oldestKey);
      }
      store.set(key, value);
      return value;
    },
    delete(key) {
      return store.delete(key);
    },
    clear() {
      store.clear();
    },
    get size() {
      return store.size;
    },
  };
}

function normalizeWidth(width) {
  const numeric = Math.round(Number(width));
  if (!Number.isFinite(numeric) || numeric <= 0) return IMAGE_SIZE_WIDTHS.card;
  return numeric;
}

function rewriteWikimediaThumbPath(pathname, width) {
  const lastSlash = pathname.lastIndexOf('/');
  if (lastSlash === -1) return null;

  const dir = pathname.slice(0, lastSlash + 1);
  const filename = pathname.slice(lastSlash + 1);
  if (!WIKIMEDIA_THUMB_SEGMENT_RE.test(filename)) return null;

  return `${dir}${filename.replace(WIKIMEDIA_THUMB_SEGMENT_RE, `$1${width}px-`)}`;
}

export function isOptimizableImageUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;

  try {
    const parsed = new URL(trimmed);

    if (parsed.hostname === 'images.unsplash.com' && parsed.pathname.length > 1) {
      return true;
    }

    if (WIKIMEDIA_THUMB_HOSTS.has(parsed.hostname)) {
      const lastSlash = parsed.pathname.lastIndexOf('/');
      const filename = lastSlash === -1 ? '' : parsed.pathname.slice(lastSlash + 1);
      if (WIKIMEDIA_THUMB_SEGMENT_RE.test(filename) || parsed.searchParams.has('width')) {
        return true;
      }
    }

    if (parsed.hostname === 'commons.wikimedia.org' && SPECIAL_FILEPATH_RE.test(parsed.pathname)) {
      return true;
    }

    return false;
  } catch {
    return false;
  }
}

export function optimizeImageUrlAtWidth(rawUrl, targetWidth) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  const width = normalizeWidth(targetWidth);

  try {
    const parsed = new URL(trimmed);

    // 1. Unsplash CDN optimizer
    if (parsed.hostname === 'images.unsplash.com' && parsed.pathname.length > 1) {
      parsed.searchParams.set('auto', 'format');
      parsed.searchParams.set('fit', 'crop');
      parsed.searchParams.set('w', String(width));
      parsed.searchParams.set('q', '75');
      return parsed.toString();
    }

    // 2. Wikimedia upload & thumb CDN optimizer (upload.wikimedia.org + thumb.wikimedia.org)
    // Always snap to Wikimedia's official thumbnail buckets (250/330/500/960/1280/1920) to avoid HTTP 400.
    if (WIKIMEDIA_THUMB_HOSTS.has(parsed.hostname)) {
      const wikiWidth = snapWikimediaWidth(width);
      const rewrittenPath = rewriteWikimediaThumbPath(parsed.pathname, wikiWidth);
      if (rewrittenPath) {
        parsed.pathname = rewrittenPath;
        return parsed.toString();
      }
      if (parsed.searchParams.has('width')) {
        parsed.searchParams.set('width', String(wikiWidth));
        return parsed.toString();
      }
      return trimmed;
    }

    // 3. Wikimedia Commons Special:FilePath redirect optimizer
    if (parsed.hostname === 'commons.wikimedia.org' && SPECIAL_FILEPATH_RE.test(parsed.pathname)) {
      parsed.searchParams.set('width', String(snapWikimediaWidth(width)));
      return parsed.toString();
    }

    return trimmed;
  } catch {
    return trimmed;
  }
}

export function optimizeImageUrl(rawUrl, size = 'card') {
  const width = IMAGE_SIZE_WIDTHS[size] || IMAGE_SIZE_WIDTHS.card;
  return optimizeImageUrlAtWidth(rawUrl, width);
}

export function generateImageSrcSet(rawUrl, size = 'card') {
  if (!isOptimizableImageUrl(rawUrl)) return '';

  const widths = RESPONSIVE_SRCSET_WIDTHS[size] || RESPONSIVE_SRCSET_WIDTHS.card;
  const seen = new Set();
  const candidates = [];

  for (const width of widths) {
    const candidateUrl = optimizeImageUrlAtWidth(rawUrl, width);
    if (!candidateUrl || seen.has(candidateUrl)) continue;
    seen.add(candidateUrl);
    const descriptorWidth = isWikimediaUrl(rawUrl) ? snapWikimediaWidth(width) : width;
    candidates.push(`${candidateUrl} ${descriptorWidth}w`);
  }

  return candidates.join(', ');
}

export function getDefaultImageSizes(size = 'card') {
  return DEFAULT_IMAGE_SIZES[size] || DEFAULT_IMAGE_SIZES.card;
}

export function getResponsiveImageProps(rawUrl, size = 'card', customSizes) {
  const src = optimizeImageUrl(rawUrl, size);
  if (!src) {
    return { src: '', srcSet: undefined, sizes: undefined };
  }

  const srcSet = generateImageSrcSet(rawUrl, size);
  if (!srcSet) {
    return { src, srcSet: undefined, sizes: undefined };
  }

  return {
    src,
    srcSet,
    sizes: customSizes || getDefaultImageSizes(size),
  };
}

// Bounded LRU + concurrency-capped image preloader
const preloadedUrlCache = createLruCache(MAX_PRELOAD_CACHE_SIZE);
const inFlightPreloads = new Map();
const preloadQueue = [];
let activePreloadCount = 0;

function drainPreloadQueue() {
  while (activePreloadCount < MAX_CONCURRENT_PRELOADS && preloadQueue.length > 0) {
    const nextJob = preloadQueue.shift();
    if (!nextJob) break;
    startPreloadJob(nextJob);
  }
}

function startPreloadJob(job) {
  const { url, resolve } = job;
  if (typeof Image === 'undefined') {
    inFlightPreloads.delete(url);
    resolve(false);
    return;
  }

  activePreloadCount += 1;
  const img = new Image();
  img.decoding = 'async';

  const finalize = (loaded) => {
    img.onload = null;
    img.onerror = null;
    activePreloadCount = Math.max(0, activePreloadCount - 1);
    inFlightPreloads.delete(url);
    if (loaded) {
      preloadedUrlCache.set(url, true);
    }
    resolve(loaded);
    drainPreloadQueue();
  };

  img.onload = () => finalize(true);
  img.onerror = () => finalize(false);
  img.src = url;
}

export function preloadImageUrl(rawUrl, size = 'hero') {
  const optimizedUrl = optimizeImageUrl(rawUrl, size);
  if (!optimizedUrl) return Promise.resolve(false);

  if (preloadedUrlCache.has(optimizedUrl)) {
    preloadedUrlCache.get(optimizedUrl);
    return Promise.resolve(true);
  }

  const existing = inFlightPreloads.get(optimizedUrl);
  if (existing) return existing;

  if (typeof Image === 'undefined') {
    return Promise.resolve(false);
  }

  const promise = new Promise((resolve) => {
    const job = { url: optimizedUrl, resolve };

    if (activePreloadCount < MAX_CONCURRENT_PRELOADS) {
      startPreloadJob(job);
    } else {
      if (preloadQueue.length >= MAX_PRELOAD_QUEUE_SIZE) {
        const dropped = preloadQueue.shift();
        if (dropped) {
          inFlightPreloads.delete(dropped.url);
          dropped.resolve(false);
        }
      }
      preloadQueue.push(job);
    }
  });

  inFlightPreloads.set(optimizedUrl, promise);
  return promise;
}

export function getPreloadCacheStats() {
  return {
    cached: preloadedUrlCache.size,
    inFlight: activePreloadCount,
    queued: preloadQueue.length,
    maxCacheSize: MAX_PRELOAD_CACHE_SIZE,
    maxConcurrency: MAX_CONCURRENT_PRELOADS,
  };
}

export function clearPreloadCache() {
  preloadedUrlCache.clear();
  while (preloadQueue.length > 0) {
    const dropped = preloadQueue.shift();
    if (dropped) {
      inFlightPreloads.delete(dropped.url);
      dropped.resolve(false);
    }
  }
}
