// backend/src/shared/middleware/rateLimiter.js

import redisClient, { isRedisReady } from '../../config/redisConfig.js';
import { env } from '../../config/env.js';
import { nsKey } from '../services/cacheService.js';
import { incRateLimited } from '../utils/metrics.js';
import { errorResponse } from '../utils/responseEnvelope.js';

/**
 * Redis-backed fixed-window limiter. Redis readiness is checked before issuing
 * commands, so an unavailable client never leaves a request waiting in queue.
 */
export const RATE_LIMIT_CONFIG = Object.freeze({
  login: { windowSec: 15 * 60, maxRequests: env.isDevelopment ? 20 : 5 },
  registration: { windowSec: 15 * 60, maxRequests: 10 },
  paymentInitialize: { windowSec: 60, maxRequests: 20 },
  paymentWebhook: { windowSec: 5 * 60, maxRequests: 100 },
  accountDeletion: { windowSec: 60 * 60, maxRequests: 3 } // 3 per hour per user
});

export const rateLimitKey = (scope, identifier) => nsKey(`ratelimit:${scope}:${encodeURIComponent(identifier)}`);

const rateLimitError = (res, req, status, code, message) => {
  return res.status(status).json(errorResponse({ code, message, requestId: req.id }));
};

export const rateLimiter = ({ scope, windowSec, maxRequests, identifier, failOpen }) => {
  return async (req, res, next) => {
    if (!isRedisReady()) {
      // The app-level test harness and embedded consumers may not run the
      // server bootstrap, which is responsible for initiating Redis startup.
      // Do not treat an untouched lazy client as an outage.
      if (redisClient.status === 'wait') return next();

      console.warn('[RATE_LIMITER]', { scope, policy: failOpen ? 'fail-open' : 'fail-closed', reason: 'redis_unavailable' });
      if (failOpen) return next();
      return rateLimitError(res, req, 503, 'RATE_LIMIT_STORE_UNAVAILABLE', 'Rate-limit service is temporarily unavailable.');
    }

    try {
      const key = rateLimitKey(scope, identifier(req));
      const count = await redisClient.incr(key);
      if (count === 1) {
        await redisClient.expire(key, windowSec);
      }

      if (count <= maxRequests) return next();

      const ttl = await redisClient.ttl(key);
      const retryAfter = ttl > 0 ? ttl : windowSec;
      res.set('Retry-After', String(retryAfter));
      incRateLimited();
return rateLimitError(res, req, 429, 'RATE_LIMIT_EXCEEDED', 'Too many requests. Please try again later.');
    } catch (err) {
      console.error('[RATE_LIMITER]', { scope, policy: failOpen ? 'fail-open' : 'fail-closed', error: err.message });
      if (failOpen) return next();
      return rateLimitError(res, req, 503, 'RATE_LIMIT_STORE_UNAVAILABLE', 'Rate-limit service is temporarily unavailable.');
    }
  };
};

// Pre‑configured instances for specific routes
export const loginRateLimiter = rateLimiter({
  scope: 'login',
  ...RATE_LIMIT_CONFIG.login,
  identifier: (req) => req.ip,
  failOpen: true
});

export const registrationRateLimiter = rateLimiter({
  scope: 'registration',
  ...RATE_LIMIT_CONFIG.registration,
  identifier: (req) => req.ip,
  failOpen: true
});

export const paymentInitRateLimiter = rateLimiter({
  scope: 'payment-initialize',
  ...RATE_LIMIT_CONFIG.paymentInitialize,
  identifier: (req) => `user:${req.user?._id || req.user?.id || 'unknown'}:ip:${req.ip}`,
  failOpen: true
});

export const paymentWebhookRateLimiter = rateLimiter({
  scope: 'payment-webhook',
  ...RATE_LIMIT_CONFIG.paymentWebhook,
  identifier: (req) => req.ip,
  failOpen: true
});

export const deleteAccountRateLimiter = rateLimiter({
  scope: 'accountDeletion',
  ...RATE_LIMIT_CONFIG.accountDeletion,
  identifier: (req) => `user:${req.user?._id || req.user?.id || 'unknown'}:ip:${req.ip}`,
  failOpen: false
});
