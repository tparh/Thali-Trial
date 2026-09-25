import { logger } from '../utils/logger.js';
import { incError } from '../utils/metrics.js';
import { errorResponse } from '../utils/responseEnvelope.js';
import { env } from '../../config/env.js';

/**
 * Centralized Express error handling middleware.
 * Increments error metrics, logs non‑operational errors, and sanitizes responses in production.
 */
export const globalErrorHandler = (err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  const errorCode = err.errorCode || 'INTERNAL_SERVER_ERROR';
  let message = err.message || 'An unexpected error occurred on the server.';
  let details = err.details || null;

  // Increment error metric
  incError();

  // Log non‑operational errors (or all 500 errors) using structured logger
  if (!err.isOperational) {
    logger.error('unhandled_error', { requestId: req.id, error: err });
  }

  // Hide internal details in production for server errors
  if (env.isProduction && statusCode === 500) {
    message = 'An unexpected server error occurred. Please try again later.';
    details = null;
  }

  res.status(statusCode).json(
    errorResponse({
      code: errorCode,
      message,
      details,
      requestId: req.id,
    })
  );
};
