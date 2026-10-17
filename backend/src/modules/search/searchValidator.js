// backend/src/modules/search/searchValidator.js
import { query, validationResult } from 'express-validator';
import { AppError } from '../../shared/errors/AppError.js';

/**
 * Escapes special regex characters in a string so user input is safe to use
 * inside a $regex query without causing regex syntax errors or unintended matches.
 * @param {string} str
 * @returns {string}
 */
const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Validates that a search query is a well-formed string and escapes it for
 * safe use inside $regex queries. Stores the sanitized value on req.sanitizedQuery.
 */
const sanitizeQuery = query('q')
  .optional()
  .isString()
  .withMessage('Query parameter "q" must be a string')
  .trim()
  .customSanitizer((value, { req }) => {
    req.sanitizedQuery = escapeRegex(value);
    return req.sanitizedQuery;
  })
  .isLength({ min: 1, max: 100 }).withMessage('Query length must be between 1 and 100 characters');

const handleValidation = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return next(new AppError('Invalid query parameters', 400, 'VALIDATION_ERROR', { errors: errors.array() }));
  }
  next();
};

export const validateSearchRestaurants = [
  sanitizeQuery,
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
  sanitizeQuery,
  query('name').optional().isString().trim(),
  query('restaurantId').optional().isMongoId(),
  query('status').optional().isIn(['ACTIVE', 'INACTIVE']),
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  handleValidation
];

export const validateSearchMenuItems = [
  sanitizeQuery,
  query('name').optional().isString().trim(),
  query('menuId').optional().isMongoId(),
  query('restaurantId').optional().isMongoId(),
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  handleValidation
];

export { escapeRegex };