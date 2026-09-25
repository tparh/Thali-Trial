import { Router } from 'express';
import { checkDBHealth } from '../../config/db.js';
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
 * @desc    Readiness Probe - Verifies database connectivity and dependency readiness
 * @access  Public
 */
router.get('/ready', (req, res) => {
  const dbHealth = checkDBHealth();

  if (!dbHealth.isHealthy) {
    return res.status(503).json(
      errorResponse({
        code: 'SERVICE_UNAVAILABLE',
        message: 'Database connection is not ready.',
        details: { database: dbHealth },
        requestId: req.id
      })
    );
  }

  res.status(200).json(
    successResponse({
      data: {
        status: 'READY',
        database: dbHealth
      },
      meta: { requestId: req.id }
    })
  );
});

export default router;
