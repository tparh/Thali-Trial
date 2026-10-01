// backend/src/modules/menus/menuItemValidator.js
import { body, param, query } from 'express-validator';

export const validateCreateItem = [
  param('menuId').isMongoId(),
  body('name').isString().isLength({ min: 1, max: 100 }).trim(),
  body('description').optional().isString().isLength({ max: 500 }).trim(),
  body('priceInPaise').isInt({ min: 0 }).toInt(),
  body('imageUrl').optional().isURL().trim()
];

export const validateUpdateItem = [
  param('menuId').isMongoId(),
  param('itemId').isMongoId(),
  body('name').optional().isString().isLength({ min: 1, max: 100 }).trim(),
  body('description').optional().isString().isLength({ max: 500 }).trim(),
  body('priceInPaise').optional().isInt({ min: 0 }).toInt(),
  body('imageUrl').optional().isURL().trim(),
  body('isAvailable').optional().isBoolean().toBoolean()
];

export const validatePagination = [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 50 }).toInt()
];
