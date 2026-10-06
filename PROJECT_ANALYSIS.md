# PROJECT ANALYSIS — Thali Trail Production-Grade Food Delivery Platform

## 1. Project Overview
**Thali Trail** is a production-grade food delivery platform designed around a **Strict Modular Monolith** architecture. It provides an end-to-end food ordering and delivery ecosystem tailored to authentic Indian dining options, serving three distinct operational personas:
- **Customers**: Discover nearby restaurants via geospatial index, search menus, assemble orders, perform server-authoritative checkouts, execute idempotent payments, track live order status, and receive real-time driver updates.
- **Restaurant Owners**: Operations dashboard to manage restaurant profile, toggle operational status (`OPEN`/`CLOSED`), manage menus and items, process incoming orders through valid state transitions, and view assigned delivery logistics.
- **Delivery Partners**: Logistics dashboard to manage online/offline status, claim available delivery offers using atomic first-accept-wins semantics, update delivery state transitions, and stream ephemeral GPS coordinates.

---

## 2. Tech Stack
- **Backend Runtime & Framework**: Node.js (v24 native test runner), Express.js
- **Database**: MongoDB (Mongoose ORM, GeoJSON `2dsphere` spatial indexes, Mongoose session transactions for atomic financial/state changes)
- **Caching & Rate Limiting**: Redis 7 (`ioredis`), fixed-window rate-limiting middleware, env-namespaced keys (`foodapp:${NODE_ENV}:...`)
- **Queueing & Async Jobs**: BullMQ (reusing ioredis connection), background workers for notification dispatch
- **Real-Time Communication**: Socket.IO with JWT handshake authentication, Redis adapter (`@socket.io/redis-adapter`) for multi-instance pub/sub, room-based RBAC
- **Frontend Framework & Tooling**: React 18, Vite, Vanilla CSS design tokens (`App.css`), Axios with request/response interceptors, Socket.IO client (`socket.io-client`)
- **Security & Reliability**: Helmet, CORS, bcrypt password hashing, JWT authentication (`Authorization: Bearer`), HMAC-SHA256 signature verification for webhooks, Correlation IDs (`x-request-id`)

---

## 3. Architecture
### Strict Modular Monolith
The backend is structured into self-contained domain modules located in `backend/src/modules/`:
```text
backend/src/
├── config/             # Environment, DB, Redis, BullMQ configurations
├── shared/             # Cross-cutting concerns
│   ├── errors/         # AppError custom error hierarchy
│   ├── jobs/           # QueueManager, Workers, JobSystem
│   ├── middleware/     # Auth, Rate Limiter, Payload Limits, Request ID & Logger
│   ├── services/       # CacheService, NotificationProvider
│   ├── socket/         # SocketManager, Handlers, Auth
│   └── utils/          # Standard response envelope utilities
└── modules/            # Domain Modules
    ├── auth/           # Login, registration, token generation
    ├── users/          # User model & RBAC role definitions
    ├── restaurants/    # Owner profiles, GeoJSON 2dsphere location, delivery radius
    ├── menus/          # Menu & MenuItem CRUD, active state validation
    ├── orders/         # Server-authoritative calculations & snapshotting state machine
    ├── payments/       # Payment sessions, HMAC webhook idempotency
    ├── delivery/       # Driver location, atomic driver claim (first-accept-wins)
    ├── notifications/  # Notification persistence & websocket/email dispatch
    ├── search/         # Regex & geospatial restaurant/menu discovery
    ├── metrics/        # System metrics & monitoring endpoints
    └── health/         # Liveness (/health) & Readiness (/ready) probes
```
### Shared Infrastructure & Module Boundaries
- Modules communicate in-process via direct service imports or async events (BullMQ/Redis/Socket.IO).
- Modules do **not** leak internal database models directly across boundaries without validated IDs or service abstractions.
- All monetary operations are server-authoritative and strictly stored in integer **paise** (e.g. ₹249.50 = `24950`).

---

## 4. Implemented Domain Features (Features 1–12)

