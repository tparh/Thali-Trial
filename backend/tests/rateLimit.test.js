import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import redisClient, { connectRedis } from '../src/config/redisConfig.js';
import { deleteByPattern } from '../src/shared/services/cacheService.js';
import {
  loginRateLimiter,
  paymentInitRateLimiter,
  paymentWebhookRateLimiter,
  RATE_LIMIT_CONFIG,
  rateLimitKey,
  registrationRateLimiter
} from '../src/shared/middleware/rateLimiter.js';

const redisAvailable = await connectRedis();
if (!redisAvailable) redisClient.disconnect();

const invoke = async (middleware, { ip = '203.0.113.10', user } = {}) => {
  let nextCalls = 0;
  const response = { headers: {}, statusCode: null, body: null };
  const req = { ip, user, id: 'rate-limit-test' };
  const res = {
    set: (name, value) => { response.headers[name] = value; },
    status: (status) => { response.statusCode = status; return res; },
    json: (body) => { response.body = body; return res; }
  };
  await middleware(req, res, () => { nextCalls += 1; });
  return { nextCalls, response };
};

describe('Phase 7 - Redis rate limiting (real Redis)', { skip: !redisAvailable }, () => {
  after(async () => {
    await deleteByPattern('foodapp:*:ratelimit:*');
    await redisClient.quit();
  });

  it('enforces login limits, Retry-After, and IP isolation', async () => {
    const ip = '203.0.113.11';
    await redisClient.del(rateLimitKey('login', ip));
    for (let index = 0; index < RATE_LIMIT_CONFIG.login.maxRequests; index += 1) {
      assert.equal((await invoke(loginRateLimiter, { ip })).nextCalls, 1);
    }
    const limited = await invoke(loginRateLimiter, { ip });
    assert.equal(limited.response.statusCode, 429);
    assert.ok(Number(limited.response.headers['Retry-After']) > 0);
    assert.equal((await invoke(loginRateLimiter, { ip: '203.0.113.12' })).nextCalls, 1);
  });

  it('enforces registration and payment limits with isolated identities', async () => {
    const registrationIp = '203.0.113.13';
    await redisClient.del(rateLimitKey('registration', registrationIp));
    for (let index = 0; index < RATE_LIMIT_CONFIG.registration.maxRequests; index += 1) {
      assert.equal((await invoke(registrationRateLimiter, { ip: registrationIp })).nextCalls, 1);
    }
    assert.equal((await invoke(registrationRateLimiter, { ip: registrationIp })).response.statusCode, 429);
    assert.equal((await invoke(registrationRateLimiter, { ip: '203.0.113.14' })).nextCalls, 1);

    const ip = '203.0.113.15';
    const user = { _id: 'customer-a' };
    await redisClient.del(rateLimitKey('payment-initialize', 'user:customer-a:ip:203.0.113.15'));
    for (let index = 0; index < RATE_LIMIT_CONFIG.paymentInitialize.maxRequests; index += 1) {
      assert.equal((await invoke(paymentInitRateLimiter, { ip, user })).nextCalls, 1);
    }
    assert.equal((await invoke(paymentInitRateLimiter, { ip, user })).response.statusCode, 429);
    assert.equal((await invoke(paymentInitRateLimiter, { ip, user: { _id: 'customer-b' } })).nextCalls, 1);
  });

  it('enforces the webhook limit', async () => {
    const ip = '203.0.113.16';
    await redisClient.del(rateLimitKey('payment-webhook', ip));
    for (let index = 0; index < RATE_LIMIT_CONFIG.paymentWebhook.maxRequests; index += 1) {
      assert.equal((await invoke(paymentWebhookRateLimiter, { ip })).nextCalls, 1);
    }
    assert.equal((await invoke(paymentWebhookRateLimiter, { ip })).response.statusCode, 429);
  });
});
