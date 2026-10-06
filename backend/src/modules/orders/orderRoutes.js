// backend/src/modules/orders/orderRoutes.js
import express from 'express';
import { protect, restrictTo } from '../../shared/middleware/authMiddleware.js';
import { validateRequest } from '../../shared/middleware/validateRequest.js';
import {
  validateCreateOrder,
  validateUpdateOrderStatus,
  validateCancelOrder
} from './orderValidator.js';
import {
  createOrderHandler,
  getCustomerOrdersHandler,
  getOrderDetailsHandler,
  getRestaurantOrdersHandler,
  updateOrderStatusHandler,
  cancelOrderHandler
} from './orderController.js';

const router = express.Router();

// Apply JWT protection middleware to all order endpoints
router.use(protect);

// Customer endpoints
router.post('/', restrictTo('CUSTOMER'), validateCreateOrder, validateRequest, createOrderHandler);
router.get('/my-orders', restrictTo('CUSTOMER'), getCustomerOrdersHandler);

// Restaurant Owner / Admin endpoints — MUST come before /:orderId to avoid param collision
router.get('/restaurant-orders', restrictTo('RESTAURANT_OWNER', 'ADMIN'), getRestaurantOrdersHandler);
router.get('/restaurant/:restaurantId', restrictTo('RESTAURANT_OWNER', 'ADMIN'), getRestaurantOrdersHandler);

// Single order details endpoint (accessible by Customer, Restaurant Owner, or Admin)
router.get('/:orderId', getOrderDetailsHandler);

// Cancellation endpoint
router.post('/:orderId/cancel', validateCancelOrder, validateRequest, cancelOrderHandler);

// Status update
router.patch('/:orderId/status', restrictTo('RESTAURANT_OWNER', 'ADMIN'), validateUpdateOrderStatus, validateRequest, updateOrderStatusHandler);

export default router;
