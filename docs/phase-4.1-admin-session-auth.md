# Phase 4.1 — Secure admin session authentication

## Goal

Replace the imported admin template's demo/JWT authentication assumptions with the Suabhi backend's existing server-side HTTP session and CSRF contract. Keep all existing backend identity and authorization rules authoritative.

## API contract

- `POST /api/v1/auth/login` with email/password, after obtaining a CSRF token.
- `GET /api/v1/auth/me` to restore the current session on page load.
- `POST /api/v1/auth/logout` with a fresh CSRF token.
- Unsafe requests send the token returned by `GET /api/v1/auth/csrf` in `X-XSRF-TOKEN` and include credentials.

## Access policy

The admin application accepts only `ADMIN`, `SUPER_ADMIN`, `FLEET_MANAGER` and `DISPATCHER` roles. A successfully authenticated CUSTOMER or DRIVER account is rejected by the console and logged out. API endpoint authorization remains enforced by Spring Security; hiding a route in the frontend is not a security control.

## Security decisions

- Use the backend's HttpSession cookie; do not persist bearer tokens or passwords in local/session storage.
- Use the CSRF token endpoint before login and each unsafe API request.
- Restore identity from `/auth/me` on a hard refresh.
- Remove the old `/auth/signin/local` JWT flow, preview credentials, demo-mode switches, local registration and reset links that are not supported by the current identity API.
- Keep `VITE_API_BASE_URL` as the only admin-specific build-time API setting.

## Delivered in this increment

- CSRF-aware Axios API client with credentialed requests and safe error messages.
- Session-based login/logout and session restoration.
- Operations-role gate for protected routes.
- Header identity sourced from `/auth/me`.
- Removal of demo credentials from the admin Docker build, Compose and environment examples.
- Admin/root README updates.

## Verification

From the repository root in PowerShell:

```powershell
docker compose --env-file .env config
docker compose --env-file .env build admin-web
docker compose --env-file .env up -d --force-recreate admin-web
```

Then verify that:
- An operations account can sign in and survives a page refresh.
- CUSTOMER/DRIVER-only accounts cannot enter the console.
- Invalid credentials show a generic error.
- Sign out invalidates the server session.
- POST login/logout calls include CSRF and session cookies.
- No `VITE_DEMO_*`, preview password or JWT local-storage token remains in the admin authentication path.

The data-backed operations pages are a follow-on slice. Do not treat template/mock rows as real operational records.
