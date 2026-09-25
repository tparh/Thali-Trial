// backend/src/shared/middleware/validateRequest.js
import { validationResult } from 'express-validator';
import { AppError } from '../errors/AppError.js';

export const validateRequest = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const errorDetails = errors.array().map(err => ({
      field: err.path || err.param,
      message: err.msg
    }));
    throw new AppError('Validation failed for request parameters', 400, 'VALIDATION_ERROR', errorDetails);
  }
  next();
};
