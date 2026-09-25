# ADR 0004: Order Data Snapshotting & State Machine Strategy

* **Status**: Accepted
* **Date**: 2026-09-16
* **Author**: Senior Software Architect & Pair Programmer

---

## 1. Context & Problem Statement

In a production-grade food delivery application:
1. **Price Fluctuations & Menu Updates**: Menu item prices and names may change, or items may be deleted by restaurant owners after an order is placed. Historical orders must maintain exact historical integrity for legal, financial, accounting, and user reference purposes.
2. **Order Lifecycle Control**: Orders transition across multiple distinct operational states (`PENDING_RESTAURANT`, `PREPARING`, `READY_FOR_PICKUP`, `OUT_FOR_DELIVERY`, `DELIVERED`, `CANCELLED`). Strict role-based transition and cancellation rules are required to prevent invalid state changes (e.g., customer cancelling an order that is already being prepared or delivered).

---

## 2. Decision & Architecture

We decided to adopt **Server-Authoritative Immutable Data Snapshotting** and a **Strict Order State Machine**.

### A. Server-Authoritative Immutable Data Snapshotting
* **Client Input**: The client submits only `restaurantId`, item references (`menuItemId`, `quantity`), and the `deliveryAddress`. The client **never** supplies unit prices or totals.
* **Server Verification**: The backend reads live prices directly from MongoDB for active items belonging strictly to the specified restaurant.
* **Immutable Snapshot**: The backend creates an `Order` document containing embedded item snapshots:
  ```json
  "items": [
    {
      "menuItemId": "...",
      "name": "Margherita Pizza",
      "unitPriceInPaise": 24950,
      "quantity": 2,
      "totalPriceInPaise": 49900
    }
  ]
  ```
  `restaurantId` references the target `Restaurant` document, while `restaurantSnapshot` embeds `{ name, phone, address }` for historical rendering.
* **Paise Integer Storage**: All monetary fields (`unitPriceInPaise`, `subtotalInPaise`, `deliveryFeeInPaise`, `taxInPaise`, `totalInPaise`) are integer values representing paise (INR), preventing floating-point rounding errors.

### B. Order State Machine & Cancellation Authorization
* **States**: `PENDING_RESTAURANT` → `PREPARING` → `READY_FOR_PICKUP` → `OUT_FOR_DELIVERY` → `DELIVERED` (or `CANCELLED`).
* **Customer Cancellation**: Permitted **only** when state is `PENDING_RESTAURANT`.
* **Restaurant Owner Cancellation**: Permitted when state is `PENDING_RESTAURANT`.
* **Admin Cancellation**: Permitted at **any** active state prior to `DELIVERED`, requiring an audit trail reason.
* **Audit Trail**: Every state transition appends an entry to `statusHistory: [{ status, changedAt, changedBy, reason }]`.

---

## 3. Consequences & Benefits

* **Financial & Historical Integrity**: Future menu price modifications or deletions leave past order history completely untouched.
* **Security**: Tamper-proof prices guarantee clients cannot manipulate checkout amounts.
* **Auditability**: Complete transparency into order lifecycle transitions and cancellation motives.
