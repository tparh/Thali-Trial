// backend/src/modules/delivery/deliveryService.js
import mongoose from 'mongoose';
import { DeliveryPartner } from './deliveryPartnerModel.js';
import { Delivery } from './deliveryModel.js';
import { Restaurant } from '../restaurants/restaurantModel.js';
import { Order } from '../orders/orderModel.js';
import { AppError } from '../../shared/errors/AppError.js';

/**
 * Update delivery partner online status, location, and vehicle type.
 */
export const updatePartnerProfile = async (userId, { isOnline, longitude, latitude, vehicleType }) => {
  let partner = await DeliveryPartner.findOne({ user: userId });

  const updateData = {};
  if (typeof isOnline === 'boolean') {
    updateData.isOnline = isOnline;
    updateData.status = isOnline ? (partner?.status === 'ON_DELIVERY' ? 'ON_DELIVERY' : 'IDLE') : 'OFFLINE';
  }

  if (longitude !== undefined && latitude !== undefined) {
    updateData.currentLocation = {
      type: 'Point',
      coordinates: [Number(longitude), Number(latitude)]
    };
  }

  if (vehicleType) {
    updateData.vehicleType = vehicleType;
  }

  if (!partner) {
    if (longitude === undefined || latitude === undefined) {
      throw new AppError('Initial location coordinates [longitude, latitude] are required for driver onboarding', 400);
    }
    partner = await DeliveryPartner.create({
      user: userId,
      ...updateData
    });
  } else {
    partner = await DeliveryPartner.findOneAndUpdate(
      { user: userId },
      { $set: updateData },
      { new: true, runValidators: true }
    );
  }

  return partner;
};

/**
 * Get delivery partner profile state.
 */
export const getPartnerProfile = async (userId) => {
  const partner = await DeliveryPartner.findOne({ user: userId });
  if (!partner) {
    throw new AppError('Delivery partner profile not found', 404);
  }
  return partner;
};

/**
 * Create delivery offer when Order reaches READY_FOR_PICKUP (Idempotent).
 */
export const createDeliveryOffer = async (order) => {
  // Check if delivery already exists for this order
  const existingDelivery = await Delivery.findOne({ order: order._id });
  if (existingDelivery) {
    return existingDelivery;
  }

  const restaurant = await Restaurant.findById(order.restaurantId);
  if (!restaurant) {
    throw new AppError('Restaurant not found for delivery creation', 404);
  }

  try {
    const delivery = await Delivery.create({
      order: order._id,
      restaurant: restaurant._id,
      customer: order.customer,
      status: 'OFFERED',
      pickupAddress: restaurant.address,
      deliveryAddress: order.deliveryAddress,
      timeline: [
        {
          status: 'OFFERED',
          timestamp: new Date(),
          updatedBy: order.customer
        }
      ]
    });
    return delivery;
  } catch (err) {
    // Handle MongoDB duplicate key error for order unique constraint
    if (err.code === 11000 && err.keyPattern?.order) {
      return await Delivery.findOne({ order: order._id });
    }
    throw err;
  }
};

/**
 * Get available OFFERED deliveries eligible for current driver (Dynamic 2dsphere check).
 */
