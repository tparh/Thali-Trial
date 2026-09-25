import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { CACHE_TTL } from '../src/config/cacheConfig.js';
import { env } from '../src/config/env.js';
import redisClient, { connectRedis } from '../src/config/redisConfig.js';
import { deleteByPattern, get as getCache, nsKey } from '../src/shared/services/cacheService.js';
import { MenuItem } from '../src/modules/menus/menuItemModel.js';
import { Menu } from '../src/modules/menus/menuModel.js';
import { Restaurant } from '../src/modules/restaurants/restaurantModel.js';
import { User } from '../src/modules/users/userModel.js';

const redisAvailable = await connectRedis();
if (!redisAvailable) redisClient.disconnect();

const restaurantKey = (id) => nsKey(`restaurant:${id}`);
const nearbyKey = (longitude, latitude, limit) => nsKey(`restaurants:nearby:${JSON.stringify({
  longitude,
  latitude,
  cuisine: null,
  isAcceptingOrdersOnly: true,
  page: 1,
  limit
})}`);
const menusKey = (restaurantId) => nsKey(`restaurant:${restaurantId}:menus:${JSON.stringify({ page: null, limit: null })}`);
const menuItemsKey = (menuId) => nsKey(`menu:${menuId}:items:${JSON.stringify({ page: null, limit: null })}`);

describe('Phase 7 - Public cache integration (real Redis)', { skip: !redisAvailable }, () => {
  let server;
  let baseUrl;
  let ownerToken;
  let restaurant;
  let secondRestaurant;
  let menu;
  let menuItem;

  before(async () => {
    await mongoose.connect(env.mongoUri);
    const suffix = `cache-${Date.now()}`;
    const owner = await User.create({ name: 'Cache Owner', email: `${suffix}@test.com`, password: 'password123', role: 'RESTAURANT_OWNER' });
    ownerToken = jwt.sign({ id: owner._id, role: owner.role }, env.jwtSecret, { expiresIn: '1h' });

    const baseRestaurant = {
      ownerId: owner._id,
      address: { street: '1 Cache Street', city: 'Mumbai' },
      location: { type: 'Point', coordinates: [72.8777, 19.076] },
      deliveryRadiusKm: 5,
      isAcceptingOrders: true
    };
    restaurant = await Restaurant.create({ ...baseRestaurant, name: `${suffix}-one`, cuisines: ['Pizza'] });
    secondRestaurant = await Restaurant.create({ ...baseRestaurant, name: `${suffix}-two`, location: { type: 'Point', coordinates: [72.878, 19.076] } });
    menu = await Menu.create({ restaurant: restaurant._id, name: 'Cache Menu', status: 'ACTIVE' });
    menuItem = await MenuItem.create({ menu: menu._id, name: 'Cache Item', priceInPaise: 10000 });

    await deleteByPattern(nsKey('restaurant:*'));
    await deleteByPattern(nsKey('restaurants:nearby:*'));
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        baseUrl = `http://localhost:${server.address().port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    await MenuItem.deleteMany({ menu: menu?._id });
    await Menu.deleteMany({ restaurant: restaurant?._id });
    await Restaurant.deleteMany({ _id: { $in: [restaurant?._id, secondRestaurant?._id] } });
    await User.deleteOne({ email: { $regex: /^cache-/ } });
    await mongoose.disconnect();
    await deleteByPattern(nsKey('restaurant:*'));
    await deleteByPattern(nsKey('restaurants:nearby:*'));
    await redisClient.quit();
  });

  it('caches public restaurant details with an applied TTL and isolates restaurant IDs', async () => {
    const detailResponse = await fetch(`${baseUrl}/api/v1/restaurants/${restaurant._id}`);
    assert.equal(detailResponse.status, 200);
    assert.equal((await getCache(restaurantKey(restaurant._id))).name, restaurant.name);
    assert.ok(await redisClient.ttl(restaurantKey(restaurant._id)) > 0);
    assert.ok(await redisClient.ttl(restaurantKey(restaurant._id)) <= CACHE_TTL.RESTAURANT);

    const originalFindById = Restaurant.findById;
    let databaseLookups = 0;
    Restaurant.findById = (...args) => {
      databaseLookups += 1;
      return originalFindById.call(Restaurant, ...args);
    };
    try {
      assert.equal((await fetch(`${baseUrl}/api/v1/restaurants/${restaurant._id}`)).status, 200);
    } finally {
      Restaurant.findById = originalFindById;
    }
    assert.equal(databaseLookups, 0, 'a detail cache hit must not query MongoDB');

    const secondResponse = await fetch(`${baseUrl}/api/v1/restaurants/${secondRestaurant._id}`);
    assert.equal(secondResponse.status, 200);
    assert.equal((await getCache(restaurantKey(secondRestaurant._id))).name, secondRestaurant.name);
  });

  it('caches nearby, menu, and menu-item public results without key collisions', async () => {
    assert.equal((await fetch(`${baseUrl}/api/v1/restaurants/nearby?longitude=72.8777&latitude=19.076&limit=1`)).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/v1/restaurants/nearby?longitude=72.8777&latitude=19.076&limit=2`)).status, 200);
    assert.ok(await getCache(nearbyKey('72.8777', '19.076', 1)));
    assert.ok(await getCache(nearbyKey('72.8777', '19.076', 2)));

    assert.equal((await fetch(`${baseUrl}/api/v1/restaurants/${restaurant._id}/menus`)).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/v1/public/menus/${menu._id}/items`)).status, 200);
    assert.ok(await getCache(menusKey(restaurant._id)));
    assert.ok(await getCache(menuItemsKey(menu._id)));
  });

  it('invalidates affected caches after successful restaurant, menu, and item mutations', async () => {
    await fetch(`${baseUrl}/api/v1/restaurants/${restaurant._id}`);
    await fetch(`${baseUrl}/api/v1/restaurants/nearby?longitude=72.8777&latitude=19.076&limit=1`);
    await fetch(`${baseUrl}/api/v1/restaurants/${restaurant._id}/menus`);
    await fetch(`${baseUrl}/api/v1/public/menus/${menu._id}/items`);

    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` };
    assert.equal((await fetch(`${baseUrl}/api/v1/restaurants/${restaurant._id}`, { method: 'PATCH', headers, body: JSON.stringify({ isAcceptingOrders: false }) })).status, 200);
    assert.equal(await getCache(restaurantKey(restaurant._id)), null);
    assert.equal(await getCache(nearbyKey('72.8777', '19.076', 1)), null);

    assert.equal((await fetch(`${baseUrl}/api/v1/menus/${menu._id}`, { method: 'PATCH', headers, body: JSON.stringify({ description: 'Updated' }) })).status, 200);
    assert.equal(await getCache(menusKey(restaurant._id)), null);
    assert.equal(await getCache(menuItemsKey(menu._id)), null);

    await fetch(`${baseUrl}/api/v1/menus/${menu._id}/items`);
    assert.equal((await fetch(`${baseUrl}/api/v1/menus/${menu._id}/items/${menuItem._id}`, { method: 'PATCH', headers, body: JSON.stringify({ priceInPaise: 11000 }) })).status, 200);
    assert.equal(await getCache(menuItemsKey(menu._id)), null);
  });
});
