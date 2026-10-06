// backend/src/modules/restaurants/restaurantRoutes.js
import { Router } from 'express';
import {
  handleCreateRestaurant,
  handleUpdateRestaurant,
  handleGetMyRestaurants,
  handleGetRestaurantById,
  handleSearchNearby
} from './restaurantController.js';
import { protect, restrictTo } from '../../shared/middleware/authMiddleware.js';
import {
  validateCreateRestaurant,
  validateUpdateRestaurant,
  validateSearchNearby
} from './restaurantValidator.js';
// Menu controllers
import { publicListMenusHandler, listMenusByRestaurantHandler } from '../menus/menuController.js';

const router = Router();

// ── Static public routes (must come before dynamic :id routes) ───────────────
router.get('/nearby', validateSearchNearby, handleSearchNearby);

// ── Static owner routes (must come before dynamic :id routes) ────────────────
router.post('/', protect, restrictTo('RESTAURANT_OWNER', 'ADMIN'), validateCreateRestaurant, handleCreateRestaurant);
router.get('/owner/my', protect, restrictTo('RESTAURANT_OWNER', 'ADMIN'), handleGetMyRestaurants);

// ── Dynamic :id routes ────────────────────────────────────────────────────────

// PUBLIC: list ACTIVE menus for a restaurant (used by customer to get menuIds → then fetch items)
router.get('/:restaurantId/menus', publicListMenusHandler);

// OWNER-ONLY: list ALL menus (ACTIVE + INACTIVE) — used by owner dashboard
router.get('/:restaurantId/menus/all', protect, restrictTo('RESTAURANT_OWNER', 'ADMIN'), listMenusByRestaurantHandler);

// Public restaurant detail
router.get('/:id', handleGetRestaurantById);

// Owner restaurant update
router.patch('/:id', protect, restrictTo('RESTAURANT_OWNER', 'ADMIN'), validateUpdateRestaurant, handleUpdateRestaurant);

export default router;
