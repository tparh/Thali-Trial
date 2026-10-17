// backend/src/shared/utils/metrics.js
import promClient from 'prom-client';

// In-memory counters retained for backward compatibility with existing consumers
let requestCount = 0;
let errorCount = 0;
let rateLimitedCount = 0;
const startTime = Date.now();

// Prometheus metrics — exported at /metrics in addition to the JSON envelope
const httpDuration = new promClient.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10]
});

const httpRequestsTotal = new promClient.Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status']
});

const dbQueryDuration = new promClient.Histogram({
  name: 'db_query_duration_seconds',
  help: 'Duration of MongoDB queries in seconds',
  labelNames: ['operation', 'collection'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10]
});

export const incRequest = () => { requestCount += 1; };
export const incError = () => { errorCount += 1; };
export const incRateLimited = () => { rateLimitedCount += 1; };

export const recordRequestDuration = (method, route, status, durationMs) => {
  httpDuration.observe({ method, route, status: String(status) }, durationMs / 1000);
  httpRequestsTotal.inc({ method, route, status: String(status) });
};

export const recordDbQueryDuration = (operation, collection, durationMs) => {
  dbQueryDuration.observe({ operation, collection }, durationMs / 1000);
};

export const getMetrics = () => ({
  uptimeSeconds: Math.floor((Date.now() - startTime) / 1000),
  requestCount,
  errorCount,
  rateLimitedCount,
  memoryUsage: process.memoryUsage()
});

export const getPrometheusMetrics = () => promClient.register.metrics();