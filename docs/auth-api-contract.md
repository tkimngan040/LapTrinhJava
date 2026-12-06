# Authentication, Authorization & Tenant Isolation Contract

- **Owner:** Kim Tuyền (Group 1 — `SCENT-100`, task `T9.4` / `SCENT-109`)
- **Branch:** `rewrite-main`
- **Applies to:** Groups 2, 3, 4, and 5 for wiring `@PreAuthorize`, JWT handling, and multi-tenant brand isolation.
- **Common error shape:** Defined at the top of [api-contract.md](api-contract.md):
  ```json
  { "timestamp": "2026-12-06T14:00:00Z", "status": 401, "code": "UNAUTHORIZED", "message": "Authentication is required" }
  ```

---

## 1. Three Auth Endpoints

Source: `backend/src/main/java/vn/edu/uth/scentstation/domain/user/controller/AuthController.java` (`@RequestMapping("/api/auth")`)

### 1.1 `POST /api/auth/login` (Public — no Bearer token)

- **Request body** (`LoginRequest.java`):
  ```json
  {
    "email": "admin@scentstation.local",
    "password": "Admin@12345"
  }
  ```
  - `email` (`String`, `@NotBlank`, `@Email`) — trimmed and lowercased server-side.
  - `password` (`String`, `@NotBlank`) — verified against `users.password_hash` (BCrypt).

- **Success response:** `200 OK` (`LoginResponse.java` + `UserResponse.java`):
  ```json
  {
    "accessToken": "eyJhbGciOiJIUzI1NiJ9...",
    "tokenType": "Bearer",
    "expiresIn": 28800,
    "user": {
      "userId": 1,
      "brandId": null,
      "email": "admin@scentstation.local",
      "fullName": "Platform Administrator",
      "status": "ACTIVE",
      "tokenVersion": 0,
      "createdAt": "2026-12-06T09:00:00Z",
      "roles": ["PLATFORM_SUPER_ADMIN"]
    }
  }
  ```
  - `accessToken`: HS256 JWT carrying `sub` (`userId`), `email`, `fullName`, `brandId` (omitted when null), `tokenVersion`, `roles`.
  - `tokenType`: `"Bearer"`.
  - `expiresIn`: token TTL in seconds (`AppProperties.security().jwtExpirationSeconds()`, default `28800`).
  - `user.brandId`: `null` for `PLATFORM_SUPER_ADMIN`; positive brand ID for all brand-scoped accounts.
  - **Note on legacy `api-contract.md`:** On `rewrite-main`, the canonical login request field is `email` (not `username`) and response token field is `accessToken` (not `token`).

### 1.2 `POST /api/auth/logout` (Authenticated — `Authorization: Bearer <accessToken>`)

- **Request body:** None.
- **Success response:** `204 No Content`.
- **Side effects:** Increments `users.token_version` by 1 in PostgreSQL and appends a `LOGOUT` record to `audit_logs`. All previously issued JWTs for this user become invalid immediately.

### 1.3 `GET /api/auth/me` (Authenticated — `Authorization: Bearer <accessToken>`)

- **Request body:** None.
- **Success response:** `200 OK` (`UserResponse.java`):
  ```json
  {
    "userId": 5,
    "brandId": 1,
    "email": "admin@maisonaroma.local",
    "fullName": "Maison Aroma Admin",
    "status": "ACTIVE",
    "tokenVersion": 0,
    "createdAt": "2026-12-06T09:00:00Z",
    "roles": ["BRAND_ADMIN"]
  }
  ```
- Reloads the user and current roles from the database (never trusts client-supplied role/brand headers).

---

## 2. Seven Roles & `@PreAuthorize` Matrix

Source: `backend/src/main/java/vn/edu/uth/scentstation/security/Roles.java` (lines 5–11)

`JwtAuthenticationFilter` maps each role string `X` in the JWT to Spring Security authority `ROLE_X`, so controllers use standard `hasRole('...')` / `hasAnyRole(...)` **without** the `ROLE_` prefix.

