// backend/src/modules/payments/paymentService.js
import mongoose from 'mongoose';
import { Payment } from './paymentModel.js';
import { Order } from '../orders/orderModel.js';
import { paymentProvider, MOCK_WEBHOOK_SECRET } from './paymentProvider.js';
import { AppError } from '../../shared/errors/AppError.js';
import { enqueueNotificationJob } from '../../shared/jobs/queueManager.js';
import { NOTIFICATION_JOB_TYPES } from '../../config/jobConfig.js';

/**
 * Initializes a payment for an eligible customer order (Idempotent).
 */
export const initializePayment = async (user, { orderId, idempotencyKey }) => {
  // 1. Verify order existence
  const order = await Order.findById(orderId);
  if (!order) {
    throw new AppError('Order not found', 404);
  }

  // 2. Ownership verification: Customer can only pay for their own order
  if (order.customer.toString() !== user.id) {
    throw new AppError('Forbidden: You can only initialize payment for your own orders', 403);
  }

  // 3. Order status invariant check: Order must be in PENDING_PAYMENT
  if (order.status === 'CANCELLED') {
    throw new AppError('Cannot initialize payment for a cancelled order', 400);
  }
  if (order.status !== 'PENDING_PAYMENT') {
    throw new AppError(`Order is already in state '${order.status}' and cannot accept new payment initialization`, 400);
  }

  // 4. Check for existing payment using DB idempotency key
  const existingPayment = await Payment.findOne({ idempotencyKey });
  if (existingPayment) {
    if (existingPayment.order.toString() !== orderId) {
      throw new AppError('Idempotency key collision: Key already used for a different order', 400);
    }
    return {
      payment: existingPayment,
      isDuplicateRequest: true
    };
  }

  // 5. Initialize payment provider session using server-authoritative amount from order
  const providerSession = await paymentProvider.createPaymentSession({
    orderId: order._id.toString(),
    amountInPaise: order.totalInPaise,
    currency: 'INR'
  });

  // 6. Create Payment record in DB (enforcing unique idempotency key)
  try {
    const payment = await Payment.create({
      order: order._id,
      customer: user.id,
      provider: providerSession.provider,
      providerPaymentId: providerSession.providerPaymentId,
      idempotencyKey,
      amountInPaise: order.totalInPaise,
      currency: 'INR',
      status: 'PENDING'
    });

    return {
      payment,
      providerSession,
      isDuplicateRequest: false
    };
  } catch (err) {
    // Handle MongoDB duplicate key error code 11000 for idempotencyKey race condition
    if (err.code === 11000 && err.keyPattern?.idempotencyKey) {
      const duplicate = await Payment.findOne({ idempotencyKey });
      return {
        payment: duplicate,
        isDuplicateRequest: true
      };
    }
    throw err;
  }
};

/**
 * Get payment details with ownership verification.
 */
export const getPaymentById = async (user, paymentId) => {
  const payment = await Payment.findById(paymentId).populate('order');
  if (!payment) {
    throw new AppError('Payment record not found', 404);
  }
  if (user.role === 'CUSTOMER' && payment.customer.toString() !== user.id) {
    throw new AppError('Forbidden: You can only view your own payment records', 403);
  }
  return payment;
};

/**
 * Process incoming payment provider webhooks (HMAC Verified & Idempotent).
 */
