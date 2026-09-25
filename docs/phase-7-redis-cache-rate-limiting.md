# Phase 7: Redis, caching, and rate limiting

Redis accelerates public restaurant and menu reads and provides a shared store for rate limits. MongoDB remains the source of truth; Redis is never authoritative for restaurants, menus, orders, payments, or delivery state.

## Cache-aside

Public reads check Redis first, query MongoDB on a miss, then store the successful result with a TTL. Keys are environment scoped as `foodapp:{NODE_ENV}:...`.

| Data | Key shape | TTL |
| --- | --- | --- |
| Restaurant detail | `restaurant:{id}` | 30 minutes |
| Nearby discovery | `restaurants:nearby:{canonical-query}` | 10 minutes |
| Restaurant menus | `restaurant:{id}:menus:{pagination}` | 15 minutes |
| Menu items | `menu:{id}:items:{pagination}` | 15 minutes |

Restaurant writes invalidate detail and relevant nearby keys. Menu writes invalidate the owning restaurant's menu-list keys and relevant item keys. Menu-item writes invalidate the parent menu's item keys. Nearby-pattern invalidation is acceptable for this MVP; a larger deployment may require a more scalable versioning or event-driven strategy.

If Redis is unavailable, cache reads behave as misses and writes/invalidation fail open. Public requests continue from MongoDB.

## Rate limits

| Route | Limit | Identity | Redis outage policy |
| --- | --- | --- | --- |
| `POST /api/v1/auth/login` | 5 / 15 minutes | IP | Fail open |
| `POST /api/v1/auth/register` | 10 / 15 minutes | IP | Fail open |
| `POST /api/v1/payments/initialize` | 20 / minute | authenticated user + IP | Fail closed (503) |
| `POST /api/v1/payments/webhook` | 100 / 5 minutes | IP | Fail closed (503) |

Exceeded limits return the standard error envelope with HTTP 429 and `Retry-After`. Redis is configured by `REDIS_URL`; the default local value is `redis://127.0.0.1:6379`.
