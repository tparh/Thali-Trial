# Thali Trail — Production-Grade Food Delivery Platform

Thali Trail is a full-stack, production-grade food delivery application architected as a **Strict Modular Monolith**. Tailored for authentic Indian dining experiences (thalis, regional curries, tandoori breads, desserts, and beverages), it delivers a real-time, resilient ecosystem connecting **Customers**, **Restaurant Kitchens**, and **Delivery Drivers**.

---

## 🌟 Key Capabilities & Features

* **Strict Modular Monolith Architecture**: Decoupled, autonomous domain modules (`auth`, `users`, `restaurants`, `menus`, `orders`, `payments`, `delivery`, `notifications`, `search`, `health`, `metrics`) communicating via structured service interfaces and async events.
* **Server-Authoritative Order Calculations**: Item prices, delivery fees (flat ₹30 MVP fee), taxes (5% GST), and totals are strictly computed on the backend in integer **paise** (`₹1.00 = 100 paise`), immunizing financial flows from floating-point rounding errors and client manipulation.
* **Immutable Order Snapshotting**: Restaurant details and menu item snapshots (names, unit prices, customization states) are captured at checkout, guaranteeing historical financial and audit consistency.
* **Idempotent Payment Engine & HMAC Webhooks**: Guaranteed exactly-once payment processing using indexed `idempotencyKey` headers. Inbound payment provider webhooks are authenticated using constant-time `HMAC-SHA256` digest comparisons (`crypto.timingSafeEqual`) to prevent timing side-channel attacks.
* **Atomic First-Accept-Wins Driver Dispatch**: Unassigned delivery offers are broadcasted to idle nearby drivers; acceptance queries execute atomic `Delivery.findOneAndUpdate` operations that safely prevent double-assignment under high concurrency without heavy distributed locks.
* **Real-Time Order & Telemetry Tracking (Socket.IO)**: Authenticated WebSocket connections with room-based access control (`order:<orderId>`, `user:<userId>`). Telemetry GPS updates stream directly over sockets with server-side rate-limiting (4s intervals) without write-amplifying the database.
* **Redis Caching & Fixed-Window Rate Limiting**: Distributed cache-aside pattern for restaurant menus and nearby queries with automated mutation-based cache invalidation. Fixed-window rate limiters protect sensitive authentication, order creation, and payment endpoints with graceful fail-open resilience in development.
* **Asynchronous Background Processing (BullMQ)**: Non-blocking notification dispatch (Email, SMS, Push) with exponential backoff retries and Dead-Letter Queue (DLQ) tracking for manual review and replay.
* **Production Observability & Hardening**: Correlation request IDs (`x-request-id`) across logs, Helmet HTTP security headers, CORS origin enforcement, and Kubernetes-compatible `/health` (liveness) and `/ready` (readiness) probes.

---

## 🛠️ Technology Stack

| Layer | Technologies | Primary Responsibilities |
|---|---|---|
| **Backend Runtime** | Node.js (v20+ / v24 native ESM), Express.js | Modular Monolith HTTP REST API & service orchestration |
| **Primary Database** | MongoDB Atlas / Local MongoDB, Mongoose ODM | Relational documents, `2dsphere` spatial indexing, ACID multi-document session transactions |
| **Caching & Sync** | Redis 7 (`ioredis`) | Cache-aside queries, fixed-window rate limiting, Socket.IO Redis adapter |
| **Asynchronous Jobs** | BullMQ | Redis-backed background worker queues, exponential backoff retries, DLQ management |
| **Real-Time Communication** | Socket.IO (`@socket.io/redis-adapter`) | Real-time order state broadcasts, room RBAC, driver GPS telemetry |
| **Frontend Framework** | React 18, Vite | Single-page application, optimistic state updates, token storage |
| **Styling & UI Icons** | Vanilla CSS Tokens (`App.css`), Lucide React | Curated dark-mode theme, Indian dining aesthetic, responsive design |
| **Security & Utilities** | Helmet, CORS, bcryptjs, jsonwebtoken, Node crypto | HMAC-SHA256 verification, JWT token RBAC, timing-safe equality checks |
| **Testing Harness** | Node.js native test runner (`node:test`, `node:assert`) | Zero external test dependencies, comprehensive 12-suite unit & integration coverage |

