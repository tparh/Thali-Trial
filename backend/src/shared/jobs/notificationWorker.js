import { Worker } from 'bullmq';
import { JOB_QUEUES, NOTIFICATION_JOB_TYPES } from '../../config/jobConfig.js';
import { getBullMQConnectionOptions } from '../../config/redisConfig.js';
import { sendNotification } from '../services/notificationProvider.js';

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
        default:
          console.warn(`[WORKER WARNING] Unknown job name: ${job.name}`);
      }
    },
    {
      connection: connectionOptions,
      concurrency: 5
    }
  );

  notificationWorker.on('completed', (job) => {
    console.log(`[WORKER SUCCESS] Job '${job.name}' (ID: ${job.id}) completed successfully.`);
  });

  notificationWorker.on('failed', (job, err) => {
    console.error(`[WORKER FAILURE] Job '${job?.name}' (ID: ${job?.id}) failed: ${err.message} (Attempts: ${job?.attemptsMade}/${job?.opts?.attempts})`);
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
