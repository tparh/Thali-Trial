# ADR 0001: Geospatial Delivery Zone Strategy

* **Status**: Accepted
* **Date**: 2026-09-11
* **Author**: Senior Software Architect & Pair Programmer

---

## 1. Context & Problem Statement

For a food delivery platform, when a customer provides a delivery address (represented by geographic coordinates `[longitude, latitude]`), the system must determine which restaurants can deliver to that location.

We need a geospatial querying mechanism in MongoDB that is fast, scalable, and easy to maintain, while keeping the delivery zone calculation decoupled from restaurant catalog browsing, cart validation, and order checkout logic.

---

## 2. Options Considered

### Option A: Fixed Radial Distance (Point + Radius)
Each restaurant record stores a GeoJSON Point location `[longitude, latitude]` and a `deliveryRadiusKm` (e.g. 5.0 km).
* MongoDB uses a `2dsphere` index.
* Queries use spatial distance filters (`$near` or `$geoWithin` with `$centerSphere`).

### Option B: Polygon GeoJSON Custom Delivery Zones
Each restaurant record stores a GeoJSON Polygon mapping exact neighborhood boundaries.
* Queries use `$geoIntersects` to verify if the customer's point lies within the polygon.

---

## 3. Decision & Rationale

We decided to adopt **Option A (Fixed Radial Distance)** for the initial MVP release.

### Rationale:
1. **Engineering Learning Value**: Option A introduces fundamental spatial database index patterns (`2dsphere`), distance calculations, and coordinate validation without overwhelming the early frontend development.
2. **Simplified Owner Experience**: Restaurant owners can specify a simple delivery radius in kilometers during onboarding without needing complex interactive map polygon drawing interfaces.
3. **Decoupled Architecture**: The delivery evaluation logic is encapsulated behind a strict `DeliveryZoneService` interface (`isWithinDeliveryZone(restaurantLocation, deliveryRadius, customerLocation)`). The rest of the system (cart validation, search, checkout) interacts strictly with this service interface.

---

## 4. Known Limitations & Known Consequences

* **Circular Boundary Assumption**: Option A assumes circular delivery coverage. It does not account for real-world physical barriers (e.g., rivers, lakes, highways, or city borders).
* **Distance Calculation Overhead**: While `2dsphere` indexes are highly optimized, querying over millions of points requires proper spatial index management and pagination bounds.

---

## 5. Future Evolution Plan

If product requirements demand custom neighborhood shapes in future iterations, we can replace the internal implementation of `DeliveryZoneService` to query GeoJSON polygons (Option B) **without changing any code** in the `cart`, `checkout`, `orders`, or `frontend` modules.
