import { logger } from '../utils/logger.js';
import { incRequest, incError, incRateLimited, recordRequestDuration } from '../utils/metrics.js';

export const requestLogger = (req, res, next) => {
  const startTime = Date.now();

  // Increment request metric as soon as request is received
  incRequest();

  res.on('finish', () => {
    const duration = Date.now() - startTime;

    // Extract route path for metrics (strip URL params to generic :id)
    const route = req.route ? req.route.path : req.originalUrl.split('?')[0];

    // Record Prometheus histogram
    recordRequestDuration(req.method, route, res.statusCode, duration);

    const logData = {
      timestamp: new Date().toISOString(),
      requestId: req.id,
      method: req.method,
      url: req.originalUrl,
      route,
      status: res.statusCode,
      durationMs: duration,
      userAgent: req.headers['user-agent'] || 'unknown',
      ip: req.ip || req.socket.remoteAddress
    };
    logger.info('request', logData);
  });

  res.on('error', () => {
    incError();
  });

  next();
};

// Export a version that also tracks rate-limited requests
export const rateLimitLogger = (req, res, next) => {
  const startTime = Date.now();

  incRequest();

  res.on('finish', () => {
    const duration = Date.now() - startTime;
    const route = req.route ? req.route.path : req.originalUrl.split('?')[0];
    recordRequestDuration(req.method, route, res.statusCode, duration);

    const logData = {
      timestamp: new Date().toISOString(),
      requestId: req.id,
      method: req.method,
      url: req.originalUrl,
      route,
      status: res.statusCode,
      durationMs: duration,
      userAgent: req.headers['user-agent'] || 'unknown',
      ip: req.ip || req.socket.remoteAddress
    };
    logger.info('request', logData);
  });

  next();
};