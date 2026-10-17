import { Restaurant } from './restaurantModel.js';
import { findRestaurantsInDeliveryZone } from './deliveryZoneService.js';
import { AppError } from '../../shared/errors/AppError.js';
import { CACHE_TTL } from '../../config/cacheConfig.js';
import { delete as deleteCache, deleteByPattern, get as getCache, nsKey, set as setCache } from '../../shared/services/cacheService.js';

const restaurantCacheKey = (restaurantId) => nsKey(`restaurant:${restaurantId}`);
const nearbyRestaurantsCachePattern = () => nsKey('restaurants:nearby:*');
const nearbyRestaurantsCacheKey = (params) => nsKey(`restaurants:nearby:${JSON.stringify({
  longitude: params.longitude,
  latitude: params.latitude,
  cuisine: params.cuisine ?? null,
  isAcceptingOrdersOnly: params.isAcceptingOrdersOnly ?? null,
  page: params.page ?? null,
  limit: params.limit ?? null
})}`);

export const createRestaurant = async (ownerId, data) => {
  const { name, description, cuisines, address, location, deliveryRadiusKm, isAcceptingOrders } = data;

  if (!location || !location.coordinates || location.coordinates.length !== 2) {
    throw new AppError('Location coordinates [longitude, latitude] are required.', 400, 'INVALID_LOCATION');
  }

  const restaurant = await Restaurant.create({
    name,
    ownerId,
    description,
    cuisines: cuisines || [],
    address,
    location,
    deliveryRadiusKm: deliveryRadiusKm || 5.0,
    isAcceptingOrders: isAcceptingOrders !== undefined ? isAcceptingOrders : true
  });

  await deleteByPattern(nearbyRestaurantsCachePattern());
  return restaurant;
};

export const updateRestaurant = async (restaurantId, user, data) => {
  const restaurant = await Restaurant.findById(restaurantId);

  if (!restaurant) {
    throw new AppError(`Restaurant with ID '${restaurantId}' not found.`, 404, 'RESTAURANT_NOT_FOUND');
  }

  // Ownership-Based Access Control (ABAC Guard)
  const isOwner = restaurant.ownerId.toString() === user._id.toString();
  const isAdmin = user.role === 'ADMIN';

  if (!isOwner && !isAdmin) {
    throw new AppError('You do not have permission to update this restaurant.', 403, 'FORBIDDEN_RESOURCE');
  }

  // Update fields
  const allowedUpdates = ['name', 'description', 'cuisines', 'address', 'location', 'deliveryRadiusKm', 'isAcceptingOrders', 'status'];
  allowedUpdates.forEach((field) => {
    if (data[field] !== undefined) {
      restaurant[field] = data[field];
    }
  });

  await restaurant.save();

  await deleteCache(restaurantCacheKey(restaurantId));
  const affectsNearbyDiscovery = ['location', 'deliveryRadiusKm', 'isAcceptingOrders', 'status', 'cuisines']
    .some((field) => data[field] !== undefined);
  if (affectsNearbyDiscovery) {
    await deleteByPattern(nearbyRestaurantsCachePattern());
  }

  return restaurant;
};

export const getOwnerRestaurants = async (ownerId) => {
  return await Restaurant.find({ ownerId }).sort({ createdAt: -1 });
};

export const getRestaurantById = async (id) => {
  const cacheKey = restaurantCacheKey(id);
  const cachedRestaurant = await getCache(cacheKey);
  if (cachedRestaurant) return cachedRestaurant;

  const restaurant = await Restaurant.findById(id).populate('ownerId', 'name email phone');
  if (!restaurant) {
    throw new AppError(`Restaurant with ID '${id}' not found.`, 404, 'RESTAURANT_NOT_FOUND');
  }

  await setCache(cacheKey, restaurant, CACHE_TTL.RESTAURANT);
  return restaurant;
};

export const searchNearby = async ({ longitude, latitude, cuisine, isAcceptingOrdersOnly, page, limit }) => {
  if (!longitude || !latitude) {
    throw new AppError('Query parameters "longitude" and "latitude" are required for spatial search.', 400, 'MISSING_COORDINATES');
  }

  const params = {
    longitude,
    latitude,
    cuisine,
    isAcceptingOrdersOnly: isAcceptingOrdersOnly !== 'false',
    page: parseInt(page || '1', 10),
    limit: parseInt(limit || '20', 10)
  };
  const cacheKey = nearbyRestaurantsCacheKey(params);
  const cachedRestaurants = await getCache(cacheKey);
  if (cachedRestaurants) return cachedRestaurants;

  const restaurants = await findRestaurantsInDeliveryZone(params);
  await setCache(cacheKey, restaurants, CACHE_TTL.RESTAURANT_NEARBY);
  return restaurants;
};

// Search restaurants with text, filters, geo, pagination.
// For queries < 3 chars, falls back to regex-based partial matching
// (MongoDB $text does not support fuzzy or partial matching).
export const searchRestaurants = async ({ q, name, cuisine, status, longitude, latitude, maxDistanceKm = 50, page = 1, limit = 20, sort = 'name' }) => {
  const match = {};
  if (cuisine) match.cuisines = cuisine;
  if (status) match.status = status;
  if (name) match.name = { $regex: `^${name}`, $options: 'i' };

  const pipeline = [];

  if (q && q.length >= 3) {
    // Text search must be first stage
    pipeline.push({ $match: { $text: { $search: q } } });
    // Apply other filters after text match
    if (Object.keys(match).length) pipeline.push({ $match: match });
    pipeline.push({ $addFields: { score: { $meta: 'textScore' } } });
    pipeline.push({ $sort: { score: { $meta: 'textScore' } } });
    if (sort === 'name') pipeline.push({ $sort: { name: 1 } });
  } else if (q && q.length < 3) {
    // Short-query fallback: regex partial match on name/description/cuisines.
    // The validator already escapes regex special characters, so we use q directly.
    pipeline.push({ $match: { $or: [
      { name: { $regex: q, $options: 'i' } },
      { description: { $regex: q, $options: 'i' } },
      { cuisines: { $regex: q, $options: 'i' } }
    ] } });
    // Apply other filters after regex match
    if (Object.keys(match).length) pipeline.push({ $match: match });
    pipeline.push({ $sort: { name: 1 } });
  } else if (longitude && latitude) {
    pipeline.push({
      $geoNear: {
        near: { type: 'Point', coordinates: [parseFloat(longitude), parseFloat(latitude)] },
        distanceField: 'distanceKm',
        spherical: true,
        maxDistance: parseFloat(maxDistanceKm) * 1000,
        query: match,
        distanceMultiplier: 0.001
      }
    });
    if (sort === 'distance') pipeline.push({ $sort: { distanceKm: 1 } });
  } else {
    if (Object.keys(match).length) pipeline.push({ $match: match });
    if (sort === 'name') pipeline.push({ $sort: { name: 1 } });
  }

  const skip = (page - 1) * limit;
  pipeline.push({
    $facet: {
      results: [{ $skip: skip }, { $limit: limit }],
      totalCount: [{ $count: 'count' }]
    }
  });

  const agg = await Restaurant.aggregate(pipeline);
  const results = agg[0] ? agg[0].results : [];
  const total = agg[0] && agg[0].totalCount[0] ? agg[0].totalCount[0].count : 0;
  return { restaurants: results, total, page, limit, hasNextPage: skip + results.length < total };
};

// Search restaurants with text, filters, geo, pagination