| Role constant | Code | Tenant scope | Read vs Write summary |
|---|---|---|---|
| `PLATFORM_SUPER_ADMIN` | `PSA` | Global (`brandId == null`) | **Full read/write** across all brands: brands, users, roles, catalog, machines, orders/review/refunds, inventory, alerts, maintenance, reports, and **exclusive access** to `GET /api/audit-logs`. |
| `BRAND_ADMIN` | `BA` | Own `brandId` | **Read/write** within own brand: own brand profile, brand users/roles (cannot assign `PLATFORM_SUPER_ADMIN`), products, campaigns, locations, machines/slots, inventory, alerts, maintenance, review/refunds, reports. |
| `OPERATIONS_MANAGER` | `OM` | Own `brandId` | **Read/write** operational domains within own brand: machines/slots status & pricing, inventory/refill/adjustments, alerts, maintenance dispatch, `UNCERTAIN` order review & refund requests, dashboard/reports. Also **writes products**, including `PATCH /api/products/{id}/price`. **Read-only** on brands. |
| `TECHNICIAN` | `TE` | Own `brandId` | **Write** on maintenance tickets (start, repair, diagnostic test, close), alert acknowledge/resolve, and assigned refill/slot service. **Read-only** on machines/slots/alerts. Cannot write products, users, brands, or refunds. |
| `INVENTORY_STAFF` | `IS` | Own `brandId` | **Write** on inventory batches, bottles, slot install/refill/replace/remove, bottle status (`DAMAGED`/`EXPIRED`), and manual stock adjustment — see open issue A. **Read** on products/machines/alerts, and may acknowledge an alert but not assign, resolve or reopen one. Cannot perform refunds or user/brand admin. |
| `VIEWER` | `VW` | Own `brandId` | **Strictly READ-ONLY** on dashboard, reports, review queue, alerts, and own `/api/auth/me`. **Never** allowed on any `POST`, `PUT`, `PATCH`, or `DELETE` business endpoint. |
| `CUSTOMER` | `CU` | Anonymous at Kiosk | **No portal JWT.** Accesses only public `/api/kiosk/**` endpoints (menu, create order, poll status, cancel). Never allowed on `/api/users`, `/api/brands`, `/api/inventory`, etc. |

### Ready-to-copy `@PreAuthorize` rules for Groups 2–5

| Domain / Operation | Recommended `@PreAuthorize` |
|---|---|
| **Read-only authenticated endpoints** (own brand or PSA): e.g., `GET /api/products`, `GET /api/machines`, `GET /api/alerts`, `GET /api/review/orders`, `GET /api/dashboard/summary`, `GET /api/reports/**` | `@PreAuthorize("isAuthenticated()")` *(plus tenant brand filter in Service)* |
| **Group 2 — Write Products / Locations / Machines / Slots** | `@PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER')")` — this is what `ProductController` already uses for create, update, status and price |
| **Group 2 — Write Campaigns** (`POST /api/campaigns`, `PATCH /api/campaigns/{id}/status`) | `@PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN')")` — a campaign changes what a customer is charged, so it is deliberately narrower than product editing |
| **Group 3 — Read Orders (`GET /api/orders/**`)** | `@PreAuthorize("isAuthenticated()")` *(public kiosk uses `/api/kiosk/**`)* |
| **Group 4 — Write Inventory Batches / Bottles / Refill / Replace** | `@PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','INVENTORY_STAFF')")` |
| **Group 4 — Manual Stock Adjustment (`PATCH /api/inventory/bottles/{id}/adjust`)** | `@PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','INVENTORY_STAFF')")` — what the code does today; see open issue A before copying it |
| **Group 4 — Alert `acknowledge`** (`PATCH /api/alerts/{id}/acknowledge`) | `@PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','TECHNICIAN','INVENTORY_STAFF')")` |
| **Group 4 — Alert `assign`** (`PATCH /api/alerts/{id}/assign`) | `@PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER')")` — only a manager dispatches work |
| **Group 4 — Alert `resolve` / `reopen`** | `@PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','TECHNICIAN')")` — a technician closes an alert, inventory staff does not |
| **Group 4 — Maintenance Create / Assign** | `@PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER')")` |
| **Group 4 — Maintenance Execute (`start`, `repair`, `test`, `close`)** | `@PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','TECHNICIAN')")` |
| **Group 5 — Resolve `UNCERTAIN` Review & Request/Retry Refunds** | `@PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER')")` |
| **Group 5 — Search Audit Logs (`GET /api/audit-logs`)** | `@PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")` |

---

## 3. Public vs Authenticated Routes (`SecurityConfig.java`)

Source: `backend/src/main/java/vn/edu/uth/scentstation/security/SecurityConfig.java` (lines 48–55)

