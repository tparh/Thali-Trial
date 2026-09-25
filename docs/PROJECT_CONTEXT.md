# PROJECT CONTEXT — Production-Grade Food Delivery Platform

## 1. Overview & Vision
This repository houses a full-stack, production-grade food delivery platform built using a **Strict Modular Monolith** architecture in Node.js, Express, MongoDB Atlas, Redis 7, BullMQ, and React.

The project is designed to build deep practical software engineering expertise in backend architecture, transactional data integrity, concurrency controls, caching strategies, queue/background job systems, webhook security, and fault tolerance.

---

## 2. Engineering Philosophy & Workflow
- **Development Workflow**: `BUILD → DOCUMENT → USE/TEST → LEARN → IMPROVE`
- **Product First**: Complete core product capabilities and production patterns first before pausing for theoretical deep-dives.
- **Monolith First**: Strictly maintain modular monolith domain boundaries (`src/modules/*`). Microservice extraction is deferred until scale or multi-team domain boundaries justify it.
- **Server Authoritative**: Server validates all prices, menu options, total calculations, and state machine transitions. Client inputs are never trusted for financial or lifecycle operations.
- **Monetary Unit**: All monetary values are strictly stored as integer **paise** (e.g. ₹249.50 = `24950`). Floating-point arithmetic for currency is strictly prohibited.

---

## 3. Directory Structure & Architecture

```text
food-ordering-app/
├── docs/
│   ├── adr/                    # Architecture Decision Records (0001-0008)
│   └── PROJECT_CONTEXT.md      # Canonical project context (This document)
├── backend/                    # Node.js + Express Modular Monolith API
│   ├── src/
│   │   ├── config/             # DB, Redis, Job, Cache, and Environment configs
│   │   ├── shared/             # Errors, Middlewares, Utilities, Services & Jobs
│   │   │   ├── errors/         # AppError custom error classes
│   │   │   ├── jobs/           # QueueManager, Workers, JobSystem (BullMQ)
│   │   │   ├── middleware/     # Auth, Validation, Rate Limiter, Request Logger
│   │   │   ├── services/       # CacheService, NotificationProvider
│   │   │   └── utils/          # Response envelope standardization
│   │   └── modules/            # Business Domains (Self-contained)
│   │       ├── auth/           # JWT, Registration, Password hashing
│   │       ├── delivery/       # Partner profiles, 2dsphere location, Driver claims
│   │       ├── health/         # Liveness (/health) and Readiness (/ready) probes
│   │       ├── menus/          # Menu & MenuItem CRUD, Active state enforcement
│   │       ├── orders/         # Server-authoritative checkout, Snapshotting
│   │       ├── payments/       # Idempotent sessions, Webhook HMAC verification
│   │       ├── restaurants/    # Owner profile management, GeoJSON location
│   │       └── users/          # Mongoose User model & RBAC definitions
│   ├── tests/                  # Integration test suite (Node test runner)
│   ├── .env
│   └── package.json
└── frontend/                   # React + Vite UI Application
    ├── src/
    │   ├── assets/             # Global CSS design tokens
    │   ├── components/         # UI primitives, Auth modal, Dashboards
    │   └── services/           # Axios HTTP client with JWT propagation
    └── package.json
```

---

## 4. Completed Domain Features & State (Features 1–8)

### Feature 1 — Authentication & Authorization
- **Implementation**: Email/Password registration, bcrypt hashing, JWT authentication via `Authorization: Bearer <token>`.
- **RBAC Roles**: `CUSTOMER`, `RESTAURANT_OWNER`, `DELIVERY_PARTNER`, `ADMIN`.
- **Key Files**: `src/modules/auth/`, `src/shared/middleware/authMiddleware.js`.

### Feature 2 — Restaurant & Geospatial Radius
- **Implementation**: GeoJSON `Point` coordinates, MongoDB `2dsphere` spatial indexing, nearby restaurant discovery within restaurant-specific `deliveryRadiusKm`.
- **ADR-0001**: Geospatial Delivery Zone Strategy (`docs/adr/0001-geospatial-delivery-zones.md`).

### Feature 3 — Menu & Item Management
- **Implementation**: Menu CRUD, Menu Item CRUD, menu ownership validation, active/inactive state enforcement. Menu items reference parent menu ID.

### Feature 4 — Orders & Snapshotting
- **Implementation**: Immutable snapshotting of restaurant and item pricing/names into the order document upon checkout. Server-authoritative price calculation in integer paise.
- **State Machine**: `PENDING_PAYMENT` → `PENDING_RESTAURANT` → `PREPARING` → `READY_FOR_PICKUP` → `OUT_FOR_DELIVERY` → `DELIVERED` (or `CANCELLED`).
- **ADR-0004**: Order Snapshotting & State Machine Strategy (`docs/adr/0004-order-snapshotting-and-state-machine.md`).

### Feature 5 — Payments & Webhooks
- **Implementation**: Idempotent payment initialization (`idempotencyKey`), HMAC-SHA256 signature verification on webhooks, payment state transition inside Mongoose session transaction. Cancellation resurrection prevention.
- **ADR-0005**: Payment Subsystem & Webhook Idempotency (`docs/adr/0005-payment-subsystem-and-webhook-idempotency.md`).

