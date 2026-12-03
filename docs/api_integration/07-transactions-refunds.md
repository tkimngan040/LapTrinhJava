# 07. Order Review and Refunds

## Status

The `/transactions` page now uses backend review-queue and refund APIs. The
backend still has no endpoint for listing all orders, so this page deliberately
does not present a fabricated all-transactions ledger or sales totals. Live
end-to-end testing against a running backend has not been performed.

## Available endpoints

| Operation                                              | Endpoint                               | Access             |
|:-------------------------------------------------------|:---------------------------------------|:-------------------|
| List orders that need review                           | `GET /api/review/orders`               | Authenticated user |
| Resolve an uncertain order                             | `POST /api/review/orders/{id}/resolve` | PSA, BA, OM        |
| Request a refund through the review flow               | `POST /api/review/orders/{id}/refund`  | PSA, BA, OM        |
| Create an idempotent refund request for a failed order | `POST /api/orders/{id}/refunds`        | PSA, BA, OM        |
| List refunds                                           | `GET /api/refunds`                     | PSA, BA, OM        |
| Get refund details                                     | `GET /api/refunds/{id}`                | PSA, BA, OM        |
| Retry a failed refund                                  | `POST /api/refunds/{id}/retry`         | PSA, BA, OM        |
| Record an order review with evidence                   | `POST /api/orders/{id}/review`         | PSA, BA, OM        |

Review and refund data are scoped by the backend to the authenticated user's
brand. The review queue contains only `UNCERTAIN` and `FAILED` orders; it is not
a general order-history endpoint.

## Frontend integration

`frontend/src/lib/transactions-api.ts` defines typed review/refund responses and
helpers for the available endpoints. The `/transactions` page loads the review
queue for authenticated users and loads refund records for PSA, BA, and OM.
It supports:

- Reviewing an `UNCERTAIN` order as `DISPENSED` or `FAILED`, with a required
  note and evidence.
- Submitting an idempotent refund request for an order already confirmed as
  `FAILED`.
- Viewing refund details, refreshing refund status, and retrying a refund only
  after a confirmed `FAILED` result.

The order review action uses the evidence-bearing
`POST /api/orders/{id}/review` endpoint. It records the human decision and does
not send another dispense command. Refund requests are asynchronous; the UI
does not mark an order refunded merely because a request was submitted.
Repeated requests with the same order and reason use the same request key.

## Request contracts

An evidence-bearing order review uses:

```json
{
  "decision": "DISPENSED",
  "note": "Verified from device evidence",
  "evidence": "Technician confirmed the dispense"
}
```

Only `DISPENSED` or `FAILED` are valid decisions for an `UNCERTAIN` order. The
backend requires exactly one completed/timed-out dispense command and rejects a
review while a command is still in flight.

A refund request for a confirmed failed order uses:

```json
{
  "requestKey": "order-123-a1b2c3d4",
  "reason": "Payment captured but dispensing failed"
}
```

The backend validates the idempotency key, order status, payment, amount, and
currency. A retry is permitted only after the backend records a final failed
refund attempt.

## Scope and limitations

- There is no `GET /api/orders` endpoint. Full transaction browsing, date/machine
  filters, and recognized revenue totals require a backend order-list API.
- The page does not load dashboard/localStorage transactions as fallback data.
- Review outcomes do not issue another dispense command. The backend performs
  the state transition and ensures inventory is deducted at most once.
- Refund completion is determined by the backend/provider outcome. Webhook
  signatures and provider secrets are not sent from the browser.
- `POST /api/review/orders/{id}/resolve` and
  `POST /api/review/orders/{id}/refund` are separate review-flow endpoints;
  they are not interchangeable with the evidence-bearing review and
  idempotent refund-request flow used by the page.
