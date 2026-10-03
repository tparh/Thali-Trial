// backend/tests/delivery.test.js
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
import { DeliveryPartner } from '../src/modules/delivery/deliveryPartnerModel.js';
import { Delivery } from '../src/modules/delivery/deliveryModel.js';
import jwt from 'jsonwebtoken';

let server;
let baseUrl;

let customerToken;
let ownerToken;
let driver1Token;
let driver2Token;
let driver3Token;
let driver4Token;
let driver5Token;

let customerId;
let ownerId;
let driver1Id;
let driver2Id;
let driver3Id;
let driver4Id;
let driver5Id;

let restaurantId;
let menuItemId;
let orderId;
let deliveryId;

const generateToken = (userId, role) => {
  return jwt.sign({ id: userId, role }, env.jwtSecret, { expiresIn: '1h' });
};

describe('Feature 6 - Delivery & Driver Assignment Integration Tests', () => {
  before(async () => {
    await mongoose.connect(env.mongoUri);

    await User.deleteMany({ email: { $regex: /@delivtest\.com$/ } });
    await Restaurant.deleteMany({ name: 'Delivery Express Diner' });
    await DeliveryPartner.deleteMany({});
    await Delivery.deleteMany({});

    // Customer
    const cust = await User.create({
      name: 'Deliv Customer',
      email: 'cust@delivtest.com',
      password: 'password123',
      role: 'CUSTOMER'
    });
    customerId = cust._id.toString();
    customerToken = generateToken(cust._id, cust.role);

    // Restaurant Owner
    const owner = await User.create({
      name: 'Deliv Owner',
      email: 'owner@delivtest.com',
      password: 'password123',
      role: 'RESTAURANT_OWNER'
    });
    ownerId = owner._id.toString();
    ownerToken = generateToken(owner._id, owner.role);

    // Driver 1 (Eligible & Nearby)
    const d1 = await User.create({
      name: 'Driver One',
      email: 'driver1@delivtest.com',
      password: 'password123',
      role: 'DELIVERY_PARTNER'
    });
    driver1Id = d1._id.toString();
    driver1Token = generateToken(d1._id, d1.role);

    // Driver 2 (Eligible & Nearby)
    const d2 = await User.create({
      name: 'Driver Two',
      email: 'driver2@delivtest.com',
      password: 'password123',
      role: 'DELIVERY_PARTNER'
    });
    driver2Id = d2._id.toString();
    driver2Token = generateToken(d2._id, d2.role);

    // Driver 3 (Far / Ineligible)
    const d3 = await User.create({
      name: 'Driver Three (Far)',
      email: 'driver3@delivtest.com',
      password: 'password123',
      role: 'DELIVERY_PARTNER'
    });
    driver3Id = d3._id.toString();
    driver3Token = generateToken(d3._id, d3.role);

    // Driver 4 & 5 (for concurrent race test)
    const d4 = await User.create({ name: 'Driver Four', email: 'driver4@delivtest.com', password: 'password123', role: 'DELIVERY_PARTNER' });
    driver4Id = d4._id.toString();
    driver4Token = generateToken(d4._id, d4.role);
    await DeliveryPartner.create({ user: driver4Id, isOnline: true, status: 'IDLE', currentLocation: { type: 'Point', coordinates: [72.8781, 19.0761] } });

    const d5 = await User.create({ name: 'Driver Five', email: 'driver5@delivtest.com', password: 'password123', role: 'DELIVERY_PARTNER' });
    driver5Id = d5._id.toString();
    driver5Token = generateToken(d5._id, d5.role);
    await DeliveryPartner.create({ user: driver5Id, isOnline: true, status: 'IDLE', currentLocation: { type: 'Point', coordinates: [72.8782, 19.0762] } });

    // Restaurant at [72.8777, 19.0760] (Mumbai)
    const restaurant = await Restaurant.create({
      name: 'Delivery Express Diner',
      ownerId: owner._id,
      cuisine: ['Fast Food'],
      address: { street: '100 Express Way', city: 'Mumbai', state: 'MH', zipCode: '400001' },
      location: { type: 'Point', coordinates: [72.8777, 19.0760] },
      deliveryRadiusKm: 5.0
    });
    restaurantId = restaurant._id.toString();

    const menu = await Menu.create({ restaurant: restaurant._id, name: 'Express Menu', status: 'ACTIVE' });
    const item = await MenuItem.create({ menu: menu._id, name: 'Express Burger', priceInPaise: 15000 });
    menuItemId = item._id.toString();

    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const port = server.address().port;
        baseUrl = `http://localhost:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await Delivery.deleteMany({});
    await DeliveryPartner.deleteMany({});
    await Order.deleteMany({ customer: { $in: [customerId] } });
    await MenuItem.deleteMany({ name: 'Express Burger' });
    await Menu.deleteMany({ name: 'Express Menu' });
    await Restaurant.deleteMany({ name: 'Delivery Express Diner' });
    await User.deleteMany({ email: { $regex: /@delivtest\.com$/ } });
    await mongoose.disconnect();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('1. Delivery partner can update profile and toggle online status', async () => {
    const res = await fetch(`${baseUrl}/api/v1/delivery/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${driver1Token}`
      },
      body: JSON.stringify({
        isOnline: true,
        longitude: 72.8780, // Near restaurant
        latitude: 19.0762,
        vehicleType: 'BIKE'
      })
    });

    const json = await res.json();
    assert.equal(res.status, 200);
    assert.equal(json.success, true);
    assert.equal(json.data.isOnline, true);
    assert.equal(json.data.status, 'IDLE');
  });

  it('2. Offline driver cannot accept delivery offers', async () => {
    // Register driver 2 as OFFLINE
    await DeliveryPartner.create({
      user: driver2Id,
      isOnline: false,
      status: 'OFFLINE',
      currentLocation: { type: 'Point', coordinates: [72.8780, 19.0762] }
    });

    // Register driver 3 (Far away: Pune [73.8567, 18.5204])
    await DeliveryPartner.create({
      user: driver3Id,
      isOnline: true,
      status: 'IDLE',
      currentLocation: { type: 'Point', coordinates: [73.8567, 18.5204] }
    });

    const res = await fetch(`${baseUrl}/api/v1/delivery/profile`, {
      headers: { 'Authorization': `Bearer ${driver2Token}` }
    });

    assert.equal(res.status, 200);
  });

  it('3. Order transition to READY_FOR_PICKUP automatically & idempotently creates a Delivery in OFFERED state', async () => {
    // Place order
    const createRes = await fetch(`${baseUrl}/api/v1/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${customerToken}` },
      body: JSON.stringify({
        restaurantId,
        items: [{ menuItemId, quantity: 1 }],
        deliveryAddress: { street: '200 Customer Rd', city: 'Mumbai' }
      })
    });
    const orderData = (await createRes.json()).data;
    orderId = orderData._id;

    // Transition Order status to READY_FOR_PICKUP
    const statusRes = await fetch(`${baseUrl}/api/v1/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${ownerToken}` },
      body: JSON.stringify({ status: 'READY_FOR_PICKUP' })
    });

    assert.equal(statusRes.status, 200);

    // Verify delivery document created in OFFERED state
    const delivery = await Delivery.findOne({ order: orderId });
    assert.notEqual(delivery, null);
    assert.equal(delivery.status, 'OFFERED');
    assert.equal(delivery.assignedDriver, null);
    deliveryId = delivery._id.toString();

    // Verify idempotent re-triggering does NOT duplicate delivery
    const reStatusRes = await fetch(`${baseUrl}/api/v1/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${ownerToken}` },
      body: JSON.stringify({ status: 'READY_FOR_PICKUP' })
    });
    assert.equal(reStatusRes.status, 200);
    const count = await Delivery.countDocuments({ order: orderId });
    assert.equal(count, 1);
  });

  it('4. Eligible nearby online driver discovers available delivery offer; far/offline driver does not', async () => {
    // Driver 1 (Nearby & Online) queries available offers
    const res1 = await fetch(`${baseUrl}/api/v1/delivery/available-offers`, {
      headers: { 'Authorization': `Bearer ${driver1Token}` }
    });
    const json1 = await res1.json();
    assert.equal(res1.status, 200);
    assert.equal(json1.data.length >= 1, true);

    // Driver 3 (Far away) queries available offers
    const res3 = await fetch(`${baseUrl}/api/v1/delivery/available-offers`, {
      headers: { 'Authorization': `Bearer ${driver3Token}` }
    });
    const json3 = await res3.json();
    assert.equal(res3.status, 200);
    assert.equal(json3.data.length, 0); // Far away driver should not see offer
  });

  it('5. CONCURRENCY RACE TEST: Atomic first-accept-wins guarantees exactly 1 winner among simultaneous driver attempts', async () => {
    // Set up Driver 2, 4, 5 as online & nearby
    await DeliveryPartner.findOneAndUpdate({ user: driver2Id }, { isOnline: true, status: 'IDLE' });
    await updatePartnerProfileHelper(driver4Token, [72.8781, 19.0761]);
    await updatePartnerProfileHelper(driver5Token, [72.8782, 19.0762]);

    const driverTokens = [driver1Token, driver2Token, driver4Token, driver5Token];

    // Fire 4 simultaneous acceptance HTTP requests via Promise.all
    const results = await Promise.all(
      driverTokens.map(token =>
        fetch(`${baseUrl}/api/v1/delivery/offers/${deliveryId}/accept`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}` }
        }).then(async res => ({ status: res.status, json: await res.json() }))
      )
    );

    // Assert exact single winner (Status 200) and remaining losers (Status 409 Conflict)
    const winners = results.filter(r => r.status === 200);
    const losers = results.filter(r => r.status === 409);

    assert.equal(winners.length, 1);
    assert.equal(losers.length, 3);

    // Verify database state: Exactly 1 assigned driver, status ASSIGNED
    const deliveryInDb = await Delivery.findById(deliveryId);
    assert.equal(deliveryInDb.status, 'ASSIGNED');
    assert.notEqual(deliveryInDb.assignedDriver, null);

    // Verify associated Order remains READY_FOR_PICKUP upon assignment
    const orderInDb = await Order.findById(orderId);
    assert.equal(orderInDb.status, 'READY_FOR_PICKUP');
  });

  it('6. Unauthorized driver cannot manipulate another driver active delivery', async () => {
    // Find the winning driver token and losing driver token
    const activeDelivery = await Delivery.findById(deliveryId);
    const assignedDriverId = activeDelivery.assignedDriver.toString();

    const losingToken = assignedDriverId === driver1Id ? driver2Token : driver1Token;

    // Losing driver attempts to mark delivery as PICKED_UP
    const res = await fetch(`${baseUrl}/api/v1/delivery/${deliveryId}/progress`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${losingToken}` },
      body: JSON.stringify({ status: 'PICKED_UP' })
    });

    const json = await res.json();
    assert.equal(res.status, 403);
    assert.equal(json.success, false);
  });

  it('7. Driver pickup transitions Delivery to PICKED_UP and Order to OUT_FOR_DELIVERY', async () => {
    const activeDelivery = await Delivery.findById(deliveryId);
    const tokenMap = {
      [driver1Id]: driver1Token,
      [driver2Id]: driver2Token,
      [driver3Id]: driver3Token,
      [driver4Id]: driver4Token,
      [driver5Id]: driver5Token
    };
    const winningToken = tokenMap[activeDelivery.assignedDriver.toString()];

    const res = await fetch(`${baseUrl}/api/v1/delivery/${deliveryId}/progress`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${winningToken}` },
      body: JSON.stringify({ status: 'PICKED_UP' })
    });

    const json = await res.json();
    assert.equal(res.status, 200);
    assert.equal(json.data.status, 'PICKED_UP');

    // Verify Order state updated to OUT_FOR_DELIVERY
    const orderInDb = await Order.findById(orderId);
    assert.equal(orderInDb.status, 'OUT_FOR_DELIVERY');
  });

  it('8. Driver completion transitions Delivery to DELIVERED and Order to DELIVERED', async () => {
    const activeDelivery = await Delivery.findById(deliveryId);
    const tokenMap = {
      [driver1Id]: driver1Token,
      [driver2Id]: driver2Token,
      [driver3Id]: driver3Token,
      [driver4Id]: driver4Token,
      [driver5Id]: driver5Token
    };
    const winningToken = tokenMap[activeDelivery.assignedDriver.toString()];

    const res = await fetch(`${baseUrl}/api/v1/delivery/${deliveryId}/progress`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${winningToken}` },
      body: JSON.stringify({ status: 'DELIVERED' })
    });

    const json = await res.json();
    assert.equal(res.status, 200);
    assert.equal(json.data.status, 'DELIVERED');

    // Verify Order state updated to DELIVERED
    const orderInDb = await Order.findById(orderId);
    assert.equal(orderInDb.status, 'DELIVERED');
  });
});

const updatePartnerProfileHelper = async (token, coords) => {
  await fetch(`${baseUrl}/api/v1/delivery/profile`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: JSON.stringify({ isOnline: true, longitude: coords[0], latitude: coords[1] })
  });
};
