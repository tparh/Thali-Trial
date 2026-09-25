# ADR 0002: Menu Customization & Variant Modeling Strategy

* **Status**: Accepted
* **Date**: 2026-09-11
* **Author**: Senior Software Architect & Pair Programmer

---

## 1. Context & Problem Statement

Food items frequently have customizable options (e.g. Pizza size, Extra Toppings). We need a menu data model that allows restaurant owners to define customizations and enables customers to customize items when adding to cart.

The system must recalculate prices authoritatively on the server during checkout without introducing overly complex nested option trees.

---

## 2. Options Considered

### Option A: Flat Items Only
No customization options. Fixed base price per item.

### Option B: Single-Level Customization Groups (Variants & Addon Groups)
* **Variant Group** (Optional, Mutually Exclusive): Pick exactly 1 option (e.g. Size: Small, Medium, Large).
* **Addon Groups** (Zero or More, Multi-Select): Pick 0 or more options (e.g. Extra Cheese, Extra Sauce).

### Option C: Multi-Nested Recurrent Option Trees
Deeply nested, conditional customization trees (e.g. "If Size=Large then allow Crust Type which unlocks Cheese Blend...").

---

## 3. Decision & Rationale

We adopted **Option B (Single-Level Customization Groups)** for the MVP.

### Rationale:
1. **Realistic Product Experience**: Mirrors production apps like Swiggy/Zomato.
2. **Authoritative Pricing**: Forces the backend to validate variant selection and calculate `itemPrice = variantPrice + sum(selectedAddonPrices)` on the server.
3. **Immutability via Snapshotting**: Selected options and their exact prices are snapshotted into cart items and immutable order records.
4. **Avoids Premature UI Complexity**: Eliminates the need to construct recursive form builders for the MVP.
