// backend/src/config/cacheConfig.js

const positiveIntegerFromEnv = (name, fallback) => {
  const value = Number.parseInt(process.env[name], 10);
  return Number.isInteger(value) && value > 0 ? value : fallback;
};

/**
 * Cache TTL values in seconds. Each value can be overridden by its matching
 * environment variable without duplicating TTLs across feature modules.
 */
export const CACHE_TTL = {
  RESTAURANT: positiveIntegerFromEnv('CACHE_TTL_RESTAURANT_SECONDS', 30 * 60),
  RESTAURANT_NEARBY: positiveIntegerFromEnv('CACHE_TTL_RESTAURANT_NEARBY_SECONDS', 10 * 60),
  MENU_LIST: positiveIntegerFromEnv('CACHE_TTL_MENU_LIST_SECONDS', 15 * 60),
  MENU_ITEMS: positiveIntegerFromEnv('CACHE_TTL_MENU_ITEMS_SECONDS', 15 * 60)
};
