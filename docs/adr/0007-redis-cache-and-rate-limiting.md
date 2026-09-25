# ADR 0007: Redis cache-aside and rate limiting

## Status

Accepted

## Context

The modular monolith has public, read-heavy restaurant and menu endpoints plus security-sensitive authentication and payment endpoints. MongoDB remains authoritative, but repeated reads and unbounded request bursts should not consume unnecessary database capacity.

## Decision

Use one optional Redis client through the shared cache service for cache-aside reads and through the shared rate-limit middleware for fixed-window counters. Cache keys are environment namespaced and use centralized TTLs. Successful restaurant and menu mutations perform targeted invalidation; Redis is never flushed globally.

Caching fails open: Redis loss returns the normal MongoDB response. Authentication limits also fail open to preserve account access during a Redis incident. Payment initialization and webhook limits fail closed with 503 because continuing without abuse protection is unsafe.

## Consequences

Public reads can be served without repeated MongoDB work while retaining MongoDB as the source of truth. Cached data can remain stale until TTL expiry if invalidation cannot reach Redis. Nearby-key pattern invalidation is suitable for the MVP but may need cache versioning or event-driven invalidation at higher scale. Redis availability must be monitored because payment operations intentionally depend on it for rate-limit enforcement.
