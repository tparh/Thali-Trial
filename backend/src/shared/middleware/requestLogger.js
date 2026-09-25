import { logger } from '../utils/logger.js';
import { incRequest } from '../utils/metrics.js';

export const requestLogger = (req, res, next) => {
  const startTime = Date.now();

  // Increment request metric as soon as request is received
  incRequest();

  res.on('finish', () => {
    const duration = Date.now() - startTime;
    const logData = {
      timestamp: new Date().toISOString(),
      requestId: req.id,
      method: req.method,
      url: req.originalUrl,
      status: res.statusCode,
      durationMs: duration,
      userAgent: req.headers['user-agent'] || 'unknown',
      ip: req.ip || req.socket.remoteAddress
    };
    // Structured logging – logger decides JSON vs human‑readable output
    logger.info('request', logData);
  });

  next();
};
