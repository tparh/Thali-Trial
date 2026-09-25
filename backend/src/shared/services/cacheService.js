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

export default {
  get,
  set,
  delete: deleteKey,
  deleteByPattern,
  nsKey,
};
