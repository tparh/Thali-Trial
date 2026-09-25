// backend/tests/menus.test.js
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { User } from '../src/modules/users/userModel.js';
import { Restaurant } from '../src/modules/restaurants/restaurantModel.js';
import { Menu } from '../src/modules/menus/menuModel.js';
import { MenuItem } from '../src/modules/menus/menuItemModel.js';
import jwt from 'jsonwebtoken';

let server;
let baseUrl;
let ownerToken;
let owner2Token;
let restaurantId;
let menuId;
let menuItemId;

const generateToken = (userId, role) => {
  return jwt.sign({ id: userId, role }, env.jwtSecret, { expiresIn: '1h' });
};

describe('Feature 3 - Menu & Menu Item Management Integration Tests', () => {
  before(async () => {
    await mongoose.connect(env.mongoUri);

    await User.deleteMany({ email: { $in: ['menuowner1@test.com', 'menuowner2@test.com'] } });
    await Restaurant.deleteMany({ name: 'Test Menu Pizzeria' });

    const owner1 = await User.create({
      name: 'Owner One',
      email: 'menuowner1@test.com',
      password: 'password123',
      role: 'RESTAURANT_OWNER'
    });
    ownerToken = generateToken(owner1._id, owner1.role);

    const owner2 = await User.create({
      name: 'Owner Two',
      email: 'menuowner2@test.com',
      password: 'password123',
      role: 'RESTAURANT_OWNER'
    });
    owner2Token = generateToken(owner2._id, owner2.role);

    const restaurant = await Restaurant.create({
      name: 'Test Menu Pizzeria',
      ownerId: owner1._id,
      cuisine: ['Pizza', 'Italian'],
      address: { street: '123 Main St', city: 'Mumbai', state: 'MH', zipCode: '400001' },
      location: { type: 'Point', coordinates: [72.8777, 19.0760] },
      deliveryRadiusKm: 5
    });
    restaurantId = restaurant._id.toString();

    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const port = server.address().port;
        baseUrl = `http://localhost:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (menuId) {
      await MenuItem.deleteMany({ menu: menuId });
      await Menu.deleteOne({ _id: menuId });
    }
    await Restaurant.deleteMany({ name: 'Test Menu Pizzeria' });
    await User.deleteMany({ email: { $in: ['menuowner1@test.com', 'menuowner2@test.com'] } });
    await mongoose.disconnect();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('1. Owner can create a menu for their restaurant', async () => {
    const res = await fetch(`${baseUrl}/api/v1/menus`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${ownerToken}`
      },
      body: JSON.stringify({
        restaurantId,
        name: 'Lunch Special Menu',
        description: 'Delicious pizza specials',
        status: 'ACTIVE'
      })
    });

    const json = await res.json();
    assert.equal(res.status, 201);
    assert.equal(json.success, true);
    assert.equal(json.data.name, 'Lunch Special Menu');
    assert.equal(json.data.status, 'ACTIVE');
    menuId = json.data._id;
  });

  it('2. Owner can add a menu item with price in paise integer', async () => {
    const res = await fetch(`${baseUrl}/api/v1/menus/${menuId}/items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${ownerToken}`
      },
      body: JSON.stringify({
        name: 'Margherita Pizza',
        description: 'Classic cheese and basil pizza',
        priceInPaise: 24950 // ₹249.50
      })
    });

    const json = await res.json();
    assert.equal(res.status, 201);
    assert.equal(json.success, true);
    assert.equal(json.data.name, 'Margherita Pizza');
    assert.equal(json.data.priceInPaise, 24950);
    assert.equal(Number.isInteger(json.data.priceInPaise), true);
    menuItemId = json.data._id;
  });

  it('3. Different owner receives 403 Forbidden when accessing menu items', async () => {
    const res = await fetch(`${baseUrl}/api/v1/menus/${menuId}/items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${owner2Token}`
      },
      body: JSON.stringify({
        name: 'Unauthorized Pizza',
        priceInPaise: 10000
      })
    });

    const json = await res.json();
    assert.equal(res.status, 403);
    assert.equal(json.success, false);
  });

  it('4. Public client can browse ACTIVE menus of a restaurant', async () => {
    const res = await fetch(`${baseUrl}/api/v1/restaurants/${restaurantId}/menus`);
    const json = await res.json();

    assert.equal(res.status, 200);
    assert.equal(json.success, true);
    assert.equal(Array.isArray(json.data.menus), true);
    assert.equal(json.data.menus.length >= 1, true);
  });

  it('5. Public client cannot fetch items from an INACTIVE menu', async () => {
    await Menu.findByIdAndUpdate(menuId, { status: 'INACTIVE' });

    const res = await fetch(`${baseUrl}/api/v1/public/menus/${menuId}/items`);
    const json = await res.json();

    assert.equal(res.status, 404);
    assert.equal(json.success, false);

    await Menu.findByIdAndUpdate(menuId, { status: 'ACTIVE' });
  });

  it('6. Deleting a menu atomically removes associated menu items', async () => {
    const res = await fetch(`${baseUrl}/api/v1/menus/${menuId}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${ownerToken}`
      }
    });

    assert.equal(res.status, 204);

    const itemInDb = await MenuItem.findById(menuItemId);
    assert.equal(itemInDb, null);

    menuId = null;
  });
});
