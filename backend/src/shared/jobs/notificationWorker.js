import { Worker } from 'bullmq';
import { JOB_QUEUES, NOTIFICATION_JOB_TYPES, DEFAULT_JOB_OPTIONS } from '../../config/jobConfig.js';
import redisClient, { getBullMQConnectionOptions, isRedisReady } from '../../config/redisConfig.js';
import { enqueueNotificationJob } from './queueManager.js';
import { sendNotification } from '../services/notificationProvider.js';

// Dead-letter queue (DLQ): failed jobs with too many retries are moved here
const DLQ_KEY = 'foodapp:dlq:notification-failures';

let notificationWorker = null;

export const startNotificationWorker = () => {
  if (notificationWorker) return notificationWorker;

  const connectionOptions = getBullMQConnectionOptions();

  notificationWorker = new Worker(
    JOB_QUEUES.NOTIFICATIONS,
    async (job) => {
      console.log(`[WORKER] Processing job '${job.name}' (ID: ${job.id}, Attempt: ${job.attemptsMade + 1})`);

      switch (job.name) {
        case NOTIFICATION_JOB_TYPES.ORDER_PAID: {
          const { orderId, customerId, amountInPaise } = job.data;
          await sendNotification({
            type: 'EMAIL',
            recipientId: customerId,
            title: 'Order Payment Confirmed',
            message: `Your payment of ₹${(amountInPaise / 100).toFixed(2)} for Order #${orderId} was successful!`,
            metadata: { orderId, amountInPaise }
          });
          break;
        }
        case NOTIFICATION_JOB_TYPES.PAYMENT_SUCCESS: {
          const { userId, paymentId, amountInPaise, paymentMethod } = job.data;
          await sendNotification({
            type: 'EMAIL',
            recipientId: userId,
            title: 'Payment Successful',
            message: `Your payment of ₹${(amountInPaise / 100).toFixed(2)} via ${paymentMethod} was successful!`,
            metadata: { paymentId, amountInPaise, paymentMethod }
          });
          break;
        }
        case NOTIFICATION_JOB_TYPES.ORDER_DELIVERED: {
          const { orderId, customerId } = job.data;
          await sendNotification({
            type: 'EMAIL',
            recipientId: customerId,
            title: 'Order Delivered',
            message: `Your order #${orderId} has been delivered! Enjoy your meal.`,
            metadata: { orderId }
          });
          break;
        }
        case NOTIFICATION_JOB_TYPES.ORDER_ACCEPTED: {
          const { orderId, customerId } = job.data;
          await sendNotification({
            type: 'EMAIL',
            recipientId: customerId,
            title: 'Order Accepted',
            message: `Your order #${orderId} has been accepted by the restaurant and is being prepared.`,
            metadata: { orderId }
          });
          break;
        }
        case NOTIFICATION_JOB_TYPES.ORDER_PREPARING: {
          const { orderId, customerId } = job.data;
          await sendNotification({
            type: 'EMAIL',
            recipientId: customerId,
            title: 'Order Preparing',
            message: `Your order #${orderId} is now being prepared by the kitchen.`,
            metadata: { orderId }
          });
          break;
        }
        case NOTIFICATION_JOB_TYPES.ORDER_READY: {
          const { orderId, customerId } = job.data;
          await sendNotification({
            type: 'EMAIL',
            recipientId: customerId,
            title: 'Order Ready for Pickup',
            message: `Your order #${orderId} is ready for pickup!`,
            metadata: { orderId }
          });
          break;
        }
        case NOTIFICATION_JOB_TYPES.ORDER_OUT_FOR_DELIVERY: {
          const { orderId, customerId } = job.data;
          await sendNotification({
            type: 'EMAIL',
            recipientId: customerId,
            title: 'Order Out for Delivery',
            message: `Your order #${orderId} is out for delivery and should arrive soon!`,
            metadata: { orderId }
          });
          break;
        }
        case NOTIFICATION_JOB_TYPES.ORDER_CANCELLED: {
          const { orderId, customerId, reason } = job.data;
          await sendNotification({
            type: 'EMAIL',
            recipientId: customerId,
            title: 'Order Cancelled',
            message: reason ? `Your order #${orderId} was cancelled: ${reason}` : `Your order #${orderId} was cancelled.`,
            metadata: { orderId, reason }
          });
          break;
        }
        default:
          console.warn(`[WORKER WARNING] Unknown job name: ${job.name}`);
      }
    },
    {
      connection: connectionOptions,
      concurrency: 5,
      // Retry failed jobs with exponential backoff before moving to DLQ
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 1000
        },
        removeOnComplete: {
          count: 100
        },
        removeOnFail: {
          count: 500
        }
      }
    }
  );

  notificationWorker.on('completed', (job) => {
    console.log(`[WORKER SUCCESS] Job '${job.name}' (ID: ${job.id}) completed successfully.`);
  });

  notificationWorker.on('failed', async (job, err) => {
    console.error(`[WORKER FAILURE] Job '${job?.name}' (ID: ${job?.id}) failed after ${job?.attemptsMade} attempts: ${err.message} (Attempts: ${job?.attemptsMade}/${job?.opts?.attempts})`);

    // Move failed job to dead-letter queue (DLQ) for manual review/replay
    if (job && job.id) {
      try {
        const failedEntry = {
          jobId: job.id,
          jobName: job.name,
          attemptCount: job.attemptsMade + 1,
          failureReason: err.message,
          failureStack: err.stack,
          jobData: job.data,
          processedAt: new Date().toISOString(),
          attempts: (job.opts.attempts || 3)
        };

        // Check if Redis is ready before attempting DLQ operation
        if (isRedisReady()) {
          await redisClient.rpush(DLQ_KEY, JSON.stringify(failedEntry));
          console.log(`[DLQ] Failed notification job ${job.id} moved to dead-letter queue for review.`);
        } else {
          console.error(`[DLQ ERROR] Redis not ready, cannot record job ${job.id}`);
        }
      } catch (dlqErr) {
        console.error(`[DLQ ERROR] Failed to record job ${job.id} in dead-letter queue: ${dlqErr.message}`);
      }
    } else {
      console.error(`[DLQ ERROR] No job details to record in dead-letter queue:`, err.message);
    }
  });

  console.log('[BACKGROUND JOBS] Notification worker started.');
  return notificationWorker;
};

export const stopNotificationWorker = async () => {
  if (notificationWorker) {
    await notificationWorker.close();
    notificationWorker = null;
    console.log('[BACKGROUND JOBS] Notification worker stopped.');
  }
};