export const processWebhook = async (rawBody, signature) => {
  // 1. Verify HMAC signature authenticity
  const isValidSignature = paymentProvider.verifyWebhookSignature({
    rawBody,
    signature,
    secret: MOCK_WEBHOOK_SECRET
  });

  if (!isValidSignature) {
    throw new AppError('Invalid webhook signature', 401, 'UNAUTHORIZED_WEBHOOK');
  }

  const payload = typeof rawBody === 'string' ? JSON.parse(rawBody) : rawBody;
  const { eventId, eventType, providerPaymentId, status, amountInPaise, reason } = payload;

  if (!providerPaymentId || !status) {
    throw new AppError('Malformed webhook payload: providerPaymentId and status are required', 400);
  }

  // 2. Find Payment record by providerPaymentId
  const payment = await Payment.findOne({ providerPaymentId });
  if (!payment) {
    throw new AppError(`Payment with provider ID '${providerPaymentId}' not found`, 404);
  }

  // 3. Idempotency Check: Safely handle duplicate webhook delivery
  const alreadyProcessed = payment.webhookLogs.some(log => log.eventId === eventId);
  if (alreadyProcessed) {
    return {
      message: 'Duplicate webhook event ignored',
      payment,
      isDuplicateWebhook: true
    };
  }

  // Log compact audit entry
  payment.webhookLogs.push({
    eventId,
    eventType: eventType || status,
    receivedAt: new Date(),
    signatureVerified: true
  });

  // 4. Server-Authoritative Amount Invariant Check
  if (amountInPaise !== undefined && amountInPaise !== payment.amountInPaise) {
    payment.status = 'FAILED';
    payment.failureReason = `Webhook amount mismatch. Expected: ${payment.amountInPaise}, Received: ${amountInPaise}`;
    await payment.save();
    throw new AppError('Payment amount mismatch detected during webhook processing', 400, 'AMOUNT_MISMATCH');
  }

  // 5. Terminal State Invariant Check
  if (payment.status === 'SUCCESS') {
    await payment.save();
    return { message: 'Payment was already successfully processed', payment, isDuplicateWebhook: true };
  }

  // 6. Process State Transition
  const session = await mongoose.startSession();
  try {
    session.startTransaction();

    if (status === 'SUCCESS') {
      payment.status = 'SUCCESS';
      await payment.save({ session });

      // Fetch Order to transition status
      const order = await Order.findById(payment.order).session(session);
      if (order) {
        // Crucial Invariant: A successful payment must NEVER resurrect an already-cancelled order
        if (order.status !== 'CANCELLED' && order.status === 'PENDING_PAYMENT') {
          order.status = 'PENDING_RESTAURANT';
          order.statusHistory.push({
            status: 'PENDING_RESTAURANT',
            changedAt: new Date(),
            reason: `Payment confirmed via webhook (${providerPaymentId})`
          });
          await order.save({ session });
          // Persist PAYMENT_SUCCESS notification transactionally
          const { createNotification } = await import('../notifications/notificationService.js');
          await createNotification({
            userId: payment.customer.toString(),
            type: 'PAYMENT_SUCCESS',
            title: 'Payment Successful',
            message: 'Your payment was successful and your order is now being processed.',
            data: { orderId: order._id.toString(), amountInPaise: payment.amountInPaise },
            idempotencyKey: `notification:PAYMENT_SUCCESS:${payment._id}`,
            session
          });
        }
      }
    } else if (status === 'FAILED') {
      payment.status = 'FAILED';
      payment.failureReason = reason || 'Payment failed at provider gateway';
      await payment.save({ session });

      const order = await Order.findById(payment.order).session(session);
      if (order && order.status === 'PENDING_PAYMENT') {
        order.status = 'CANCELLED';
        order.cancellationReason = payment.failureReason;
        order.statusHistory.push({
          status: 'CANCELLED',
          changedAt: new Date(),
          reason: `Payment failed: ${payment.failureReason}`
        });
        await order.save({ session });
      }
    }

    await session.commitTransaction();
    session.endSession();

    // Trigger async notification job ONLY after successful DB transaction commit.
    if (status === 'SUCCESS') {
      enqueueNotificationJob({
        jobName: NOTIFICATION_JOB_TYPES.ORDER_PAID,
        payload: {
          orderId: payment.order.toString(),
          customerId: payment.customer.toString(),
          amountInPaise: payment.amountInPaise,
          providerPaymentId
        },
        jobId: `notification:order-paid:${payment.order.toString()}`
      }).catch((err) => {
        console.error(`[PAYMENT SERVICE] Failed to trigger notification job: ${err.message}`);
      });
    }

    // Emit order status changed via Socket.IO so owner dashboard and customer tracker update in realtime
    const { emitOrderStatusChanged } = await import('../../shared/socket/socketManager.js');
    const order = await Order.findById(payment.order);
    if (order) {
      emitOrderStatusChanged(order._id, {
        status: order.status,
        reason: `Payment ${payment.status.toLowerCase()} via webhook`,
        changedBy: payment.customer.toString()
      });
    }

    return {
      message: `Webhook processed successfully. Payment status updated to ${payment.status}`,
      payment,
      isDuplicateWebhook: false
    };
  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    throw err;
  }
};
