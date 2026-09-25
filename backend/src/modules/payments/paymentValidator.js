// backend/src/modules/payments/paymentValidator.js
import { body, param } from 'express-validator';

export const validateInitializePayment = [
  body('orderId')
    .notEmpty().withMessage('orderId is required')
    .isMongoId().withMessage('Invalid orderId format'),
  body('idempotencyKey')
    .notEmpty().withMessage('idempotencyKey is required')
    .isString().withMessage('idempotencyKey must be a string')
    .trim()
];

export const validateGetPaymentDetails = [
  param('paymentId')
    .isMongoId().withMessage('Invalid paymentId format')
];
