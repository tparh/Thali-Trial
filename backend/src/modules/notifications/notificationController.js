// backend/src/modules/notifications/notificationController.js
import { createNotification, listNotifications, markAsRead, markAllAsRead } from './notificationService.js';
import { AppError } from '../../shared/errors/AppError.js';

/**
 * GET /api/v1/notifications
 * Query params: page, limit, unreadOnly (boolean)
 */
export const getNotificationsHandler = async (req, res, next) => {
  try {
    const { page, limit, unreadOnly } = req.query;
    const result = await listNotifications(req.user.id, {
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
      unreadOnly: unreadOnly === 'true'
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

/**
 * PATCH /api/v1/notifications/:id/read
 */
export const markNotificationReadHandler = async (req, res, next) => {
  try {
    const { id } = req.params;
    const notif = await markAsRead(req.user.id, id);
    res.json({ success: true, data: notif });
  } catch (err) {
    next(err);
  }
};

/**
 * PATCH /api/v1/notifications/read-all
 */
export const markAllReadHandler = async (req, res, next) => {
  try {
    await markAllAsRead(req.user.id);
    res.json({ success: true, data: null });
  } catch (err) {
    next(err);
  }
};

/**
 * Helper used by other modules to emit a notification.
 * Takes same params as createNotification.
 */
export const emitNotification = async (payload) => {
  // payload must include idempotencyKey
  if (!payload.idempotencyKey) {
    throw new AppError('idempotencyKey required for notification', 400);
  }
  return await createNotification(payload);
};
