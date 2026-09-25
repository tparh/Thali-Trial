// backend/src/modules/search/searchValidator.js
import { query, validationResult } from 'express-validator';
import { AppError } from '../../shared/errors/AppError.js';

const handleValidation = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return next(new AppError('Invalid query parameters', 400, 'VALIDATION_ERROR', { errors: errors.array() }));
  }
  next();
};

export const validateSearchRestaurants = [
  query('q').optional().isString().trim(),
  query('name').optional().isString().trim(),
  query('cuisine').optional().isString().trim(),
  query('status').optional().isIn(['OPEN', 'CLOSED', 'PAUSED']),
  query('longitude').optional().isFloat({ min: -180, max: 180 }).toFloat(),
  query('latitude').optional().isFloat({ min: -90, max: 90 }).toFloat(),
  query('maxDistanceKm').optional().isFloat({ min: 0 }).toFloat(),
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  query('sort').optional().isIn(['name', 'distance']),
  handleValidation
];

export const validateSearchMenus = [
  query('q').optional().isString().trim(),
  query('name').optional().isString().trim(),
  query('restaurantId').optional().isMongoId(),
  query('status').optional().isIn(['ACTIVE', 'INACTIVE']),
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  handleValidation
];

export const validateSearchMenuItems = [
  query('q').optional().isString().trim(),
  query('name').optional().isString().trim(),
  query('menuId').optional().isMongoId(),
  query('restaurantId').optional().isMongoId(),
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  handleValidation
];
