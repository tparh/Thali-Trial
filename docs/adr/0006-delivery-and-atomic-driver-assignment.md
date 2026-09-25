# ADR 0006: Delivery Subsystem, 2dsphere Driver Discovery & Atomic Concurrency Assignment

* **Status**: Accepted
* **Date**: 2026-09-16
* **Author**: Senior Software Architect & Pair Programmer

---

## 1. Context & Problem Statement

In a production food delivery platform:
1. **Race Conditions in Driver Acceptance**: When a delivery is broadcast to multiple nearby delivery partners, multiple drivers may attempt to accept the delivery simultaneously. The server must guarantee that **exactly one driver** succeeds, while all other concurrent attempts are safely rejected with `409 Conflict`.
2. **Order-Delivery State Machine Integration**: Delivery states (`OFFERED`, `ASSIGNED`, `PICKED_UP`, `DELIVERED`, `CANCELLED`) must synchronize with Order states (`READY_FOR_PICKUP` → `OUT_FOR_DELIVERY` → `DELIVERED`) without introducing duplicate state machine logic.
3. **Dynamic Spatial Discovery**: Delivery partners must be discovered based on their real-time GeoJSON coordinates (`2dsphere` index) relative to restaurant locations.
4. **Idempotency**: Repeated order status transitions to `READY_FOR_PICKUP` must never create duplicate `Delivery` documents for the same order.

---

## 2. Decision & Architecture

We decided to adopt **Atomic Conditional `findOneAndUpdate` Assignment**, **Dynamic 2dsphere Spatial Eligibility**, and **Unique Order-Delivery Constraints**.

### A. Atomic First-Accept-Wins Concurrency Mechanism
To eliminate race conditions, driver acceptance **must not** perform separate read-check-update operations. Instead, it executes an atomic conditional update query:
```javascript
const updatedDelivery = await Delivery.findOneAndUpdate(
  {
    _id: deliveryId,
    status: 'OFFERED',
    assignedDriver: null
  },
  {
    $set: {
      status: 'ASSIGNED',
      assignedDriver: driverUserId,
      assignedAt: new Date()
    },
    $push: {
      timeline: { status: 'ASSIGNED', timestamp: new Date(), updatedBy: driverUserId }
    }
  },
  { new: true }
);
```
* **Invariant**: If `updatedDelivery` returns `null`, another driver claimed the delivery first. The server responds with `409 Conflict` (`DELIVERY_ALREADY_ASSIGNED`).

### B. Order-Delivery Lifecycle Synchronization
* Order status `READY_FOR_PICKUP` $\rightarrow$ Delivery created in `OFFERED` status (enforced by unique `Delivery.order` index).
* Driver accepts $\rightarrow$ Delivery status `ASSIGNED` (Order remains `READY_FOR_PICKUP`).
* Driver picks up $\rightarrow$ Delivery status `PICKED_UP` (Order transitions to `OUT_FOR_DELIVERY`).
* Driver completes $\rightarrow$ Delivery status `DELIVERED` (Order transitions to `DELIVERED`).

### C. Dynamic 2dsphere Driver Eligibility
Drivers query `GET /api/v1/delivery/available-offers`. An `OFFERED` delivery is eligible if:
1. Driver is authenticated with `DELIVERY_PARTNER` role.
2. `DeliveryPartner.isOnline === true` and `status === 'IDLE'`.
3. `DeliveryPartner.currentLocation` lies within the restaurant's `deliveryRadiusKm` using MongoDB `$near` 2dsphere spatial calculation.
4. `Delivery.status === 'OFFERED'`.

---

## 3. Consequences & Benefits

* **Zero Double-Assignment**: Atomic database queries guarantee absolute single-driver assignment under heavy concurrent traffic.
* **Database-Enforced Idempotency**: `Delivery.order` unique constraint prevents duplicate delivery creation.
* **Decoupled Architecture**: Spatial discovery reuses existing `2dsphere` indexes without breaking order/payment boundaries.
