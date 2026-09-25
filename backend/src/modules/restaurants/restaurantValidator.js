import { body, param, query, validationResult } from 'express-validator';
import { AppError } from '../../shared/errors/AppError.js';

// Validation chain for creating a restaurant
export const validateCreateRestaurant = [
  body('name').isString().trim().notEmpty().withMessage('Name is required'),
  body('description').optional().isString().trim(),
  body('cuisines').optional().isArray().custom((arr) => arr.every((c) => typeof c === 'string')).withMessage('Cuisines must be an array of strings'),
  body('address').exists().withMessage('Address is required'),
  body('address.street').isString().notEmpty(),
  body('address.city').isString().notEmpty(),
  body('address.state').optional().isString(),
  body('address.zipCode').optional().isString(),
  body('location').exists().withMessage('Location is required'),
  body('location.type').equals('Point').withMessage('Location type must be Point'),
  body('location.coordinates')
    .isArray({ min: 2, max: 2 })
    .custom((coords) => {
      const [lng, lat] = coords;
      if (typeof lng !== 'number' || typeof lat !== 'number') return false;
      return lng >= -180 && lng <= 180 && lat >= -90 && lat <= 90;
    })
    .withMessage('Coordinates must be [longitude, latitude] within valid ranges'),
  body('deliveryRadiusKm')
    .optional()
    .isFloat({ min: 0.5, max: 50 })
    .withMessage('Delivery radius must be between 0.5 and 50 km'),
  body('operatingHours')
    .optional()
    .isArray()
    .custom((arr) =>
      arr.every(
        (oh) => typeof oh.day === 'string' && typeof oh.open === 'string' && typeof oh.close === 'string'
      )
    )
    .withMessage('Operating hours must be an array of {day, open, close} objects'),
  body('status')
    .optional()
    .isIn(['OPEN', 'CLOSED', 'PAUSED'])
    .withMessage('Status must be one of OPEN, CLOSED, PAUSED'),
    (req, res, next) => {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return next(new AppError('Invalid request data', 400, 'VALIDATION_ERROR', { errors: errors.array() }));
      }
      next();
    }
  ];

// Validation chain for updating a restaurant (partial)
export const validateUpdateRestaurant = [
  param('id').isMongoId().withMessage('Invalid restaurant ID'),
  body('name').optional().isString().trim(),
  body('description').optional().isString().trim(),
  body('cuisines').optional().isArray().custom((arr) => arr.every((c) => typeof c === 'string')),
  body('address').optional().isObject(),
  body('address.street').optional().isString(),
  body('address.city').optional().isString(),
  body('address.state').optional().isString(),
  body('address.zipCode').optional().isString(),
  body('location').optional().isObject(),
  body('location.type').optional().equals('Point'),
  body('location.coordinates')
    .optional()
    .isArray({ min: 2, max: 2 })
    .custom((coords) => {
      const [lng, lat] = coords;
      if (typeof lng !== 'number' || typeof lat !== 'number') return false;
      return lng >= -180 && lng <= 180 && lat >= -90 && lat <= 90;
    })
    .withMessage('Coordinates must be [longitude, latitude] within valid ranges'),
  body('deliveryRadiusKm')
    .optional()
    .isFloat({ min: 0.5, max: 50 })
    .withMessage('Delivery radius must be between 0.5 and 50 km'),
  body('operatingHours')
    .optional()
    .isArray()
    .custom((arr) =>
      arr.every(
        (oh) => typeof oh.day === 'string' && typeof oh.open === 'string' && typeof oh.close === 'string'
      )
    )
    .withMessage('Operating hours must be an array of {day, open, close} objects'),
  body('status')
    .optional()
    .isIn(['OPEN', 'CLOSED', 'PAUSED'])
    .withMessage('Status must be one of OPEN, CLOSED, PAUSED'),
  body('isAcceptingOrders')
    .optional()
    .isBoolean()
    .withMessage('isAcceptingOrders must be boolean'),
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return next(new AppError('Invalid request data', 400, 'VALIDATION_ERROR', { errors: errors.array() }));
    }
    next();
  }
];

// Validation for nearby search (public)
export const validateSearchNearby = [
  query('longitude').exists().isFloat({ min: -180, max: 180 }).withMessage('Valid longitude required'),
  query('latitude').exists().isFloat({ min: -90, max: 90 }).withMessage('Valid latitude required'),
  query('cuisine').optional().isString(),
  query('isAcceptingOrdersOnly').optional().isBoolean().toBoolean(),
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return next(new AppError('Invalid query parameters', 400, 'VALIDATION_ERROR', { errors: errors.array() }));
    }
    next();
  }
];
