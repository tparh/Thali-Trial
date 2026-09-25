// backend/src/modules/orders/orderValidator.js
import { body, param } from 'express-validator';
import { ORDER_STATUSES } from './orderModel.js';

export const validateCreateOrder = [
  body('restaurantId')
    .notEmpty().withMessage('restaurantId is required')
    .isMongoId().withMessage('Invalid restaurantId format'),
  body('items')
    .isArray({ min: 1 }).withMessage('items must be a non-empty array'),
  body('items.*.menuItemId')
    .notEmpty().withMessage('menuItemId is required')
    .isMongoId().withMessage('Invalid menuItemId format'),
  body('items.*.quantity')
    .isInt({ min: 1 }).withMessage('quantity must be an integer of at least 1'),
  body('deliveryAddress')
    .isObject().withMessage('deliveryAddress object is required'),
  body('deliveryAddress.street')
    .notEmpty().withMessage('Delivery street is required'),
  body('deliveryAddress.city')
    .notEmpty().withMessage('Delivery city is required')
];

export const validateUpdateOrderStatus = [
  param('orderId')
    .isMongoId().withMessage('Invalid orderId format'),
  body('status')
    .isIn(ORDER_STATUSES).withMessage(`status must be one of ${ORDER_STATUSES.join(', ')}`),
  body('reason')
    .optional().isString().trim()
];

export const validateCancelOrder = [
  param('orderId')
    .isMongoId().withMessage('Invalid orderId format'),
  body('reason')
    .optional().isString().trim()
];
