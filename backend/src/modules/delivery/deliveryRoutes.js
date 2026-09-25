// backend/src/modules/delivery/deliveryRoutes.js
import express from 'express';
import { protect, restrictTo } from '../../shared/middleware/authMiddleware.js';
import { validateRequest } from '../../shared/middleware/validateRequest.js';
import {
  validateUpdateProfile,
  validateAcceptOffer,
  validateUpdateProgress
} from './deliveryValidator.js';
import {
  updateProfileHandler,
  getProfileHandler,
  getAvailableOffersHandler,
  acceptOfferHandler,
  updateProgressHandler,
  getActiveDeliveryHandler
} from './deliveryController.js';

const router = express.Router();

// Apply JWT protection middleware to all delivery endpoints
router.use(protect);

// Delivery partner profile endpoints
router.get('/profile', restrictTo('DELIVERY_PARTNER'), getProfileHandler);
router.patch('/profile', restrictTo('DELIVERY_PARTNER'), validateUpdateProfile, validateRequest, updateProfileHandler);

// Delivery assignment & discovery endpoints
router.get('/available-offers', restrictTo('DELIVERY_PARTNER'), getAvailableOffersHandler);
router.post('/offers/:deliveryId/accept', restrictTo('DELIVERY_PARTNER'), validateAcceptOffer, validateRequest, acceptOfferHandler);

// Active delivery tracking & progress endpoints
router.get('/active', restrictTo('DELIVERY_PARTNER'), getActiveDeliveryHandler);
router.patch('/:deliveryId/progress', restrictTo('DELIVERY_PARTNER'), validateUpdateProgress, validateRequest, updateProgressHandler);

export default router;
