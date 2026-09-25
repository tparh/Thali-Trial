// backend/src/modules/notifications/notificationModel.js
import mongoose from 'mongoose';

const { Schema } = mongoose;

export const notificationTypes = Object.freeze({
  PAYMENT_SUCCESS: 'PAYMENT_SUCCESS',
  ORDER_ACCEPTED: 'ORDER_ACCEPTED',
  ORDER_PREPARING: 'ORDER_PREPARING',
  ORDER_READY: 'ORDER_READY',
  DRIVER_ASSIGNED: 'DRIVER_ASSIGNED',
  ORDER_PICKED_UP: 'ORDER_PICKED_UP',
  ORDER_DELIVERED: 'ORDER_DELIVERED',
  ORDER_CANCELLED: 'ORDER_CANCELLED'
});

const notificationSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, required: true, ref: 'User' },
  type: { type: String, required: true, enum: Object.values(notificationTypes) },
  title: { type: String, required: true },
  message: { type: String, required: true },
  data: { type: Schema.Types.Mixed, default: {} },
  readAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
  idempotencyKey: { type: String, required: true, unique: true }
});

// Indexes for efficient fetching
notificationSchema.index({ userId: 1, createdAt: -1 }); // newest first per user
notificationSchema.index({ userId: 1, readAt: 1 }); // unread queries

export const Notification = mongoose.model('Notification', notificationSchema);
