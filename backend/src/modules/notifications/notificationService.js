// backend/src/modules/notifications/notificationService.js
import { Notification, notificationTypes } from './notificationModel.js';
import { getIO } from '../../shared/socket/socketManager.js';
import { AppError } from '../../shared/errors/AppError.js';

const MAX_DATA_SIZE = 2 * 1024; // 2KB

/** Validate payload size */
function validateDataSize(data) {
  const json = JSON.stringify(data || {});
  if (Buffer.byteLength(json, 'utf8') > MAX_DATA_SIZE) {
    throw new AppError('Notification data payload exceeds 2KB limit', 400);
  }
}
/**
 * Creates a notification. If a MongoDB session is provided, the notification is saved within that transaction
 * and emission of the real‑time event is deferred to the caller (to be done after the transaction commits).
 */
export const createNotification = async ({ userId, type, title, message, data = {}, idempotencyKey, session }) => {
  if (!notificationTypes[type]) {
    throw new AppError('Invalid notification type', 400);
  }
  validateDataSize(data);

  try {
    const createOpts = session ? { session } : {};
    // Use array form to satisfy Mongoose session requirement and unwrap the created document
    const created = await Notification.create([
      {
        userId,
        type,
        title,
        message,
        data,
        idempotencyKey
      }
    ], createOpts);
    const notification = Array.isArray(created) ? created[0] : created;

    // Emit only when not part of a transaction (no session provided)
    if (!session) {
      const io = getIO();
      if (io) {
        io.to(`user:${userId}`).emit('notification:new', {
          id: notification._id.toString(),
          type,
          title,
          message,
          data,
          createdAt: notification.createdAt,
          readAt: null
        });
      }
    }
    return notification;
  } catch (err) {
    // Duplicate key (idempotency) – treat as idempotent success
    if (err.code === 11000 && err.keyPattern?.idempotencyKey) {
      const existing = await Notification.findOne({ idempotencyKey });
      return existing;
    }
    throw err;
  }
};

export const listNotifications = async (userId, { page = 1, limit = 20, unreadOnly = false } = {}) => {
  const safeLimit = Math.min(limit, 50);
  const skip = (page - 1) * safeLimit;
  const query = { userId };
  if (unreadOnly) query.readAt = null;

  const notifications = await Notification.find(query)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(safeLimit);

  const total = await Notification.countDocuments(query);
  return { notifications, total, page, limit: safeLimit };
};

export const markAsRead = async (userId, notificationId) => {
  const notif = await Notification.findOne({ _id: notificationId, userId });
  if (!notif) {
    throw new AppError('Notification not found', 404);
  }
  if (!notif.readAt) {
    notif.readAt = new Date();
    await notif.save();
  }
  return notif;
};

export const markAllAsRead = async (userId) => {
  await Notification.updateMany({ userId, readAt: null }, { $set: { readAt: new Date() } });
  return true;
};
