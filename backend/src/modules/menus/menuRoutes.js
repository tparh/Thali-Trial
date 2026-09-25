// backend/src/modules/menus/menuRoutes.js
import { Router } from 'express';
import menuItemRoutes from './menuItemRoutes.js';
import {
  createMenuHandler,
  getMenuHandler,
  updateMenuHandler,
  deleteMenuHandler,
  listMenusHandler,
} from './menuController.js';
import { protect, restrictTo } from '../../shared/middleware/authMiddleware.js';
import { validateCreateMenu, validateUpdateMenu, validatePagination } from './menuValidator.js';

const router = Router();

// Owner protected CRUD routes
router.post(
  '/',
  protect,
  restrictTo('RESTAURANT_OWNER', 'ADMIN'),
  validateCreateMenu,
  createMenuHandler
);

router.get(
  '/',
  protect,
  restrictTo('RESTAURANT_OWNER', 'ADMIN'),
  validatePagination,
  listMenusHandler
);

router.get('/:menuId', protect, restrictTo('RESTAURANT_OWNER', 'ADMIN'), getMenuHandler);

router.patch(
  '/:menuId',
  protect,
  restrictTo('RESTAURANT_OWNER', 'ADMIN'),
  validateUpdateMenu,
  updateMenuHandler
);

router.delete('/:menuId', protect, restrictTo('RESTAURANT_OWNER', 'ADMIN'), deleteMenuHandler);

// Nest item routes under a specific menu
router.use('/:menuId/items', menuItemRoutes);

export default router;
