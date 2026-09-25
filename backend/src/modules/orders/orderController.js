// backend/src/modules/orders/orderController.js
import {
  createOrder,
  getCustomerOrders,
  getOrderById,
  getRestaurantOrders,
  updateOrderStatus,
  cancelOrder
} from './orderService.js';

const asyncHandler = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export const createOrderHandler = asyncHandler(async (req, res) => {
  const customerId = req.user.id;
  const order = await createOrder(customerId, req.body);
  res.status(201).json({ success: true, data: order });
});

export const getCustomerOrdersHandler = asyncHandler(async (req, res) => {
  const customerId = req.user.id;
  const { page, limit } = req.query;
  const result = await getCustomerOrders(customerId, {
    page: page ? Number(page) : 1,
    limit: limit ? Number(limit) : 10
  });
  res.json({ success: true, data: result });
});

export const getOrderDetailsHandler = asyncHandler(async (req, res) => {
  const order = await getOrderById(req.user, req.params.orderId);
  res.json({ success: true, data: order });
});

export const getRestaurantOrdersHandler = asyncHandler(async (req, res) => {
  const { restaurantId } = req.params;
  const { page, limit } = req.query;
  const result = await getRestaurantOrders(req.user.id, restaurantId, {
    page: page ? Number(page) : 1,
    limit: limit ? Number(limit) : 10
  });
  res.json({ success: true, data: result });
});

export const updateOrderStatusHandler = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const { status, reason } = req.body;
  const updatedOrder = await updateOrderStatus(req.user, orderId, { status, reason });
  res.json({ success: true, data: updatedOrder });
});

export const cancelOrderHandler = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const { reason } = req.body;
  const cancelledOrder = await cancelOrder(req.user, orderId, reason);
  res.json({ success: true, data: cancelledOrder });
});
