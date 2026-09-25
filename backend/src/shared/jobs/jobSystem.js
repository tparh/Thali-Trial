import { startNotificationWorker, stopNotificationWorker } from './notificationWorker.js';
import { getNotificationQueue, closeNotificationQueue } from './queueManager.js';

export const initJobSystem = async () => {
  getNotificationQueue();
  startNotificationWorker();
};

export const closeJobSystem = async () => {
  await stopNotificationWorker();
  await closeNotificationQueue();
};
