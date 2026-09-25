// backend/tests/realtime.test.js
import 'dotenv/config';
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { io as Client } from 'socket.io-client';

import app from '../src/app.js';
import { env } from '../src/config/env.js';
import redisClient, { connectRedis } from '../src/config/redisConfig.js';
import { initSocketIO, closeSocketIO } from '../src/shared/socket/socketManager.js';
import { User } from '../src/modules/users/userModel.js';
import { Restaurant } from '../src/modules/restaurants/restaurantModel.js';
import { Menu } from '../src/modules/menus/menuModel.js';
import { MenuItem } from '../src/modules/menus/menuItemModel.js';
import { Order } from '../src/modules/orders/orderModel.js';
import { DeliveryPartner } from '../src/modules/delivery/deliveryPartnerModel.js';
import { Delivery } from '../src/modules/delivery/deliveryModel.js';
import { updateOrderStatus } from '../src/modules/orders/orderService.js';

describe('Feature 9 — Real-Time Order Tracking & Driver Location Integration Tests', () => {
  let server;
  let serverPort;
  let serverUrl;
  let redisAvailable = false;

  // Test Entities & Tokens
  let customerUser, customerToken;
  let otherCustomerUser, otherCustomerToken;
  let ownerUser, ownerToken;
  let otherOwnerUser, otherOwnerToken;
  let driverUser, driverToken;
  let unauthorizedDriverUser, unauthorizedDriverToken;
  let adminUser, adminToken;

  let restaurant;
  let order;
  let delivery;

  before(async () => {
    // 1. Connect MongoDB
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.mongoUri);
    }

    // 2. Connect Redis
    try {
      redisAvailable = await connectRedis();
    } catch {
      redisAvailable = false;
    }

    // 3. Start HTTP Server & Socket.IO
    server = http.createServer(app);
    initSocketIO(server);

    await new Promise((resolve) => {
      server.listen(0, () => {
        serverPort = server.address().port;
        serverUrl = `http://localhost:${serverPort}`;
        resolve();
      });
    });
  });

  after(async () => {
  await closeSocketIO();
  // Quit Redis client to allow clean exit and later reconnection
  try {
    await redisClient.quit();
  } catch (e) {
    console.error('Error quitting Redis client in tests:', e);
  }
  await new Promise((resolve) => server.close(resolve));
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
});

  beforeEach(async () => {
    await User.deleteMany({});
    await Restaurant.deleteMany({});
    await Menu.deleteMany({});
    await MenuItem.deleteMany({});
    await Order.deleteMany({});
    await DeliveryPartner.deleteMany({});
    await Delivery.deleteMany({});

    // 1. Create Users
    customerUser = await User.create({
      name: 'Customer One',
      email: 'customer1@example.com',
      password: 'password123',
      role: 'CUSTOMER'
    });
    customerToken = jwt.sign({ id: customerUser._id.toString(), role: customerUser.role }, env.jwtSecret);

    otherCustomerUser = await User.create({
      name: 'Customer Two',
      email: 'customer2@example.com',
      password: 'password123',
      role: 'CUSTOMER'
    });
    otherCustomerToken = jwt.sign({ id: otherCustomerUser._id.toString(), role: otherCustomerUser.role }, env.jwtSecret);

    ownerUser = await User.create({
      name: 'Restaurant Owner',
      email: 'owner@example.com',
      password: 'password123',
      role: 'RESTAURANT_OWNER'
    });
    ownerToken = jwt.sign({ id: ownerUser._id.toString(), role: ownerUser.role }, env.jwtSecret);

    otherOwnerUser = await User.create({
      name: 'Other Owner',
      email: 'otherowner@example.com',
      password: 'password123',
      role: 'RESTAURANT_OWNER'
    });
    otherOwnerToken = jwt.sign({ id: otherOwnerUser._id.toString(), role: otherOwnerUser.role }, env.jwtSecret);

    driverUser = await User.create({
      name: 'Assigned Driver',
      email: 'driver@example.com',
      password: 'password123',
      role: 'DELIVERY_PARTNER'
    });
    driverToken = jwt.sign({ id: driverUser._id.toString(), role: driverUser.role }, env.jwtSecret);

    unauthorizedDriverUser = await User.create({
      name: 'Unassigned Driver',
      email: 'unassigned@example.com',
      password: 'password123',
      role: 'DELIVERY_PARTNER'
    });
    unauthorizedDriverToken = jwt.sign({ id: unauthorizedDriverUser._id.toString(), role: unauthorizedDriverUser.role }, env.jwtSecret);

    adminUser = await User.create({
      name: 'System Admin',
      email: 'admin@example.com',
      password: 'password123',
      role: 'ADMIN'
    });
    adminToken = jwt.sign({ id: adminUser._id.toString(), role: adminUser.role }, env.jwtSecret);

    // 2. Create Restaurant
    restaurant = await Restaurant.create({
      name: 'Burger Joint',
      ownerId: ownerUser._id,
      address: { street: '123 Main St', city: 'Metropolis' },
      location: { type: 'Point', coordinates: [77.5946, 12.9716] },
      deliveryRadiusKm: 10,
      isAcceptingOrders: true,
      status: 'OPEN'
    });

    // 3. Create Order
    order = await Order.create({
      customer: customerUser._id,
      restaurantId: restaurant._id,
      restaurantSnapshot: { name: restaurant.name, address: restaurant.address },
      items: [{ menuItemId: new mongoose.Types.ObjectId(), name: 'Cheeseburger', unitPriceInPaise: 25000, quantity: 1, totalPriceInPaise: 25000 }],
      deliveryAddress: { street: '456 Elm St', city: 'Metropolis' },
      subtotalInPaise: 25000,
      deliveryFeeInPaise: 3000,
      taxInPaise: 0,
      totalInPaise: 28000,
      status: 'PREPARING'
    });

    // 4. Create Driver Profile & Delivery Assignment
    await DeliveryPartner.create({
      user: driverUser._id,
      isOnline: true,
      status: 'ON_DELIVERY',
      currentLocation: { type: 'Point', coordinates: [77.59, 12.97] }
    });

    delivery = await Delivery.create({
      order: order._id,
      restaurant: restaurant._id,
      customer: customerUser._id,
      assignedDriver: driverUser._id,
      status: 'ASSIGNED',
      pickupAddress: restaurant.address,
      deliveryAddress: order.deliveryAddress
    });
  });

  const createSocketClient = (token) => {
    return Client(serverUrl, {
      auth: { token },
      transports: ['websocket'],
      forceNew: true,
      reconnection: false
    });
  };

  it('1. Connection rejected with invalid JWT token', (t, done) => {
    const socket = createSocketClient('invalid.jwt.token');
    socket.on('connect_error', (err) => {
      assert.ok(err.message.includes('Invalid or expired authentication token'));
      socket.close();
      done();
    });
  });

  it('2. Connection accepted with valid JWT token', (t, done) => {
    const socket = createSocketClient(customerToken);
    socket.on('connect', () => {
      assert.ok(socket.connected);
      socket.close();
      done();
    });
  });

  it('3. Customer can join their own order room', (t, done) => {
    const socket = createSocketClient(customerToken);
    socket.on('connect', () => {
      socket.emit('order:join', { orderId: order._id.toString() }, (err, res) => {
        assert.equal(err, null);
        assert.equal(res.orderId, order._id.toString());
        assert.equal(res.room, `order:${order._id}`);
        socket.close();
        done();
      });
    });
  });

  it('4. Customer cannot join another customer\'s order room', (t, done) => {
    const socket = createSocketClient(otherCustomerToken);
    socket.on('connect', () => {
      socket.emit('order:join', { orderId: order._id.toString() }, (err, res) => {
        assert.ok(err);
        assert.equal(err.code, 'FORBIDDEN');
        assert.ok(err.message.includes('Forbidden'));
        socket.close();
        done();
      });
    });
  });

  it('5. Assigned driver can join the order room', (t, done) => {
    const socket = createSocketClient(driverToken);
    socket.on('connect', () => {
      socket.emit('order:join', { orderId: order._id.toString() }, (err, res) => {
        assert.equal(err, null);
        assert.equal(res.room, `order:${order._id}`);
        socket.close();
        done();
      });
    });
  });

  it('6. Unauthorized driver cannot join the order room', (t, done) => {
    const socket = createSocketClient(unauthorizedDriverToken);
    socket.on('connect', () => {
      socket.emit('order:join', { orderId: order._id.toString() }, (err, res) => {
        assert.ok(err);
        assert.equal(err.code, 'FORBIDDEN');
        socket.close();
        done();
      });
    });
  });

  it('7. Restaurant owner can join order room, other owner rejected', (t, done) => {
    const ownerSocket = createSocketClient(ownerToken);
    ownerSocket.on('connect', () => {
      ownerSocket.emit('order:join', { orderId: order._id.toString() }, (err, res) => {
        assert.equal(err, null);
        assert.equal(res.room, `order:${order._id}`);
        ownerSocket.close();

        const otherOwnerSocket = createSocketClient(otherOwnerToken);
        otherOwnerSocket.on('connect', () => {
          otherOwnerSocket.emit('order:join', { orderId: order._id.toString() }, (err2) => {
            assert.ok(err2);
            assert.equal(err2.code, 'FORBIDDEN');
            otherOwnerSocket.close();
            done();
          });
        });
      });
    });
  });

  it('8. Order status transition emits order:status:changed to room clients', (t, done) => {
    const customerSocket = createSocketClient(customerToken);
    customerSocket.on('connect', () => {
      customerSocket.emit('order:join', { orderId: order._id.toString() }, async () => {
        customerSocket.on('order:status:changed', (eventPayload) => {
          assert.equal(eventPayload.orderId, order._id.toString());
          assert.equal(eventPayload.status, 'READY_FOR_PICKUP');
          customerSocket.close();
          done();
        });

        // Trigger order status update in service
        await updateOrderStatus(ownerUser, order._id, { status: 'READY_FOR_PICKUP', reason: 'Food is packed' });
      });
    });
  });

  it('9. Valid driver GPS update reaches authorized order-room clients', (t, done) => {
    const customerSocket = createSocketClient(customerToken);
    const driverSocket = createSocketClient(driverToken);

    let customerConnected = false;
    let driverConnected = false;

    const startTest = () => {
      if (!customerConnected || !driverConnected) return;

      customerSocket.emit('order:join', { orderId: order._id.toString() }, () => {
        customerSocket.on('driver:location:updated', (locEvent) => {
          assert.equal(locEvent.orderId, order._id.toString());
          assert.equal(locEvent.latitude, 12.9716);
          assert.equal(locEvent.longitude, 77.5946);
          assert.equal(locEvent.heading, 90);
          customerSocket.close();
          driverSocket.close();
          done();
        });

        driverSocket.emit('driver:location:update', {
          orderId: order._id.toString(),
          latitude: 12.9716,
          longitude: 77.5946,
          heading: 90
        }, (err, res) => {
          assert.equal(err, null);
          assert.equal(res.status, 'OK');
        });
      });
    };

    customerSocket.on('connect', () => {
      customerConnected = true;
      startTest();
    });

    driverSocket.on('connect', () => {
      driverConnected = true;
      startTest();
    });
  });

  it('10. Unassigned driver GPS update rejected', (t, done) => {
    const unassignedSocket = createSocketClient(unauthorizedDriverToken);
    unassignedSocket.on('connect', () => {
      unassignedSocket.emit('driver:location:update', {
        orderId: order._id.toString(),
        latitude: 12.9716,
        longitude: 77.5946
      }, (err) => {
        assert.ok(err);
        assert.equal(err.code, 'UNAUTHORIZED_DRIVER');
        unassignedSocket.close();
        done();
      });
    });
  });

  it('11. Invalid coordinates rejected', (t, done) => {
    const driverSocket = createSocketClient(driverToken);
    driverSocket.on('connect', () => {
      driverSocket.emit('driver:location:update', {
        orderId: order._id.toString(),
        latitude: 195.0, // Invalid latitude
        longitude: 77.5946
      }, (err) => {
        assert.ok(err);
        assert.equal(err.code, 'INVALID_COORDINATES');
        driverSocket.close();
        done();
      });
    });
  });

  it('12. GPS throttling limits rapid updates to 1 per 2 seconds', (t, done) => {
    const driverSocket = createSocketClient(driverToken);
    driverSocket.on('connect', () => {
      // First update accepted
      driverSocket.emit('driver:location:update', {
        orderId: order._id.toString(),
        latitude: 12.9716,
        longitude: 77.5946
      }, (err1, res1) => {
        assert.equal(err1, null);
        assert.equal(res1.status, 'OK');

        // Immediate second update throttled
        driverSocket.emit('driver:location:update', {
          orderId: order._id.toString(),
          latitude: 12.9717,
          longitude: 77.5947
        }, (err2, res2) => {
          assert.equal(err2, null);
          assert.equal(res2.status, 'THROTTLED');
          driverSocket.close();
          done();
        });
      });
    });
  });

  it('13. Multiple clients receive single driver location broadcast', (t, done) => {
    const customerSocket = createSocketClient(customerToken);
    const ownerSocket = createSocketClient(ownerToken);
    const driverSocket = createSocketClient(driverToken);

    let customerConnected = false;
    let ownerConnected = false;
    let driverConnected = false;

    let receivedCount = 0;
    const checkDone = () => {
      receivedCount++;
      if (receivedCount === 2) {
        customerSocket.close();
        ownerSocket.close();
        driverSocket.close();
        done();
      }
    };

    const startTest = () => {
      if (!customerConnected || !ownerConnected || !driverConnected) return;

      customerSocket.emit('order:join', { orderId: order._id.toString() }, () => {
        ownerSocket.emit('order:join', { orderId: order._id.toString() }, () => {
          customerSocket.on('driver:location:updated', checkDone);
          ownerSocket.on('driver:location:updated', checkDone);

          driverSocket.emit('driver:location:update', {
            orderId: order._id.toString(),
            latitude: 12.9716,
            longitude: 77.5946
          });
        });
      });
    };

    customerSocket.on('connect', () => {
      customerConnected = true;
      startTest();
    });

    ownerSocket.on('connect', () => {
      ownerConnected = true;
      startTest();
    });

    driverSocket.on('connect', () => {
      driverConnected = true;
      startTest();
    });
  });

  it('14. Socket disconnect cleans up socket handles without error', (t, done) => {
    const socket = createSocketClient(customerToken);
    socket.on('connect', () => {
      socket.disconnect();
      assert.equal(socket.connected, false);
      done();
    });
  });
});
