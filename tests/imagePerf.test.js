import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  IMAGE_SIZE_WIDTHS,
  WIKIMEDIA_STANDARD_WIDTHS,
  snapWikimediaWidth,
  optimizeImageUrl,
  optimizeImageUrlAtWidth,
  generateImageSrcSet,
  getResponsiveImageProps,
  isOptimizableImageUrl,
  createLruCache,
  preloadImageUrl,
  getPreloadCacheStats,
  clearPreloadCache,
} from '../src/core/utils/imageOptimizer.js';

describe('Image Optimizer — URL Rewriting Across All 4 CDN Patterns', () => {
  it('rewrites thumb.wikimedia.org to official Wikimedia bucket widths (330/500/1280) and snaps non-bucket widths', () => {
    const raw =
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a8/Tour_Eiffel_Wikimedia_Commons.jpg/1600px-Tour_Eiffel_Wikimedia_Commons.jpg';

    assert.equal(
      optimizeImageUrl(raw, 'thumb'),
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a8/Tour_Eiffel_Wikimedia_Commons.jpg/330px-Tour_Eiffel_Wikimedia_Commons.jpg'
    );
    assert.equal(
      optimizeImageUrl(raw, 'card'),
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a8/Tour_Eiffel_Wikimedia_Commons.jpg/500px-Tour_Eiffel_Wikimedia_Commons.jpg'
    );
    assert.equal(
      optimizeImageUrl(raw, 'hero'),
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a8/Tour_Eiffel_Wikimedia_Commons.jpg/1280px-Tour_Eiffel_Wikimedia_Commons.jpg'
    );
    // Regression guard: non-bucket widths 320 and 640 (which trigger HTTP 400 on Wikimedia) MUST snap cleanly
    assert.equal(snapWikimediaWidth(320), 330);
    assert.equal(snapWikimediaWidth(640), 500);
    assert.ok(WIKIMEDIA_STANDARD_WIDTHS.includes(snapWikimediaWidth(320)));
    assert.ok(WIKIMEDIA_STANDARD_WIDTHS.includes(snapWikimediaWidth(640)));
    assert.ok(optimizeImageUrlAtWidth(raw, 320).includes('/330px-'));
    assert.ok(optimizeImageUrlAtWidth(raw, 640).includes('/500px-'));
  });

  it('rewrites upload.wikimedia.org thumbnails (including multi-token prefixes) and leaves originals intact', () => {
    const thumb =
      'https://upload.wikimedia.org/wikipedia/commons/thumb/d/de/Colosseo_2020.jpg/960px-Colosseo_2020.jpg';
    const lossy =
      'https://upload.wikimedia.org/wikipedia/commons/thumb/1/12/Petra.tif/lossy-page1-1200px-Petra.tif.jpg';
    const original =
      'https://upload.wikimedia.org/wikipedia/commons/d/de/Colosseo_2020.jpg';

    assert.equal(
      optimizeImageUrl(thumb, 'thumb'),
      'https://upload.wikimedia.org/wikipedia/commons/thumb/d/de/Colosseo_2020.jpg/330px-Colosseo_2020.jpg'
    );
    assert.equal(
      optimizeImageUrl(thumb, 'card'),
      'https://upload.wikimedia.org/wikipedia/commons/thumb/d/de/Colosseo_2020.jpg/500px-Colosseo_2020.jpg'
    );
    assert.equal(
      optimizeImageUrl(thumb, 'hero'),
      'https://upload.wikimedia.org/wikipedia/commons/thumb/d/de/Colosseo_2020.jpg/1280px-Colosseo_2020.jpg'
    );
    assert.equal(
      optimizeImageUrl(lossy, 'card'),
      'https://upload.wikimedia.org/wikipedia/commons/thumb/1/12/Petra.tif/lossy-page1-500px-Petra.tif.jpg'
    );
    assert.equal(optimizeImageUrl(original, 'card'), original);
    assert.equal(isOptimizableImageUrl(original), false);
  });

  it('rewrites commons.wikimedia.org/wiki/Special:FilePath width parameter using Wikimedia buckets', () => {
    const withWidth =
      'https://commons.wikimedia.org/wiki/Special:FilePath/Eiffel_Tower.jpg?width=2000';
    const withoutWidth =
      'https://commons.wikimedia.org/wiki/Special:FilePath/Santorini_Oia.jpg';

    assert.equal(
      optimizeImageUrl(withWidth, 'thumb'),
      'https://commons.wikimedia.org/wiki/Special:FilePath/Eiffel_Tower.jpg?width=330'
    );
    assert.equal(
      optimizeImageUrl(withWidth, 'card'),
      'https://commons.wikimedia.org/wiki/Special:FilePath/Eiffel_Tower.jpg?width=500'
    );
    assert.equal(
      optimizeImageUrl(withWidth, 'hero'),
      'https://commons.wikimedia.org/wiki/Special:FilePath/Eiffel_Tower.jpg?width=1280'
    );
    assert.equal(
      optimizeImageUrl(withoutWidth, 'card'),
      'https://commons.wikimedia.org/wiki/Special:FilePath/Santorini_Oia.jpg?width=500'
    );
  });

  it('rewrites images.unsplash.com with auto=format, fit=crop, w, and q=75', () => {
    const raw = 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=2400&q=95';
    const parsedCard = new URL(optimizeImageUrl(raw, 'card'));
    const parsedHero = new URL(optimizeImageUrl(raw, 'hero'));
    const parsedThumb = new URL(optimizeImageUrl(raw, 'thumb'));

    assert.equal(parsedThumb.searchParams.get('auto'), 'format');
    assert.equal(parsedThumb.searchParams.get('fit'), 'crop');
    assert.equal(parsedThumb.searchParams.get('w'), String(IMAGE_SIZE_WIDTHS.thumb));
    assert.equal(parsedThumb.searchParams.get('q'), '75');

    assert.equal(parsedCard.searchParams.get('w'), String(IMAGE_SIZE_WIDTHS.card));
    assert.equal(parsedHero.searchParams.get('w'), String(IMAGE_SIZE_WIDTHS.hero));
  });

  it('passes through non-optimizable and malformed URLs safely', () => {
    const thirdParty = 'https://cdn.example.com/photos/kyoto.jpg';
    assert.equal(optimizeImageUrl(thirdParty, 'card'), thirdParty);
    assert.equal(generateImageSrcSet(thirdParty, 'card'), '');

    const props = getResponsiveImageProps(thirdParty, 'card');
    assert.equal(props.src, thirdParty);
    assert.equal(props.srcSet, undefined);
    assert.equal(props.sizes, undefined);

    assert.equal(optimizeImageUrl('', 'card'), '');
    assert.equal(optimizeImageUrl('not-a-valid-url', 'card'), 'not-a-valid-url');
  });
});

