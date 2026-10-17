import { Router } from 'express';
import { checkDBHealth } from '../../config/db.js';
import { isRedisReady, connectRedis } from '../../config/redisConfig.js';
import { successResponse, errorResponse } from '../../shared/utils/responseEnvelope.js';

const router = Router();

/**
 * @route   GET /health
 * @desc    Liveness Probe - Verifies server process is up and responding
 * @access  Public
 */
router.get('/health', (req, res) => {
  res.status(200).json(
    successResponse({
      data: {
        status: 'UP',
        uptimeSeconds: Math.floor(process.uptime()),
        environment: process.env.NODE_ENV || 'development'
      },
      meta: { requestId: req.id }
    })
  );
});

/**
 * @route   GET /ready
 * @desc    Readiness Probe - Verifies database connectivity, Redis connectivity, and queue readiness
 * @access  Public
 */
router.get('/ready', async (req, res) => {
  // 1. MongoDB health check
  const dbHealth = checkDBHealth();

  // 2. Redis health check
  let redisHealth = { isHealthy: false, status: 'UNKNOWN', details: {} };
  try {
    await connectRedis();
    const redisReady = isRedisReady();
    redisHealth = {
      isHealthy: redisReady,
      status: redisReady ? 'READY' : 'UNKNOWN',
      details: { redis: 'PONG' } // simple liveness; for full stats, use redis.info()
    };
  } catch (err) {
    redisHealth = {
      isHealthy: false,
      status: 'UNKNOWN',
      details: { error: err.message }
    };
  }

  // 3. BullMQ queue health check (check for critical stuck states)
  let queueHealth = { isHealthy: true, details: {} };
  try {
    const { getBullMQConnectionOptions } = await import('../../config/redisConfig.js');
    const bullmqOpts = getBullMQConnectionOptions();
    const { Queue } = await import('bullmq');
    const ordersQueue = new Queue('orders', { connection: bullmqOpts });
    // Get queue stats
    const stats = await ordersQueue.getStats();
    queueHealth = {
      isHealthy: stats.failed === 0 || stats.failed === undefined,
      details: {
        active: stats.active,
        completed: stats.completed,
        failed: stats.failed,
        waiting: stats.waiting
      }
    };
    // Gracefully close the queue connection
    await ordersQueue.close();
  } catch (err) {
    queueHealth = {
      isHealthy: false,
      details: { error: err.message }
    };
  }

  // Aggregate overall readiness
  const allHealthy = dbHealth.isHealthy && redisHealth.isHealthy && queueHealth.isHealthy;

  if (!allHealthy) {
    return res.status(503).json(
      errorResponse({
        code: 'SERVICE_UNAVAILABLE',
        message: 'One or more dependencies are not ready.',
        details: {
          database: dbHealth,
          redis: redisHealth,
          queue: queueHealth
        },
        requestId: req.id
      })
    );
  }

  res.status(200).json(
    successResponse({
      data: {
        status: 'READY',
        dependencies: {
          database: dbHealth,
          redis: redisHealth,
          queue: queueHealth
        }
      },
      meta: { requestId: req.id }
    })
  );
});

export default router;