### Feature 1 — Auth & Authorization
- **Purpose**: Secure user identity and role assignment.
- **Roles**: `CUSTOMER`, `RESTAURANT_OWNER`, `DELIVERY_PARTNER`, `ADMIN`.
- **Security**: Passwords hashed with `bcrypt`, stateless JWT access tokens signed with `JWT_SECRET` (default 1d expiry). Passwords excluded from queries by default (`select: false`).

### Feature 2 — Restaurant & Geospatial Radius
- **Purpose**: Restaurant onboarding & location-based discovery.
- **Geospatial**: Stored as GeoJSON `Point` (`[longitude, latitude]`). Indexed with MongoDB `2dsphere`.
- **Discovery**: Queries restaurants within the restaurant's specific `deliveryRadiusKm` using `$near` / `$geoWithin`.

### Feature 3 — Menu & Item Management
- **Purpose**: Menu structure and item pricing control.
- **Hierarchy**: Restaurant → Menu (`ACTIVE`/`INACTIVE`) → MenuItem (`isAvailable`).
- **Validation**: Enforces restaurant ownership when owner adds/updates items. Ensures inactive items cannot be ordered.
- **Public API**: `GET /api/v1/restaurants/:id/menus` lists active menus; `GET /api/v1/public/menus/:menuId/items` lists items (filtered to available only).
- **Owner API**: CRUD at `/api/v1/menus` (nested items under `/:menuId/items`).

### Feature 4 — Server-Authoritative Orders & Snapshotting
- **Purpose**: Financial accuracy and immutable order records.
- **Snapshotting**: Copies restaurant name, address, menu item names, and unit prices into the order snapshot at checkout time. Protects past orders from future price edits.
- **Price Integrity**: Calculates `itemsSubtotalPaise`, `deliveryFeePaise`, `taxPaise`, and `totalPaise` strictly on the backend. Client cart prices are ignored.

### Feature 5 — Payments & Webhooks
- **Purpose**: Payment gateway integration & idempotent processing.
- **Idempotency**: Prevents double-charging via `idempotencyKey` stored on Payment document.
- **Webhooks**: Signatures verified with `crypto.createHmac('sha256', WEBHOOK_SECRET)`. Transitions payment to `COMPLETED` and order to `PENDING_RESTAURANT` inside a MongoDB transaction session.

### Feature 6 — Delivery & Atomic Driver Assignment
- **Purpose**: Logistics management and fair driver allocation.
- **Driver Claim**: Uses atomic `findOneAndUpdate({ status: 'OFFERED', driverId: null }, { $set: { status: 'ASSIGNED', driverId } })` ensuring **first-accept-wins** under high concurrency.
- **GPS Tracking**: Real-time driver location updates stored as `2dsphere` points.

### Feature 7 — Redis Caching & Rate Limiting
- **Purpose**: High-throughput public reads & DDoS protection.
- **Cache-Aside**: Read-through cache for restaurant listings (`foodapp:dev:restaurants:...`) and menus with targeted invalidation on updates.
- **Rate Limiting**: Fixed-window counter in Redis (`foodapp:dev:ratelimit:...`). Auth/public routes fail-open; payments/webhooks fail-closed (503).

### Feature 8 — Background Jobs (BullMQ)
- **Purpose**: Non-blocking asynchronous task execution.
- **Queue**: `notification-jobs` queue backed by Redis.
- **Flow**: Order paid event → Enqueue job (`notification:order-paid:<id>`) post-commit → Worker processes job with exponential backoff retries (3 attempts).

### Feature 9 — Real-Time Order Tracking & Socket.IO
- **Purpose**: Live updates for customers, owners, and drivers.
- **Auth**: Socket handshake authenticates JWT.
- **Rooms**: `order:<orderId>` room protected by RBAC (customer who owns order, restaurant owner, assigned driver, or admin).
- **Events**: `order:status:changed` emitted on state changes; `driver:location:updated` throttled via Redis to 2 seconds.

