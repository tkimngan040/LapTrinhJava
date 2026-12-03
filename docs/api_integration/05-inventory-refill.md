# 05. Inventory and Bottle Service

## Status

The `/inventory` and `/refill` pages use the backend inventory APIs instead of
fixture data and `localStorage` state. Live end-to-end testing against a running
backend has not been performed.

## API endpoints

| Operation                  | Endpoint                                     |
|:---------------------------|:---------------------------------------------|
| List batches               | `GET /api/inventory/batches`                 |
| Receive a batch            | `POST /api/inventory/batches`                |
| List bottles               | `GET /api/inventory/bottles`                 |
| Register a bottle          | `POST /api/inventory/bottles`                |
| List movements             | `GET /api/inventory/movements`               |
| Filter movements by bottle | `GET /api/inventory/movements?bottleId={id}` |
| Begin slot service         | `PATCH /api/inventory/slots/{id}/service`    |
| Install a bottle           | `POST /api/inventory/slots/{id}/install`     |
| Replace a bottle           | `POST /api/inventory/slots/{id}/replace`     |
| Refill a bottle            | `POST /api/inventory/slots/{id}/refill`      |
| Remove a bottle            | `POST /api/inventory/slots/{id}/remove`      |
| Adjust remaining stock     | `PATCH /api/inventory/bottles/{id}/adjust`   |
| Change bottle status       | `PATCH /api/inventory/bottles/{id}/status`   |

Inventory endpoints require a brand-scoped account with one of the backend roles
PSA, BA, OM, or IS. TE does not have inventory access. The backend remains
responsible for authorization, brand scope, stock validation, slot state, and
product compatibility.

## Frontend implementation

`frontend/src/lib/inventory-api.ts` defines typed batch, bottle, and movement
responses and request helpers for the supported endpoints.

The `/inventory` page loads products, batches, bottles, and movement history
from the API. It supports receiving batches, registering bottles, adjusting
stock for PSA/BA/OM users, and marking bottles damaged or expired. Successful
changes reload the API data; failed requests are shown in the page.

The `/refill` page uses inventory bottle and movement data for service actions.
PSA, BA, and OM users can select machines and slots using the existing machine
APIs. IS users cannot access those machine/slot lookup endpoints, so the page
requires a slot ID obtained from an authorized source. The backend still
validates the submitted slot, brand, and product; the frontend does not claim
that a manually entered ID is valid.

The service API does not expose a readable service-mode state. The page records
that the user began service for a slot only for the current page session and
requires that step before install, replace, refill, or remove actions. Backend
responses and errors remain authoritative.

## Request contracts

```json
{
  "productId": 1,
  "batchNumber": "BATCH-2026-001",
  "quantity": 10,
  "receivedDate": "2026-12-01",
  "expiryDate": "2027-12-01"
}
```

```json
{
  "batchId": 1,
  "bottleCode": "BTL-2026-001",
  "initialQuantityMl": 100
}
```

Install and replace requests use `bottleId` and `initialQuantityMl`. Refill
requests use `quantityMl` and an optional `reason`. Stock adjustment requests
use `remainingQuantityMl` and a required `reason`; status changes accept only
`DAMAGED` or `EXPIRED` with a required `reason`.

The backend enforces positive quantities, valid dates, bottle availability,
slot service mode, and product/brand compatibility. Installation quantity
cannot exceed the available bottle volume, and refilling cannot exceed the
installed bottle's initial baseline.

## Scope and limitations

- The previous scheduled refill-task board, task assignments, checklist, and
  test-spray outcomes had no matching backend endpoints and are not represented
  as persisted actions.
- Product and machine names are loaded from their respective catalog APIs;
  inventory quantities, bottle status, and movement history come from inventory
  endpoints.
- The frontend does not create consumption movements; it displays movements
  recorded by the backend.
- The configured API URL, live authentication, role permissions, and behavior
  against seeded database data remain unverified in an end-to-end environment.
