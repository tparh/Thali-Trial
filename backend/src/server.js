import http from 'http';
import app from './app.js';
import redisClient, { connectRedis } from './config/redisConfig.js';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { initJobSystem, closeJobSystem } from './shared/jobs/jobSystem.js';
import { initSocketIO, closeSocketIO } from './shared/socket/socketManager.js';
import { logger } from './shared/utils/logger.js';
import { autoSeedIfMissing } from './scripts/seedDevelopmentData.js';
import { resetDriverStatusesOnRestart } from './modules/delivery/deliveryService.js';

let server;

const startServer = async () => {
  // Connect to MongoDB
  await connectDB();

  // Reset driver statuses on restart (P2-3)
  try {
    await resetDriverStatusesOnRestart();
  } catch (err) {
    console.warn(`[STARTUP WARNING] Failed to reset driver statuses: ${err.message}`);
  }

  // Auto-seed demo data if missing (development only)
  if (!env.isProduction) {
    await autoSeedIfMissing();
  }

  // Create HTTP server
  server = http.createServer(app);

  // Connect Redis (optional infrastructure)
  connectRedis()
    .then((ready) => {
      if (ready) {
        initJobSystem().catch((err) => console.error(`[JOBS ERROR] Startup failed: ${err.message}`));
      }
    })
    .catch((err) => console.error(`[REDIS ERROR] Startup connection failed: ${err.message}`));

  // Initialize Socket.IO
  initSocketIO(server);

  // Start listening
  server.listen(env.port, () => {
    console.log('===================================================');
    console.log(' 🚀 Food Delivery Modular Monolith API Started');
    console.log(` 🌐 Environment : ${env.nodeEnv}`);
    console.log(` 🔗 Server URL  : http://localhost:${env.port}`);
    console.log(` 🏥 Health Check: http://localhost:${env.port}/health`);
    console.log(` 🔌 Ready Check : http://localhost:${env.port}/ready`);
    console.log('===================================================');
  });
};

// Graceful shutdown with timeout (10 seconds)
const shutdown = (signal) => {
  console.log(`\n[SYSTEM] ${signal} signal received. Initiating graceful shutdown...`);
  const shutdownPromise = new Promise((resolve) => {
    if (server) {
      server.close(async () => {
        try {
          await closeSocketIO();
          await closeJobSystem();
        } catch (err) {
          console.error(`[SHUTDOWN ERROR] ${err.message}`);
        }
        // Close Redis if available
        const closeRedis = redisClient && typeof redisClient.quit === 'function'
          ? redisClient.quit().catch((err) => console.error(`[REDIS ERROR] Shutdown failed: ${err.message}`))
          : Promise.resolve();
        closeRedis.finally(() => {
          console.log('[SYSTEM] Express HTTP server closed.');
          resolve();
        });
      });
    } else {
      resolve();
    }
  });

  const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('Shutdown timeout')), 10000));

  Promise.race([shutdownPromise, timeoutPromise])
    .catch((err) => {
      console.error('[SHUTDOWN TIMEOUT]', err);
    })
    .finally(() => {
      process.exit(0);
    });
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
// Process‑level fatal error handling
process.on('uncaughtException', (err) => {
  logger.error('uncaught_exception', { error: err });
  shutdown('uncaughtException');
});
process.on('unhandledRejection', (reason, promise) => {
  logger.error('unhandled_rejection', { reason, promise });
  shutdown('unhandledRejection');
});

// Start the server
startServer();
