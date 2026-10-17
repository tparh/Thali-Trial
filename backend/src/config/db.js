import mongoose from 'mongoose';
import { env } from './env.js';

let isConnected = false;

/**
 * MongoDB connection pool configuration.
 * Default pool size is 100; tune based on expected concurrent operations.
 * - maxPoolSize: Maximum number of connections in the pool
 * - minPoolSize: Minimum number of connections to maintain
 * - maxIdleTimeMS: Time after which idle connections are closed (10 min default)
 * - serverSelectionTimeoutMS: How long to wait for a server to be available
 */
const POOL_CONFIG = Object.freeze({
  maxPoolSize: env.mongoMaxPoolSize ? parseInt(env.mongoMaxPoolSize, 10) : 50,
  minPoolSize: env.mongoMinPoolSize ? parseInt(env.mongoMinPoolSize, 10) : 5,
  maxIdleTimeMS: 10 * 60 * 1000,
  serverSelectionTimeoutMS: 5000
});

export const connectDB = async () => {
  if (isConnected) {
    return;
  }

  const isAtlas = env.mongoUri.startsWith('mongodb+srv://');
  const targetType = isAtlas ? 'MongoDB Atlas (Cloud)' : 'Localhost/Standard MongoDB';

  try {
    console.log(`[DATABASE] Connecting to ${targetType} (pool: ${POOL_CONFIG.minPoolSize}-${POOL_CONFIG.maxPoolSize})...`);
    const conn = await mongoose.connect(env.mongoUri, POOL_CONFIG);

    isConnected = conn.connection.readyState === 1;
    console.log(`[DATABASE] Connected successfully to ${targetType}. Active Database: '${conn.connection.name}'`);
  } catch (error) {
    console.error(`[DATABASE ERROR] Connection to ${targetType} failed: ${error.message}`);
    isConnected = false;
  }
};

export const checkDBHealth = () => {
  const readyState = mongoose.connection.readyState;
  const states = {
    0: 'DISCONNECTED',
    1: 'CONNECTED',
    2: 'CONNECTING',
    3: 'DISCONNECTING'
  };

  const isAtlas = env.mongoUri.startsWith('mongodb+srv://');
  const pool = mongoose.connection.client?.topology?.s?.options?.pool;

  return {
    isHealthy: readyState === 1,
    status: states[readyState] || 'UNKNOWN',
    target: isAtlas ? 'MongoDB Atlas (Cloud)' : 'Localhost/Standard MongoDB',
    host: mongoose.connection.host || null,
    name: mongoose.connection.name || null,
    pool: pool ? {
      maxPoolSize: POOL_CONFIG.maxPoolSize,
      minPoolSize: POOL_CONFIG.minPoolSize,
      active: pool.generation || 0,
      available: pool.available?.length || 0,
      waiting: pool.waitQueue?.length || 0
    } : null
  };
};