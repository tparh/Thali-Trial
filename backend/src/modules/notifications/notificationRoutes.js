// backend/src/modules/notifications/notificationRoutes.js
import express from 'express';
import { protect } from '../../shared/middleware/authMiddleware.js';
import {
  getNotificationsHandler,
  markNotificationReadHandler,
  markAllReadHandler
} from './notificationController.js';

const router = express.Router();

// All routes require authentication
router.use(protect);

// GET /api/v1/notifications
router.get('/', getNotificationsHandler);

// PATCH /api/v1/notifications/:id/read
router.patch('/:id/read', markNotificationReadHandler);

// PATCH /api/v1/notifications/read-all
router.patch('/read-all', markAllReadHandler);

export default router;
