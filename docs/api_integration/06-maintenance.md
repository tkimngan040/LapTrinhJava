# 06. Maintenance Tickets

## Status

The `/maintenance` page now reads and updates backend tickets instead of using
fixture tickets or `localStorage` as the source of truth. Live end-to-end testing
against a running backend has not been performed.

## Available endpoints

| Operation               | Endpoint                                     | Request body                |
|:------------------------|:---------------------------------------------|:----------------------------|
| List tickets            | `GET /api/maintenance/tickets`               | —                           |
| Ticket details          | `GET /api/maintenance/tickets/{id}`          | —                           |
| Create a ticket         | `POST /api/maintenance/tickets`              | `CreateRequest`             |
| Assign a technician     | `PATCH /api/maintenance/tickets/{id}/assign` | `{ "assigneeId": 12 }`      |
| Start service           | `POST /api/maintenance/tickets/{id}/start`   | —                           |
| Record repair result    | `PATCH /api/maintenance/tickets/{id}/repair` | `{ "repairResult": "..." }` |
| Request diagnostic test | `POST /api/maintenance/tickets/{id}/test`    | `{ "slotId": 5 }`           |
| Close a ticket          | `POST /api/maintenance/tickets/{id}/close`   | —                           |

Requests use the shared authenticated API client. The backend scopes ticket and
machine access to the caller's brand.

## Roles and request fields

PSA, BA, OM, and TE can read, create, start, record repairs, request diagnostic
tests, and close tickets. Only PSA, BA, and OM can assign a ticket. A technician
may only act on tickets assigned to them and may only assign themselves when
creating one. An assignee must be an active technician in the ticket's brand.

The create request uses numeric backend IDs:

```json
{
  "machineId": 1,
  "title": "Inspect dispenser",
  "description": "Machine reports a dispensing issue",
  "category": "DISPENSING",
  "priority": "NORMAL",
  "dueAt": "2026-12-10T09:00:00Z",
  "assigneeId": 12
}
```

Supported categories are `REPAIR`, `INSPECTION`, `REFILL`, `LEAK`,
`DISPENSING`, `OFFLINE`, and `OTHER`. Supported priorities are `LOW`, `NORMAL`,
`HIGH`, and `CRITICAL`. `dueAt` must be a future timestamp when provided.

## Frontend integration

`frontend/src/lib/maintenance-api.ts` defines the backend ticket response,
request types, and helpers for all listed operations. The maintenance page
loads tickets and machine data from their APIs. Ticket creation uses machine
IDs from the machine API; assignment uses the technician's numeric user ID.
Actions update the ticket from the API response, and errors are shown in the UI.
The maintenance page route permissions now include the backend-authorized
roles PSA and BA.

The page also loads the selected machine's slots for the diagnostic test. The
test action presents a confirmation because it sends a real diagnostic dispense
command. The frontend does not infer completion; the backend/device result is
shown after the ticket data is refreshed.

## State and safety rules

The normal workflow is create or open a ticket, assign if needed, start service,
record the repair result, request a diagnostic test, wait for a successful
backend result, then close the ticket.

- The backend rejects a repair record until service has started.
- A diagnostic requires a recorded repair, an online machine, a valid slot on
  that machine, and safe door/leak conditions.
- A diagnostic command already in flight cannot be duplicated.
- Closing requires a successful diagnostic after the repair and safe machine
  conditions. The backend also restores the machine's operating state.
- Critical alerts may create or update maintenance tickets automatically; the
  frontend does not create duplicates for those backend events.
- Preventive schedules, checklists, notes, attachments, and an event timeline
  have no corresponding API in this block and are not represented as persisted
  data on the page.