### Feature 10 — Notifications Subsystem
- **Purpose**: Persistent user notification history & immediate real-time push.
- **Model**: `Notification` document storing `userId`, `title`, `message`, `type`, `read` status.
- **Endpoints**: Fetch unread notifications, mark as read, mark all as read.

### Feature 11 — Search & Discovery Subsystem
- **Purpose**: Full-text and regex search across restaurants, cuisines, menus, and menu items.
- **Geospatial Search**: `/api/v1/search/restaurants?lat=...&lng=...&q=...` combines `2dsphere` distance sorting with text matching.

### Feature 12 — Observability & Production Hardening
- **Purpose**: System health monitoring, security headers, request tracing.
- **Components**:
  - `helmet`: Security HTTP headers (CSP disabled for local dev).
  - `cors`: Allowed origins matching `CORS_ORIGIN`.
  - `requestIdMiddleware`: Generates or propagates `x-request-id` header across logs.
  - `/health`: Liveness probe.
  - `/ready`: Readiness probe verifying MongoDB & Redis connection states.
  - `/metrics`: System uptime, memory usage, and health counters.

---

## 5. Database Architecture & Schemas

### Models & Collections
1. `User` (`users`): `name`, `email`, `password` (hashed), `role` (`CUSTOMER` | `RESTAURANT_OWNER` | `DELIVERY_PARTNER` | `ADMIN`), `phoneNumber`, `addresses`.
2. `Restaurant` (`restaurants`): `name`, `ownerId` (ref User), `description`, `cuisines`, `address`, `location` (GeoJSON `Point`), `deliveryRadiusKm`, `isAcceptingOrders`, `status` (`OPEN` | `CLOSED`), `rating`, `numRatings`. Indexes: `location: "2dsphere"`.
3. `Menu` (`menus`): `restaurant` (ref Restaurant), `name`, `description`, `status` (`ACTIVE` | `INACTIVE`).
4. `MenuItem` (`menuitems`): `menu` (ref Menu), `name`, `description`, `priceInPaise`, `isAvailable`, `category`, `imageUrl`.
5. `Order` (`orders`): `customer` (ref User), `restaurantId` (ref Restaurant), `items` (Array of snapshots: `menuItemId`, `name`, `unitPriceInPaise`, `quantity`, `totalPriceInPaise`), `deliveryAddress`, `subtotalInPaise`, `deliveryFeeInPaise`, `taxInPaise`, `totalInPaise`, `status` (`PENDING_PAYMENT` | `PENDING_RESTAURANT` | `PREPARING` | `READY_FOR_PICKUP` | `OUT_FOR_DELIVERY` | `DELIVERED` | `CANCELLED`), `cancellationReason`, `statusHistory`.
6. `Payment` (`payments`): `order` (ref Order), `customer` (ref User), `amountInPaise`, `currency` (default `INR`), `status` (`CREATED` | `PENDING` | `SUCCESS` | `FAILED`), `provider` (default `MOCK_PROVIDER`), `providerPaymentId` (unique, sparse), `idempotencyKey` (required, unique, index), `failureReason`, `webhookLogs`. Index: `idempotencyKey: 1` (unique).
7. `Delivery` (`deliveries`): `order` (ref Order, unique), `restaurant` (ref Restaurant), `customer` (ref User), `assignedDriver` (ref User, default null), `pickupAddress`, `deliveryAddress`, `status` (`OFFERED` | `ASSIGNED` | `PICKED_UP` | `DELIVERED` | `CANCELLED`), `assignedAt`, `pickedUpAt`, `deliveredAt`, `timeline`.
8. `DeliveryPartner` (`deliverypartners`): `user` (ref User, unique), `isOnline` (default `false`), `status` (`IDLE` | `ON_DELIVERY` | `OFFLINE`, default `OFFLINE`), `currentLocation` (GeoJSON `Point`), `vehicleType` (`BIKE` | `SCOOTER` | `BICYCLE` | `CAR`, default `BIKE`). Index: `currentLocation: "2dsphere"`.
9. `Notification` (`notifications`): `user` (ref User), `title`, `message`, `type`, `isRead`, `createdAt`.

