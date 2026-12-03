# 04. Alert Integration

## Overview

The `/alerts` page is connected to the backend alert list and supported alert
actions. Backend responses are the source of truth for alert records and
workflow state.

## Integrated endpoints

| Operation                              | Endpoint                             | Request                |
|:---------------------------------------|:-------------------------------------|:-----------------------|
| List active alerts                     | `GET /api/alerts?activeOnly=true`    | —                      |
| List alerts including resolved records | `GET /api/alerts?activeOnly=false`   | —                      |
| Acknowledge an alert                   | `PATCH /api/alerts/{id}/acknowledge` | —                      |
| Assign an alert                        | `PATCH /api/alerts/{id}/assign`      | `{ "assigneeId": 12 }` |
| Resolve an alert                       | `PATCH /api/alerts/{id}/resolve`     | `{ "reason": "..." }`  |
| Reopen an alert                        | `PATCH /api/alerts/{id}/reopen`      | `{ "reason": "..." }`  |

All alert endpoints require a JWT, and the backend applies the caller's brand
and account scope.

## Authorization and workflow

Backend read access is available to PSA, BA, OM, TE, IS, and VW. Acknowledge is
available to PSA, BA, OM, TE, and IS. Assignment is available to PSA, BA, and
OM. Resolve and reopen are available to PSA, BA, OM, and TE.

Assignment requires an active staff member in the relevant brand with an
eligible role. Low-stock alerts can be assigned to Inventory Staff. Resolution
of a critical alert may be rejected while its underlying condition remains
active or a related maintenance ticket remains open. Reopening requires a
reason, and the backend prevents duplicate active incidents.

The role specification and frontend menu differ: the current menu does not
show `/alerts` to PSA and BA, although the specification lists access for both.
This remains a menu-policy discrepancy; backend authorization is authoritative.

## Frontend implementation

`frontend/src/lib/alerts-api.ts` defines the response type and API methods.
`frontend/src/app/(portal)/alerts/page.tsx` loads records using
`GET /api/alerts?activeOnly=false` and applies its time, status, severity, and
type filters to the backend response.

The page submits backend numeric IDs for acknowledge, assign, resolve, and
reopen operations. It updates displayed state from successful API responses
and surfaces API errors, including authorization failures. Alert fixtures and
localStorage records are not used as the page's data source.

The API response does not include brand/product names, machine locations, or
a complete event history. The page displays only available response fields;
its history view is limited to timestamps returned by the API. Local machine
recovery, inventory-recovery, and fabricated maintenance-ticket actions were
removed. When an alert includes a `maintenanceTicketId`, the page links to
`/maintenance`.

## Validation status

TypeScript and ESLint were run on the alert integration files. Live end-to-end
testing against a running backend has not been performed.
