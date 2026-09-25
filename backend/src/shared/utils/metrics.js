// backend/src/shared/utils/metrics.js
let requestCount = 0;
let errorCount = 0;
let rateLimitedCount = 0;
const startTime = Date.now();

export const incRequest = () => { requestCount += 1; };
export const incError = () => { errorCount += 1; };
export const incRateLimited = () => { rateLimitedCount += 1; };

export const getMetrics = () => ({
  uptimeSeconds: Math.floor((Date.now() - startTime) / 1000),
  requestCount,
  errorCount,
  rateLimitedCount,
  memoryUsage: process.memoryUsage()
});
