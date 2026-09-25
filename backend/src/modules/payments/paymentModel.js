// backend/src/modules/payments/paymentModel.js
import mongoose from 'mongoose';
const { Schema, model } = mongoose;

export const PAYMENT_STATUSES = ['CREATED', 'PENDING', 'SUCCESS', 'FAILED'];

const webhookLogSchema = new Schema(
  {
    eventId: { type: String, required: true },
    eventType: { type: String, required: true },
    receivedAt: { type: Date, default: Date.now },
    signatureVerified: { type: Boolean, default: true }
  },
  { _id: false }
);

const paymentSchema = new Schema(
  {
    order: {
      type: Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
      index: true
    },
    customer: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    provider: {
      type: String,
      default: 'MOCK_PROVIDER',
      required: true
    },
    providerPaymentId: {
      type: String,
      unique: true,
      sparse: true
    },
    idempotencyKey: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    amountInPaise: {
      type: Number,
      required: true,
      min: 0
    },
    currency: {
      type: String,
      default: 'INR'
    },
    status: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: 'CREATED',
      index: true
    },
    failureReason: {
      type: String,
      trim: true
    },
    webhookLogs: [webhookLogSchema]
  },
  { timestamps: true }
);

export const Payment = model('Payment', paymentSchema);
