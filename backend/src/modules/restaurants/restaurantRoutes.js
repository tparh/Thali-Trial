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

const router = Router();

// Public Discovery Endpoints
router.get('/nearby', validateSearchNearby, handleSearchNearby);
router.get('/:id', handleGetRestaurantById);

// Protected Owner / Admin Endpoints
router.post('/', protect, restrictTo('RESTAURANT_OWNER', 'ADMIN'), validateCreateRestaurant, handleCreateRestaurant);
router.get('/owner/my', protect, restrictTo('RESTAURANT_OWNER', 'ADMIN'), handleGetMyRestaurants);
router.patch('/:id', protect, restrictTo('RESTAURANT_OWNER', 'ADMIN'), validateUpdateRestaurant, handleUpdateRestaurant);

export default router;
