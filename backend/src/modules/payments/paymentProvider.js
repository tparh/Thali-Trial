// backend/src/modules/payments/paymentProvider.js
import crypto from 'crypto';

export const MOCK_WEBHOOK_SECRET = 'mock_whsec_food_delivery_2026_super_secret';

export class PaymentProviderInterface {
  async createPaymentSession({ orderId, amountInPaise, currency }) {
    throw new Error('createPaymentSession must be implemented');
  }

  verifyWebhookSignature({ rawBody, signature, secret }) {
    throw new Error('verifyWebhookSignature must be implemented');
  }
}

export class MockPaymentProvider extends PaymentProviderInterface {
  async createPaymentSession({ orderId, amountInPaise, currency = 'INR' }) {
    const providerPaymentId = `mock_pay_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    return {
      provider: 'MOCK_PROVIDER',
      providerPaymentId,
      amountInPaise,
      currency,
      checkoutUrl: `https://mock-payment-gateway.test/pay/${providerPaymentId}`
    };
  }

  verifyWebhookSignature({ rawBody, signature, secret = MOCK_WEBHOOK_SECRET }) {
    if (!signature || typeof signature !== 'string' || !rawBody) return false;
    const bodyStr = typeof rawBody === 'string' ? rawBody : JSON.stringify(rawBody);
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(bodyStr)
      .digest('hex');

    const providedBuffer = Buffer.from(signature, 'utf8');
    const expectedBuffer = Buffer.from(expectedSignature, 'utf8');

    // Check buffer byte lengths match before calling timingSafeEqual to prevent RangeError
    if (providedBuffer.length !== expectedBuffer.length) {
      return false;
    }

    // Constant time comparison against timing attacks
    return crypto.timingSafeEqual(providedBuffer, expectedBuffer);
  }

  /** Helper to generate valid HMAC signature for mock client/tests */
  static generateSignature(payload, secret = MOCK_WEBHOOK_SECRET) {
    const bodyStr = typeof payload === 'string' ? payload : JSON.stringify(payload);
    return crypto.createHmac('sha256', secret).update(bodyStr).digest('hex');
  }
}

export const paymentProvider = new MockPaymentProvider();