### Feature 6 — Delivery & Driver Assignment
- **Implementation**: Driver profiles with `2dsphere` location, atomic first-accept-wins driver claim on `OFFERED` deliveries using atomic `findOneAndUpdate` queries to prevent double-assignment.
- **ADR-0006**: Delivery Subsystem & Atomic Driver Assignment (`docs/adr/0006-delivery-and-atomic-driver-assignment.md`).

### Feature 7 — Redis Caching & Rate Limiting
- **Implementation**: ioredis infrastructure, environment-namespaced cache keys (`foodapp:${NODE_ENV}:...`), read-through caching for public restaurant/menu reads, targeted invalidation on mutations. Rate-limiting middleware.
- **Failure Policies**: Caching & auth rate limiting fail-open. Payment initialization & webhook rate limiting fail-closed with HTTP 503.
- **ADR-0007**: Redis Cache-Aside and Rate Limiting (`docs/adr/0007-redis-cache-and-rate-limiting.md`).

### Feature 8 — Background Jobs & Queues
- **Implementation**: BullMQ integration reusing existing Redis connection options (`getBullMQConnectionOptions`). Queue name `notification-jobs`.
- **Flow**: Payment Webhook Success → MongoDB Transaction Commit → Enqueue Job (`notification:order-paid:<orderId>`) → BullMQ Worker → In-process `sendNotification` Provider.
- **Guarantees**: Post-commit enqueueing, non-blocking fail-open enqueue, 3 attempts with exponential backoff, bounded retention (100 completed, 500 failed).
- **ADR-0008**: Asynchronous Background Processing via BullMQ and Redis (`docs/adr/0008-background-jobs-and-queues.md`).

### Feature 9 — Real-Time Order Tracking & Live Driver Location
- **Implementation**: Socket.IO framework attached to Express HTTP server, JWT handshake authentication, strict RBAC order room authorization (`order:<orderId>`), server-authoritative status change broadcasts (`order:status:changed`), ephemeral GPS location updates broadcast without MongoDB write amplification (`driver:location:updated`), 2-second rate-limiting throttle via Redis. `@socket.io/redis-adapter` for multi-instance scaling.
- **ADR-0009**: Real-Time Order Tracking & Live Driver Location Strategy (`docs/adr/0009-realtime-tracking-and-socket-authorization.md`).

---

## 5. Verified Testing Baseline & Commands

The repository uses Node's native test runner (`node:test`).

### Total Suite Regression Baseline:
- **Total Tests**: **60**
- **Passing**: **60**
- **Failing**: **0**
- **Skipped / Cancelled**: **0**

### Test Files:
1. `tests/cache.test.js` — Real Redis cache-aside & targeted invalidation integration
2. `tests/cacheFallback.test.js` — MongoDB fallback when Redis is offline
3. `tests/delivery.test.js` — Driver assignment, 2dsphere offer search, concurrent claim race
4. `tests/jobs.test.js` — BullMQ queueing, worker execution, deduplication, retry policy, fail-open enqueue
5. `tests/menus.test.js` — Menu & item management, active state filtering
6. `tests/orders.test.js` — Order creation, pricing validation, state machine transitions
7. `tests/payments.test.js` — Idempotent payment init, HMAC webhook verification
8. `tests/rateLimit.test.js` — Fixed-window rate limiting counters
9. `tests/rateLimitFallback.test.js` — Rate limiter failure modes (fail-open vs fail-closed)
10. `tests/realtime.test.js` — Socket.IO JWT auth, room authorization, order status events, driver GPS streaming & throttling

### Execution Commands:
```bash
# Run complete regression test suite
npm test

# Run specific feature test suites
node --test --test-reporter=spec tests/realtime.test.js
node --test --test-reporter=spec tests/jobs.test.js
node --test --test-reporter=spec tests/delivery.test.js
node --test --test-reporter=spec tests/cache.test.js
```

---

## 6. Infrastructure & Environment Guidelines
- **MongoDB**: MongoDB Atlas (Cloud) connection string via `MONGODB_URI` in `backend/.env`.
- **Redis**: Redis 7 running via Docker container on port `6379`.
- **System Health Probes**:
  - `/health`: Liveness probe (`HTTP 200`, `{ status: "UP" }`).
  - `/ready`: Readiness probe verifying MongoDB database connection state.

---

## 7. Mandatory Execution Rules for Future Agents

1. **Read Context First**: Read `docs/PROJECT_CONTEXT.md` at the start of any new session.
2. **Repository Source of Truth**: Always inspect actual source code before assuming API contracts or models.
3. **Preserve Baseline**: Never alter, skip, or break existing tests to pass new features. All 60 tests must remain green.
4. **Clean Lifecycles**: Ensure server, worker, database, and Redis handles close cleanly in tests and graceful shutdown handlers to prevent hanging processes.
5. **Follow ADR Standard**: Document significant architectural decisions in `docs/adr/000X-*.md` sequentially.

