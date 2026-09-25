// backend/src/modules/delivery/deliveryValidator.js
import { body, param, query } from 'express-validator';
import { VEHICLE_TYPES } from './deliveryPartnerModel.js';

export const validateUpdateProfile = [
  body('isOnline')
    .optional().isBoolean().withMessage('isOnline must be a boolean'),
  body('longitude')
    .optional().isFloat({ min: -180, max: 180 }).withMessage('Longitude must be between -180 and 180'),
  body('latitude')
    .optional().isFloat({ min: -90, max: 90 }).withMessage('Latitude must be between -90 and 90'),
  body('vehicleType')
    .optional().isIn(VEHICLE_TYPES).withMessage(`vehicleType must be one of ${VEHICLE_TYPES.join(', ')}`)
];

export const validateAcceptOffer = [
  param('deliveryId')
    .isMongoId().withMessage('Invalid deliveryId format')
];

export const validateUpdateProgress = [
  param('deliveryId')
    .isMongoId().withMessage('Invalid deliveryId format'),
  body('status')
    .isIn(['PICKED_UP', 'DELIVERED']).withMessage('status must be either PICKED_UP or DELIVERED')
];