export const getAvailableOffers = async (userId) => {
  const partner = await DeliveryPartner.findOne({ user: userId });
  if (!partner || !partner.isOnline || partner.status !== 'IDLE') {
    return []; // Offline or busy drivers receive no active offers
  }

  // Ensure driver has a valid location
  if (!partner.currentLocation || !Array.isArray(partner.currentLocation.coordinates) || partner.currentLocation.coordinates.length !== 2) {
    return [];
  }

  const [driverLng, driverLat] = partner.currentLocation.coordinates;

  // Retrieve nearby restaurants (MongoDB $near provides sorted results)
  const nearbyRestaurants = await Restaurant.find({
    location: {
      $near: {
        $geometry: {
          type: 'Point',
          coordinates: [driverLng, driverLat]
        }
      }
    }
  }).select('_id location deliveryRadiusKm');

  // Helper to calculate Haversine distance in km
  const toRad = (value) => (value * Math.PI) / 180;
  const haversineKm = (lng1, lat1, lng2, lat2) => {
    const R = 6371; // Earth's radius in km
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  // Filter restaurants within their configured delivery radius
  const eligibleRestaurantIds = nearbyRestaurants
    .filter((r) => {
      if (!r.location?.coordinates) return false;
      const [restLng, restLat] = r.location.coordinates;
      const distanceKm = haversineKm(driverLng, driverLat, restLng, restLat);
      return distanceKm <= r.deliveryRadiusKm;
    })
    .map((r) => r._id);

  if (eligibleRestaurantIds.length === 0) {
    return [];
  }

  const offers = await Delivery.find({
    status: 'OFFERED',
    restaurant: { $in: eligibleRestaurantIds }
  }).sort({ createdAt: -1 });

  return offers;
};

/**
 * Atomic First-Accept-Wins Driver Acceptance Mechanism.
 */
export const acceptDeliveryOffer = async (userId, deliveryId) => {
  // 1. Verify driver profile & online eligibility
  const partner = await DeliveryPartner.findOne({ user: userId });
  if (!partner) {
    throw new AppError('Delivery partner profile not found. Please complete profile registration', 404);
  }
  if (!partner.isOnline || partner.status !== 'IDLE') {
    throw new AppError('You must be online and IDLE to accept delivery offers', 400);
  }

  // 2. Fetch delivery to verify existence and order state
  const delivery = await Delivery.findById(deliveryId);
  if (!delivery) {
    throw new AppError('Delivery offer not found', 404);
  }

  // Invariant: Check associated Order state (Cancelled check)
  const order = await Order.findById(delivery.order);
  if (!order || order.status === 'CANCELLED') {
    throw new AppError('Cannot accept delivery for a cancelled order', 400);
  }

  // 3. CORE CONCURRENCY INVARIANT: Atomic conditional update
  // Condition: _id + status='OFFERED' + assignedDriver=null
  const updatedDelivery = await Delivery.findOneAndUpdate(
    {
      _id: deliveryId,
      status: 'OFFERED',
      assignedDriver: null
    },
    {
      $set: {
        status: 'ASSIGNED',
        assignedDriver: userId,
        assignedAt: new Date()
      },
      $push: {
        timeline: {
          status: 'ASSIGNED',
          timestamp: new Date(),
          updatedBy: userId
        }
      }
    },
    { new: true }
  );

  // If null, another driver accepted the delivery first (Race Condition Lose)
  if (!updatedDelivery) {
    throw new AppError('Delivery has already been claimed by another driver', 409, 'DELIVERY_ALREADY_ASSIGNED');
  }

  // Update driver status to ON_DELIVERY
  partner.status = 'ON_DELIVERY';
  await partner.save();

  // Notification integration for driver assignment
  const { createNotification } = await import('../notifications/notificationService.js');
  const baseData = { orderId: order._id.toString(), deliveryId: updatedDelivery._id.toString() };
  // Notify customer
  await createNotification({
    userId: order.customer.toString(),
    type: 'DRIVER_ASSIGNED',
    title: 'Driver Assigned',
    message: 'A driver has been assigned to your order.',
    data: baseData,
    idempotencyKey: `notification:DRIVER_ASSIGNED:customer:${order._id}`
  });
  // Notify driver
  await createNotification({
    userId: userId,
    type: 'DRIVER_ASSIGNED',
    title: 'New Delivery Assigned',
    message: 'You have been assigned a delivery.',
    data: baseData,
    idempotencyKey: `notification:DRIVER_ASSIGNED:driver:${order._id}`
  });

  // Emit real-time order status event (DRIVER_ASSIGNED) over Socket.IO to order room
  const { emitOrderStatusChanged } = await import('../../shared/socket/socketManager.js');
  emitOrderStatusChanged(order._id, {
    status: order.status,
    deliveryStatus: 'ASSIGNED',
    driverId: userId,
    reason: 'Driver assigned to order'
  });

  // Note: Per ADR-0006, Order remains READY_FOR_PICKUP upon assignment until pickup occurs
  return updatedDelivery;
};

/**
 * Update Delivery Progress (PICKED_UP -> DELIVERED).
 */
export const updateDeliveryProgress = async (userId, deliveryId, newStatus) => {
  const delivery = await Delivery.findById(deliveryId);
  if (!delivery) {
    throw new AppError('Delivery not found', 404);
  }

  // Ownership Check: Driver can only update their own assigned delivery
  if (!delivery.assignedDriver || delivery.assignedDriver.toString() !== userId) {
    throw new AppError('Forbidden: You can only update your assigned delivery', 403);
  }

  const order = await Order.findById(delivery.order);
  if (!order || order.status === 'CANCELLED') {
    throw new AppError('Cannot update progress for a cancelled order', 400);
  }

  // State Transition Machine
  if (newStatus === 'PICKED_UP') {
    if (delivery.status !== 'ASSIGNED') {
      throw new AppError(`Cannot pick up delivery in '${delivery.status}' state`, 400);
    }
    delivery.status = 'PICKED_UP';
    delivery.pickedUpAt = new Date();
    delivery.timeline.push({ status: 'PICKED_UP', timestamp: new Date(), updatedBy: userId });
    await delivery.save();

    // Sync Order state to OUT_FOR_DELIVERY
    order.status = 'OUT_FOR_DELIVERY';
    order.statusHistory.push({
      status: 'OUT_FOR_DELIVERY',
      changedAt: new Date(),
      changedBy: userId,
      reason: 'Order picked up by delivery driver'
    });
    await order.save();

    // Emit real-time order status change event over Socket.IO
    const { emitOrderStatusChanged } = await import('../../shared/socket/socketManager.js');
    emitOrderStatusChanged(order._id, {
      status: 'OUT_FOR_DELIVERY',
      reason: 'Order picked up by delivery driver',
      changedBy: userId
    });
    // Notification for PICKED_UP
    const { createNotification } = await import('../notifications/notificationService.js');
    const baseDataPickup = { orderId: order._id.toString(), deliveryId: delivery._id.toString() };
    await createNotification({
      userId: order.customer.toString(),
      type: 'ORDER_PICKED_UP',
      title: 'Order Picked Up',
      message: 'Your order has been picked up by the driver.',
      data: baseDataPickup,
      idempotencyKey: `notification:ORDER_PICKED_UP:${order._id}`
    });
  } else if (newStatus === 'DELIVERED') {
    if (delivery.status !== 'PICKED_UP') {
      throw new AppError(`Cannot mark delivery completed from '${delivery.status}' state. Must be PICKED_UP first.`, 400);
    }
    delivery.status = 'DELIVERED';
    delivery.deliveredAt = new Date();
    delivery.timeline.push({ status: 'DELIVERED', timestamp: new Date(), updatedBy: userId });
    await delivery.save();

    // Sync Order state to DELIVERED
    order.status = 'DELIVERED';
    order.statusHistory.push({
      status: 'DELIVERED',
      changedAt: new Date(),
      changedBy: userId,
      reason: 'Order successfully delivered to customer'
    });
    await order.save();

    // Emit real-time order status change event over Socket.IO
    const { emitOrderStatusChanged } = await import('../../shared/socket/socketManager.js');
    emitOrderStatusChanged(order._id, {
      status: 'DELIVERED',
      reason: 'Order successfully delivered to customer',
      changedBy: userId
    });
    // Notification for ORDER_DELIVERED
    const { createNotification } = await import('../notifications/notificationService.js');
    const baseDataDelivered = { orderId: order._id.toString(), deliveryId: delivery._id.toString() };
    await createNotification({
      userId: order.customer.toString(),
      type: 'ORDER_DELIVERED',
      title: 'Order Delivered',
      message: 'Your order has been delivered.',
      data: baseDataDelivered,
      idempotencyKey: `notification:ORDER_DELIVERED:${order._id}`
    });

    // Update driver status back to IDLE
    await DeliveryPartner.findOneAndUpdate(
      { user: userId },
      { $set: { status: 'IDLE' } }
    );
  } else {
    throw new AppError(`Invalid progress status update '${newStatus}'`, 400);
  }

  return delivery;
};

/**
 * Get active assigned delivery for driver.
 */
export const getActiveDriverDelivery = async (userId) => {
  const delivery = await Delivery.findOne({
    assignedDriver: userId,
    status: { $in: ['ASSIGNED', 'PICKED_UP'] }
  })
    .populate('order')
    .populate('restaurant', 'name location address');
  return delivery;
};

/**
 * Reset driver statuses on application restart (P2-3).
 * Drivers who were ON_DELIVERY or IDLE but are now disconnected
 * are reset to OFFLINE so they can re-establish their state.
 */
export const resetDriverStatusesOnRestart = async () => {
  // Reset drivers who are not OFFLINE to OFFLINE on restart
  // This ensures drivers reconnect and re-establish their online status
  // (DeliveryPartner is already imported at the top of this file)
  await DeliveryPartner.updateMany(
    { status: { $ne: 'OFFLINE' } },
    { $set: { status: 'OFFLINE', isOnline: false } }
  );
};
