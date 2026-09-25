// backend/src/modules/search/searchRoutes.js
import { Router } from 'express';
import {
  searchRestaurantsHandler,
  searchMenusHandler,
  searchMenuItemsHandler
} from './searchController.js';
import { protect } from '../../shared/middleware/authMiddleware.js';
import {
  validateSearchRestaurants,
  validateSearchMenus,
  validateSearchMenuItems
} from './searchValidator.js';

const router = Router();

// Public search endpoints (no auth required for restaurants, but menus may be public)
router.get('/restaurants', validateSearchRestaurants, searchRestaurantsHandler);
router.get('/menus', validateSearchMenus, searchMenusHandler);
router.get('/menu-items', validateSearchMenuItems, searchMenuItemsHandler);

export default router;
