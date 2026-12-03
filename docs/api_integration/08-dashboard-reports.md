# 08. Dashboard and Reports

## Status

The dashboard now uses existing backend APIs for operational counts and lists.
Financial aggregates and the reports page remain unavailable because the
backend does not expose a dashboard/reporting API. Demo sales, chart values, and
browser-stored transaction rows are no longer presented as database results.

## Dashboard data sources

| Dashboard data                  | Endpoint                          | Source permissions      |
|:--------------------------------|:----------------------------------|:------------------------|
| Machines and operational status | `GET /api/machines`               | PSA, BA, OM, TE, VW     |
| Product catalog count           | `GET /api/products`               | PSA, BA, OM, TE, IS, VW |
| Active alerts and alert list    | `GET /api/alerts?activeOnly=true` | PSA, BA, OM, TE, IS, VW |
| Open maintenance tickets        | `GET /api/maintenance/tickets`    | PSA, BA, OM, TE         |

The dashboard displays the rows/counts returned by these APIs within the
authenticated user's backend scope. It loads each source independently and
shows request errors instead of substituting fixtures. Ticket data is requested
only for roles authorized by the backend.

These source endpoints do not provide sales analytics. The dashboard does not
show revenue, trends, rankings, or simulated real-time spray data.

## Reports page

There is no backend API for a scoped order ledger, revenue aggregates, refund
and net-revenue totals, product/machine rankings, report filters, or export.
The reports page therefore presents the missing API requirements and does not
render seeded or localStorage-backed rows, charts, audit events, or CSV exports.

The order review queue (`GET /api/review/orders`) contains only orders needing
review and the refund API contains refund records; neither is a substitute for
a complete sales report. Audit logs are a separate security/audit resource and
are not used as business-report data.

## Outstanding reporting API requirements

Financial reporting remains blocked by the absence of an authorized,
brand-scoped reporting API. The required backend contract has not yet been
implemented. That contract requires definitions for gross sales, successful
orders, completed refunds, and net revenue; date boundaries and timezone
behavior; role and brand scope; filters and pagination; product and machine
grouping; and export formats and authorization. Integration tests are also required
before the frontend can present these aggregates as backend results.
