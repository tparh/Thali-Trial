// backend/src/modules/menus/publicRoutes.js
import { Router } from 'express';
import { publicListMenusHandler } from './menuController.js';
import { publicListMenuItemsHandler } from './menuItemController.js';
import { validatePagination } from './menuValidator.js'; // reuse pagination validator

const router = Router();

// Public: list active menus for a restaurant
router.get('/restaurants/:restaurantId/menus', validatePagination, publicListMenusHandler);

// Public: list items of an active menu. The /public prefix avoids colliding
// with the protected owner route at /menus/:menuId/items.
router.get('/public/menus/:menuId/items', validatePagination, publicListMenuItemsHandler);

export default router;