---

## 6. Authentication & Authorization
- **Header**: `Authorization: Bearer <jwt_token>`
- **Token Claims**: `{ id: user._id, role: user.role }`
- **Middleware**: `authenticate` verifies token; `authorize(...roles)` checks role eligibility.
- **Ownership Checks**:
  - Restaurant updates verify `restaurant.ownerId.toString() === req.user.id`.
  - Order details verify customer ID, restaurant owner ID, or assigned driver ID.

---

## 7. Order Lifecycle State Machine

```
              ┌─────────────────────┐
              │   PENDING_PAYMENT   │
              └──────────┬──────────┘
                         │ (Payment Completed Webhook)
                         ▼
              ┌─────────────────────┐
              │ PENDING_RESTAURANT  │
              └──────────┬──────────┘
                         │ (Owner Accepts Order)
                         ▼
              ┌─────────────────────┐
              │      PREPARING      │
              └──────────┬──────────┘
                         │ (Food Ready + Delivery Offered)
                         ▼
              ┌─────────────────────┐
              │  READY_FOR_PICKUP   │
              └──────────┬──────────┘
                         │ (Driver Picks Up)
                         ▼
              ┌─────────────────────┐
              │  OUT_FOR_DELIVERY   │
              └──────────┬──────────┘
                         │ (Driver Delivers)
                         ▼
              ┌─────────────────────┐
              │      DELIVERED      │
              └─────────────────────┘
```
- **Valid Cancellation**: Customer can cancel while status is `PENDING_PAYMENT` or `PENDING_RESTAURANT`. Once status is `PREPARING` or beyond, cancellation is forbidden by business logic.

---

## 8. Payments Subsystem
1. **Initialization**: Client calls `POST /api/v1/payments/initialize` with `orderId` and `idempotencyKey`. Returns payment record and provider session.
2. **Provider Abstraction**: Abstract `PaymentProvider` class with `MockPaymentProvider` implementation. Default provider: `MOCK_PROVIDER`.
3. **Webhook Verification**: Webhook handler calculates HMAC-SHA256 signature over raw request body using `MOCK_WEBHOOK_SECRET` (from `paymentProvider.js`) and compares with `x-webhook-signature`.
4. **Transaction**: Payment completion updates payment status to `SUCCESS` and order status to `PENDING_RESTAURANT` within a Mongoose session transaction. Payment statuses: `CREATED` | `PENDING` | `SUCCESS` | `FAILED`.

---

## 9. Delivery Logistics
- **Driver Online Status**: Drivers toggle `isOnline` in `DeliveryPartner` profile via `PATCH /api/v1/delivery/profile`.
- **Delivery Offer Creation**: Created automatically when restaurant marks order as `PREPARING` or `READY_FOR_PICKUP`.
- **First-Accept-Wins**: Drivers call `POST /api/v1/delivery/offers/:deliveryId/accept`. Database performs atomic query: `findOneAndUpdate({ _id: deliveryId, status: 'OFFERED' }, { status: 'ASSIGNED', assignedDriver: driverId })`. If null is returned, another driver claimed it first.
- **Realtime GPS**: Driver streams coordinates via Socket.IO `driver:location:update`. Broadcasted to `order:<orderId>` room.
- **Driver Profile & Location**: Updated together via `PATCH /api/v1/delivery/profile` with `isOnline`, `longitude`, `latitude`.

---

## 10. Redis Caching & Rate Limiting
- **Read-Through Caching**:
  - Cache keys use pattern `foodapp:${NODE_ENV}:<key>` (e.g. `foodapp:dev:restaurants:list`)
  - `GET /api/v1/restaurants` checks cached restaurant listings with TTL: 300 seconds
  - Invalidated whenever restaurant profile or menu changes via `deleteCache`, `deleteByPattern`
