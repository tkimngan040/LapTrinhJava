# 02. Machine Data Integration

## Overview

The machine list and machine-detail views read machine and slot information
from the backend. Machine records use the numeric database ID for administrative
detail routes and the backend `deviceIdentity` for kiosk routes.

## Integrated endpoints

| Operation                           | Endpoint                              | Response       |
|:------------------------------------|:--------------------------------------|:---------------|
| List machines in the caller's scope | `GET /api/machines`                   | Machine array  |
| Read a machine                      | `GET /api/machines/{id}`              | Machine record |
| Read machine slots                  | `GET /api/machines/{machineId}/slots` | Slot array     |

The machine response includes `id`, `brandId`, `brandName`, `locationId`,
`locationName`, `serialNumber`, `deviceIdentity`, `firmwareVersion`,
`connectionStatus`, and `operatingStatus`. Slot responses include their
database IDs, product association, price, thresholds, spray duration, and
status.

## Frontend implementation

`frontend/src/lib/machines-api.ts` defines typed clients for machine and slot
lookups. The `/machines` page loads its machine list through
`GET /api/machines`. The machine-detail page validates the numeric route ID and
loads machine details and slots through the corresponding endpoints. Links to
administrative details use numeric database IDs. Links to the customer kiosk
use `deviceIdentity`.

The backend filters machine and slot data according to the authenticated
user's permissions and brand scope. The frontend displays API errors rather
than treating fixture data as a successful response.

## Data not supplied by these endpoints

The machine and slot endpoints do not provide street addresses, coordinates,
today's sales or spray totals, remaining bottle volume, chamber temperature,
device event history, or the latest heartbeat timestamp. The detail screen
does not receive these values from these APIs; any values maintained elsewhere
in browser storage or sample presentation are not backend-confirmed machine
data.

## Remaining integration gap

The read operations are connected, but several machine-page controls still
simulate state changes through frontend state or `localStorage`. This includes
power/status changes, slot refill or diagnostic actions, configuration edits,
and related activity records. Although the backend exposes selected machine
and slot write endpoints, these frontend controls are not all wired to them.
Consequently, their displayed success state is not a persisted backend
machine-management result.

Backend read permissions currently include PSA, BA, OM, TE, and VW; IS does
not have machine-read access. Menu visibility and backend policy are not fully
aligned for every role.