---

## 📁 Repository Structure

```text
food-ordering-app/
├── backend/                    # Node.js + Express Modular Monolith API
│   ├── src/
│   │   ├── config/             # DB, Redis, BullMQ, and environment configs
│   │   ├── shared/             # Errors, middlewares, jobs, socket manager, logger
│   │   ├── modules/            # Autonomous domain modules
│   │   │   ├── auth/           # Login, registration, demo personas
│   │   │   ├── users/          # User model & RBAC definitions
│   │   │   ├── restaurants/    # GeoJSON 2dsphere indexing & owner console
│   │   │   ├── menus/          # Menu categories & items CRUD
│   │   │   ├── orders/         # Authoritative checkout & state machine
│   │   │   ├── payments/       # Payment sessions & HMAC webhooks
│   │   │   ├── delivery/       # Logistics, driver offer claim & telemetry
│   │   │   ├── notifications/  # Notification logs & read receipts
│   │   │   ├── search/         # Text regex & geospatial search
│   │   │   ├── metrics/        # System performance & telemetry
│   │   │   └── health/         # /health & /ready probes
│   │   ├── scripts/            # Database auto-seed scripts
│   │   ├── app.js              # Express app & middleware stack
│   │   └── server.js           # Server lifecycle & graceful shutdown
│   ├── tests/                  # 12 Node.js native test suites
│   ├── .env.example            # Safe environment template
│   └── package.json
├── frontend/                   # React 18 + Vite Single Page Application
│   ├── src/
│   │   ├── assets/             # Global CSS design tokens
│   │   ├── components/
│   │   │   ├── auth/           # AuthModal & authentication forms
│   │   │   ├── layout/         # Navbar & Footer
│   │   │   ├── restaurants/    # Customer search & Owner dashboard
│   │   │   ├── orders/         # OrdersPage & Mock payment gateway modal
│   │   │   ├── delivery/       # DriverDashboard & GPS simulator
│   │   │   └── ui/             # Buttons, Cards, Badges, Toasts
│   │   ├── context/            # CartContext (cart management)
│   │   ├── services/           # apiClient (Fetch wrapper) & socketService
│   │   ├── utils/              # Money formatting, roles, fallbacks
│   │   ├── App.jsx             # Main navigation & role view switcher
│   │   └── main.jsx
│   ├── vite.config.js
│   └── package.json
├── docs/                       # Architecture Decision Records (ADRs)
├── .gitignore                  # Production Git ignore rules
└── README.md                   # Project documentation
```

---

## ⚙️ Prerequisites

* **Node.js**: `v20.0.0` or higher (tested on Node v20 & v24)
* **npm**: `v9.0.0` or higher
* **MongoDB**: A running local instance (`mongodb://127.0.0.1:27017/food_delivery_db`) or MongoDB Atlas connection URI.
* **Redis**: (Recommended) A running Redis 7 instance (`redis://127.0.0.1:6379`) for BullMQ queues, caching, and rate limiting. *Note: The backend gracefully degrades (fails open) if Redis is offline during local testing.*

---

## 🚀 Local Installation & Setup

### 1. Clone the Repository
```bash
git clone https://github.com/tparh/Thali-Trial.git
cd "Food Ordering App"
```

### 2. Configure Environment Variables
Copy the template in the `backend/` directory to create your local `.env`:
```bash
cd backend
cp .env.example .env
```
Open `backend/.env` and ensure the values match your local database and port configurations:
```env
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/food_delivery_db
CORS_ORIGIN=http://localhost:5173
JWT_SECRET=super_secret_jwt_key_food_delivery_app_2026_dev_only
JWT_EXPIRES_IN=7d
REDIS_URL=redis://127.0.0.1:6379
```

### 3. Install Dependencies

Install backend dependencies:
```bash
cd backend
npm install
```

Install frontend dependencies:
```bash
cd ../frontend
npm install
```

---

## 💻 Running Locally

### Start Backend Server
From the `backend` directory:
```bash
npm run dev
```
* The API will start on `http://localhost:5000`.
* In development mode, the database will automatically seed mock restaurants, thali menus, and demo accounts upon startup if the database is empty.
* Health Check: `http://localhost:5000/health`
* Readiness Probe: `http://localhost:5000/ready`

