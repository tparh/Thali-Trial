// backend/src/modules/orders/orderService.js
import mongoose from 'mongoose';
import { Order } from './orderModel.js';
import { MenuItem } from '../menus/menuItemModel.js';
import { Menu } from '../menus/menuModel.js';
import { Restaurant } from '../restaurants/restaurantModel.js';
import { AppError } from '../../shared/errors/AppError.js';

const MVP_DELIVERY_FEE_PAISE = 3000; // Flat ₹30 delivery fee

/**
 * Creates an order with server-authoritative pricing & data snapshotting.
 */
export const createOrder = async (customerId, payload) => {
  const { restaurantId, items: requestedItems, deliveryAddress } = payload;

  // 1. Verify restaurant existence and operational state
  const restaurant = await Restaurant.findById(restaurantId);
  if (!restaurant) {
    throw new AppError('Restaurant not found', 404);
  }
  if (!restaurant.isAcceptingOrders || restaurant.status !== 'OPEN') {
    throw new AppError('Restaurant is currently not accepting orders', 400);
  }

  // 2. Fetch requested menu items and active menus to validate ownership & active status
  const menuItemIds = requestedItems.map(item => item.menuItemId);
  const dbMenuItems = await MenuItem.find({ _id: { $in: menuItemIds } }).populate('menu');

  if (dbMenuItems.length !== menuItemIds.length) {
    throw new AppError('One or more requested menu items do not exist', 400);
  }

  // Map items for O(1) lookup
  const dbItemMap = new Map(dbMenuItems.map(item => [item._id.toString(), item]));

  let subtotalInPaise = 0;
  const snapshottedItems = [];

  for (const itemReq of requestedItems) {
    const dbItem = dbItemMap.get(itemReq.menuItemId.toString());

    // Invariant: Item must belong to an active menu owned by the requested restaurant
    if (!dbItem || !dbItem.menu) {
      throw new AppError(`Menu item ${itemReq.menuItemId} is invalid`, 400);
    }
    if (dbItem.menu.restaurant.toString() !== restaurantId) {
      throw new AppError(`Item '${dbItem.name}' does not belong to the selected restaurant`, 400);
    }
    if (dbItem.menu.status !== 'ACTIVE') {
      throw new AppError(`Item '${dbItem.name}' belongs to an inactive menu`, 400);
    }

    const itemTotal = dbItem.priceInPaise * itemReq.quantity;
    subtotalInPaise += itemTotal;

    snapshottedItems.push({
      menuItemId: dbItem._id,
      name: dbItem.name,
      unitPriceInPaise: dbItem.priceInPaise,
      quantity: itemReq.quantity,
      totalPriceInPaise: itemTotal
    });
  }

  const deliveryFeeInPaise = MVP_DELIVERY_FEE_PAISE;
  const taxInPaise = 0;
  const totalInPaise = subtotalInPaise + deliveryFeeInPaise + taxInPaise;

  const orderData = {
    customer: customerId,
    restaurantId: restaurant._id,
    restaurantSnapshot: {
      name: restaurant.name,
      address: restaurant.address
    },
    items: snapshottedItems,
    deliveryAddress,
    subtotalInPaise,
    deliveryFeeInPaise,
    taxInPaise,
    totalInPaise,
    status: 'PENDING_PAYMENT',
    statusHistory: [
      {
        status: 'PENDING_PAYMENT',
        changedAt: new Date(),
        changedBy: customerId,
        reason: 'Order placed by customer (awaiting payment)'
      }
    ]
  };

  // Execute inside a MongoDB transaction session for consistency
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const createdOrders = await Order.create([orderData], { session });
    await session.commitTransaction();
    session.endSession();
    return createdOrders[0];
  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    throw err;
  }
};

/**
 * Get customer orders with pagination.
 */
export const getCustomerOrders = async (customerId, { page = 1, limit = 10 } = {}) => {
  const skip = (page - 1) * limit;
  const query = { customer: customerId };
  const orders = await Order.find(query).skip(skip).limit(limit).sort({ createdAt: -1 });
  const total = await Order.countDocuments(query);
  return { orders, total, page, limit };
};

/**
 * Get single order details with ownership verification.
 */
export const getOrderById = async (user, orderId) => {
  const order = await Order.findById(orderId);
  if (!order) {
    throw new AppError('Order not found', 404);
  }

  // Ownership check: Customer, Restaurant Owner, or Admin
  if (user.role === 'CUSTOMER' && order.customer.toString() !== user.id) {
    throw new AppError('Forbidden: You can only view your own orders', 403);
  }

  if (user.role === 'RESTAURANT_OWNER') {
    const restaurant = await Restaurant.findById(order.restaurantId).select('ownerId');
    if (!restaurant || restaurant.ownerId.toString() !== user.id) {
      throw new AppError('Forbidden: You can only view orders for your restaurants', 403);
    }
  }

  return order;
};

/**
 * Get orders for a specific restaurant (Owner view).
 */
export const getRestaurantOrders = async (userId, restaurantId, { page = 1, limit = 10 } = {}) => {
  let targetRestaurantIds = [];
  if (restaurantId) {
    const restaurant = await Restaurant.findById(restaurantId).select('ownerId');
    if (!restaurant) {
      throw new AppError('Restaurant not found', 404);
    }
    if (restaurant.ownerId.toString() !== userId) {
      throw new AppError('Forbidden: You do not own this restaurant', 403);
    }
    targetRestaurantIds = [restaurant._id];
  } else {
    const ownerRestaurants = await Restaurant.find({ ownerId: userId }).select('_id');
    targetRestaurantIds = ownerRestaurants.map((r) => r._id);
  }

  const skip = (page - 1) * limit;
  const query = { restaurantId: { $in: targetRestaurantIds }, status: { $ne: 'PENDING_PAYMENT' } };
  const orders = await Order.find(query).skip(skip).limit(limit).sort({ createdAt: -1 });
  const total = await Order.countDocuments(query);
  return { orders, total, page, limit };
};

