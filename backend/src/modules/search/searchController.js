// backend/src/modules/search/searchController.js
import { successResponse } from '../../shared/utils/responseEnvelope.js';
import { searchRestaurants } from '../restaurants/restaurantService.js';
import { searchMenus } from './menuSearchService.js';
import { searchMenuItems } from './menuItemSearchService.js';

export const searchRestaurantsHandler = async (req, res, next) => {
  try {
    const result = await searchRestaurants(req.query);
    res.status(200).json(
      successResponse({
        data: result,
        meta: { requestId: req.id }
      })
    );
  } catch (err) {
    next(err);
  }
};

export const searchMenusHandler = async (req, res, next) => {
  try {
    const result = await searchMenus(req.query);
    res.status(200).json(
      successResponse({
        data: result,
        meta: { requestId: req.id }
      })
    );
  } catch (err) {
    next(err);
  }
};

export const searchMenuItemsHandler = async (req, res, next) => {
  try {
    const result = await searchMenuItems(req.query);
    res.status(200).json(
      successResponse({
        data: result,
        meta: { requestId: req.id }
      })
    );
  } catch (err) {
    next(err);
  }
};
