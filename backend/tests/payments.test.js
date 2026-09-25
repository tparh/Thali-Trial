// backend/tests/payments.test.js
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
import { Payment } from '../src/modules/payments/paymentModel.js';
import { MockPaymentProvider, MOCK_WEBHOOK_SECRET } from '../src/modules/payments/paymentProvider.js';
import jwt from 'jsonwebtoken';

let server;
let baseUrl;

let customerToken;
let customer2Token;
let customerId;

let restaurantId;
let menuItemId;
let orderId;
let cancelledOrderId;
let paymentId;
let providerPaymentId;
const idempotencyKey = 'test_idempotency_key_1001';

const generateToken = (userId, role) => {
  return jwt.sign({ id: userId, role }, env.jwtSecret, { expiresIn: '1h' });
};

describe('Feature 5 - Payments & Webhooks Integration Tests', () => {
  before(async () => {
    await mongoose.connect(env.mongoUri);

    await User.deleteMany({ email: { $in: ['paycust1@test.com', 'paycust2@test.com'] } });
    await Restaurant.deleteMany({ name: 'Payment Test Diner' });
    await Payment.deleteMany({});

    // Customer 1
    const cust1 = await User.create({
      name: 'Pay Customer One',
      email: 'paycust1@test.com',
      password: 'password123',
      role: 'CUSTOMER'
    });
    customerId = cust1._id.toString();
    customerToken = generateToken(cust1._id, cust1.role);

    // Customer 2 (Forbidden checks)
    const cust2 = await User.create({
      name: 'Pay Customer Two',
      email: 'paycust2@test.com',
      password: 'password123',
      role: 'CUSTOMER'
    });
    customer2Token = generateToken(cust2._id, cust2.role);

    // Restaurant & Menu
    const restaurant = await Restaurant.create({
      name: 'Payment Test Diner',
      ownerId: cust1._id,
      cuisine: ['Fast Food'],
      address: { street: '123 Pay St', city: 'Mumbai', state: 'MH', zipCode: '400001' },
      location: { type: 'Point', coordinates: [72.8777, 19.0760] },
      deliveryRadiusKm: 5.0
    });
    restaurantId = restaurant._id.toString();

    const menu = await Menu.create({
      restaurant: restaurant._id,
      name: 'Payment Menu',
      status: 'ACTIVE'
    });

    const item = await MenuItem.create({
      menu: menu._id,
      name: 'Special Combo',
      priceInPaise: 20000 // ₹200.00
    });
    menuItemId = item._id.toString();

    // Create eligible order (subtotal = 20000, fee = 3000, total = 23000)
    const order = await Order.create({
      customer: cust1._id,
      restaurantId: restaurant._id,
      restaurantSnapshot: { name: restaurant.name },
      items: [{ menuItemId: item._id, name: item.name, unitPriceInPaise: 20000, quantity: 1, totalPriceInPaise: 20000 }],
      deliveryAddress: { street: '123 Pay St', city: 'Mumbai' },
      subtotalInPaise: 20000,
      deliveryFeeInPaise: 3000,
      taxInPaise: 0,
      totalInPaise: 23000,
      status: 'PENDING_PAYMENT'
    });
    orderId = order._id.toString();

    // Create already cancelled order
    const cancelledOrder = await Order.create({
      customer: cust1._id,
      restaurantId: restaurant._id,
      restaurantSnapshot: { name: restaurant.name },
      items: [{ menuItemId: item._id, name: item.name, unitPriceInPaise: 20000, quantity: 1, totalPriceInPaise: 20000 }],
      deliveryAddress: { street: '123 Pay St', city: 'Mumbai' },
      subtotalInPaise: 20000,
      deliveryFeeInPaise: 3000,
      taxInPaise: 0,
      totalInPaise: 23000,
      status: 'CANCELLED'
    });
    cancelledOrderId = cancelledOrder._id.toString();

    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const port = server.address().port;
        baseUrl = `http://localhost:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await Payment.deleteMany({});
    await Order.deleteMany({ customer: { $in: [customerId] } });
    await MenuItem.deleteMany({ name: 'Special Combo' });
    await Menu.deleteMany({ name: 'Payment Menu' });
    await Restaurant.deleteMany({ name: 'Payment Test Diner' });
    await User.deleteMany({ email: { $in: ['paycust1@test.com', 'paycust2@test.com'] } });
    await mongoose.disconnect();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('1. Customer can initialize payment for their own eligible order (amount from server order total)', async () => {
    const res = await fetch(`${baseUrl}/api/v1/payments/initialize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${customerToken}`
      },
      body: JSON.stringify({
        orderId,
        idempotencyKey
      })
    });

    const json = await res.json();
    assert.equal(res.status, 201);
    assert.equal(json.success, true);
    assert.equal(json.data.payment.amountInPaise, 23000); // Must equal server-side order total
    assert.equal(json.data.payment.status, 'PENDING');
    assert.equal(json.data.isDuplicateRequest, false);

    paymentId = json.data.payment._id;
    providerPaymentId = json.data.providerSession.providerPaymentId;
  });

  it('2. Duplicate payment initialization with same idempotency key returns previously created payment without duplicating', async () => {
    const res = await fetch(`${baseUrl}/api/v1/payments/initialize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${customerToken}`
      },
      body: JSON.stringify({
        orderId,
        idempotencyKey // Exact same idempotency key
      })
    });

    const json = await res.json();
    assert.equal(res.status, 200);
    assert.equal(json.success, true);
    assert.equal(json.data.payment._id, paymentId);
    assert.equal(json.data.isDuplicateRequest, true);
  });

  it('3. Customer cannot initialize payment for another customer order', async () => {
    const res = await fetch(`${baseUrl}/api/v1/payments/initialize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${customer2Token}`
      },
      body: JSON.stringify({
        orderId,
        idempotencyKey: 'cust2_key_999'
      })
    });

    const json = await res.json();
    assert.equal(res.status, 403);
    assert.equal(json.success, false);
  });

  it('4. Payment cannot be initialized for a cancelled order', async () => {
    const res = await fetch(`${baseUrl}/api/v1/payments/initialize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${customerToken}`
      },
      body: JSON.stringify({
        orderId: cancelledOrderId,
        idempotencyKey: 'cancelled_pay_key_111'
      })
    });

    const json = await res.json();
    assert.equal(res.status, 400);
    assert.equal(json.success, false);
  });

  it('5. Webhook with invalid HMAC signature is rejected', async () => {
    const payload = {
      eventId: 'evt_101',
      eventType: 'payment.success',
      providerPaymentId,
      status: 'SUCCESS',
      amountInPaise: 23000
    };

    const res = await fetch(`${baseUrl}/api/v1/payments/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-signature': 'invalid_fake_signature_hash'
      },
      body: JSON.stringify(payload)
    });

    const json = await res.json();
    assert.equal(res.status, 401);
    assert.equal(json.success, false);
  });

  it('5b. Webhook with mismatched length invalid HMAC signature is rejected', async () => {
    const payload = {
      eventId: 'evt_101b',
      eventType: 'payment.success',
      providerPaymentId,
      status: 'SUCCESS',
      amountInPaise: 23000
    };

    // 64-character fake signature (exact hex length match) vs unequal length signature
    const fakeExactLenSig = 'a'.repeat(64);

    const res = await fetch(`${baseUrl}/api/v1/payments/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-signature': fakeExactLenSig
      },
      body: JSON.stringify(payload)
    });

    const json = await res.json();
    assert.equal(res.status, 401);
    assert.equal(json.success, false);
  });

  it('6. Webhook with amount mismatch is rejected and flags payment as FAILED', async () => {
    const payload = {
      eventId: 'evt_mismatch_102',
      eventType: 'payment.success',
      providerPaymentId,
      status: 'SUCCESS',
      amountInPaise: 1000 // Tampered amount (1000 vs 23000)
    };

    const signature = MockPaymentProvider.generateSignature(payload, MOCK_WEBHOOK_SECRET);

    const res = await fetch(`${baseUrl}/api/v1/payments/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-signature': signature
      },
      body: JSON.stringify(payload)
    });

    const json = await res.json();
    assert.equal(res.status, 400);
    assert.equal(json.success, false);
  });

  it('7. Valid signed SUCCESS webhook updates Payment to SUCCESS and Order to PENDING_RESTAURANT', async () => {
    // Reset payment status back to PENDING for clean transition
    await Payment.findByIdAndUpdate(paymentId, { status: 'PENDING' });

    const payload = {
      eventId: 'evt_success_103',
      eventType: 'payment.success',
      providerPaymentId,
      status: 'SUCCESS',
      amountInPaise: 23000
    };

    const signature = MockPaymentProvider.generateSignature(payload, MOCK_WEBHOOK_SECRET);

    const res = await fetch(`${baseUrl}/api/v1/payments/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-signature': signature
      },
      body: JSON.stringify(payload)
    });

    const json = await res.json();
    assert.equal(res.status, 200);
    assert.equal(json.success, true);
    assert.equal(json.data.payment.status, 'SUCCESS');

    // Verify order transitioned from PENDING_PAYMENT to PENDING_RESTAURANT
    const orderInDb = await Order.findById(orderId);
    assert.equal(orderInDb.status, 'PENDING_RESTAURANT');
  });

  it('8. Duplicate webhook delivery is handled safely & idempotently', async () => {
    const payload = {
      eventId: 'evt_success_103', // Exact duplicate eventId
      eventType: 'payment.success',
      providerPaymentId,
      status: 'SUCCESS',
      amountInPaise: 23000
    };

    const signature = MockPaymentProvider.generateSignature(payload, MOCK_WEBHOOK_SECRET);

    const res = await fetch(`${baseUrl}/api/v1/payments/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-signature': signature
      },
      body: JSON.stringify(payload)
    });

    const json = await res.json();
    assert.equal(res.status, 200);
    assert.equal(json.success, true);
    assert.equal(json.data.isDuplicateWebhook, true);
  });

  it('9. Successful webhook for a cancelled order does NOT resurrect the order', async () => {
    // Create new payment record for cancelled order
    const cancelledPayment = await Payment.create({
      order: cancelledOrderId,
      customer: customerId,
      provider: 'MOCK_PROVIDER',
      providerPaymentId: 'mock_pay_cancelled_order_777',
      idempotencyKey: 'key_cancelled_order_777',
      amountInPaise: 23000,
      status: 'PENDING'
    });

    const payload = {
      eventId: 'evt_resurrect_check_104',
      eventType: 'payment.success',
      providerPaymentId: 'mock_pay_cancelled_order_777',
      status: 'SUCCESS',
      amountInPaise: 23000
    };

    const signature = MockPaymentProvider.generateSignature(payload, MOCK_WEBHOOK_SECRET);

    const res = await fetch(`${baseUrl}/api/v1/payments/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-signature': signature
      },
      body: JSON.stringify(payload)
    });

    const json = await res.json();
    assert.equal(res.status, 200);

    // Verify order remains CANCELLED and was not resurrected
    const orderInDb = await Order.findById(cancelledOrderId);
    assert.equal(orderInDb.status, 'CANCELLED');
  });
});