/**
 * Update order status (Restaurant / Admin).
 */
export const updateOrderStatus = async (user, orderId, { status, reason }) => {
  const order = await Order.findById(orderId);
  if (!order) {
    throw new AppError('Order not found', 404);
  }

  // Role verification
  if (user.role === 'RESTAURANT_OWNER') {
    const restaurant = await Restaurant.findById(order.restaurantId).select('ownerId');
    if (!restaurant || restaurant.ownerId.toString() !== user.id) {
      throw new AppError('Forbidden', 403);
    }
  } else if (user.role !== 'ADMIN') {
    throw new AppError('Forbidden: Insufficient permissions to update order status', 403);
  }

  // Validate state transitions
  if (order.status === 'CANCELLED' || order.status === 'DELIVERED') {
    throw new AppError(`Cannot change status of an order that is already ${order.status}`, 400);
  }

  order.status = status;
  order.statusHistory.push({
    status,
    changedAt: new Date(),
    changedBy: user.id,
    reason: reason || `Status updated to ${status}`
  });

  if (status === 'CANCELLED' && reason) {
    order.cancellationReason = reason;
  }

  await order.save();

  // Notification integration for order status changes
  const { createNotification } = await import('../notifications/notificationService.js');
  const baseData = { orderId: order._id.toString() };
  if (status === 'PREPARING') {
    // ORDER_ACCEPTED and ORDER_PREPARING notifications
    await createNotification({
      userId: order.customer.toString(),
      type: 'ORDER_ACCEPTED',
      title: 'Order Accepted',
      message: 'Your order has been accepted by the restaurant.',
      data: baseData,
      idempotencyKey: `notification:ORDER_ACCEPTED:${order._id}`
    });
    await createNotification({
      userId: order.customer.toString(),
      type: 'ORDER_PREPARING',
      title: 'Order Preparing',
      message: 'Your order is now being prepared.',
      data: baseData,
      idempotencyKey: `notification:ORDER_PREPARING:${order._id}`
    });
  } else if (status === 'READY_FOR_PICKUP') {
    await createNotification({
      userId: order.customer.toString(),
      type: 'ORDER_READY',
      title: 'Order Ready',
      message: 'Your order is ready for pickup.',
      data: baseData,
      idempotencyKey: `notification:ORDER_READY:${order._id}`
    });
  } else if (status === 'CANCELLED') {
    await createNotification({
      userId: order.customer.toString(),
      type: 'ORDER_CANCELLED',
      title: 'Order Cancelled',
      message: reason ? `Your order was cancelled: ${reason}` : 'Your order was cancelled.',
      data: baseData,
      idempotencyKey: `notification:ORDER_CANCELLED:${order._id}`
    });
  }

  // Emit real-time order status change event over Socket.IO
  const { emitOrderStatusChanged } = await import('../../shared/socket/socketManager.js');
  emitOrderStatusChanged(order._id, {
    status: order.status,
    reason,
    changedBy: user.id
  });

  // If order status reached READY_FOR_PICKUP, automatically trigger idempotent delivery offer creation
  if (status === 'READY_FOR_PICKUP') {
    const { createDeliveryOffer } = await import('../delivery/deliveryService.js');
    await createDeliveryOffer(order);
  }

  return order;
};

/**
 * Order cancellation.
 */
export const cancelOrder = async (user, orderId, reason) => {
  const order = await Order.findById(orderId);
  if (!order) {
    throw new AppError('Order not found', 404);
  }

  // Rule 1: Customer cancellation allowed in PENDING_PAYMENT or PENDING_RESTAURANT
  if (user.role === 'CUSTOMER') {
    if (order.customer.toString() !== user.id) {
      throw new AppError('Forbidden', 403);
    }
    if (order.status !== 'PENDING_PAYMENT' && order.status !== 'PENDING_RESTAURANT') {
      throw new AppError('Cancellation is not allowed after restaurant has accepted/started preparing the order', 400);
    }
  }

  // Rule 2: Restaurant owner cancellation allowed in PENDING_PAYMENT or PENDING_RESTAURANT
  if (user.role === 'RESTAURANT_OWNER') {
    const restaurant = await Restaurant.findById(order.restaurantId).select('ownerId');
    if (!restaurant || restaurant.ownerId.toString() !== user.id) {
      throw new AppError('Forbidden', 403);
    }
    if (order.status !== 'PENDING_PAYMENT' && order.status !== 'PENDING_RESTAURANT') {
      throw new AppError('Restaurant can only cancel unfulfilled orders', 400);
    }
  }

  // Rule 3: Admin cancellation allowed at any active stage prior to DELIVERED
  if (user.role === 'ADMIN' && order.status === 'DELIVERED') {
    throw new AppError('Cannot cancel an already delivered order', 400);
  }

  if (order.status === 'CANCELLED') {
    throw new AppError('Order is already cancelled', 400);
  }

  order.status = 'CANCELLED';
  order.cancellationReason = reason || 'Order cancelled';
  order.statusHistory.push({
    status: 'CANCELLED',
    changedAt: new Date(),
    changedBy: user.id,
    reason: order.cancellationReason
  });

  await order.save();

  // Emit real-time order status change event over Socket.IO
  const { emitOrderStatusChanged } = await import('../../shared/socket/socketManager.js');
  emitOrderStatusChanged(order._id, {
    status: 'CANCELLED',
    reason: order.cancellationReason,
    changedBy: user.id
  });

  return order;
};
