import { useState, useEffect, useRef, useMemo } from 'react';
import { wikiMediaApi } from '@core/api/wikiMediaApi';

// Module-level cache for resolved Wikimedia fallback queries (instant re-renders across pages)
const resolvedPhotoCache = new Map();
const MAX_PHOTO_CACHE_SIZE = 300;

const SIZE_WIDTHS = {
  thumb: { unsplash: 360, wiki: 320 },
  card: { unsplash: 800, wiki: 640 },
  hero: { unsplash: 1440, wiki: 1280 },
};

function cacheResolvedPhoto(queryKey, url) {
  if (!queryKey || !url) return;
  if (resolvedPhotoCache.size >= MAX_PHOTO_CACHE_SIZE && !resolvedPhotoCache.has(queryKey)) {
    const oldest = resolvedPhotoCache.keys().next().value;
    if (oldest !== undefined) resolvedPhotoCache.delete(oldest);
  }
  resolvedPhotoCache.set(queryKey, url);
}

function optimizeImageUrl(rawUrl, size = 'card') {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  const dims = SIZE_WIDTHS[size] || SIZE_WIDTHS.card;

  try {
    const parsed = new URL(trimmed);

    // 1. Unsplash optimizer: compress raw multi-MB photos by 85-90%
    if (parsed.hostname === 'images.unsplash.com' && parsed.pathname.startsWith('/photo-')) {
      const existingWidth = Number(parsed.searchParams.get('w'));
      if (!parsed.searchParams.has('w')) {
        parsed.searchParams.set('auto', 'format');
        parsed.searchParams.set('fit', 'crop');
        parsed.searchParams.set('w', String(dims.unsplash));
        parsed.searchParams.set('q', '75');
      } else if (Number.isFinite(existingWidth) && existingWidth > dims.unsplash) {
        parsed.searchParams.set('w', String(dims.unsplash));
        if (!parsed.searchParams.has('auto')) parsed.searchParams.set('auto', 'format');
        if (!parsed.searchParams.has('q')) parsed.searchParams.set('q', '75');
      }
      return parsed.toString();
    }

    // 2. Wikimedia thumbnail width selector (320px thumb / 640px card / 1280px hero)
    if (parsed.hostname === 'upload.wikimedia.org' && /\/\d+px-/.test(parsed.pathname)) {
      parsed.pathname = parsed.pathname.replace(/\/\d+px-/, `/${dims.wiki}px-`);
      return parsed.toString();
    }

    return trimmed;
  } catch {
    return trimmed;
  }
}

// Separate wrapper layout classes from inner <img> object-fit/hover-transform classes
function splitImageClasses(className = '') {
  const tokens = className.split(/\s+/).filter(Boolean);
  const wrapperTokens = [];
  const imgTokens = [];
  let hasObjectFit = false;
  let hasDuration = false;

  for (const token of tokens) {
    if (token.startsWith('object-')) {
      hasObjectFit = true;
      imgTokens.push(token);
    } else if (
      token === 'transform' ||
      token.startsWith('group-hover:') ||
      token.startsWith('hover:scale') ||
      token.startsWith('scale-') ||
      token.startsWith('rotate-') ||
      token.startsWith('ease-')
    ) {
      imgTokens.push(token);
    } else if (token.startsWith('duration-')) {
      hasDuration = true;
      imgTokens.push(token);
    } else if (token.startsWith('transition')) {
      // Handled explicitly via transition-[opacity,transform] so fade-in and hover zoom coexist
    } else {
      wrapperTokens.push(token);
    }
  }

  if (!hasObjectFit) imgTokens.push('object-cover');
  if (!hasDuration) imgTokens.push('duration-500');

  return {
    wrapperClass: wrapperTokens.join(' '),
    imgClass: imgTokens.join(' '),
  };
}

