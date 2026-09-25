import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  loginRateLimiter,
  paymentInitRateLimiter,
  paymentWebhookRateLimiter,
  registrationRateLimiter
} from '../src/shared/middleware/rateLimiter.js';
import redisClient, { connectRedis } from '../src/config/redisConfig.js';

const invoke = async (middleware) => {
  let nextCalls = 0;
  const response = {};
  const res = {
    set: () => {},
    status: (statusCode) => { response.statusCode = statusCode; return res; },
    json: (body) => { response.body = body; return res; }
  };
  await middleware({ id: 'redis-off-test', ip: '203.0.113.20', user: { _id: 'customer' } }, res, () => { nextCalls += 1; });
  return { nextCalls, response };
};

describe('Phase 7 - Rate-limit failure policy without Redis', () => {
  after(() => redisClient.disconnect());

  it('fails open for login and registration', async () => {
    await connectRedis();
    assert.equal((await invoke(loginRateLimiter)).nextCalls, 1);
    assert.equal((await invoke(registrationRateLimiter)).nextCalls, 1);
  });

  it('fails closed for payment initialization and webhooks', async () => {
    // The preceding auth test may have connected the shared client when a
    // real Redis instance is available. Explicitly simulate its outage here.
    redisClient.disconnect();

    const payment = await invoke(paymentInitRateLimiter);
    const webhook = await invoke(paymentWebhookRateLimiter);
    assert.equal(payment.response.statusCode, 503);
    assert.equal(payment.response.body.error.code, 'RATE_LIMIT_STORE_UNAVAILABLE');
    assert.equal(webhook.response.statusCode, 503);
    assert.equal(webhook.response.body.error.code, 'RATE_LIMIT_STORE_UNAVAILABLE');
  });
});
