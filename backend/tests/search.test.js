// backend/tests/search.test.js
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
let restaurantId;
let activeMenuId;
let inactiveMenuId;
let menuItemActiveId;
let menuItemInactiveId;

const generateToken = (userId, role) => {
  return jwt.sign({ id: userId, role }, env.jwtSecret, { expiresIn: '1h' });
};

describe('Feature 11 - Search & Discovery Integration Tests', () => {
  before(async () => {
    await mongoose.connect(env.mongoUri);
    await Promise.all([
      User.deleteMany({ email: { $in: ['searchowner@test.com'] } }),
      Restaurant.deleteMany({ name: { $in: ['Sushi Place', 'Pizza Corner'] } }),
      Menu.deleteMany({ name: { $in: ['Active Menu', 'Inactive Menu'] } }),
      MenuItem.deleteMany({ name: { $in: ['Active Item', 'Inactive Item'] } })
    ]);

    const owner = await User.create({
      name: 'Search Owner',
      email: 'searchowner@test.com',
      password: 'password123',
      role: 'RESTAURANT_OWNER'
    });
    ownerToken = generateToken(owner._id, owner.role);

    const sushi = await Restaurant.create({
      name: 'Sushi Place',
      ownerId: owner._id,
      cuisines: ['Japanese'],
      address: { street: '1 Ocean Ave', city: 'Mumbai', state: 'MH', zipCode: '400001' },
      location: { type: 'Point', coordinates: [72.8777, 19.0760] },
      deliveryRadiusKm: 5,
      status: 'OPEN'
    });
    const pizza = await Restaurant.create({
      name: 'Pizza Corner',
      ownerId: owner._id,
      cuisines: ['Italian'],
      address: { street: '2 Spice St', city: 'Delhi', state: 'DL', zipCode: '110001' },
      location: { type: 'Point', coordinates: [77.1025, 28.7041] },
      deliveryRadiusKm: 5,
      status: 'OPEN'
    });
    restaurantId = sushi._id.toString();

    const activeMenu = await Menu.create({
      restaurant: restaurantId,
      name: 'Active Menu',
      description: 'All active items',
      status: 'ACTIVE'
    });
    const inactiveMenu = await Menu.create({
      restaurant: restaurantId,
      name: 'Inactive Menu',
      description: 'Should not be public',
      status: 'INACTIVE'
    });
    activeMenuId = activeMenu._id.toString();
    inactiveMenuId = inactiveMenu._id.toString();

    const activeItem = await MenuItem.create({
      menu: activeMenuId,
      name: 'Active Item',
      description: 'Delicious',
      priceInPaise: 5000
    });
    const inactiveItem = await MenuItem.create({
      menu: inactiveMenuId,
      name: 'Inactive Item',
      description: 'Hidden',
      priceInPaise: 7000
    });
    menuItemActiveId = activeItem._id.toString();
    menuItemInactiveId = inactiveItem._id.toString();

    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const port = server.address().port;
        baseUrl = `http://localhost:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({ email: { $in: ['searchowner@test.com'] } }),
      Restaurant.deleteMany({ name: { $in: ['Sushi Place', 'Pizza Corner'] } }),
      Menu.deleteMany({ name: { $in: ['Active Menu', 'Inactive Menu'] } }),
      MenuItem.deleteMany({ name: { $in: ['Active Item', 'Inactive Item'] } })
    ]);
    await mongoose.disconnect();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  // Restaurant Search Tests
  it('Restaurant search: basic text query returns matching restaurant', async () => {
    const res = await fetch(`${baseUrl}/api/v1/search/restaurants?q=Sushi`);
    const json = await res.json();
    assert.equal(res.status, 200);
    assert.equal(json.success, true);
    assert.equal(Array.isArray(json.data.restaurants), true);
    assert.equal(json.data.restaurants.length, 1);
    assert.equal(json.data.restaurants[0].name, 'Sushi Place');
  });

  it('Restaurant search: name prefix filter works', async () => {
    const res = await fetch(`${baseUrl}/api/v1/search/restaurants?name=Pizza`);
    const json = await res.json();
    assert.equal(res.status, 200);
    assert.equal(json.success, true);
    assert.equal(json.data.restaurants[0].name, 'Pizza Corner');
  });

  it('Restaurant search: cuisine filter works', async () => {
    const res = await fetch(`${baseUrl}/api/v1/search/restaurants?cuisine=Japanese`);
    const json = await res.json();
    assert.equal(res.status, 200);
    assert.equal(json.success, true);
    assert.equal(json.data.restaurants.length, 1);
    assert.equal(json.data.restaurants[0].cuisines.includes('Japanese'), true);
  });

  it('Restaurant search: status filter returns empty when no match', async () => {
    const res = await fetch(`${baseUrl}/api/v1/search/restaurants?status=CLOSED`);
    const json = await res.json();
    assert.equal(res.status, 200);
    assert.equal(json.success, true);
    assert.equal(json.data.restaurants.length, 0);
  });

  it('Restaurant search: pagination works', async () => {
    const res = await fetch(`${baseUrl}/api/v1/search/restaurants?limit=1&page=2`);
    const json = await res.json();
    assert.equal(res.status, 200);
    assert.equal(json.success, true);
    assert.equal(json.data.restaurants.length, 1);
    const name = json.data.restaurants[0].name;
    assert.ok(name === 'Pizza Corner' || name === 'Sushi Place');
    assert.equal(json.data.page, 2);
    assert.equal(json.data.limit, 1);
  });

  it('Restaurant search: geo near query returns nearest restaurant', async () => {
    const res = await fetch(`${baseUrl}/api/v1/search/restaurants?longitude=72.8777&latitude=19.0760&sort=distance`);
    const json = await res.json();
    assert.equal(res.status, 200);
    assert.equal(json.success, true);
    assert.equal(json.data.restaurants.length >= 1, true);
    assert.equal(json.data.restaurants[0].name, 'Sushi Place');
  });

  it('Restaurant search: validation error for invalid status', async () => {
    const res = await fetch(`${baseUrl}/api/v1/search/restaurants?status=INVALID`);
    const json = await res.json();
    assert.equal(res.status, 400);
    assert.equal(json.success, false);
    assert.ok(json.error);
  });

  // Menu Search Tests
  it('Menu search: returns only ACTIVE menus for a restaurant', async () => {
    const res = await fetch(`${baseUrl}/api/v1/search/menus?restaurantId=${restaurantId}`);
    const json = await res.json();
    assert.equal(res.status, 200);
    assert.equal(json.success, true);
    assert.equal(json.data.menus.length, 1);
    assert.equal(json.data.menus[0].status, 'ACTIVE');
    assert.equal(json.data.menus[0]._id, activeMenuId);
  });

  it('Menu search: pagination works', async () => {
    const res = await fetch(`${baseUrl}/api/v1/search/menus?restaurantId=${restaurantId}&limit=1&page=2`);
    const json = await res.json();
    assert.equal(res.status, 200);
    assert.equal(json.success, true);
    assert.equal(json.data.menus.length, 0);
    assert.equal(json.data.page, 2);
  });

  it('Menu search: invalid restaurantId yields 400', async () => {
    const res = await fetch(`${baseUrl}/api/v1/search/menus?restaurantId=invalidId`);
    const json = await res.json();
    assert.equal(res.status, 400);
    assert.equal(json.success, false);
  });

  // Menu Item Search Tests
  it('Menu-item search: returns items from ACTIVE menu only', async () => {
    const res = await fetch(`${baseUrl}/api/v1/search/menu-items?menuId=${activeMenuId}`);
    const json = await res.json();
    assert.equal(res.status, 200);
    assert.equal(json.success, true);
    assert.equal(json.data.menuItems.length, 1);
    assert.equal(json.data.menuItems[0]._id, menuItemActiveId);
  });

  it('Menu-item search: does not expose items from INACTIVE menu even if menuId provided', async () => {
    const res = await fetch(`${baseUrl}/api/v1/search/menu-items?menuId=${inactiveMenuId}`);
    const json = await res.json();
    assert.equal(res.status, 200);
    assert.equal(json.success, true);
    assert.equal(json.data.menuItems.length, 0);
  });

  it('Menu-item search: pagination works', async () => {
    const res = await fetch(`${baseUrl}/api/v1/search/menu-items?menuId=${activeMenuId}&limit=1&page=2`);
    const json = await res.json();
    assert.equal(res.status, 200);
    assert.equal(json.success, true);
    assert.equal(json.data.menuItems.length, 0);
    assert.equal(json.data.page, 2);
  });

  it('Menu-item search: invalid menuId yields 400', async () => {
    const res = await fetch(`${baseUrl}/api/v1/search/menu-items?menuId=not-a-id`);
    const json = await res.json();
    assert.equal(res.status, 400);
    assert.equal(json.success, false);
  });

  it('Search routes are publicly accessible (no auth required)', async () => {
    const res = await fetch(`${baseUrl}/api/v1/search/restaurants?q=Pizza`);
    const json = await res.json();
    assert.equal(res.status, 200);
    assert.equal(json.success, true);
  });
});
