# Suabhi Cab Booking — Operations Console

The operations console uses the supplied React Material Admin template (React 19, Vite, Material UI and React Router). Its authentication is integrated with the Suabhi Spring Boot identity API.

## Authentication

- Sign in: `POST /api/v1/auth/login`
- Current session: `GET /api/v1/auth/me`
- Sign out: `POST /api/v1/auth/logout`
- The browser uses the backend's server-side HTTP session cookie. Session tokens are not copied into local storage or Authorization headers.
- Unsafe requests first obtain a CSRF token from `GET /api/v1/auth/csrf` and send it as `X-XSRF-TOKEN`.
- Console access is limited to `ADMIN`, `SUPER_ADMIN`, `FLEET_MANAGER` and `DISPATCHER`. Other account roles are rejected by the UI, while the backend remains the authorization boundary for every API.

There is no bundled preview account, public admin registration, social-login shortcut or client-side demo authentication. Create and manage operations identities through the secured backend/administrative process.

## Configuration and local run

Set `VITE_API_BASE_URL` at build time. With Docker Compose, the default is `http://localhost:58080/api/v1`. The console is served at `http://localhost:53001`.

The API must allow the exact console origin in its CORS configuration and must enable credentialed requests. For production, use HTTPS, Secure session/CSRF cookies, HSTS, exact CORS origins and managed secrets. Keep the local Compose services bound to loopback until production hardening is complete.

The supplied React Material Admin template's MIT license notice is retained in `LICENSE.txt`. Operational data screens are delivered in follow-on console increments; template/demo data must never be interpreted as live business records.