- **Rate Limiting**:
  - Fixed-window counter in Redis using `foodapp:${NODE_ENV}:ratelimit:ip:<ip>` keys
  - Limits configurable per environment; typical limits: Public (100 req/min), Auth (20 req/min), Payments (10 req/min)

---

## 11. Background Processing (BullMQ)
- Queue `notification-jobs` handles asynchronous processing.
- Workers process notification payloads, store notification documents, and emit websocket events without blocking HTTP request threads.

---

## 12. Real-Time Communication (Socket.IO)
- Server mounts Socket.IO server on Express HTTP instance.
- Handshake middleware verifies JWT from `socket.handshake.auth.token`.
- Clients join rooms: `user:<userId>`, `order:<orderId>`.
- Room join authorization checks database ownership before approving room subscription.

---

## 13. Notifications Subsystem
- Notifications stored in MongoDB and emitted over Socket.IO to `user:<userId>` room.
- Provides unread count badge in header and notifications dropdown list.

---

## 14. Search & Discovery Subsystem
- `/api/v1/search/restaurants`: Search by text string (matches name, cuisine, description) and optionally sort by proximity to `lat`, `lng`.
- `/api/v1/search/menus`: Search menus by text string.
- `/api/v1/search/menu-items`: Search menu items across active restaurants by name or description.

---

## 15. Observability & Production Hardening
- Structured request logging with correlation IDs.
- Liveness `/health` and Readiness `/ready` probes.
- Graceful shutdown handles SIGTERM/SIGINT by closing HTTP server, Socket.IO connections, MongoDB client, and Redis clients cleanly.

---

## 16. API Inventory Summary

