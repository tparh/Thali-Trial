# Production-Grade Food Delivery Platform

A full-stack, production-grade food delivery application built using a **Strict Modular Monolith** architecture in Node.js, Express, MongoDB Atlas, and React.

---

## 🏛️ Architecture & Engineering Standards

* **Architecture**: Modular Monolith organized around business domains (`auth`, `users`, `restaurants`, `menu`, `cart`, `orders`, `payments`, `delivery`).
* **Design Standards**: Clean separation of concerns, two-tier authorization (RBAC + ABAC), server-side price validation, immutable order snapshotting, standardized API envelopes, correlation ID tracing (`x-request-id`), and progressive observability.
* **Architecture Decision Records (ADRs)**: Stored in [`docs/adr/`](file:///e:/Food%20Ordering%20App/docs/adr/).
  * [`ADR-0001: Geospatial Delivery Zone Strategy`](file:///e:/Food%20Ordering%20App/docs/adr/0001-geospatial-delivery-zones.md)
  * [`ADR-0002: Menu Customization & Variant Modeling Strategy`](file:///e:/Food%20Ordering%20App/docs/adr/0002-menu-customization-groups.md)
  * [`ADR-0003: JWT Authentication & Password Hashing Strategy`](file:///e:/Food%20Ordering%20App/docs/adr/0003-jwt-authentication-strategy.md)
  * [`ADR-0004: Order Data Snapshotting & State Machine Strategy`](file:///e:/Food%20Ordering%20App/docs/adr/0004-order-snapshotting-and-state-machine.md)
  * [`ADR-0005: Payment Subsystem, Provider Abstraction & Webhook Idempotency`](file:///e:/Food%20Ordering%20App/docs/adr/0005-payment-subsystem-and-webhook-idempotency.md)
  * [`ADR-0007: Redis cache-aside and rate limiting`](file:///e:/Food%20Ordering%20App/docs/adr/0007-redis-cache-and-rate-limiting.md)
  * [`ADR-0008: Asynchronous Background Processing via BullMQ and Redis`](file:///e:/Food%20Ordering%20App/docs/adr/0008-background-jobs-and-queues.md)

---

## 🔑 Core API Endpoints

### Auth & Health
| Endpoint | Method | Access | Description |
| :--- | :--- | :--- | :--- |
| `/api/v1/auth/register` | `POST` | Public | Register a new user. |
| `/api/v1/auth/login` | `POST` | Public | Authenticate user credentials & receive signed JWT. |
| `/api/v1/auth/me` | `GET` | Authenticated | Retrieve current user profile. |

### Orders & Checkout (Feature 4)
| Endpoint | Method | Access | Description |
| :--- | :--- | :--- | :--- |
| `/api/v1/orders` | `POST` | Customer | Create an order with server-authoritative pricing & immutable snapshot (`PENDING_PAYMENT`). |
| `/api/v1/orders/my-orders` | `GET` | Customer | List customer order history. |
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
