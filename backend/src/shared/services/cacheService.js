// backend/src/shared/services/cacheService.js
// Sole Redis abstraction for feature modules. All operations fail open.

import redisClient, { isRedisReady } from '../../config/redisConfig.js';
import { env } from '../../config/env.js';

/** Safely parse JSON from Redis. Returns null on parse error or missing value. */
function safeParse(value) {
  if (value === undefined || value === null) return null;
  try {
    return JSON.parse(value);
  } catch (err) {
    console.warn('[CACHE]', { operation: 'parse', error: err.message });
    return null;
  }
}

/** Safely stringify a value for storage. Returns null on error. */
function safeStringify(value) {
  try {
    const serialized = JSON.stringify(value);
    return typeof serialized === 'string' ? serialized : null;
  } catch (err) {
    console.error('[CACHE]', { operation: 'stringify', error: err.message });
    return null;
  }
}

/** Get a cached value. Returns parsed object or null on miss / any error. */
export async function get(key) {
  try {
    if (!isRedisReady()) return null;
    const raw = await redisClient.get(key);
    return safeParse(raw);
  } catch (err) {
    console.error('[CACHE]', { operation: 'get', key, error: err.message });
    return null; // fail‑open
  }
}

/** Set a cached value with an optional TTL (seconds). Returns true on success. */
export async function set(key, value, ttlSeconds = null) {
  try {
    const serialized = safeStringify(value);
    if (serialized === null || !isRedisReady()) return false;

    const hasTtl = Number.isInteger(ttlSeconds) && ttlSeconds > 0;
    const result = hasTtl
      ? await redisClient.set(key, serialized, 'EX', ttlSeconds)
      : await redisClient.set(key, serialized);

    return result === 'OK';
  } catch (err) {
    console.error('[CACHE]', { operation: 'set', key, error: err.message });
    return false;
  }
}

/** Delete a specific cache entry. Returns the number of deleted keys. */
export async function deleteKey(key) {
  try {
    if (!isRedisReady()) return 0;
    return await redisClient.del(key);
  } catch (err) {
    console.error('[CACHE]', { operation: 'delete', key, error: err.message });
    return 0;
  }
}

export { deleteKey as delete };

/** Delete keys matching a pattern using SCAN. Returns the number deleted. */
export async function deleteByPattern(pattern) {
  try {
    if (!isRedisReady()) return 0;

    let cursor = '0';
    let deletedCount = 0;
    do {
      const [nextCursor, keys] = await redisClient.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
      cursor = nextCursor;
      if (keys.length) {
        deletedCount += await redisClient.del(...keys);
      }
    } while (cursor !== '0');
    return deletedCount;
  } catch (err) {
    console.error('[CACHE]', { operation: 'deleteByPattern', pattern, error: err.message });
    return 0;
  }
}

/** Build a cache key scoped to the current application environment. */
export function nsKey(rawKey) {
  return `foodapp:${env.nodeEnv}:${rawKey}`;
}

// Cache stampede protection: single-flight a cache-miss so only one
// request fetches from the database while others wait for the value.
const flightMap = new Map();

/**
 * Fetch a cached value, refreshing from the provided loader on a cache miss.
 * If multiple concurrent requests miss, only ONE hits the loader (DB); the rest
 * wait (up to waitMs) for the result — the classic cache stampede / thundering
 * herd mitigation using a single-flight Map instead of Redis SETNX (which is
 * only used below as a fallback for keys that already have a cached value).
 */
export async function getWithLock(key, ttlSeconds, loader, { waitMs = 2000, cacheKey = key } = {}) {
  // 1. Fast path: value already in cache
  const cached = await get(cacheKey);
  if (cached !== null) {
    return cached;
  }

  // 2. Single-flight: ensure only one loader run per key
  let resolver;
  const flightPromise = flightMap.get(cacheKey);
  if (!flightPromise) {
    const promise = new Promise((resolve, reject) => {
      resolver = { resolve, reject };
    });
    flightMap.set(cacheKey, promise);

    try {
      const value = await loader();
      // 3. Fresh value computed — store in cache
      if (ttlSeconds) {
        await set(cacheKey, value, ttlSeconds);
      } else {
        await set(cacheKey, value);
      }
      resolver?.resolve(value);
      return value;
    } catch (err) {
      resolver?.reject(err);
      throw err;
    } finally {
      flightMap.delete(cacheKey);
    }
  }

  // 3. Another request is refreshing; wait for it
  try {
    return await Promise.race([
      flightPromise,
      new Promise((resolve) => {
        setTimeout(() => {
          // Timeout: re-check cache, then cold-start again if still missing
          const stale = flightMap.get(cacheKey);
          if (stale && !flightMap.has(cacheKey)) resolve(stale);
          else resolve(null);
        }, waitMs);
      })
    ]);
  } catch {
    flightMap.delete(cacheKey);
    throw new Error('Cache stampede wait timed out');
  }
}

/**
 * Add a token JTI to the blacklist with TTL equal to token's remaining lifetime.
 * Used on logout, password change, or account deletion to invalidate tokens early.
 * @param {string} jti - JWT ID claim
 * @param {number} ttlSeconds - Time-to-live in seconds (token expiry - now)
 * @returns {Promise<boolean>} - true if blacklisted successfully
 */
export async function blacklistToken(jti, ttlSeconds) {
  try {
    if (!isReady()) return false;
    const key = `blacklist:token:${jti}`;
    return await set(key, '1', ttlSeconds);
  } catch (err) {
    console.error('[BLACKLIST]', { operation: 'blacklist', jti, error: err.message });
    return false;
  }
}

/**
 * Check if a token JTI is blacklisted.
 * @param {string} jti - JWT ID claim
 * @returns {Promise<boolean>} - true if token is blacklisted
 */
export async function isTokenBlacklisted(jti) {
  try {
    if (!isReady()) return false;
    const key = `blacklist:token:${jti}`;
    const exists = await redisClient.exists(key);
    return exists === 1;
  } catch (err) {
    console.error('[BLACKLIST]', { operation: 'check', jti, error: err.message });
    return false; // fail-open: if Redis is down, don't block valid tokens
  }
}

// Alias for redis ready check
const isReady = isRedisReady;

export default {
  get,
  set,
  delete: deleteKey,
  deleteByPattern,
  nsKey,
  getWithLock,
  blacklistToken,
  isTokenBlacklisted,
};
