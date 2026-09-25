// backend/tests/orders.test.js
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { User } from '../src/modules/users/userModel.js';
import { Restaurant } from '../src/modules/restaurants/restaurantModel.js';
import { Menu } from '../src/modules/menus/menuModel.js';
import { MenuItem } from '../src/modules/menus/menuItemModel.js';
import { Order } from '../src/modules/orders/orderModel.js';
import jwt from 'jsonwebtoken';

let server;
let baseUrl;

let customerToken;
let customer2Token;
let ownerToken;

let customerId;
let ownerId;
let restaurantId;
let restaurant2Id;
let menuId;
let menuItem1Id;
let menuItem2Id;
let inactiveMenuItemId;
let orderId;

const generateToken = (userId, role) => {
  return jwt.sign({ id: userId, role }, env.jwtSecret, { expiresIn: '1h' });
};

describe('Feature 4 - Orders & Checkout Integration Tests', () => {
  before(async () => {
    await mongoose.connect(env.mongoUri);

    // Clean test records
    await User.deleteMany({ email: { $in: ['ordercust1@test.com', 'ordercust2@test.com', 'orderowner1@test.com'] } });
    await Restaurant.deleteMany({ name: { $in: ['Order Test Diner', 'Other Test Diner'] } });

    // Create Customer 1
    const customer1 = await User.create({
      name: 'Order Customer One',
      email: 'ordercust1@test.com',
      password: 'password123',
      role: 'CUSTOMER'
    });
    customerId = customer1._id.toString();
    customerToken = generateToken(customer1._id, customer1.role);

    // Create Customer 2
    const customer2 = await User.create({
      name: 'Order Customer Two',
      email: 'ordercust2@test.com',
      password: 'password123',
      role: 'CUSTOMER'
    });
    customer2Token = generateToken(customer2._id, customer2.role);

    // Create Restaurant Owner
    const owner = await User.create({
      name: 'Order Owner',
      email: 'orderowner1@test.com',
      password: 'password123',
      role: 'RESTAURANT_OWNER'
    });
    ownerId = owner._id.toString();
    ownerToken = generateToken(owner._id, owner.role);

    // Create Primary Restaurant
    const restaurant1 = await Restaurant.create({
      name: 'Order Test Diner',
      ownerId: owner._id,
      cuisine: ['American', 'Burgers'],
      address: { street: '456 Food St', city: 'Mumbai', state: 'MH', zipCode: '400002' },
      location: { type: 'Point', coordinates: [72.8777, 19.0760] },
      deliveryRadiusKm: 5.0,
      isAcceptingOrders: true,
      status: 'OPEN'
    });
    restaurantId = restaurant1._id.toString();

    // Create Secondary Restaurant (for cross-restaurant cart rejection test)
    const restaurant2 = await Restaurant.create({
      name: 'Other Test Diner',
      ownerId: owner._id,
      cuisine: ['Indian'],
      address: { street: '789 Curry St', city: 'Mumbai', state: 'MH', zipCode: '400003' },
      location: { type: 'Point', coordinates: [72.8777, 19.0760] },
      deliveryRadiusKm: 5.0
    });
    restaurant2Id = restaurant2._id.toString();

    // Create Active Menu & Items for Restaurant 1
    const menu = await Menu.create({
      restaurant: restaurant1._id,
      name: 'Main Menu',
      status: 'ACTIVE'
    });
    menuId = menu._id.toString();

    const item1 = await MenuItem.create({
      menu: menu._id,
      name: 'Classic Cheeseburger',
      priceInPaise: 15000 // ₹150.00
    });
    menuItem1Id = item1._id.toString();

    const item2 = await MenuItem.create({
      menu: menu._id,
      name: 'French Fries',
      priceInPaise: 8000 // ₹80.00
    });
    menuItem2Id = item2._id.toString();

    // Create Inactive Menu & Item
    const inactiveMenu = await Menu.create({
      restaurant: restaurant1._id,
      name: 'Seasonal Menu',
      status: 'INACTIVE'
    });
    const inactiveItem = await MenuItem.create({
      menu: inactiveMenu._id,
      name: 'Winter Soup',
      priceInPaise: 12000
    });
    inactiveMenuItemId = inactiveItem._id.toString();

    // Start Express server on dynamic port
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const port = server.address().port;
        baseUrl = `http://localhost:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await Order.deleteMany({ customer: { $in: [customerId] } });
    await MenuItem.deleteMany({ name: { $in: ['Classic Cheeseburger', 'French Fries', 'Winter Soup'] } });
    await Menu.deleteMany({ name: { $in: ['Main Menu', 'Seasonal Menu'] } });
    await Restaurant.deleteMany({ name: { $in: ['Order Test Diner', 'Other Test Diner'] } });
    await User.deleteMany({ email: { $in: ['ordercust1@test.com', 'ordercust2@test.com', 'orderowner1@test.com'] } });
    await mongoose.disconnect();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('1. Successful checkout calculates server-authoritative price & creates immutable snapshot', async () => {
    const res = await fetch(`${baseUrl}/api/v1/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${customerToken}`
      },
      body: JSON.stringify({
        restaurantId,
        items: [
          { menuItemId: menuItem1Id, quantity: 2 }, // 2 * 15000 = 30000
          { menuItemId: menuItem2Id, quantity: 1 }  // 1 * 8000  = 8000
        ],
        deliveryAddress: {
          street: '101 Customer Ave',
          city: 'Mumbai',
          state: 'MH',
          zipCode: '400001'
        }
      })
    });

    const json = await res.json();
    assert.equal(res.status, 201);
    assert.equal(json.success, true);

    const order = json.data;
    assert.equal(order.restaurantId, restaurantId);
    assert.equal(order.items.length, 2);
    assert.equal(order.subtotalInPaise, 38000); // ₹380.00
    assert.equal(order.deliveryFeeInPaise, 3000); // ₹30.00
    assert.equal(order.totalInPaise, 41000); // ₹410.00
    assert.equal(order.status, 'PENDING_PAYMENT');
    orderId = order._id;
  });

  it('2. Order creation rejected when items belong to an inactive menu', async () => {
    const res = await fetch(`${baseUrl}/api/v1/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${customerToken}`
      },
      body: JSON.stringify({
        restaurantId,
        items: [{ menuItemId: inactiveMenuItemId, quantity: 1 }],
        deliveryAddress: { street: '101 Customer Ave', city: 'Mumbai' }
      })
    });

    const json = await res.json();
    assert.equal(res.status, 400);
    assert.equal(json.success, false);
  });

  it('3. Order creation rejected if items do not belong to target restaurant', async () => {
    const res = await fetch(`${baseUrl}/api/v1/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${customerToken}`
      },
      body: JSON.stringify({
        restaurantId: restaurant2Id, // Target restaurant 2 with items from restaurant 1
        items: [{ menuItemId: menuItem1Id, quantity: 1 }],
        deliveryAddress: { street: '101 Customer Ave', city: 'Mumbai' }
      })
    });

    const json = await res.json();
    assert.equal(res.status, 400);
    assert.equal(json.success, false);
  });

  it('4. Customer cannot view another customer order details (RBAC / Ownership)', async () => {
    const res = await fetch(`${baseUrl}/api/v1/orders/${orderId}`, {
      headers: { 'Authorization': `Bearer ${customer2Token}` }
    });

    const json = await res.json();
    assert.equal(res.status, 403);
    assert.equal(json.success, false);
  });

  it('5. Customer can cancel their order while in PENDING_RESTAURANT state', async () => {
    const res = await fetch(`${baseUrl}/api/v1/orders/${orderId}/cancel`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${customerToken}`
      },
      body: JSON.stringify({ reason: 'Changed my mind' })
    });

    const json = await res.json();
    assert.equal(res.status, 200);
    assert.equal(json.success, true);
    assert.equal(json.data.status, 'CANCELLED');
    assert.equal(json.data.cancellationReason, 'Changed my mind');
  });

  it('6. Order status update to PREPARING prevents subsequent customer cancellation', async () => {
    // Create new order
    const createRes = await fetch(`${baseUrl}/api/v1/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${customerToken}`
      },
      body: JSON.stringify({
        restaurantId,
        items: [{ menuItemId: menuItem1Id, quantity: 1 }],
        deliveryAddress: { street: '101 Customer Ave', city: 'Mumbai' }
      })
    });
    const orderData = (await createRes.json()).data;

    // Owner accepts order and moves status to PREPARING
    const statusRes = await fetch(`${baseUrl}/api/v1/orders/${orderData._id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${ownerToken}`
      },
      body: JSON.stringify({ status: 'PREPARING' })
    });
    assert.equal(statusRes.status, 200);

    // Customer attempts to cancel after order is PREPARING
    const cancelRes = await fetch(`${baseUrl}/api/v1/orders/${orderData._id}/cancel`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${customerToken}`
      },
      body: JSON.stringify({ reason: 'Too late cancel' })
    });

    const cancelJson = await cancelRes.json();
    assert.equal(cancelRes.status, 400);
    assert.equal(cancelJson.success, false);
  });

  it('7. Modifying menu item price in database leaves past order snapshot unchanged', async () => {
    // Update live menu item price from ₹150 to ₹250
    await MenuItem.findByIdAndUpdate(menuItem1Id, { priceInPaise: 25000 });

    // Fetch previously created order details
    const res = await fetch(`${baseUrl}/api/v1/orders/${orderId}`, {
      headers: { 'Authorization': `Bearer ${customerToken}` }
    });

    const json = await res.json();
    assert.equal(res.status, 200);

    // Verify snapshot unitPriceInPaise is still ₹150 (15000 paise)
    const itemSnapshot = json.data.items.find(i => i.menuItemId.toString() === menuItem1Id);
    assert.equal(itemSnapshot.unitPriceInPaise, 15000);
  });
});
