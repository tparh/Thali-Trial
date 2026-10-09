# Thali Trail — Food Delivery Platform

A full-stack, production-grade food delivery application built using a **Strict Modular Monolith** architecture in Node.js, Express, MongoDB, Redis, and React. Real-time order tracking, atomic delivery assignment, HMAC-verified payment webhooks, and role-based dashboards for customers, restaurant owners, and delivery partners.

---

## 🏛️ Architecture & Engineering Standards

* **Architecture**: Modular Monolith organized around business domains — `auth`, `users`, `restaurants`, `menus`, `orders`, `payments`, `delivery`, `notifications`, `search`, `metrics`, `health`.
* **Design Standards**: Clean separation of concerns (routes → controllers → services → models), RBAC authorization (`CUSTOMER` / `RESTAURANT_OWNER` / `DELIVERY_PARTNER` / `ADMIN`), server-side price validation, immutable order snapshotting, standardized API envelopes, correlation ID tracing (`x-request-id`), structured JSON logging, and progressive observability.
* **Architecture Decision Records (ADRs)**: Stored in [`docs/adr/`](docs/adr/).
  * [`ADR-0001: Geospatial Delivery Zone Strategy`](docs/adr/0001-geospatial-delivery-zones.md)
  * [`ADR-0002: Menu Customization & Variant Modeling Strategy`](docs/adr/0002-menu-customization-groups.md)
  * [`ADR-0003: JWT Authentication & Password Hashing Strategy`](docs/adr/0003-jwt-authentication-strategy.md)
  * [`ADR-0004: Order Data Snapshotting & State Machine Strategy`](docs/adr/0004-order-snapshotting-and-state-machine.md)
  * [`ADR-0005: Payment Subsystem, Provider Abstraction & Webhook Idempotency`](docs/adr/0005-payment-subsystem-and-webhook-idempotency.md)
  * [`ADR-0007: Redis cache-aside and rate limiting`](docs/adr/0007-redis-cache-and-rate-limiting.md)
  * [`ADR-0008: Asynchronous Background Processing via BullMQ and Redis`](docs/adr/0008-background-jobs-and-queues.md)
* **Tech Stack**: Node.js 18+ · Express · MongoDB (Mongoose) · Redis (ioredis · BullMQ) · Socket.IO · bcryptjs · jsonwebtoken · React 18 · Vite · Tailwind CSS · Socket.IO Client

---

## 🔑 Core API Endpoints

### Auth & Health
| Endpoint | Method | Access | Description |
| :--- | :--- | :--- | :--- |
| `/api/v1/auth/register` | `POST` | Public | Register a new user. |
| `/api/v1/auth/login` | `POST` | Public | Authenticate user credentials & receive signed JWT. |
| `/api/v1/auth/demo-login` | `POST` | Public (Dev only) | Demo login for 4 pre-seeded accounts (rate-limited). |
| `/api/v1/auth/me` | `GET` | Authenticated | Retrieve current user profile. |
| `/api/v1/health` | `GET` | Public | Liveness probe. |
| `/api/v1/ready` | `GET` | Public | Readiness probe (DB + Redis + Queue checks). |
| `/api/v1/metrics` | `GET` | Public | Prometheus-format metrics endpoint. |

### Orders & Checkout (Feature 4)
| Endpoint | Method | Access | Description |
| :--- | :--- | :--- | :--- |
| `/api/v1/orders` | `POST` | Customer | Create an order with server-authoritative pricing & immutable snapshot (`PENDING_PAYMENT`). |
| `/api/v1/orders/my-orders` | `GET` | Customer | List customer order history (cursor pagination). |
| `/api/v1/orders/:orderId` | `GET` | Customer / Owner / Admin | Retrieve order details with ownership verification. |
| `/api/v1/orders/:orderId/cancel` | `POST` | Customer / Owner / Admin | Cancel order according to state machine rules. |
| `/api/v1/orders/restaurant/:restaurantId` | `GET` | Owner / Admin | List orders placed at a specific restaurant. |
| `/api/v1/orders/:orderId/status` | `PATCH` | Owner / Admin | Update order state machine status. |

### Payments & Webhooks (Feature 5)
| Endpoint | Method | Access | Description |
| :--- | :--- | :--- | :--- |
| `/api/v1/payments/initialize` | `POST` | Customer | Initialize payment session for an order with DB idempotency. |
| `/api/v1/payments/:paymentId` | `GET` | Customer / Admin | Retrieve payment details. |
| `/api/v1/payments/webhook` | `POST` | Public (HMAC Header) | Receive payment provider webhooks with HMAC-SHA256 signature verification. |

