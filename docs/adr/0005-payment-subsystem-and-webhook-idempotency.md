# ADR 0005: Payment Subsystem, Provider Abstraction & Webhook Idempotency

* **Status**: Accepted
* **Date**: 2026-09-16
* **Author**: Senior Software Architect & Pair Programmer

---

## 1. Context & Problem Statement

In a production food delivery platform:
1. **Server-Authoritative Payment Validation**: Payment status and amount cannot be trusted from client browser requests. Only authoritative payment gateways via signed webhooks should transition payment and order statuses.
2. **Order-Payment State Synchronization**: The order lifecycle must reflect payment progress without compromising existing state machine transition and cancellation rules.
3. **Provider Decoupling**: Payment gateway implementations (e.g. Razorpay, Stripe) must remain decoupled from core order domain logic via an abstraction interface.
4. **Network & Webhook Reliability**: Webhooks are delivered asynchronously over public networks and may be retried multiple times by provider gateways. Webhook processing must be idempotent and tamper-proof.

---

## 2. Decision & Architecture

We decided to adopt **Order-Payment State Integration (`PENDING_PAYMENT` → `PENDING_RESTAURANT`)**, **HMAC-SHA256 Webhook Verification**, and **Database-Enforced Idempotency**.

### A. Order-Payment State Lifecycle Integration
* Orders are created with initial status `PENDING_PAYMENT`.
* Customer cancellation is allowed in `PENDING_PAYMENT` or `PENDING_RESTAURANT`.
* Once an authoritative payment webhook signals `SUCCESS`, the order atomically transitions to `PENDING_RESTAURANT`.
* If an order was already cancelled prior to payment webhook receipt, the payment records the event but **never resurrects** the cancelled order.

### B. Payment Provider Abstraction
* `PaymentProviderInterface` standardizes provider methods:
  * `createPaymentSession({ orderId, amountInPaise, currency })`
  * `verifyWebhookSignature({ rawBody, signature, secret })`
* `MockPaymentProvider` implements HMAC-SHA256 signature calculation and mock session creation for local development & automated integration testing without external API calls.

### C. Database-Enforced Idempotency & Webhook Auditability
* `Payment.idempotencyKey` has a unique database index preventing duplicate payment initialization requests from generating multiple payments.
* `Payment.providerPaymentId` has a unique sparse index for fast O(1) webhook lookup.
* Webhook events append compact, sanitized records to `webhookLogs: [{ eventId, eventType, receivedAt, signatureVerified }]` to safely handle duplicate webhook deliveries.

---

## 3. Security Considerations

* **No Sensitive Card Storage**: PCI-DSS compliance is preserved by storing only provider references (`providerPaymentId`), never raw payment credentials or card details.
* **Non-JWT Webhook Verification**: `/api/v1/payments/webhook` bypasses user JWT authentication and strictly enforces HMAC-SHA256 signature header verification (`x-webhook-signature`).
