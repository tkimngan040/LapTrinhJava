# 03. Product Catalog Integration

## Overview

The `/products` page is connected to the backend product catalog for listing,
creation, editing, and status changes. Product catalog data is kept separate
from machine-slot assignments and inventory quantities, which are handled by
their own backend areas.

## Integrated endpoints

| Operation                | Endpoint                          |
|:-------------------------|:----------------------------------|
| List and filter products | `GET /api/products`               |
| Read a product           | `GET /api/products/{id}`          |
| Create a product         | `POST /api/products`              |
| Update a product         | `PUT /api/products/{id}`          |
| Change product status    | `PATCH /api/products/{id}/status` |

Supported list filters include `status`, `keyword`, and `brandId`. Product
records use numeric database IDs. The backend applies authentication and brand
scope to catalog requests.

## Frontend implementation

`frontend/src/lib/products-api.ts` defines typed product responses, request
payloads, and API helpers. The `/products` page loads its catalog from
`GET /api/products` and sends create, update, and status changes to the backend.
Successful UI updates use the API response; API errors are surfaced to the
user. A separate price-only change endpoint exists on the backend, but the
frontend does not currently call it.

The product response contains `id`, `brandId`, `brandName`, `name`,
`description`, `fragranceNotes`, `imageUrl`, `pricePerSpray`, and `status`.
These fields are the backend-backed catalog values used by the page.

## Data boundaries and limitations

The product endpoint does not include SKU, category, concentration, fragrance
family, bottle capacity, retail prices, or machine/slot assignment details.
Those additional presentation fields are not authoritative product API data.
Image upload is also outside this API; the backend stores an `imageUrl`, while
file upload requires a separate storage integration.

Machine-slot product assignment and per-slot price overrides are managed
through catalog/slot APIs, not through the product response. Bottle inventory
and remaining volume are provided by the inventory APIs. Product writes from
the current page do not imply that these separate slot and inventory flows are
fully integrated.

The backend permits PSA, BA, and OM to perform product writes, subject to
brand-scope validation. Product reads are available to PSA, BA, OM, TE, IS,
and VW. Frontend menu visibility does not grant backend access.
