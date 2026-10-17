// backend/src/shared/socket/socketManager.js
import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import IORedis from 'ioredis';
import { env } from '../../config/env.js';
import { isRedisReady } from '../../config/redisConfig.js';
import { socketAuthMiddleware } from './socketAuth.js';
import { registerSocketHandlers } from './socketHandlers.js';

let io = null;
let pubClient = null;
let subClient = null;

let adapterPromise = null;

/**
 * Initializes Socket.IO attached to Express HTTP server instance.
 */
export const initSocketIO = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: env.corsOrigin,
      methods: ['GET', 'POST']
    }
  });

  // Configure Redis Adapter if Redis is connected/ready
  if (isRedisReady()) {
    try {
      pubClient = new IORedis(env.redisUrl, { lazyConnect: true, enableOfflineQueue: false });
      subClient = pubClient.duplicate();

      adapterPromise = Promise.all([pubClient.connect(), subClient.connect()]).then(() => {
        io.adapter(createAdapter(pubClient, subClient));
        console.log('[SOCKET.IO] Redis adapter initialized successfully.');
      }).catch((err) => {
        console.error(`[SOCKET.IO ERROR] Redis adapter setup failed: ${err.message}. Degrading to in-memory adapter.`);
      });
    } catch (err) {
      console.error(`[SOCKET.IO ERROR] Failed to create Redis adapter clients: ${err.message}`);
    }
  }

  // Register Handshake Authentication Middleware
  io.use(socketAuthMiddleware);

  // Register Connection Handlers
  io.on('connection', (socket) => {
    registerSocketHandlers(io, socket);
  });

  return io;
};

/**
 * Get active Socket.IO server instance.
 */
export const getIO = () => {
  return io;
};

/**
 * Broadcasts server-authoritative order status update to order room.
 */
export const emitOrderStatusChanged = (orderId, { status, reason, changedBy, timestamp }) => {
  if (!io) return;
  const roomName = `order:${orderId}`;
  io.to(roomName).emit('order:status:changed', {
    orderId: orderId.toString(),
    status,
    reason: reason || null,
    changedBy: changedBy ? changedBy.toString() : null,
    timestamp: timestamp || new Date().toISOString()
  });
};

/**
 * Safely closes Socket.IO server and pub/sub Redis adapter connections.
 */
export const closeSocketIO = async () => {
  if (adapterPromise) {
    await adapterPromise.catch(() => {});
    adapterPromise = null;
  }
  if (io) {
    // Force disconnect all connected sockets to unblock pending operations
    const sockets = await io.fetchSockets();
    for (const s of sockets) {
      s.disconnect(true);
    }
    await new Promise((resolve) => io.close(resolve));
    io = null;
  }
  if (pubClient) {
    await pubClient.quit().catch(() => {});
    pubClient = null;
  }
  if (subClient) {
    await subClient.quit().catch(() => {});
    subClient = null;
  }
};
