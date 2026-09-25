import IORedis from 'ioredis';
import { env } from './env.js';

const redisClient = new IORedis(env.redisUrl, {
  lazyConnect: true,
  enableOfflineQueue: false,
  maxRetriesPerRequest: 1,
  connectTimeout: 1000,
  retryStrategy: (attempt) => Math.min(attempt * 200, 2000)
});

redisClient.on('error', (err) => {
  console.error(`[REDIS ERROR] ${err.message}`);
});

redisClient.on('ready', () => {
  console.log('[REDIS] Connected successfully.');
});

redisClient.on('close', () => {
  console.log('[REDIS] Connection closed.');
});

export const isRedisReady = () => redisClient.status === 'ready';

export const connectRedis = async () => {
  if (isRedisReady()) return true;
  if (redisClient.status !== 'wait') return false;

  try {
    await redisClient.connect();
    return isRedisReady();
  } catch (err) {
    console.error(`[REDIS ERROR] Initial connection failed: ${err.message}`);
    return false;
  }
};

export const getBullMQConnectionOptions = () => {
  const url = new URL(env.redisUrl);
  return {
    host: url.hostname || '127.0.0.1',
    port: parseInt(url.port || '6379', 10),
    username: url.username ? decodeURIComponent(url.username) : undefined,
    password: url.password ? decodeURIComponent(url.password) : undefined,
    db: url.pathname ? parseInt(url.pathname.replace('/', '') || '0', 10) : 0,
    maxRetriesPerRequest: null
  };
};

export default redisClient;
