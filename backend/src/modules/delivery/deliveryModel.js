// backend/src/modules/delivery/deliveryModel.js
import mongoose from 'mongoose';
const { Schema, model } = mongoose;

export const DELIVERY_STATUSES = ['OFFERED', 'ASSIGNED', 'PICKED_UP', 'DELIVERED', 'CANCELLED'];

const timelineSchema = new Schema(
  {
    status: { type: String, enum: DELIVERY_STATUSES, required: true },
    timestamp: { type: Date, default: Date.now },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' }
  },
  { _id: false }
);

const deliverySchema = new Schema(
  {
    order: {
      type: Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
      unique: true, // Invariant: Idempotent 1-to-1 order delivery relationship
      index: true
    },
    restaurant: {
      type: Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true
    },
    customer: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    assignedDriver: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true
    },
    status: {
      type: String,
      enum: DELIVERY_STATUSES,
      default: 'OFFERED',
      index: true
    },
    pickupAddress: {
      street: String,
      city: String,
      state: String,
      zipCode: String
    },
    deliveryAddress: {
      street: { type: String, required: true },
      city: { type: String, required: true },
      state: String,
      zipCode: String
    },
    assignedAt: { type: Date },
    pickedUpAt: { type: Date },
    deliveredAt: { type: Date },
    timeline: [timelineSchema]
  },
  { timestamps: true }
);

export const Delivery = model('Delivery', deliverySchema);
