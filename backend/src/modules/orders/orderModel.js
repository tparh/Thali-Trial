// backend/src/modules/orders/orderModel.js
import mongoose from 'mongoose';
const { Schema, model } = mongoose;

export const ORDER_STATUSES = [
  'PENDING_PAYMENT',
  'PENDING_RESTAURANT',
  'PREPARING',
  'READY_FOR_PICKUP',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED'
];

const orderItemSnapshotSchema = new Schema(
  {
    menuItemId: { type: Schema.Types.ObjectId, ref: 'MenuItem', required: true },
    name: { type: String, required: true, trim: true },
    unitPriceInPaise: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
    totalPriceInPaise: { type: Number, required: true, min: 0 }
  },
  { _id: false }
);

const restaurantSnapshotSchema = new Schema(
  {
    name: { type: String, required: true },
    address: {
      street: String,
      city: String,
      state: String,
      zipCode: String
    }
  },
  { _id: false }
);

const statusHistorySchema = new Schema(
  {
    status: { type: String, enum: ORDER_STATUSES, required: true },
    changedAt: { type: Date, default: Date.now },
    changedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reason: { type: String, trim: true }
  },
  { _id: false }
);

const orderSchema = new Schema(
  {
    customer: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
    restaurantSnapshot: { type: restaurantSnapshotSchema, required: true },
    items: {
      type: [orderItemSnapshotSchema],
      required: true,
      validate: [arr => arr.length > 0, 'Order must contain at least one item']
    },
    deliveryAddress: {
      street: { type: String, required: true, trim: true },
      city: { type: String, required: true, trim: true },
      state: { type: String, trim: true },
      zipCode: { type: String, trim: true }
    },
    subtotalInPaise: { type: Number, required: true, min: 0 },
    deliveryFeeInPaise: { type: Number, required: true, min: 0, default: 3000 }, // ₹30 flat MVP fee
    taxInPaise: { type: Number, required: true, min: 0, default: 0 },
    totalInPaise: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ORDER_STATUSES,
      default: 'PENDING_PAYMENT',
      index: true
    },
    statusHistory: [statusHistorySchema],
    cancellationReason: { type: String, trim: true },
    idempotencyKey: { type: String, unique: true, sparse: true, index: true } // Server-side idempotency
  },
  { timestamps: true }
);

// Compound indexes for optimized query patterns
orderSchema.index({ customer: 1, createdAt: -1 }); // Customer order history (newest first)
orderSchema.index({ restaurantId: 1, status: 1, createdAt: -1 }); // Restaurant order dashboard
orderSchema.index({ status: 1, createdAt: -1 }); // Admin order listing

export const Order = model('Order', orderSchema);
