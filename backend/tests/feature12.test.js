// backend/tests/feature12.test.js
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { getMetrics } from '../src/shared/utils/metrics.js';
import { loginRateLimiter, RATE_LIMIT_CONFIG, rateLimitKey } from '../src/shared/middleware/rateLimiter.js';
import redisClient, { connectRedis } from '../src/config/redisConfig.js';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { requestIdMiddleware } from '../src/shared/middleware/requestIdMiddleware.js';
import { requestLogger } from '../src/shared/middleware/requestLogger.js';
import { globalErrorHandler } from '../src/shared/middleware/errorHandler.js';
import { AppError } from '../src/shared/errors/AppError.js';

let server;
let baseUrl;

// Register a temporary route that deliberately throws an error.
app.get('/test-error', (req, res, next) => next(new Error('forced')));

before(async () => {
  // Connect to MongoDB so that the /ready endpoint reports healthy.
  await mongoose.connect(env.mongoUri);

  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const port = server.address().port;
      baseUrl = `http://localhost:${port}`;
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  // Disconnect from MongoDB.
  await mongoose.disconnect();

  const redisAvailable = await connectRedis();
  if (redisAvailable) {
    await redisClient.del(rateLimitKey('login', '127.0.0.1'));
    await redisClient.quit();
  }
});

describe('Feature 12 – Observability & Hardening Tests', () => {
  it('GET /metrics returns 200 and contains expected numeric fields', async () => {
    const res = await fetch(`${baseUrl}/metrics`);
    const json = await res.json();
    assert.equal(res.status, 200);
    assert.equal(json.success, true);
    const data = json.data;
    assert.ok(typeof data.requestCount === 'number');
    assert.ok(typeof data.errorCount === 'number');
    assert.ok(typeof data.rateLimitedCount === 'number');
  });

  it('Helmet sets security headers (e.g., X-DNS-Prefetch-Control)', async () => {
    const res = await fetch(`${baseUrl}/health`);
    const headerValue = res.headers.get('x-dns-prefetch-control');
    assert.equal(headerValue, 'off');
  });

  it('Payload limit returns 413 for oversized JSON body', async () => {
    const largePayload = { data: 'a'.repeat(1024 * 1024 + 100) };
    const res = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(largePayload),
    });
    assert.equal(res.status, 413);
  });

  it('Rate‑limit metric increments on 429 response', async () => {
    const initialMetrics = getMetrics();
    const initialRateLimited = initialMetrics.rateLimitedCount || 0;
    const ip = '127.0.0.1';
    const redisAvailable = await connectRedis();
    if (redisAvailable) {
      await redisClient.del(rateLimitKey('login', ip));
    }
    const invoke = async (middleware) => {
      const req = { ip, user: null, id: 'test' };
      const res = {
        set: () => {},
        status: function (code) { this.statusCode = code; return this; },
        json: function () { return this; },
      };
      await middleware(req, res, () => {});
      return res.statusCode;
    };
    for (let i = 0; i < RATE_LIMIT_CONFIG.login.maxRequests; i++) {
      const code = await invoke(loginRateLimiter);
      assert.equal(code, undefined);
    }
    const blockedCode = await invoke(loginRateLimiter);
    assert.equal(blockedCode, 429);
    const postMetrics = getMetrics();
    assert.equal(postMetrics.rateLimitedCount, initialRateLimited + 1);
  });

  it('Health endpoint returns 200 with expected structure', async () => {
    const res = await fetch(`${baseUrl}/health`);
    const json = await res.json();
    assert.equal(res.status, 200);
    assert.equal(json.success, true);
    assert.equal(json.data.status, 'UP');
  });

  it('Readiness endpoint returns 200 when DB is healthy', async () => {
    const res = await fetch(`${baseUrl}/ready`);
    const json = await res.json();
    assert.equal(res.status, 200);
    assert.equal(json.success, true);
    assert.equal(json.data.status, 'READY');
  });

  it('Error handling increments error metric on server error', async () => {
    // Isolated test app with full middleware chain
    const testApp = express();
    testApp.use(helmet({ contentSecurityPolicy: false }));
    testApp.use(cors({ origin: env.corsOrigin, credentials: true }));
    testApp.use(express.json({ limit: '1mb' }));
    testApp.use(express.urlencoded({ limit: '1mb', extended: true }));
    testApp.use(requestIdMiddleware);
    testApp.use(requestLogger);
    // Route that throws an error
    testApp.get('/test-error', (req, res, next) => next(new Error('forced')));
    // 404 handler
    testApp.use('*', (req, res, next) => next(new AppError(`Endpoint '${req.originalUrl}' not found on this server.`, 404, 'RESOURCE_NOT_FOUND')));
    // Global error handler
    testApp.use(globalErrorHandler);
    const tempServer = testApp.listen(0);
    const port = tempServer.address().port;
    const url = `http://localhost:${port}`;
    const initial = getMetrics();
    const initialErrors = initial.errorCount || 0;
    const res = await fetch(`${url}/test-error`);
    const json = await res.json();
    assert.equal(res.status, 500);
    assert.equal(json.success, false);
    const after = getMetrics();
    assert.equal(after.errorCount, initialErrors + 1);
    await new Promise((resolve) => tempServer.close(resolve));
  });
});
