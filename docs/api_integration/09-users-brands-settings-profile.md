# 09. Users, Brands, Settings, and Profile

## Scope

This block connects the remaining management screens to the backend APIs that
are currently available. Unsupported settings and profile operations are
identified as unavailable instead of being presented as server-backed.

## User management

The `/users` page uses these endpoints:

| Operation                         | Endpoint                                               |
|:----------------------------------|:-------------------------------------------------------|
| List users in the permitted scope | `GET /api/users`                                       |
| Get a user                        | `GET /api/users/{id}`                                  |
| Create a user                     | `POST /api/users`                                      |
| Create a Brand Admin              | `POST /api/users/brand-admin`                          |
| Update name and email             | `PUT /api/users/{id}`                                  |
| Lock, unlock, or deactivate       | `PATCH /api/users/{id}/lock`, `/unlock`, `/deactivate` |
| Reset another user's password     | `PATCH /api/users/{id}/password`                       |
| Change roles                      | `PATCH /api/users/{id}/roles`                          |

Only Platform Super Admins (PSA) and Brand Admins (BA) can use user-management
operations. BA accounts are restricted to their own brand and cannot manage
PSA or BA accounts or assign roles outside the staff roles. The page uses
numeric backend IDs, never demo IDs. A successful status, password, or role
change may revoke the target account's sessions. Passwords are sent only in
the request body and are not persisted by the frontend.

The page exposes only operations supported by the API. It does not claim to
support custom roles, access-request workflows, bulk updates, phone numbers,
or user audit history.

## Brand management

The `/brands` page uses the backend brand list, create, rename, suspend, and
activate operations. The API response contains only `id`, `name`, and
`status`; the page does not fabricate brand metadata, products, machines,
sales, or revenue.

Although the frontend route may be visible to BA accounts, `BrandService` is
currently restricted to PSA. The page therefore explains the policy and
does not issue brand requests for BA users. Backend authorization remains the
source of truth.

## Settings and audit

There is no centralized settings CRUD API. Platform configuration controls
that previously appeared editable are no longer presented as saved server
settings. The display-language preference remains explicitly browser-local.

The PSA-only audit view uses `GET /api/audit-logs` and its supported target,
severity, date-range, and pagination filters. Entries and details come from
the API; localStorage audit fixtures are not used.

## Profile

The `/profile` page reads the signed-in account using `GET /api/auth/me`.
The backend currently has no self-service profile update, password-change,
two-factor setup, or session/device-management endpoint. Those unsupported
controls have been removed rather than simulated locally. The administrator
password-reset endpoint is not used as a self-service profile operation.

## API clients

The frontend clients are `users-api.ts`, `brands-api.ts`, and `audit-api.ts`.
The profile reuses `getCurrentUser()` from `auth-api.ts`. All calls use the
shared authenticated `api()` helper, and API errors are shown in the relevant
screen.

TypeScript and ESLint checks passed for the block's changed frontend files.
Live end-to-end testing against a running backend has not been performed.
