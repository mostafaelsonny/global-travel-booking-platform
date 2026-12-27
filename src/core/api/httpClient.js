// High-performance HTTP client with:
// 1. In-memory TTL caching
// 2. In-flight GET request deduplication (prevents thundering herd)
// 3. Optional localStorage persistent TTL caching with safe quota pruning
// 4. Request timeouts via AbortController

const responseCache = new Map();
const inFlightRequests = new Map();

const MAX_MEMORY_ENTRIES = 500;
const STORAGE_PREFIX = 'sonny_http_cache:';
const MAX_PERSIST_ENTRIES = 80;
const MAX_PERSIST_BYTES = 512 * 1024; // 512 KB per entry safety cap

// Slow-changing public reference endpoints that benefit from cross-reload persistence
const AUTO_PERSIST_PATTERNS = [
  'cdn.jsdelivr.net/npm/world-countries',
  'raw.githubusercontent.com/mledoze/countries',
  'en.wikipedia.org/api/rest_v1/page/summary',
  'api.frankfurter.dev',
  'open.er-api.com',
];

function isStorageAvailable() {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function shouldPersistRequest(url, method, persist) {
  if (method.toUpperCase() !== 'GET') return false;
  if (typeof persist === 'boolean') return persist;
  return AUTO_PERSIST_PATTERNS.some((pattern) => url.includes(pattern));
}

function getStorageKey(cacheKey) {
  return `${STORAGE_PREFIX}${cacheKey}`;
}

function setMemoryCache(cacheKey, data, expiresAt) {
  if (responseCache.size >= MAX_MEMORY_ENTRIES && !responseCache.has(cacheKey)) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey !== undefined) {
      responseCache.delete(oldestKey);
    }
  }
  responseCache.set(cacheKey, { data, expiresAt });
}

function readPersistentCache(cacheKey) {
  if (!isStorageAvailable()) return null;
  const storageKey = getStorageKey(cacheKey);
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.expiresAt !== 'number' || Date.now() >= parsed.expiresAt) {
      window.localStorage.removeItem(storageKey);
      return null;
    }

    return parsed;
  } catch {
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // Ignore storage cleanup errors
    }
    return null;
  }
}

function prunePersistentCache(targetFreeCount = 0) {
  if (!isStorageAvailable()) return;
  try {
    const now = Date.now();
    const prefixKeys = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(STORAGE_PREFIX)) {
        prefixKeys.push(key);
      }
    }

    const entries = [];
    for (const key of prefixKeys) {
      try {
        const parsed = JSON.parse(window.localStorage.getItem(key) || 'null');
        if (!parsed || typeof parsed.expiresAt !== 'number' || now >= parsed.expiresAt) {
          window.localStorage.removeItem(key);
        } else {
          entries.push({ key, savedAt: parsed.savedAt || 0 });
        }
      } catch {
        window.localStorage.removeItem(key);
      }
    }

    // Evict oldest entries if over max count or quota pressure requested extra free slots
    entries.sort((a, b) => a.savedAt - b.savedAt);
    const excess = Math.max(0, entries.length - MAX_PERSIST_ENTRIES + 1);
    const toRemove = Math.max(excess, targetFreeCount);

    for (let i = 0; i < Math.min(toRemove, entries.length); i += 1) {
      window.localStorage.removeItem(entries[i].key);
    }
  } catch {
    // Never fail app logic due to storage restrictions
  }
}

function writePersistentCache(cacheKey, data, expiresAt) {
  if (!isStorageAvailable()) return;
  const storageKey = getStorageKey(cacheKey);

  let serialized;
  try {
    serialized = JSON.stringify({
      data,
      expiresAt,
      savedAt: Date.now(),
    });
  } catch {
    return;
  }

  if (serialized.length > MAX_PERSIST_BYTES) return;

  try {
    prunePersistentCache(0);
    window.localStorage.setItem(storageKey, serialized);
  } catch {
    // QuotaExceededError or private browsing: prune half the cache and retry once
    try {
      prunePersistentCache(Math.ceil(MAX_PERSIST_ENTRIES / 2));
      window.localStorage.setItem(storageKey, serialized);
    } catch {
      // Silently fall back to in-memory cache only
    }
  }
}

export async function fetchJson(url, options = {}) {
  const {
    ttlMs = 5 * 60 * 1000, // 5 minutes default cache
    timeoutMs = 10000,
    method = 'GET',
    body = undefined,
    headers = {},
    cacheKey = `${method.toUpperCase()}:${url}:${body || ''}`,
    skipCache = false,
    persist = undefined,
  } = options;

  const normalizedMethod = method.toUpperCase();
  const isGet = normalizedMethod === 'GET';
  const usePersist = !skipCache && ttlMs > 0 && shouldPersistRequest(url, normalizedMethod, persist);

  // 1. In-memory TTL cache hit
  if (!skipCache && responseCache.has(cacheKey)) {
    const cached = responseCache.get(cacheKey);
    if (Date.now() < cached.expiresAt) {
      return cached.data;
    }
    responseCache.delete(cacheKey);
  }

  // 2. Persistent localStorage TTL cache hit (hydrates in-memory cache)
  if (usePersist) {
    const persisted = readPersistentCache(cacheKey);
    if (persisted) {
      setMemoryCache(cacheKey, persisted.data, persisted.expiresAt);
      return persisted.data;
    }
  }

  // 3. In-flight GET deduplication
  if (!skipCache && isGet && inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey);
  }

  const requestPromise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(url, {
        method: normalizedMethod,
        headers,
        body,
        signal: controller.signal,
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status} (${res.statusText}) for ${url}`);
      }

      const data = await res.json();

      if (!skipCache && ttlMs > 0) {
        const expiresAt = Date.now() + ttlMs;
        setMemoryCache(cacheKey, data, expiresAt);
        if (usePersist) {
          writePersistentCache(cacheKey, data, expiresAt);
        }
      }

      return data;
    } finally {
      clearTimeout(timer);
    }
  })();

  if (!skipCache && isGet) {
    inFlightRequests.set(cacheKey, requestPromise);
  }

  try {
    return await requestPromise;
  } finally {
    if (inFlightRequests.get(cacheKey) === requestPromise) {
      inFlightRequests.delete(cacheKey);
    }
  }
}

export function clearApiCache() {
  responseCache.clear();
  inFlightRequests.clear();

  if (!isStorageAvailable()) return;
  try {
    const keysToRemove = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(STORAGE_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // Ignore storage cleanup errors
  }
}
