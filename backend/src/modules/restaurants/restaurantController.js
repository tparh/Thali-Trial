import {
  createRestaurant,
  updateRestaurant,
  getOwnerRestaurants,
  getRestaurantById,
  searchNearby
} from './restaurantService.js';
import { successResponse } from '../../shared/utils/responseEnvelope.js';

export const handleCreateRestaurant = async (req, res, next) => {
  try {
    const restaurant = await createRestaurant(req.user._id, req.body);
    res.status(201).json(
      successResponse({
        data: { restaurant },
        message: 'Restaurant profile created successfully',
        meta: { requestId: req.id }
      })
    );
  } catch (err) {
    next(err);
  }
};

export const handleUpdateRestaurant = async (req, res, next) => {
  try {
    const restaurant = await updateRestaurant(req.params.id, req.user, req.body);
    res.status(200).json(
      successResponse({
        data: { restaurant },
        message: 'Restaurant profile updated successfully',
        meta: { requestId: req.id }
      })
    );
  } catch (err) {
    next(err);
  }
};

export const handleGetMyRestaurants = async (req, res, next) => {
  try {
    const restaurants = await getOwnerRestaurants(req.user._id);
    res.status(200).json(
      successResponse({
        data: { restaurants },
        meta: { requestId: req.id }
      })
    );
  } catch (err) {
    next(err);
  }
};

export const handleGetRestaurantById = async (req, res, next) => {
  try {
    const restaurant = await getRestaurantById(req.params.id);
    res.status(200).json(
      successResponse({
        data: { restaurant },
        meta: { requestId: req.id }
      })
    );
  } catch (err) {
    next(err);
  }
};

export const handleSearchNearby = async (req, res, next) => {
  try {
    const { longitude, latitude, cuisine, isAcceptingOrdersOnly, page, limit } = req.query;
    const restaurants = await searchNearby({
      longitude,
      latitude,
      cuisine,
      isAcceptingOrdersOnly,
      page,
      limit
    });

    res.status(200).json(
      successResponse({
        data: { restaurants },
        meta: { requestId: req.id }
      })
    );
  } catch (err) {
    next(err);
  }
};
