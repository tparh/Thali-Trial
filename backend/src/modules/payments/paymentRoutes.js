// backend/src/modules/payments/paymentRoutes.js
import express from 'express';
import { protect, restrictTo } from '../../shared/middleware/authMiddleware.js';
import { validateRequest } from '../../shared/middleware/validateRequest.js';
import { validateInitializePayment, validateGetPaymentDetails } from './paymentValidator.js';
import {
  initializePaymentHandler,
  getPaymentDetailsHandler,
  handleWebhookHandler
} from './paymentController.js';
import { paymentInitRateLimiter, paymentWebhookRateLimiter } from '../../shared/middleware/rateLimiter.js';

const router = express.Router();

// 1. Webhook endpoint: MUST NOT use JWT protection; relies on HMAC signature verification
router.post('/webhook', paymentWebhookRateLimiter, handleWebhookHandler);

// 2. Protected Customer & Owner endpoints (requires valid JWT token)
router.use(protect);

router.post(
  '/initialize',
  restrictTo('CUSTOMER'),
  paymentInitRateLimiter,
  validateInitializePayment,
  validateRequest,
  initializePaymentHandler
);

router.get(
  '/:paymentId',
  validateGetPaymentDetails,
  validateRequest,
  getPaymentDetailsHandler
);

export default router;
