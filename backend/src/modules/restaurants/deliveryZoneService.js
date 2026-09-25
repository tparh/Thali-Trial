import { Restaurant } from './restaurantModel.js';

/**
 * Encapsulated Delivery Zone Domain Service
 * Decouples geospatial delivery boundary checking from caller modules.
 */
export const findRestaurantsInDeliveryZone = async ({
  longitude,
  latitude,
  cuisine,
  isAcceptingOrdersOnly = true,
  page = 1,
  limit = 20
}) => {
  const lng = parseFloat(longitude);
  const lat = parseFloat(latitude);

  // MongoDB 2dsphere $near query with distance calculation
  const query = {};

  if (isAcceptingOrdersOnly) {
    query.isAcceptingOrders = true;
  }

  if (cuisine) {
    query.cuisines = { $in: [new RegExp(cuisine, 'i')] };
  }

  // Use MongoDB $geoWithin with $centerSphere or $near
  // 6378.1 km is Earth's approximate equatorial radius
  const maxDistanceMeters = 50000; // max search ceiling 50km

  const aggregatePipeline = [
    {
      $geoNear: {
        near: { type: 'Point', coordinates: [lng, lat] },
        distanceField: 'distanceMeters',
        spherical: true,
        maxDistance: maxDistanceMeters,
        query: query
      }
    },
    {
      // Convert distance to kilometers & filter where distance <= deliveryRadiusKm
      $addFields: {
        distanceKm: { $round: [{ $divide: ['$distanceMeters', 1000] }, 2] }
      }
    },
    {
      $match: {
        $expr: { $lte: ['$distanceKm', '$deliveryRadiusKm'] }
      }
    },
    {
      $skip: (page - 1) * limit
    },
    {
      $limit: limit
    }
  ];

  const restaurants = await Restaurant.aggregate(aggregatePipeline);
  return restaurants;
};

/**
 * Checks if a customer location is within a specific restaurant's delivery zone
 */
export const isLocationInRestaurantDeliveryZone = (restaurantLocation, deliveryRadiusKm, customerCoordinates) => {
  const [rLng, rLat] = restaurantLocation.coordinates;
  const [cLng, cLat] = customerCoordinates;

  // Haversine formula to compute distance in km
  const R = 6371; // Earth's radius in km
  const dLat = ((cLat - rLat) * Math.PI) / 180;
  const dLng = ((cLng - rLng) * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((rLat * Math.PI) / 180) * Math.cos((cLat * Math.PI) / 180) * Math.sin(dLng / 2) * Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distanceKm = R * c;

  return {
    isDeliverable: distanceKm <= deliveryRadiusKm,
    distanceKm: Math.round(distanceKm * 100) / 100
  };
};
