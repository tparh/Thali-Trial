# ADR 0008: Asynchronous Background Processing via BullMQ and Redis

## Status

Accepted

## Context

As the food delivery platform processes orders and payments, performing secondary business actions (such as sending customer email/SMS notifications) synchronously inside HTTP request handlers or payment webhooks introduces latency and risk. An outage in notification infrastructure should not fail database transactions or roll back successful payment confirmations.

## Decision

We introduce an in-process, asynchronous background job system powered by BullMQ using the existing Redis infrastructure.

Key decisions:

1. **Centralized Job Infrastructure**: All queue management (`notification-jobs`), worker processing, and job definitions reside centrally in `backend/src/shared/jobs/`. BullMQ queue names use a clean, colon-free string (`notification-jobs`).
2. **Reuse Existing Redis Infrastructure**: BullMQ connections reuse the configuration parameters defined in `backend/src/config/redisConfig.js` (including environment URL, host, port, username, password, and db) without creating an unauthenticated secondary Redis cluster or connection strategy.
3. **Deterministic Job Idempotency**: Payment notification jobs use a business-derived, deterministic job ID (`notification:order-paid:<orderId>`). Re-triggering payment webhooks or duplicate events within BullMQ's deduplication window will not enqueue duplicate processing jobs.
4. **Finite Exponential Retries & Retention**: Background jobs implement exponential backoff (starting at 1s over 3 finite attempts). Jobs maintain bounded retention settings (`removeOnComplete: 100`, `removeOnFail: 500`) to avoid memory bloat.
5. **Fail-Open Enqueue Semantics**: Payment status updates and database transactions commit *before* background jobs are enqueued. If Redis or BullMQ enqueueing fails, the failure is logged via structured console logging and does not fail or roll back the HTTP/webhook response.
6. **Notification Provider Abstraction**: Notifications are sent via an in-process provider abstraction (`sendNotification`), which logs payloads for the MVP, enabling seamless replacement with external email/SMS providers in the future without altering payment logic.
7. **Deferred Architecture**: Full outbox patterns (database outbox tables) and distributed log streams (e.g. Apache Kafka) are deferred until cross-microservice or multi-region requirements demand them.

## Consequences

- HTTP webhooks and order workflows respond immediately without blocking on external notifications.
- Redis availability is required for worker processing; if Redis is down, enqueue failures are safely logged fail-open.
- Job metrics and state are visible in Redis within defined retention limits.