export default function SmartImage({
  src,
  alt = '',
  fallbackQuery = '',
  size = 'card',
  className = '',
  loading = 'lazy',
  fetchPriority,
  style,
}) {
  const isEager = loading === 'eager';
  const normalizedQuery = fallbackQuery ? fallbackQuery.trim().toLowerCase() : '';
  const cacheKey = `${src || ''}|${normalizedQuery}|${size}`;

  const containerRef = useRef(null);
  const [isInView, setIsInView] = useState(
    () => isEager || typeof IntersectionObserver === 'undefined'
  );
  const [fallbackState, setFallbackState] = useState({
    key: cacheKey,
    url: null,
    failed: false,
  });
  const [loadedSrc, setLoadedSrc] = useState(null);

  const shouldLoad = isEager || isInView;

  const activeState =
    fallbackState.key === cacheKey ? fallbackState : { key: cacheKey, url: null, failed: false };

  const cachedFallbackUrl =
    !src && normalizedQuery ? resolvedPhotoCache.get(normalizedQuery) || null : null;

  const { wrapperClass, imgClass } = useMemo(() => splitImageClasses(className), [className]);

  // Viewport gating for non-eager images: prevents offscreen cards from triggering fallback fetches
  useEffect(() => {
    if (shouldLoad) return;
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '250px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [shouldLoad]);

  // Resolve Wikimedia fallback only when near viewport and not already cached
  useEffect(() => {
    if (!shouldLoad || src || !normalizedQuery || cachedFallbackUrl) return;
    let active = true;

    wikiMediaApi.getDestinationPhoto(fallbackQuery).then((url) => {
      if (!active) return;
      if (url) {
        cacheResolvedPhoto(normalizedQuery, url);
      }
      setFallbackState({
        key: cacheKey,
        url: url || null,
        failed: !url,
      });
    });

    return () => {
      active = false;
    };
  }, [shouldLoad, src, fallbackQuery, normalizedQuery, cachedFallbackUrl, cacheKey]);

  const rawSrc = activeState.url || src || cachedFallbackUrl || '';
  const optimizedSrc = rawSrc ? optimizeImageUrl(rawSrc, size) : '';
  const isLoaded = isEager || (Boolean(optimizedSrc) && loadedSrc === optimizedSrc);

  const handleLoad = () => {
    if (optimizedSrc) {
      setLoadedSrc(optimizedSrc);
    }
  };

  const handleError = async () => {
    const alreadyTriedFallback = Boolean(activeState.url) || (!src && Boolean(cachedFallbackUrl));

    if (!alreadyTriedFallback && normalizedQuery) {
      const cached = resolvedPhotoCache.get(normalizedQuery);
      if (cached) {
        const optimizedCached = optimizeImageUrl(cached, size);
        if (optimizedCached && optimizedCached !== optimizedSrc) {
          setFallbackState({ key: cacheKey, url: cached, failed: false });
          return;
        }
      }

      const wikiUrl = await wikiMediaApi.getDestinationPhoto(fallbackQuery);
      if (wikiUrl) {
        cacheResolvedPhoto(normalizedQuery, wikiUrl);
        const optimizedWiki = optimizeImageUrl(wikiUrl, size);
        if (optimizedWiki && optimizedWiki !== optimizedSrc) {
          setFallbackState({ key: cacheKey, url: wikiUrl, failed: false });
          return;
        }
      }
    } else if (!src && cachedFallbackUrl) {
      resolvedPhotoCache.delete(normalizedQuery);
    }

    setFallbackState({ key: cacheKey, url: null, failed: true });
  };

  // Permanent failure or neither src nor fallbackQuery provided
  if (activeState.failed || (!src && !normalizedQuery)) {
    return (
      <div
        ref={containerRef}
        className={`bg-surface-subtle flex items-center justify-center text-ink-muted text-xs font-medium px-3 text-center ${wrapperClass}`}
        style={style}
        role="img"
        aria-label={alt}
      >
        <span>{alt || fallbackQuery || 'Destination'}</span>
      </div>
    );
  }

  // Offscreen lazy card or pending Wikimedia lookup: lightweight shimmer placeholder
  if (!shouldLoad || !optimizedSrc) {
    return (
      <div
        ref={containerRef}
        className={`skeleton bg-surface-subtle ${wrapperClass}`}
        style={style}
        role="img"
        aria-label={alt}
      />
    );
  }

  return (
    <span
      ref={containerRef}
      className={`relative block overflow-hidden bg-surface-subtle ${wrapperClass}`}
      style={style}
    >
      {!isLoaded && (
        <span aria-hidden="true" className="absolute inset-0 skeleton pointer-events-none" />
      )}
      <img
        src={optimizedSrc}
        alt={alt}
        loading={loading}
        decoding="async"
        fetchPriority={fetchPriority}
        onLoad={handleLoad}
        onError={handleError}
        className={`w-full h-full transition-[opacity,transform] ${imgClass} ${
          isLoaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </span>
  );
}
