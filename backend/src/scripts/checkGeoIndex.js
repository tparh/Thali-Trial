import { connectDB } from '../config/db.js';
import { Restaurant } from '../modules/restaurants/restaurantModel.js';
import mongoose from 'mongoose';

await connectDB();

const db = mongoose.connection.db;
const indexes = await db.collection('restaurants').indexes();
console.log('Indexes:');
indexes.forEach(idx => console.log(' ', JSON.stringify(idx.key), idx.name));

// Test raw geoNear
try {
  const result = await Restaurant.aggregate([
    {
      $geoNear: {
        near: { type: 'Point', coordinates: [79.0818, 21.1611] },
        distanceField: 'distanceMeters',
        spherical: true,
        maxDistance: 50000,
        query: { isAcceptingOrders: true }
      }
    },
    { $limit: 5 }
  ]);
  console.log('\ngeoNear count:', result.length);
  result.forEach(r => console.log(' ', r.name, Math.round(r.distanceMeters) + 'm', 'radius:', r.deliveryRadiusKm + 'km'));
} catch(e) {
  console.error('geoNear failed:', e.message);
}

// Test findRestaurantsInDeliveryZone
const { findRestaurantsInDeliveryZone } = await import('../modules/restaurants/deliveryZoneService.js');
const zone = await findRestaurantsInDeliveryZone({ longitude: 79.0818, latitude: 21.1611, isAcceptingOrdersOnly: true });
console.log('\nDelivery zone result:', zone.length);

await mongoose.disconnect();
process.exit(0);
