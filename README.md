# Suabhi Cab Booking

Standalone premium cab-booking platform for Pune and Mumbai. This repository has its own application, database, identity store, fleet catalogue and deployment boundary.

## Current implementation

- **Backend:** Java 21, Spring Boot 4.x, Spring Modulith, Spring Security, PostgreSQL 18/PostGIS, Redis and Flyway.
- **Customer website:** original Suabhi Next.js interface with live public fleet catalogue, registration, login, profile management and logout. The copied Rentaly / Designesia demo pages, assets, fonts and vendor scripts are not included in the current customer app.
- **Admin console:** React 19, Vite and Material UI. It uses server-side session login, CSRF protection and operations-role authorization. Phase 4.2 adds live booking worklists, booking decisions, dispatch assignment, fleet inventory and driver administration. The template's MIT license notice is retained at `frontend/apps/admin-web/LICENSE.txt`.
- **Driver app:** separate Next.js PWA starter. Driver self-service screens are not implemented yet.
- **Infrastructure:** Docker Compose for local development; Jenkinsfile for CI/CD. GitHub Actions are intentionally not used.

## Current capabilities

### Backend APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/v1/public/fleet/categories` | List active vehicle categories (includes category UUID) |
| GET | `/api/v1/public/fleet/categories/{categoryCode}/models` | List models for a category (includes model/category UUIDs) |
| GET | `/api/v1/auth/csrf` | Obtain CSRF token |
| POST | `/api/v1/auth/register` | Register a customer |
| POST | `/api/v1/auth/login` | Sign in using a server-side session |
| GET | `/api/v1/auth/me` | Read signed-in identity |
| POST | `/api/v1/auth/logout` | End the session |
| GET/PATCH | `/api/v1/customer/profile` | Read/update customer profile |
| POST | `/api/v1/customer/quotes` | Create an expiring fare quote from a server-calculated route and effective rate card |
| GET | `/api/v1/customer/quotes/{quoteId}` | Read an owned fare quote snapshot |
| POST | `/api/v1/customer/bookings` | Create a booking from an owned, unexpired quote (requires `Idempotency-Key`) |
| GET | `/api/v1/customer/bookings` | List the signed-in customer's bookings |
| GET | `/api/v1/customer/bookings/{bookingId}` | Read one owned booking |
| POST | `/api/v1/customer/bookings/{bookingId}/cancel` | Cancel a booking still pending confirmation |
| GET | `/api/v1/admin/bookings` | Review bookings, optionally filtered by lifecycle status |
| GET | `/api/v1/admin/bookings/{bookingId}` | Review one booking and its vehicle allocation/decision |
| GET | `/api/v1/admin/bookings/{bookingId}/available-vehicles` | Find matching vehicles free for the requested reservation window |
| POST | `/api/v1/admin/bookings/{bookingId}/confirm` | Confirm a pending booking and reserve a vehicle |
| POST | `/api/v1/admin/bookings/{bookingId}/reject` | Reject a pending booking with a recorded reason |
| GET | `/api/v1/admin/bookings/{bookingId}/available-drivers` | Find verified/available drivers for a confirmed booking |
| GET | `/api/v1/admin/bookings/{bookingId}/driver-assignment` | Read a booking's driver assignment/trip timestamps |
| POST | `/api/v1/admin/bookings/{bookingId}/assign-driver` | Assign a verified driver to a confirmed booking |
| GET | `/api/v1/admin/drivers` | List driver profiles |
| POST | `/api/v1/admin/drivers` | Create a driver account/profile |
| POST | `/api/v1/admin/drivers/{driverProfileId}/verification` | Verify, reject, suspend or reinstate a driver as allowed by lifecycle rules |
| POST | `/api/v1/admin/drivers/{driverProfileId}/availability` | Change driver availability as allowed by assignment/verification rules |
| GET | `/api/v1/admin/fleet/vehicles` | List registered vehicles |
| POST | `/api/v1/admin/fleet/vehicles` | Register a vehicle (starts INACTIVE) |
| POST | `/api/v1/admin/fleet/vehicles/{vehicleId}/status` | Change an eligible vehicle's operational status |

Payment collection, refunds, settlement reconciliation, pricing administration, live GPS tracking, customer directory and driver self-service are follow-on capabilities. Customer fare-quote persistence and calculation are implemented behind the journey provider; live route-based quotes return HTTP 503 until a real route/geocoding provider is configured. Account recovery and email verification are also pending.

### Admin console

- The admin console authenticates through `/api/v1/auth/login`, `/api/v1/auth/me` and `/api/v1/auth/logout`.
- Session tokens are not stored in local storage, and no demo credential is bundled.
- Phase 4.2 adds a live operations dashboard, booking search/filter, booking detail/confirmation/rejection, vehicle availability selection, driver assignment, fleet inventory, vehicle registration/status management, and driver onboarding/verification/availability.
- Booking/dispatch access is limited to ADMIN, SUPER_ADMIN, FLEET_MANAGER and DISPATCHER. Fleet and driver administration is limited to ADMIN, SUPER_ADMIN and FLEET_MANAGER.
- Revenue KPIs are not shown until payment/settlement APIs exist. Other menu entries remain follow-on work; they are not represented as live modules.

### Authentication and security baseline

- BCrypt password hashing and server-side HTTP sessions.
- Session ID rotation after successful login.
- CSRF protection for unsafe HTTP methods.
- Customer routes require the CUSTOMER role.
- Booking operations routes require ADMIN, SUPER_ADMIN, FLEET_MANAGER or DISPATCHER; unsafe methods retain CSRF protection.
- Fleet and driver administration routes require ADMIN, SUPER_ADMIN or FLEET_MANAGER.
- Local cookie flags are configured for HTTP development. Production deployment must use HTTPS, Secure cookies, HSTS, exact CORS origins and managed secrets.

## Local Docker setup (Windows)

See [Local Docker on Windows](docs/deployment/local-docker-windows.md).

```powershell
Copy-Item .env.example .env
notepad .env
docker compose --env-file .env config
docker compose --env-file .env up -d --build
docker compose ps
```

### Local service URLs and ports

| Service | URL / host port |
|---|---:|
| Customer website | http://localhost:53000 |
| Admin console | http://localhost:53001 |
| Driver PWA | http://localhost:53002 |
| Spring Boot API | http://localhost:58080 |
| PostgreSQL/PostGIS | 55432 |
| Redis | 56379 |

All host ports are bound to loopback by Docker Compose. Do not expose the local development configuration to a network.

## Architecture direction

Start as a modular monolith. PostgreSQL is the system of record; PostGIS stores location and service-boundary data; Redis is for caching/coordination, not the authoritative booking ledger. Booking confirmation and driver assignment use transactional, database-enforced schedule-conflict prevention. See [Phase 1 architecture](docs/architecture/phase-1-foundation.md), [Phase 2 identity](docs/phase-2-identity.md), [Phase 3 booking management](docs/phase-3-booking-management.md), [Phase 4.1 admin session authentication](docs/phase-4.1-admin-session-auth.md) and [Phase 4.2 admin operations](docs/phase-4.2-admin-operations.md).

## Licensing

The React Material Admin source is accompanied by its MIT license notice, retained in the admin application. The customer-facing app currently contains original Suabhi interface code rather than copied Rentaly / Designesia assets. Verify licensing for any third-party assets added in future changes before redistribution or commercial deployment.
