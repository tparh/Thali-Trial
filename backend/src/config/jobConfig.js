import { env } from './env.js';

export const JOB_QUEUES = {
  NOTIFICATIONS: 'notification-jobs'
};

export const NOTIFICATION_JOB_TYPES = {
  ORDER_PAID: 'ORDER_PAID_NOTIFICATION'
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