| Domain | Method | Endpoint | Allowed Roles | Description |
|---|---|---|---|---|
| **Auth** | POST | `/api/v1/auth/register` | Public | Register new user |
| **Auth** | POST | `/api/v1/auth/login` | Public | Login & receive JWT |
| **Auth** | GET | `/api/v1/auth/me` | Authenticated | Get current user profile |
| **Restaurants** | GET | `/api/v1/restaurants/nearby` | Public | List restaurants (cached, geospatial filter) |
| **Restaurants** | GET | `/api/v1/restaurants/:id` | Public | Get restaurant details & menus |
| **Restaurants** | POST | `/api/v1/restaurants` | `RESTAURANT_OWNER`, `ADMIN` | Create restaurant profile |
| **Restaurants** | PATCH | `/api/v1/restaurants/:id` | `RESTAURANT_OWNER`, `ADMIN` | Update restaurant (includes OPEN/CLOSED status) |
| **Restaurants** | GET | `/api/v1/restaurants/owner/my` | `RESTAURANT_OWNER`, `ADMIN` | List owner's restaurants |
| **Restaurants** | GET | `/api/v1/restaurants/:id/menus` | Public | List menus for a restaurant |
| **Menus** | GET | `/api/v1/menus` | `RESTAURANT_OWNER`, `ADMIN` | List menus (owner view) |
| **Menus** | POST | `/api/v1/menus` | `RESTAURANT_OWNER`, `ADMIN` | Create menu |
| **Menus** | GET | `/api/v1/menus/:menuId` | `RESTAURANT_OWNER`, `ADMIN` | Get menu details |
| **Menus** | PATCH | `/api/v1/menus/:menuId` | `RESTAURANT_OWNER`, `ADMIN` | Update menu |
| **Menus** | DELETE | `/api/v1/menus/:menuId` | `RESTAURANT_OWNER`, `ADMIN` | Delete menu |
| **Menus** | GET | `/api/v1/public/menus/:menuId/items` | Public | List items in a menu (filtered to active/available) |
| **Menus** | POST | `/api/v1/menus/:menuId/items` | `RESTAURANT_OWNER`, `ADMIN` | Add menu item |
| **Menus** | GET | `/api/v1/menus/:menuId/items/:itemId` | `RESTAURANT_OWNER`, `ADMIN` | Get menu item details |
| **Menus** | PATCH | `/api/v1/menus/:menuId/items/:itemId` | `RESTAURANT_OWNER`, `ADMIN` | Update menu item price/availability |
| **Menus** | DELETE | `/api/v1/menus/:menuId/items/:itemId` | `RESTAURANT_OWNER`, `ADMIN` | Delete menu item |
| **Orders** | POST | `/api/v1/orders` | `CUSTOMER` | Server-authoritative checkout |
| **Orders** | GET | `/api/v1/orders/my-orders` | `CUSTOMER` | List customer order history |
| **Orders** | GET | `/api/v1/orders/restaurant-orders` | `RESTAURANT_OWNER` | List restaurant incoming orders |
| **Orders** | GET | `/api/v1/orders/restaurant/:restaurantId` | `RESTAURANT_OWNER` | List restaurant incoming orders (alternative) |
| **Orders** | GET | `/api/v1/orders/:id` | Order Parties / Admin | Detailed order breakdown |
| **Orders** | PATCH | `/api/v1/orders/:id/status` | `RESTAURANT_OWNER`, `ADMIN` | Transition order status |
| **Orders** | POST | `/api/v1/orders/:id/cancel` | `CUSTOMER`, `RESTAURANT_OWNER` | Cancel order if eligible |
| **Payments** | POST | `/api/v1/payments/initialize` | `CUSTOMER` | Initialize payment session |
| **Payments** | GET | `/api/v1/payments/:paymentId` | Authenticated | Get payment details |
| **Payments** | POST | `/api/v1/payments/webhook` | Public (Signed) | Webhook callback for payment success |
| **Delivery** | GET | `/api/v1/delivery/available-offers` | `DELIVERY_PARTNER` | List available nearby delivery offers |
| **Delivery** | POST | `/api/v1/delivery/offers/:deliveryId/accept` | `DELIVERY_PARTNER` | Atomic first-accept-wins claim |
| **Delivery** | PATCH | `/api/v1/delivery/:deliveryId/progress` | `DELIVERY_PARTNER` | Transition delivery status |
| **Delivery** | GET | `/api/v1/delivery/profile` | `DELIVERY_PARTNER` | Get driver profile |
| **Delivery** | PATCH | `/api/v1/delivery/profile` | `DELIVERY_PARTNER` | Update driver profile (online status & location) |
| **Delivery** | GET | `/api/v1/delivery/active` | `DELIVERY_PARTNER` | Get active delivery assignment |
| **Notifications**| GET | `/api/v1/notifications` | Authenticated | List user notifications |
| **Notifications**| PATCH | `/api/v1/notifications/:id/read`| Authenticated | Mark notification read |
| **Notifications**| PATCH | `/api/v1/notifications/read-all`| Authenticated | Mark all notifications as read |
| **Search** | GET | `/api/v1/search/restaurants` | Public | Search restaurants & cuisines |
| **Search** | GET | `/api/v1/search/menus` | Public | Search menus |
| **Search** | GET | `/api/v1/search/menu-items` | Public | Search menu items |

---

## 17. Frontend Integration Map

```text
Backend Capability             → API/Event                            → Frontend Screen / Component         → Allowed Role
-------------------------------------------------------------------------------------------------------------------------
Authentication & Session        → POST /auth/login, /auth/register    → AuthModal, Header Auth Controls     → Public / All
Restaurant Discovery            → GET /restaurants, GET /search/rest  → Customer Discovery View, Cards   → Public / Customer
Menu & Item Viewing            → GET /restaurants/:id/menu           → RestaurantDetailModal / Menu View   → Public / Customer
Cart & Checkout                → POST /orders                         → CartDrawer, Checkout Modal          → Customer
Payment Processing              → POST /payments/initialize, webhook   → PaymentModal (Mock/Gateway)         → Customer
Customer Order Tracking         → GET /orders/my-orders, Socket rooms → OrderHistory, RealtimeTracker        → Customer
Restaurant Operations Dashboard → GET /orders/restaurant-orders        → OwnerDashboard                      → RESTAURANT_OWNER
Restaurant Status & Menu Edit   → PATCH /restaurants/:id/status, menus → OwnerDashboard, MenuManager          → RESTAURANT_OWNER
Delivery Offers & Claims        → GET /delivery/offers, POST claim     → DriverDashboard                     → DELIVERY_PARTNER
Active Delivery & Tracking      → PATCH /delivery/:id/status, GPS emit → DriverDashboard, RealtimeTracker    → DELIVERY_PARTNER
Notifications Dropdown          → GET /notifications, Socket user room → NotificationBell, NotificationList  → Authenticated User
```