describe('Image Optimizer — Responsive srcSet & sizes Generation', () => {
  it('generates tier-appropriate responsive srcSet for thumb.wikimedia.org using valid buckets', () => {
    const url =
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a8/Kyoto.jpg/960px-Kyoto.jpg';

    const thumbSet = generateImageSrcSet(url, 'thumb');
    assert.ok(thumbSet.includes('/250px-Kyoto.jpg 250w'));
    assert.ok(thumbSet.includes('/330px-Kyoto.jpg 330w'));
    assert.ok(thumbSet.includes('/500px-Kyoto.jpg 500w'));
    assert.ok(!thumbSet.includes('1280w'));

    const cardSet = generateImageSrcSet(url, 'card');
    assert.ok(cardSet.includes('/330px-Kyoto.jpg 330w'));
    assert.ok(cardSet.includes('/500px-Kyoto.jpg 500w'));
    assert.ok(cardSet.includes('/960px-Kyoto.jpg 960w'));
    assert.ok(!cardSet.includes('1280w'));

    const heroProps = getResponsiveImageProps(url, 'hero');
    assert.ok(heroProps.src.includes('/1280px-Kyoto.jpg'));
    assert.ok(heroProps.srcSet.includes('/500px-Kyoto.jpg 500w'));
    assert.ok(heroProps.srcSet.includes('/960px-Kyoto.jpg 960w'));
    assert.ok(heroProps.srcSet.includes('/1280px-Kyoto.jpg 1280w'));
    assert.ok(heroProps.sizes.includes('1280px'));
  });

  it('generates responsive srcSet for upload.wikimedia.org, Special:FilePath, and images.unsplash.com', () => {
    const uploadUrl =
      'https://upload.wikimedia.org/wikipedia/commons/thumb/5/55/Alps.jpg/800px-Alps.jpg';
    const filePathUrl =
      'https://commons.wikimedia.org/wiki/Special:FilePath/Machu_Picchu.jpg?width=1000';
    const unsplashUrl =
      'https://images.unsplash.com/photo-1507525428034-b723cf961d3e';

    const uploadSet = generateImageSrcSet(uploadUrl, 'card');
    assert.ok(uploadSet.includes('/330px-Alps.jpg 330w'));
    assert.ok(uploadSet.includes('/500px-Alps.jpg 500w'));
    assert.ok(uploadSet.includes('/960px-Alps.jpg 960w'));

    const fpSet = generateImageSrcSet(filePathUrl, 'hero');
    assert.ok(fpSet.includes('?width=500 500w'));
    assert.ok(fpSet.includes('?width=960 960w'));
    assert.ok(fpSet.includes('?width=1280 1280w'));

    const unsplashSet = generateImageSrcSet(unsplashUrl, 'hero');
    assert.ok(unsplashSet.includes('w=500&q=75 500w'));
    assert.ok(unsplashSet.includes('w=960&q=75 960w'));
    assert.ok(unsplashSet.includes('w=1280&q=75 1280w'));

    assert.equal(
      optimizeImageUrlAtWidth(filePathUrl, 960),
      'https://commons.wikimedia.org/wiki/Special:FilePath/Machu_Picchu.jpg?width=960'
    );
  });
});

