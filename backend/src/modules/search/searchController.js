// backend/src/modules/search/searchController.js
import { successResponse } from '../../shared/utils/responseEnvelope.js';
import { searchRestaurants } from '../restaurants/restaurantService.js';
import { searchMenus } from './menuSearchService.js';
import { searchMenuItems } from './menuItemSearchService.js';

// Helper: extract sanitized query params, preferring the validator-escaped
// value (req.sanitizedQuery) when present so regex special characters are safe.
const buildQueryParams = (req) => {
  const params = { ...req.query };
  if (req.sanitizedQuery !== undefined) {
    params.q = req.sanitizedQuery;
  }
  return params;
};

export const searchRestaurantsHandler = async (req, res, next) => {
  try {
    const result = await searchRestaurants(buildQueryParams(req));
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
    const result = await searchMenus(buildQueryParams(req));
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
    const result = await searchMenuItems(buildQueryParams(req));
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