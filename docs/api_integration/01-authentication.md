# 01. Authentication and Session Integration

## Overview

The frontend authentication flow is connected to the backend login, current
user, and logout endpoints. API requests use the shared authenticated client in
`frontend/src/lib/api.ts`.

## Integrated endpoints

| Operation                  | Endpoint                | Frontend behavior                                                    |
|:---------------------------|:------------------------|:---------------------------------------------------------------------|
| Sign in                    | `POST /api/auth/login`  | Sends the email as `username` and stores the returned token and user |
| Verify the current session | `GET /api/auth/me`      | Loads the authenticated user and role when the portal opens          |
| Sign out                   | `POST /api/auth/logout` | Requests backend logout and clears the browser session               |

The backend login contract uses `username` for an email address:

```json
{
  "username": "admin@scentstation.local",
  "password": "Admin@12345"
}
```

The account above is a development seed account. Its availability depends on
the configured database.

## Frontend implementation

`frontend/src/lib/auth-api.ts` implements the login, current-user, and logout
requests. Backend role names are normalized to the short role codes used by
the portal, such as `PLATFORM_SUPER_ADMIN` to `PSA`.

The login page stores the access token and user data in `sessionStorage`.
When “Remember me” is selected, it also stores the session data in
`localStorage`; otherwise, remembered data is removed. The portal layout
validates the token through `/api/auth/me` before rendering authenticated
content. A failed or expired session returns the user to the login page.

Logout attempts the backend endpoint and clears the frontend session even if
the backend is unreachable. The login page also retains a frontend-generated
security activity record; this browser-side record is not a backend audit log.

## Current limitations

- The backend login flow does not currently implement two-factor
  authentication. Any OTP behavior elsewhere in the interface is not a
  backend-verified security factor.
- No self-service password recovery endpoint is available. The separate
  forgot-password screen is not equivalent to a backend password reset.
- Mock login remains available only when `NEXT_PUBLIC_USE_MOCKS=true`. Normal
  API operation uses the backend login endpoint.
- Persistent browser storage is used only for the optional remembered session;
  it does not replace backend token validation or authorization.
