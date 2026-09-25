import { Queue } from 'bullmq';
import { JOB_QUEUES, DEFAULT_JOB_OPTIONS } from '../../config/jobConfig.js';
import { isRedisReady, getBullMQConnectionOptions } from '../../config/redisConfig.js';

let notificationQueue = null;

export const getNotificationQueue = () => {
  if (!notificationQueue) {
    const connectionOptions = getBullMQConnectionOptions();
    notificationQueue = new Queue(JOB_QUEUES.NOTIFICATIONS, {
      connection: connectionOptions
    });
  }
  return notificationQueue;
};

export const closeNotificationQueue = async () => {
  if (notificationQueue) {
    await notificationQueue.close();
    notificationQueue = null;
  }
};

/**
 * Safely enqueues a notification job.
 * Non-blocking: logs error on failure without throwing or breaking API flow.
 */
export const enqueueNotificationJob = async ({ jobName, payload, jobId }) => {
  try {
    if (!isRedisReady()) {
      console.warn(`[BACKGROUND JOBS WARNING] Redis not ready. Skipping enqueue for job '${jobName}' (ID: ${jobId || 'auto'})`);
      return null;
    }

    const queue = getNotificationQueue();
    const job = await queue.add(jobName, payload, {
      ...DEFAULT_JOB_OPTIONS,
      jobId: jobId || undefined
    });

    console.log(`[BACKGROUND JOBS] Enqueued job '${jobName}' (ID: ${job.id})`);
    return job;
  } catch (err) {
    console.error(`[BACKGROUND JOBS ERROR] Failed to enqueue job '${jobName}': ${err.message}`);
    return null;
  }
};
