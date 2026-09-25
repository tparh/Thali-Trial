// backend/src/modules/menus/menuItemRoutes.js
import { Router } from 'express';
import {
  createMenuItemHandler,
  getMenuItemHandler,
  updateMenuItemHandler,
  deleteMenuItemHandler,
  listMenuItemsHandler,
} from './menuItemController.js';
import { protect, restrictTo } from '../../shared/middleware/authMiddleware.js';
import { validateCreateItem, validateUpdateItem, validatePagination } from './menuItemValidator.js';

const router = Router({ mergeParams: true }); // merge restaurant/menuId params

// Owner protected CRUD routes for items
router.post(
  '/',
  protect,
  restrictTo('RESTAURANT_OWNER', 'ADMIN'),
  validateCreateItem,
  createMenuItemHandler
);

router.get(
  '/',
  protect,
  restrictTo('RESTAURANT_OWNER', 'ADMIN'),
  validatePagination,
  listMenuItemsHandler
);

router.get('/:itemId', protect, restrictTo('RESTAURANT_OWNER', 'ADMIN'), getMenuItemHandler);

router.patch(
  '/:itemId',
  protect,
  restrictTo('RESTAURANT_OWNER', 'ADMIN'),
  validateUpdateItem,
  updateMenuItemHandler
);

router.delete('/:itemId', protect, restrictTo('RESTAURANT_OWNER', 'ADMIN'), deleteMenuItemHandler);

export default router;