### Start Frontend Application
From the `frontend` directory in a new terminal:
```bash
npm run dev
```
* The React application will start on `http://localhost:5173`.

---

## 👥 Demo Personas & Testing Workflows

The application includes pre-seeded demo accounts for end-to-end workflow verification. You can log into each persona directly via the **Demo Login** buttons in the authentication modal:

| Persona | Role | Credentials | Capabilities |
|---|---|---|---|
| **Aarav Sharma** | `CUSTOMER` | `aarav@example.com` / `Password123!` | Explore restaurants, add items to cart, checkout, complete payment, track order in real time |
| **Rajesh Patil** | `RESTAURANT_OWNER` | `rajesh@example.com` / `Password123!` | Manage Nagpur Kitchens, edit menus, accept incoming orders (`PREPARING` ➔ `READY_FOR_PICKUP`) |
| **Vikram Singh** | `DELIVERY_PARTNER` | `vikram@example.com` / `Password123!` | Toggle online availability, accept delivery offers, mark pickup, stream GPS telemetry, complete delivery |
| **System Admin** | `ADMIN` | `admin@example.com` / `Password123!` | Full cross-system access, metric exploration, operational oversight |

### Complete Lifecycle Verification Walkthrough:
1. **Customer**: Log in as Customer (`aarav@example.com`). Add items from "Dharampeth Thali Junction" to cart. Proceed to checkout. In the mock payment gateway modal, click **Complete Payment Success**.
2. **Restaurant Owner**: Switch/log in as Owner (`rajesh@example.com`). Open the **Kitchen Live Orders** tab. The order will appear under `PENDING_RESTAURANT`. Click **Accept Order** (`PREPARING`), then click **Mark Ready for Pickup** (`READY_FOR_PICKUP`).
3. **Delivery Partner**: Switch/log in as Driver (`vikram@example.com`). Toggle status to **Online**. Under **Available Nearby Offers**, click **Accept Delivery Offer**. Next, click **Mark Picked Up from Restaurant**. The Driver Telemetry Simulator will activate with live GPS coordinates. Finally, click **Mark Delivered to Customer**.
4. **Real-Time Verification**: Throughout the cycle, the Customer's order status updates dynamically via WebSockets without manual page refreshes.

---

## 🧪 Automated Testing

The backend includes 12 comprehensive test suites built on the Node.js native test runner (`node:test`):

```bash
cd backend
npm test
```

### Test Suites Covered:
* `tests/orders.test.js`: Server-authoritative calculations, state transitions, item snapshotting.
* `tests/payments.test.js`: Payment initialization, idempotency deduplication, HMAC webhook signatures.
* `tests/delivery.test.js`: Geospatial offer discovery, atomic first-accept-wins driver claim.
* `tests/realtime.test.js`: Socket.IO handshake authentication, room-based RBAC, GPS stream rate limiting.
* `tests/menus.test.js`: Menu and item CRUD, owner permissions, active item filtering.
* `tests/cache.test.js`: Redis cache-aside reads, mutation-based cache invalidation.
* `tests/cacheFallback.test.js`: Database fail-open behavior when Redis is unavailable.
* `tests/rateLimit.test.js`: Fixed-window request limiting counters.
* `tests/rateLimitFallback.test.js`: Fail-open vs fail-closed policy enforcement.
* `tests/jobs.test.js`: BullMQ job enqueueing, worker processing, exponential retries.
* `tests/search.test.js`: Full-text regex and proximity search.
* `tests/feature12.test.js`: Correlation ID propagation, security headers, and health checks.

---

## 🛡️ Security & Production Guidelines

* **Environment Secrets**: Never commit `.env` files or hardcoded credentials. Use strong, randomly generated secrets for `JWT_SECRET` in production (`openssl rand -hex 32`).
* **Signature Verification**: Ensure payment gateway webhooks validate raw request payloads against a secure secret via HMAC-SHA256.
* **Fail-Closed in Production**: Rate limiters for payment and authentication are configured to fail open in development for developer convenience, but must be configured with a stable Redis cluster in production.
* **Graceful Termination**: The application handles `SIGTERM` and `SIGINT` signals, closing HTTP servers, draining queues, and closing database pools to avoid connection drops.

---

## 📄 License
This project is open-source and available under the [MIT License](LICENSE).