describe('Image Optimizer — Bounded LRU Cache & Concurrency-Capped Preloader', () => {
  const originalImage = globalThis.Image;

  afterEach(() => {
    clearPreloadCache();
    if (originalImage === undefined) {
      delete globalThis.Image;
    } else {
      globalThis.Image = originalImage;
    }
  });

  it('evicts least-recently-used entries when exceeding maxSize', () => {
    const cache = createLruCache(2);
    cache.set('a', 1);
    cache.set('b', 2);
    // Touch 'a' so 'b' becomes least-recently-used
    assert.equal(cache.get('a'), 1);
    cache.set('c', 3);

    assert.equal(cache.size, 2);
    assert.equal(cache.has('a'), true);
    assert.equal(cache.has('b'), false);
    assert.equal(cache.has('c'), true);
  });

  it('caps concurrent image preloads, dedupes in-flight URLs, and caches completed loads', async () => {
    const pendingImages = [];
    let maxObservedConcurrent = 0;
    let currentConcurrent = 0;

    globalThis.Image = class MockImage {
      constructor() {
        this.onload = null;
        this.onerror = null;
        this.decoding = '';
        this._src = '';
      }
      set src(val) {
        this._src = val;
        currentConcurrent += 1;
        maxObservedConcurrent = Math.max(maxObservedConcurrent, currentConcurrent);
        pendingImages.push(this);
      }
      get src() {
        return this._src;
      }
      triggerLoad() {
        currentConcurrent -= 1;
        this.onload?.();
      }
    };

    const urls = Array.from(
      { length: 6 },
      (_, idx) => `https://commons.wikimedia.org/wiki/Special:FilePath/Landmark_${idx}.jpg`
    );

    const promises = urls.map((u) => preloadImageUrl(u, 'hero'));
    // Deduplicate an in-flight URL
    const dupPromise = preloadImageUrl(urls[0], 'hero');
    assert.equal(dupPromise, promises[0]);

    // Concurrency cap should limit active requests to 4 with 2 queued
    assert.equal(maxObservedConcurrent, 4);
    assert.equal(getPreloadCacheStats().inFlight, 4);
    assert.equal(getPreloadCacheStats().queued, 2);

    // Complete all images in waves
    while (pendingImages.length > 0) {
      const img = pendingImages.shift();
      img.triggerLoad();
    }

    const results = await Promise.all(promises);
    assert.deepEqual(results, [true, true, true, true, true, true]);
    assert.equal(maxObservedConcurrent, 4);
    assert.equal(getPreloadCacheStats().cached, 6);

    // Preloading an already-cached URL returns true immediately without instantiating MockImage
    const beforeCount = pendingImages.length;
    const cachedHit = await preloadImageUrl(urls[0], 'hero');
    assert.equal(cachedHit, true);
    assert.equal(pendingImages.length, beforeCount);
  });
});
