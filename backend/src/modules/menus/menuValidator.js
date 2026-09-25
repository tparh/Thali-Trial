// backend/src/modules/menus/menuValidator.js
import { body, param, query } from 'express-validator';

export const validateCreateMenu = [
  body('name').isString().isLength({ min: 1, max: 100 }).trim(),
  body('description').optional().isString().isLength({ max: 500 }).trim(),
];

export const validateUpdateMenu = [
  param('menuId').isMongoId(),
  body('name').optional().isString().isLength({ min: 1, max: 100 }).trim(),
  body('description').optional().isString().isLength({ max: 500 }).trim(),
  body('status').optional().isIn(['ACTIVE', 'INACTIVE']),
];

export const validatePagination = [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 50 }).toInt(),
];
