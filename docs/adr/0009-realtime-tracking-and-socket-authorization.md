# ADR-0009: Real-Time Order Tracking & Live Driver Location Strategy

## Status
Accepted

## Context
Following Feature 8 (Asynchronous Notification Background Jobs), post-payment events trigger background email/sms job processing. However, order status transitions (`PREPARING`, `READY_FOR_PICKUP`, `OUT_FOR_DELIVERY`, `DELIVERED`) and live delivery partner movement required manual REST client polling.

To deliver a modern food delivery experience without database write amplification or excessive HTTP polling, we need a real-time event publishing and ephemeral GPS telemetry architecture.

## Decision

1. **Socket.IO Framework**: Attached cleanly to the Express HTTP server instance (`server.js`) via `http.createServer(app)`.
2. **Handshake JWT Authentication**: Socket connections require a valid JWT token (`handshake.auth.token` or `Authorization: Bearer <token>`), verifying user identity and account status before granting socket handles.
3. **Strict Order-Scoped Room Authorization (`order:<orderId>`)**:
   - `CUSTOMER`: Authorized only for their own orders (`order.customer === user.id`).
   - `DELIVERY_PARTNER`: Authorized only when assigned to the delivery (`delivery.assignedDriver === user.id`).
   - `RESTAURANT_OWNER`: Authorized only when owning the restaurant attached to the order.
   - `ADMIN`: Authorized for operational monitoring.
4. **Ephemeral Driver Telemetry & Zero Database Write Amplification**:
   - High-frequency GPS updates (`driver:location:update`) are validated server-side (latitude, longitude, active delivery assignment).
   - Telemetry is broadcast directly to `order:<orderId>` room subscribers (`driver:location:updated`) without persisting to MongoDB.
5. **Distributed Rate-Limiting & Throttling**:
   - Driver telemetry emissions are throttled to at most 1 update per 2 seconds per driver.
   - Redis `SET key PX 2000 NX` atomic keys enforce throttling across backend instances, with an in-memory Map fallback if Redis is offline.
   - Excess updates receive a explicit `{ status: "THROTTLED" }` acknowledgment.
6. **Horizontal Scaling via Redis Adapter**:
   - Socket.IO instances use `@socket.io/redis-adapter` backed by `ioredis` pub/sub handles, enabling seamless multi-instance event distribution across clustered server processes.
7. **Server-Authoritative State Synchronization**:
   - Backend order status transitions (`orderService.js` and `deliveryService.js`) emit `order:status:changed` events immediately after successful MongoDB database transaction/save operations.

## Consequences

### Positive
- Zero REST polling overhead for active tracking views.
- Ephemeral location streaming eliminates database write amplification.
- Horizontal scalability ready out-of-the-box via Socket.IO Redis adapter.
- Strict security preventing unauthorized order eavesdropping.

### Negative / Trade-offs
- Requires active WebSocket connection management and client reconnection handling.
- Location telemetry is ephemeral and not stored historically in MongoDB.
