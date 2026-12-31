import { useState, useEffect, useRef, useMemo } from 'react';
import { wikiMediaApi } from '@core/api/wikiMediaApi';
import {
  createLruCache,
  optimizeImageUrl,
  getResponsiveImageProps,
} from '@core/utils/imageOptimizer';

// Module-level bounded LRU cache for resolved Wikimedia fallback queries (instant re-renders across pages)
const resolvedPhotoCache = createLruCache(300);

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
  sizes,
  className = '',
  loading = 'lazy',
  fetchPriority,
  style,
  onLoad,
  onError,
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
    useRawSrc: false,
    failed: false,
  });
  const [loadedSrc, setLoadedSrc] = useState(null);

  const shouldLoad = isEager || isInView;

  const activeState =
    fallbackState.key === cacheKey
      ? fallbackState
      : { key: cacheKey, url: null, useRawSrc: false, failed: false };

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
        resolvedPhotoCache.set(normalizedQuery, url);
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
  const responsive = useMemo(
    () => getResponsiveImageProps(rawSrc, size, sizes),
    [rawSrc, size, sizes]
  );
  const optimizedSrc = activeState.useRawSrc ? rawSrc : responsive.src;
  const srcSet = activeState.useRawSrc ? undefined : responsive.srcSet;
  const computedSizes = activeState.useRawSrc ? undefined : responsive.sizes;

  const isLoaded = isEager || (Boolean(optimizedSrc) && loadedSrc === optimizedSrc);

  const handleLoad = (event) => {
    if (optimizedSrc) {
      setLoadedSrc(optimizedSrc);
    }
    onLoad?.(event);
  };

  const handleError = async (event) => {
    // First defense: if an optimized width/srcSet candidate failed (e.g. smaller source file),
    // retry the exact verified rawSrc without srcSet before giving up or hitting fallback APIs.
    if (!activeState.useRawSrc && rawSrc && (responsive.src !== rawSrc || responsive.srcSet)) {
      setFallbackState({
        key: cacheKey,
        url: activeState.url,
        useRawSrc: true,
        failed: false,
      });
      return;
    }

    const alreadyTriedFallback = Boolean(activeState.url) || (!src && Boolean(cachedFallbackUrl));

    if (!alreadyTriedFallback && normalizedQuery) {
      const cached = resolvedPhotoCache.get(normalizedQuery);
      if (cached) {
        const optimizedCached = optimizeImageUrl(cached, size);
        if (optimizedCached && optimizedCached !== optimizedSrc) {
          setFallbackState({ key: cacheKey, url: cached, useRawSrc: false, failed: false });
          return;
        }
      }

      const wikiUrl = await wikiMediaApi.getDestinationPhoto(fallbackQuery);
      if (wikiUrl) {
        resolvedPhotoCache.set(normalizedQuery, wikiUrl);
        const optimizedWiki = optimizeImageUrl(wikiUrl, size);
        if (optimizedWiki && optimizedWiki !== optimizedSrc) {
          setFallbackState({ key: cacheKey, url: wikiUrl, useRawSrc: false, failed: false });
          return;
        }
      }
    } else if (!src && cachedFallbackUrl) {
      resolvedPhotoCache.delete(normalizedQuery);
    }

    setFallbackState({ key: cacheKey, url: null, useRawSrc: false, failed: true });
    onError?.(event);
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
        srcSet={srcSet}
        sizes={computedSizes}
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
