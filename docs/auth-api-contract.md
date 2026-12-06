# Group 1 (FR1) — Auth, Brand, User & Role API Contract

Canonical contract aligned with `docs/rewrite-main/openapi.yaml` and the `rewrite-main` backend foundation.

## Authentication (`/api/auth`)

| Method | Path | Auth | Status | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Public | `200` | Body `{ "username": "...", "password": "..." }` (also accepts `email`). Returns `{ "token", "user" }`. Verifies password before exposing `403 ACCOUNT_LOCKED`, `403 ACCOUNT_DISABLED`, or `403 BRAND_SUSPENDED`. |
| `POST` | `/api/auth/logout` | Bearer JWT | `204` | Increments `users.token_version` to revoke active sessions (FR1.8). |
| `GET` | `/api/auth/me` | Bearer JWT | `200` | Returns fresh `UserSummary`; returns `401 TOKEN_REVOKED` if `tokenVersion` changed or account is not `ACTIVE`. |

## Brands (`/api/brands`)

| Method | Path | Allowed Roles | Status | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/brands` | `PLATFORM_SUPER_ADMIN` | `200` | Lists all brands ordered by ID. |
| `GET` | `/api/brands/{id}` | Any authenticated role | `200` | PSA reads any brand; brand-scoped user reads only own brand (`404` on cross-tenant lookup per BR13). |
| `POST` | `/api/brands` | `PLATFORM_SUPER_ADMIN` | `201` | Body `{ "name", "logoUrl"?, "description"? }`. Unique name (`409 BRAND_NAME_EXISTS`). |
| `PUT` | `/api/brands/{id}` | `PLATFORM_SUPER_ADMIN`, `BRAND_ADMIN` | `200` | BA may update only own brand (`404` on cross-tenant lookup). |
| `PATCH` | `/api/brands/{id}/activate` | `PLATFORM_SUPER_ADMIN` | `200` | Sets `status = ACTIVE`. |
| `PATCH` | `/api/brands/{id}/suspend` | `PLATFORM_SUPER_ADMIN` | `200` | Sets `status = SUSPENDED` (blocks logins for users of that brand). |

## Users (`/api/users`)

| Method | Path | Allowed Roles | Status | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/users` | `PLATFORM_SUPER_ADMIN`, `BRAND_ADMIN` | `200` | Optional `?brandId=`. PSA lists all or filtered; BA sees own brand only (`403 TENANT_ACCESS_DENIED` on foreign `brandId`). |
| `GET` | `/api/users/{id}` | `PLATFORM_SUPER_ADMIN`, `BRAND_ADMIN` | `200` | Cross-tenant lookup returns `404` (BR13). |
| `POST` | `/api/users/brand-admin` | `PLATFORM_SUPER_ADMIN` | `201` | Creates a `BRAND_ADMIN` account bound to an existing `brandId`. |
| `POST` | `/api/users` | `PLATFORM_SUPER_ADMIN`, `BRAND_ADMIN` | `201` | BA is locked to own `brandId` and cannot assign `PLATFORM_SUPER_ADMIN`. |
| `PUT` | `/api/users/{id}` | `PLATFORM_SUPER_ADMIN`, `BRAND_ADMIN` | `200` | Updates `email` and `fullName`. |
| `PATCH` | `/api/users/{id}/lock` | `PLATFORM_SUPER_ADMIN`, `BRAND_ADMIN` | `200` | Sets `status = LOCKED` and increments `tokenVersion` (FR1.8). Cannot lock self. |
| `PATCH` | `/api/users/{id}/unlock` | `PLATFORM_SUPER_ADMIN`, `BRAND_ADMIN` | `200` | Sets `status = ACTIVE`. |
| `PATCH` | `/api/users/{id}/activate` | `PLATFORM_SUPER_ADMIN`, `BRAND_ADMIN` | `200` | Sets `status = ACTIVE`. |
| `PATCH` | `/api/users/{id}/deactivate` | `PLATFORM_SUPER_ADMIN`, `BRAND_ADMIN` | `200` | Sets `status = DISABLED` and increments `tokenVersion` (FR1.8). Cannot disable self. |
| `PATCH` | `/api/users/{id}/password` | Any authenticated role | `200` | Self-service requires valid `currentPassword` (`{ "currentPassword", "newPassword" }`); admin reset accepts `{ "password" }`. Increments `tokenVersion`. |
| `PATCH` | `/api/users/{id}/roles` | `PLATFORM_SUPER_ADMIN`, `BRAND_ADMIN` | `200` | Replaces user roles and increments `tokenVersion` (FR1.8). |

## Roles (`/api/roles`)

| Method | Path | Allowed Roles | Status | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/roles` | `PLATFORM_SUPER_ADMIN`, `BRAND_ADMIN` | `200` | Hides `PLATFORM_SUPER_ADMIN` from `BRAND_ADMIN`. |
| `PUT` | `/api/roles/users/{userId}` | `PLATFORM_SUPER_ADMIN`, `BRAND_ADMIN` | `200` | Alias to replace user roles and revoke existing tokens. |

## Status & Error Conventions

- Brand status: `ACTIVE`, `SUSPENDED`
- User status: `ACTIVE`, `LOCKED`, `DISABLED`
- Roles: `PLATFORM_SUPER_ADMIN`, `BRAND_ADMIN`, `OPERATIONS_MANAGER`, `TECHNICIAN`, `INVENTORY_STAFF`, `VIEWER`, `CUSTOMER`
- Errors follow `ApiErrorResponse` (`timestamp`, `status`, `code`, `message`, optional `fieldErrors`).