| Rule | Paths | Reason |
|---|---|---|
| `permitAll()` | `/actuator/health`, `/api/foundation/info` | Liveness and foundation smoke checks require no user session. |
| `permitAll()` | `/api/auth/login` | Entry point to exchange email + password for a JWT. |
| `permitAll()` | `/api/kiosk/**` | **Customers standing at a physical/web kiosk do not log in.** The tenant (`brand_id`) is derived server-side from the machine's `deviceId` in the database, never from a browser claim. |
| `permitAll()` | `/api/payments/webhook`, `/api/refunds/webhook` | **External payment/refund providers do not hold user JWTs.** These endpoints are NOT "unsecured" — they authenticate every request by verifying the **HMAC-SHA256 `signature`** using `CommandSigner` and the shared webhook secret (`AppProperties.payment().webhookSecret()`). Invalid signatures are rejected immediately with `401 INVALID_WEBHOOK_SIGNATURE` (`PaymentService.java:178`). |
| `authenticated()` | `/api/**` | Every other API route requires a valid, non-revoked Bearer JWT. Missing/invalid/revoked token returns `401 UNAUTHORIZED`; insufficient role returns `403 FORBIDDEN`. |
| `denyAll()` | `anyRequest()` | Anything outside `/api/**` and `/actuator/health` is denied by default. |

---

## 4. Auth Error Codes

Source: `backend/src/main/java/vn/edu/uth/scentstation/domain/user/service/AuthService.java` and `SecurityConfig.java`

All errors follow the standard `ApiErrorResponse` JSON shape documented in [api-contract.md](api-contract.md).

| Error `code` | HTTP Status | Where thrown | When it happens |
|---|---|---|---|
| `INVALID_CREDENTIALS` | `401` | `AuthService.java:67, 77` | Email does not exist, or BCrypt password does not match. Both cases return the same code and message — but see open issue B: a locked or disabled account answers differently, and does so before the password is checked. |
| `ACCOUNT_LOCKED` | `403` | `AuthService.java:70` | User exists with `status = "LOCKED"` (locked by admin / security policy). Checked **before** the password, so this answer does not mean the password was correct. |
| `ACCOUNT_DISABLED` | `403` | `AuthService.java:73` | User exists with any status other than `"ACTIVE"` or `"LOCKED"` (e.g. `"INACTIVE"` / `"DISABLED"`). Also checked before the password. |
| `BRAND_NOT_FOUND` | `403` | `AuthService.java:82` | User has a non-null `brand_id` whose row is missing in `brands`. |
| `BRAND_SUSPENDED` | `403` | `AuthService.java:84` | User belongs to a brand whose `status = "SUSPENDED"`. |
| `USER_NOT_FOUND` | `404` | `AuthService.java:132, 158` | Authenticated `actor.userId()` from JWT no longer exists in `users` during `/logout` or `/me`. |
| `UNAUTHORIZED` | `401` | `SecurityConfig.java:60` / `TenantContext.java:37` | Missing, expired, malformed, or revoked Bearer JWT (`tokenVersion` mismatch or inactive user). |
| `FORBIDDEN` | `403` | `SecurityConfig.java:63` / `@PreAuthorize` | Authenticated user lacks the required role or violates tenant brand isolation (`TENANT_ACCESS_DENIED`). |

---

## 5. Stateless Token Revocation via `tokenVersion`

Sources:
- `AuthService.java` (`logout`, lines 130–153)
- `UserService.java` (lock, deactivate, changePassword) & `RoleService.java` (role reassignment)
- `JwtAuthenticationFilter.java` (`isTokenActive`, lines 74–86)
- Test: `AuthServiceTest.logoutIncrementsTokenVersionToInvalidateOldJwts`

**How it works without a Redis/in-memory blacklist:**
1. Every `users` row has an integer `token_version` column (default `0`).
2. When `AuthService.login()` mints a JWT, it embeds `tokenVersion` inside the signed JWT claims.
3. When `POST /api/auth/logout` is called (or when an admin locks/deactivates the user, resets their password, or changes their roles), the backend atomically increments `users.token_version = token_version + 1` in PostgreSQL.
4. On every incoming request with a Bearer token, `JwtAuthenticationFilter.isTokenActive(user)` loads the user from `UserRepository` and verifies:
   ```java
   "ACTIVE".equals(dbUser.getStatus())
           && Objects.equals(dbUser.getTokenVersion(), user.tokenVersion())
   ```
5. If the DB's `token_version` no longer matches the JWT's `tokenVersion` (or the account is no longer `ACTIVE`), the filter does **not** populate `SecurityContextHolder`, so Spring Security immediately rejects the request with `401 UNAUTHORIZED`.

**Rule for Groups 2–5:** Never cache `AuthenticatedUser`, roles, or `brandId` in static fields or long-lived caches across requests — always read `TenantContext.requireUser()` per request so revocations and role changes take effect immediately.

---

## 6. Multi-Tenant Brand Isolation (`TenantContext`)