### Delivery & Driver Assignment (Feature 6)
| Endpoint | Method | Access | Description |
| :--- | :--- | :--- | :--- |
| `/api/v1/delivery/profile` | `GET` / `PATCH` | Delivery Partner | Manage online status (`isOnline`), vehicle type, and `2dsphere` location coordinates. |
| `/api/v1/delivery/available-offers` | `GET` | Delivery Partner | Query nearby eligible `OFFERED` deliveries using 2dsphere spatial calculation. |
| `/api/v1/delivery/offers/:deliveryId/accept` | `POST` | Delivery Partner | Atomic first-accept-wins conditional driver claim (`409 Conflict` on race condition loss). |
| `/api/v1/delivery/active` | `GET` | Delivery Partner | Retrieve current active assigned delivery for driver. |
| `/api/v1/delivery/:deliveryId/progress` | `PATCH` | Delivery Partner | Update delivery progress (`PICKED_UP` $\rightarrow$ Order `OUT_FOR_DELIVERY`, `DELIVERED` $\rightarrow$ Order `DELIVERED`). |

### Search & Discovery
| Endpoint | Method | Access | Description |
| :--- | :--- | :--- | :--- |
| `/api/v1/search/restaurants` | `GET` | Public | Geo + text search with filters (cuisine, rating, price). |
| `/api/v1/search/menu` | `GET` | Public | Text search across menu items with restaurant context. |

### Notifications
| Endpoint | Method | Access | Description |
| :--- | :--- | :--- | :--- |
| `/api/v1/notifications` | `GET` | Authenticated | List user notifications (unread filter, pagination). |
| `/api/v1/notifications/read` | `POST` | Authenticated | Mark notification(s) as read. |
| `/api/v1/notifications/read-all` | `POST` | Authenticated | Mark all notifications as read. |

---

## 🛠️ Project Structure

```text
food-ordering-app/
├── docs/
│   └── adr/                    # Architecture Decision Records
├── backend/                    # Node.js + Express Modular Monolith API
│   ├── src/
│   │   ├── config/             # Environment & DB configurations
│   │   ├── shared/             # Errors, Middlewares (Auth, RequestID, Errors), Envelopes
│   │   ├── modules/
│   │   │   ├── health/         # System health & readiness probes
│   │   │   ├── users/          # User Mongoose model & schema
│   │   │   └── auth/           # Auth routes, controllers, and services
│   │   ├── app.js              # Express app setup & middleware stack
│   │   └── server.js           # Server lifecycle & graceful shutdown
│   ├── .env
│   ├── .env.example
│   └── package.json
└── frontend/                   # React + Vite UI Application
    ├── src/
    │   ├── assets/             # CSS design tokens & global styles
    │   ├── components/         # UI primitives, Auth modal, Navbar, Footer
    │   ├── services/           # HTTP API Client with JWT propagation
    │   ├── App.jsx             # System status & auth dashboard
    │   └── main.jsx
    └── package.json
```

---

## 🚀 Quick Start Guide

### Prerequisites
* **Node.js**: v18 or higher
* **MongoDB**: Local instance or MongoDB Atlas URI in `backend/.env`.
* **Redis**: Local Redis instance (required for rate limiting, caching, and BullMQ background jobs).

### 1. Backend Setup

```bash
cd backend
npm install
npm run dev
```
Backend runs on `http://localhost:5000`.

### 2. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```
Frontend runs on `http://localhost:5173`.

---

## ✨ Key Features

* **Real-time Order Tracking** — Socket.IO order rooms push status changes (`PENDING_PAYMENT` → `DELIVERED`) and driver GPS telemetry to customers in milliseconds.
* **Atomic Delivery Assignment** — First-accept-wins race protection via a single atomic `findOneAndUpdate` with a compound filter; losing a race returns `409 Conflict`.
* **Idempotent Payments** — Unique idempotency keys on both payment initialization and webhook processing prevent duplicate orders/charges on retries.
* **HMAC-Verified Webhooks** — All incoming webhooks are verified with constant-time `HMAC-SHA256` comparison; the mock provider demonstrates end-to-end webhook processing.
* **Role-Based Dashboards** — Distinct views for customers (search, cart, checkout, tracking), restaurant owners (kitchen tickets, menu & order management), and delivery partners (available offers, active delivery, live GPS stream).
* **Redis Acceleration** — Cache-aside pattern for restaurant/menu lookups and nearby search, plus fixed-window rate limiting per IP/user.
* **Asynchronous Background Jobs** — Order-status and delivery emails are enqueued via BullMQ with exponential backoff and removal policies.
* **Production Tooling** — Request correlation IDs (`x-request-id`), structured JSON logging, central error handling with sanitized production responses, Prometheus-style metrics, and graceful shutdown hooks.
* **Comprehensive Test Suite** — Node.js native test runner with suites covering orders, payments, delivery, Socket.IO real-time, Redis caching (incl. Redis-unavailable fallback), BullMQ jobs, search, and rate limiting.

---

## 🧪 Testing

```bash
# Backend tests (start the server first)
cd backend
npm test

# Frontend tests (if configured)
cd frontend
npm run test
```