---

## 18. Verified Testing Baseline
- **Test Suite Framework**: Node.js Native Test Runner (`node:test`)
- **Total Test Files**: **12**
- **Test Count**: *Run `npm test` in backend to verify current count*
- **Skipped**: **0**

### Test Files:
1. `tests/realtime.test.js` (Socket.IO auth, order room RBAC, driver location throttle)
2. `tests/delivery.test.js` (Driver 2dsphere search, atomic first-accept-wins claim, status flow)
3. `tests/orders.test.js` (Server price calculation, order creation, state machine constraints)
4. `tests/payments.test.js` (Idempotent payment init, HMAC webhook verification, session transaction)
5. `tests/menus.test.js` (Menu & item CRUD, active/inactive item filtering)
6. `tests/cache.test.js` (Redis cache-aside, targeted invalidation on mutation)
7. `tests/cacheFallback.test.js` (Fail-open MongoDB fallback when Redis offline)
8. `tests/jobs.test.js` (BullMQ job creation, worker execution, retry logic)
9. `tests/rateLimit.test.js` (Fixed-window counter limits)
10. `tests/rateLimitFallback.test.js` (Rate limiter fail-open vs fail-closed policies)
11. `tests/feature12.test.js` (Feature 12 observability & production hardening)
12. `tests/search.test.js` (Search & discovery subsystem)

---

## 19. Frontend Implementation Status

### All Identified Gaps from Previous Analysis Now Implemented:
✅ **Search & Filter UI Integration**: Complete in `CustomerRestaurantSearch.jsx` with search bar, cuisine filter tabs, and locality selection
✅ **Owner Menu Management UI**: Complete in `RestaurantOwnerDashboard.jsx` with "Menu & Items" tab for add/edit/delete/toggle availability
✅ **Driver Location Simulator / GPS Stream**: Complete via `DriverSimulatorConsole.jsx` embedded in `DriverDashboard.jsx`
✅ **Notifications UI**: Complete with bell icon in Navbar, unread badge, and notifications dropdown in Account view
✅ **Mock Payment Flow Simulation**: Complete in `OrdersPage.jsx` with HMAC-signed webhook simulation for success/failure
✅ **Polished Indian Identity Aesthetic**: Complete with `formatRupees` utility, food image cards, amber/gray color tokens, and INR formatting

### Current Focus Areas:
- Performance optimization and load testing
- Edge case handling and error boundary improvements
- Accessibility (a11y) enhancements
- Internationalization (i18n) preparation
- End-to-end testing with Cypress/Playwright

---

## 20. Key Learning Notes
- **Server Authoritative Architecture**: Client code can be manipulated or bypassed. Server-authoritative checkout guarantees financial safety by calculating prices, taxes, and fees on trusted backend data.
- **Idempotency & Webhooks**: Network requests fail or retry. Storing unique `idempotencyKey` values and verifying HMAC signatures guarantees webhooks are neither forged nor double-processed.
- **Atomic Operations in Concurrent Systems**: Using atomic queries like `findOneAndUpdate({ status: 'OFFERED' })` prevents race conditions without expensive distributed locks.
- **Read-Through Caching with Targeted Invalidation**: Keeps read latencies under 5ms while preventing stale data by invalidating relevant cache keys during write mutations.
- **Real-time Ephemeral Data vs Persistent State**: High-frequency data like driver GPS coordinates should be broadcasted ephemerally via Socket.IO without write-amplifying the database on every tick.
