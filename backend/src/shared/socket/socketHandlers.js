// backend/src/shared/socket/socketHandlers.js
import redisClient, { isRedisReady } from '../../config/redisConfig.js';
import { Order } from '../../modules/orders/orderModel.js';
import { Delivery } from '../../modules/delivery/deliveryModel.js';
import { Restaurant } from '../../modules/restaurants/restaurantModel.js';

// In-memory fallback map for driver throttling when Redis is down/unavailable
const inMemoryThrottleMap = new Map();

/**
 * Validates driver location throttling (at most 1 accepted update per 2000ms).
 */
const isThrottled = async (driverId) => {
  const throttleKey = `foodapp:throttle:driver:${driverId}`;
  const now = Date.now();

  if (isRedisReady()) {
    try {
      // SET key now PX 2000 NX returns "OK" if set successfully (not throttled), null if already exists (throttled)
      const result = await redisClient.set(throttleKey, now, 'PX', 2000, 'NX');
      return result === null;
    } catch (err) {
      console.error(`[SOCKET THROTTLE ERROR] Redis failed, using in-memory: ${err.message}`);
    }
  }

  // Fallback in-memory throttling
  const lastTime = inMemoryThrottleMap.get(driverId) || 0;
  if (now - lastTime < 2000) {
    return true;
  }
  inMemoryThrottleMap.set(driverId, now);
  return false;
};

/**
 * Validates room join permissions for order:<orderId>
 */
export const authorizeOrderRoomAccess = async (user, orderId) => {
  const order = await Order.findById(orderId);
  if (!order) {
    return { authorized: false, reason: 'Order not found' };
  }

  // Admin access
  if (user.role === 'ADMIN') {
    return { authorized: true, order };
  }

  // Customer access: Must own the order
  if (user.role === 'CUSTOMER') {
    if (order.customer.toString() === user.id) {
      return { authorized: true, order };
    }
    return { authorized: false, reason: 'Forbidden: You can only view your own orders' };
  }

  // Restaurant Owner access: Must own the restaurant attached to the order
  if (user.role === 'RESTAURANT_OWNER') {
    const restaurant = await Restaurant.findById(order.restaurantId).select('ownerId');
    if (restaurant && restaurant.ownerId.toString() === user.id) {
      return { authorized: true, order };
    }
    return { authorized: false, reason: 'Forbidden: You do not own the restaurant for this order' };
  }

  // Delivery Partner access: Must be assigned driver or available driver for offered delivery
  if (user.role === 'DELIVERY_PARTNER') {
    const delivery = await Delivery.findOne({ order: orderId });
    if (delivery) {
      if (delivery.status === 'OFFERED') {
        return { authorized: true, order, delivery };
      }
      if (delivery.assignedDriver && delivery.assignedDriver.toString() === user.id) {
        return { authorized: true, order, delivery };
      }
    }
    return { authorized: false, reason: 'Forbidden: You are not assigned to this delivery' };
  }

  return { authorized: false, reason: 'Forbidden: Unauthorized role' };
};

/**
 * Register Socket.IO connection event handlers.
 */
export const registerSocketHandlers = (io, socket) => {
  const user = socket.user;

  // Handle room joining
  socket.on('order:join', async (payload, callback) => {
    try {
      if (!payload || !payload.orderId) {
        const errPayload = { message: 'orderId is required', code: 'BAD_REQUEST' };
        socket.emit('order:error', errPayload);
        if (typeof callback === 'function') callback(errPayload);
        return;
      }

      const { orderId } = payload;
      const authResult = await authorizeOrderRoomAccess(user, orderId);

      if (!authResult.authorized) {
        const errPayload = { message: authResult.reason, code: 'FORBIDDEN' };
        socket.emit('order:error', errPayload);
        if (typeof callback === 'function') callback(errPayload);
        return;
      }

      const roomName = `order:${orderId}`;
      await socket.join(roomName);

      const successPayload = { orderId, room: roomName };
      socket.emit('order:joined', successPayload);
      if (typeof callback === 'function') callback(null, successPayload);
    } catch (err) {
      const errPayload = { message: err.message, code: 'INTERNAL_ERROR' };
      socket.emit('order:error', errPayload);
      if (typeof callback === 'function') callback(errPayload);
    }
  });

  // Handle driver live location updates
  socket.on('driver:location:update', async (payload, callback) => {
    try {
      if (user.role !== 'DELIVERY_PARTNER') {
        const err = { message: 'Only delivery partners can update location', code: 'FORBIDDEN' };
        socket.emit('order:error', err);
        if (typeof callback === 'function') callback(err);
        return;
      }

      const { orderId, latitude, longitude, heading } = payload || {};

      if (!orderId || latitude === undefined || longitude === undefined) {
        const err = { message: 'orderId, latitude, and longitude are required', code: 'BAD_REQUEST' };
        socket.emit('order:error', err);
        if (typeof callback === 'function') callback(err);
        return;
      }

      // Validate coordinates
      const latNum = Number(latitude);
      const lngNum = Number(longitude);
      if (isNaN(latNum) || latNum < -90 || latNum > 90 || isNaN(lngNum) || lngNum < -180 || lngNum > 180) {
        const err = { message: 'Invalid latitude or longitude range', code: 'INVALID_COORDINATES' };
        socket.emit('order:error', err);
        if (typeof callback === 'function') callback(err);
        return;
      }

      // Validate assigned active delivery state
      const delivery = await Delivery.findOne({ order: orderId, assignedDriver: user.id });
      if (!delivery || !['ASSIGNED', 'PICKED_UP'].includes(delivery.status)) {
        const err = { message: 'Driver is not assigned to an active delivery for this order', code: 'UNAUTHORIZED_DRIVER' };
        socket.emit('order:error', err);
        if (typeof callback === 'function') callback(err);
        return;
      }

      // Check throttling
      const throttled = await isThrottled(user.id);
      if (throttled) {
        const res = { status: 'THROTTLED', message: 'Rate limit exceeded (max 1 update per 2 seconds)' };
        if (typeof callback === 'function') callback(null, res);
        return;
      }

      // Broadcast location update to authorized order room clients (Ephemeral - no MongoDB save)
      const broadcastPayload = {
        orderId,
        driverId: user.id,
        latitude: latNum,
        longitude: lngNum,
        heading: heading !== undefined ? Number(heading) : null,
        timestamp: new Date().toISOString()
      };

      io.to(`order:${orderId}`).emit('driver:location:updated', broadcastPayload);

      if (typeof callback === 'function') {
        callback(null, { status: 'OK', broadcasted: true });
      }
    } catch (err) {
      const errPayload = { message: err.message, code: 'INTERNAL_ERROR' };
      socket.emit('order:error', errPayload);
      if (typeof callback === 'function') callback(errPayload);
    }
  });
};
