# Phase 4.2 — Admin operations workspace

## Scope

This increment connects the React Material Admin console to the existing booking, fleet and driver administration APIs. It uses the Phase 4.1 session-based authentication client; unsafe requests continue to obtain a CSRF token and send the session cookie.

## Implemented screens

- Operations dashboard: bookings created today, pending confirmations, available vehicles, verified drivers available, and recent bookings. Fleet/driver metrics are shown only to roles authorized to read those resources. Revenue/payment KPIs are intentionally omitted until payment and settlement APIs exist.
- Booking worklists: all, upcoming, in-progress, completed and cancellations, with reference/route/city search and status filtering.
- Booking details: quote snapshot, route, departure, distance/duration, fare, current vehicle allocation and decision reason.
- Booking decisions: find category/city/time-compatible available vehicles, confirm and reserve a vehicle, or reject with a required reason.
- Dispatch: dispatch board and trip monitor worklists; confirmed bookings can load eligible drivers and assign one. Existing assigned trip timestamps are displayed where the trip lifecycle API provides them.
- Fleet inventory: live vehicle list, registration form, operational city/capacity, and allowed status changes. New vehicles remain INACTIVE as enforced by the backend.
- Driver directory/onboarding: create driver accounts, view licence and verification details, verify/reject/suspend/reinstate where the backend allows, and change availability subject to the backend transition rules.

## API contracts used

- `GET /api/v1/admin/bookings`
- `GET /api/v1/admin/bookings/{bookingId}`
- `GET /api/v1/admin/bookings/{bookingId}/available-vehicles?reservedUntilAt=...`
- `POST /api/v1/admin/bookings/{bookingId}/confirm`
- `POST /api/v1/admin/bookings/{bookingId}/reject`
- `GET /api/v1/admin/bookings/{bookingId}/available-drivers`
- `GET /api/v1/admin/bookings/{bookingId}/driver-assignment`
- `POST /api/v1/admin/bookings/{bookingId}/assign-driver`
- `GET /api/v1/admin/fleet/vehicles`
- `POST /api/v1/admin/fleet/vehicles`
- `POST /api/v1/admin/fleet/vehicles/{vehicleId}/status`
- `GET /api/v1/admin/drivers`
- `POST /api/v1/admin/drivers`
- `POST /api/v1/admin/drivers/{driverProfileId}/verification`
- `POST /api/v1/admin/drivers/{driverProfileId}/availability`
- `GET /api/v1/public/fleet/categories`
- `GET /api/v1/public/fleet/categories/{categoryCode}/models`

The category and model catalog response now includes their UUID identifiers (additive JSON fields) so the vehicle-registration form can submit the identifiers required by the fleet API.

## Authorization

- Booking/dispatch endpoints are available to ADMIN, SUPER_ADMIN, FLEET_MANAGER and DISPATCHER.
- Fleet and driver administration endpoints are available to ADMIN, SUPER_ADMIN and FLEET_MANAGER.
- The UI hides fleet/driver administration for dispatcher-only accounts; backend Spring Security remains authoritative.
- No payment, refund, settlement, pricing mutation, customer directory, shift scheduling, live GPS, or vehicle document APIs are invented by this UI. Those menu entries remain follow-on work.

## Local verification

From the repository root:

```powershell
docker compose --env-file .env build cab-booking-api admin-web
docker compose --env-file .env up -d --force-recreate cab-booking-api admin-web
docker compose ps
```

Admin frontend checks:

```powershell
Set-Location frontend/apps/admin-web
npm ci --no-audit --no-fund
npm test
npm run build
```

## Manual test sequence

1. Sign in as ADMIN and verify dashboard metrics/recent bookings load from the API.
2. Open All Bookings, search by reference and route, change status filter, and open booking details.
3. For a future pending booking, set the reservation end, find matching vehicles, confirm, and verify the allocation appears after refresh.
4. Reject another pending booking with a reason of at least five characters; verify the status and reason.
5. Open a confirmed booking, find available drivers, assign a verified/available driver, then refresh the detail and verify the assignment.
6. Register a test vehicle; confirm it starts INACTIVE. Change status to AVAILABLE and verify the list.
7. Create a test driver; verify it begins PENDING/OFFLINE. Verify the driver and change availability; check the directory after refresh.
8. Sign in as DISPATCHER and verify booking/dispatch views work while fleet/driver admin is blocked.
9. Re-test Phase 4.1 session persistence, logout and CUSTOMER/DRIVER role restrictions.

The increment is code-complete only after the frontend tests/build, backend tests/build and these local API-backed scenarios pass. Do not treat this documentation as evidence that user-environment tests have been executed.