Sources:
- `backend/src/main/java/vn/edu/uth/scentstation/security/TenantContext.java`
- `backend/src/main/java/vn/edu/uth/scentstation/security/AuthenticatedUser.java`
- Test: `AuthServiceTest.enforcesStrictBrandAVsBrandBTenantIsolation`

**What `TenantContext.requireUser()` returns:**
- Returns an immutable `AuthenticatedUser(Long userId, Long brandId, String email, String fullName, int tokenVersion, Set<String> roles)`, or throws `401 UNAUTHORIZED` if unauthenticated.
- Helper `actor.isPlatformAdmin()` returns `true` **only when `brandId == null && roles.contains("PLATFORM_SUPER_ADMIN")`**.
- `PLATFORM_SUPER_ADMIN` can operate across all brands (or filter by an optional `brandId` query parameter).
- Every other role (`BA`, `OM`, `TE`, `IS`, `VW`) **must** have a non-null `brandId` and **must** be restricted strictly to rows whose `brand_id` equals `actor.brandId()`. Never trust a `brandId` sent in a request body or query param from a non-PSA user.

**Standard service pattern**, copied verbatim from
`domain/catalog/service/LocationService.java` lines 54–62:
```java
AuthenticatedUser actor = TenantContext.requireUser();
Location location = locationRepository.findById(locationId)
        .orElseThrow(() -> ApiException.notFound("LOCATION_NOT_FOUND", "Location not found: " + locationId));
if (!actor.isPlatformAdmin()) {
    Long tenantBrandId = requireTenantBrandId(actor);
    if (!tenantBrandId.equals(location.getBrandId())) {
        throw ApiException.forbidden("TENANT_ACCESS_DENIED", "Cannot access location of another brand");
    }
}
```

Copy this shape, not a shorter one. The nested form matters: the helper

```java
private Long requireTenantBrandId(AuthenticatedUser actor) {
    if (actor.brandId() == null) {
        throw ApiException.forbidden("TENANT_REQUIRED", "User is not associated with a brand");
    }
    return actor.brandId();
}
```

rejects a non-platform user that has no `brandId` at all. A flatter version such
as `!actor.isPlatformAdmin() && !Objects.equals(actor.brandId(), row.getBrandId())`
looks equivalent and is not: when both sides are null it evaluates to false and
**grants access**. Keep the null check explicit.
*(For `List` endpoints, query by `actor.brandId()` directly for non-PSA users so records from Brand B are never loaded or leaked to Brand A.)*

---

## 7. Open Issues — the team decides, not this document

Two places where the code and the intended rule disagree. Both are recorded
here rather than quietly documented one way, because either answer changes
somebody's code.

### Issue A — `INVENTORY_STAFF` can adjust recorded stock

`InventoryController.java:113` allows `INVENTORY_STAFF` on
`PATCH /api/inventory/bottles/{id}/adjust`, so the person who physically
handles the bottles can also change the quantity the system believes is in
them. That removes the separation between handling stock and recording it: a
discrepancy can be made to disappear instead of surfacing.

Functional requirement 12 asks the system to reconcile estimated inventory
against sensor measurements, which only works if the estimate cannot be edited
by the same person it measures.

- **Option 1** — drop `INVENTORY_STAFF` from line 113, leaving PSA / BA / OM.
  Refill, install, replace and remove stay open to inventory staff; only the
  manual adjustment closes. Owner: Tra My (Group 4).
- **Option 2** — keep it and note the accepted risk in the report, relying on
  the audit log for after-the-fact detection.

Until this is decided, the table in section 2 states what the code does today.

### Issue B — login reveals whether an email exists

`AuthService.login()` runs its checks in this order:

1. look the user up — absent → `401 INVALID_CREDENTIALS`
2. `status == LOCKED` → `403 ACCOUNT_LOCKED`
3. `status != ACTIVE` → `403 ACCOUNT_DISABLED`
4. **then** verify the password → `401 INVALID_CREDENTIALS`

Because steps 2 and 3 come before step 4, submitting any password against a
locked account returns `403 ACCOUNT_LOCKED`, while the same password against an
unknown address returns `401 INVALID_CREDENTIALS`. The two answers differ, so an
attacker can enumerate which addresses are registered and read their account
status without ever guessing a password.

- **Option 1** — move the password check above the status checks, so a wrong
  password always returns `401 INVALID_CREDENTIALS` whatever the account state.
  One block move in `AuthService.login()`, plus a test asserting that a wrong
  password against a locked account returns 401 rather than 403. Owner:
  Kim Tuyen (Group 1).
- **Option 2** — accept it and say so in the report. Defensible for a kiosk
  back office on a private network, but it should be a stated decision rather
  than an accident of ordering.

The current wording in section 4 describes the behaviour as it stands.
