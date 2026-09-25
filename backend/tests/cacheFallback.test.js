import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { MenuItem } from '../src/modules/menus/menuItemModel.js';
import { Menu } from '../src/modules/menus/menuModel.js';
import { Restaurant } from '../src/modules/restaurants/restaurantModel.js';
import { User } from '../src/modules/users/userModel.js';

describe('Phase 7 - Public cache fallback without Redis', () => {
  let server;
  let baseUrl;
  let owner;
  let restaurant;
  let menu;

  before(async () => {
    await mongoose.connect(env.mongoUri);
    const suffix = `cache-fallback-${Date.now()}`;
    owner = await User.create({ name: 'Cache Fallback Owner', email: `${suffix}@test.com`, password: 'password123', role: 'RESTAURANT_OWNER' });
    restaurant = await Restaurant.create({
      name: suffix,
      ownerId: owner._id,
      address: { street: '1 Fallback Street', city: 'Mumbai' },
      location: { type: 'Point', coordinates: [72.8777, 19.076] },
      deliveryRadiusKm: 5,
      isAcceptingOrders: true
    });
    menu = await Menu.create({ restaurant: restaurant._id, name: 'Fallback Menu', status: 'ACTIVE' });
    await MenuItem.create({ menu: menu._id, name: 'Fallback Item', priceInPaise: 10000 });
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
    await Menu.deleteOne({ _id: menu?._id });
    await Restaurant.deleteOne({ _id: restaurant?._id });
    await User.deleteOne({ _id: owner?._id });
    await mongoose.disconnect();
  });

  it('returns public MongoDB-backed responses when the lazy Redis client is unavailable', async () => {
    const detail = await fetch(`${baseUrl}/api/v1/restaurants/${restaurant._id}`);
    const menus = await fetch(`${baseUrl}/api/v1/restaurants/${restaurant._id}/menus`);
    const items = await fetch(`${baseUrl}/api/v1/public/menus/${menu._id}/items`);

    assert.equal(detail.status, 200);
    assert.equal(menus.status, 200);
    assert.equal(items.status, 200);
  });
});
