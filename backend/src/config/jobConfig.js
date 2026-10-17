import { env } from './env.js';
import { enqueueNotificationJob } from '../shared/jobs/queueManager.js';

export const JOB_QUEUES = {
  NOTIFICATIONS: 'notification-jobs'
};

export const NOTIFICATION_JOB_TYPES = {
  ORDER_PAID: 'ORDER_PAID_NOTIFICATION',
  PAYMENT_SUCCESS: 'PAYMENT_SUCCESS_NOTIFICATION',
  ORDER_ACCEPTED: 'ORDER_ACCEPTED_NOTIFICATION',
  ORDER_PREPARING: 'ORDER_PREPARING_NOTIFICATION',
  ORDER_READY: 'ORDER_READY_NOTIFICATION',
  ORDER_OUT_FOR_DELIVERY: 'ORDER_OUT_FOR_DELIVERY_NOTIFICATION',
  ORDER_DELIVERED: 'ORDER_DELIVERED_NOTIFICATION',
  ORDER_CANCELLED: 'ORDER_CANCELLED_NOTIFICATION'
};

export const DEFAULT_JOB_OPTIONS = {
  attempts: 3,
  backoff: {
    type: 'exponential',
    delay: 1000 // 1s, 2s, 4s...
  },
  removeOnComplete: {
    count: 100
  },
  removeOnFail: {
    count: 500
  }
};

/**
 * Safely enqueues a notification job (non-blocking).
 * Logs error on failure without throwing or breaking API flow.
 */
export const queueNotificationJob = async (jobName, payload, jobId) => {
  return enqueueNotificationJob({ jobName, payload, jobId });
};
