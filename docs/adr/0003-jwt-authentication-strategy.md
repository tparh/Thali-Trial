# ADR 0003: JWT Authentication & Password Hashing Strategy

* **Status**: Accepted
* **Date**: 2026-09-13
* **Author**: Senior Software Architect & Pair Programmer

---

## 1. Context & Problem Statement

Users across different roles (`CUSTOMER`, `RESTAURANT_OWNER`, `DELIVERY_PARTNER`, `ADMIN`) require authentication and role-restricted authorization to access domain features.

We need a secure authentication scheme that works across REST API clients (Postman, Frontend React) while keeping user credentials protected and user passwords securely hashed.

---

## 2. Options Considered

### Option A: Stateless JSON Web Tokens (JWT) in Authorization Header
The client sends credentials (`POST /api/v1/auth/login`), receives a signed JWT token containing `{ id, role }`, and passes `Authorization: Bearer <token>` on subsequent requests.
* **Pros**: Stateless, clean decoupling between backend API and frontend React client, trivial to test in Postman, fits REST API architecture.
* **Cons**: Token cannot be invalidated server-side before expiration unless a token blacklist/redis store is introduced.

### Option B: Stateful Session Cookies (Express-Session + Redis Store)
The server sets an `HttpOnly` session cookie upon login and stores session state in Redis or database.
* **Pros**: Immediate server-side session revocation.
* **Cons**: Requires CORS credentials configuration, CSRF protection, and premature Redis infrastructure.

---

## 3. Decision & Rationale

We adopted **Option A (Stateless JWT in Authorization Header)** for the MVP.

### Key Security Implementations:
1. **Password Hashing**: Passwords are hashed using `bcryptjs` with 10 salt rounds inside a Mongoose `pre('save')` hook. Raw passwords are never stored in the database.
2. **Hidden Password Select**: The `User` schema sets `select: false` on the `password` field, preventing accidental leaking in queries unless explicitly requested via `.select('+password')`.
3. **Role-Based Guards**: Two-tier authorization:
   - `protect` middleware verifies JWT signature and attaches `req.user`.
   - `restrictTo(...allowedRoles)` enforces RBAC.
4. **Public Admin Protection**: Direct public registration as `ADMIN` is explicitly rejected.

---

## 4. Consequences & Known Limitations

* **Token Revocation**: If a token is compromised, it remains valid until expiration (`7d`) unless password is changed or account is deactivated (`isActive: false`). Account deactivation is checked on every `protect` request.
