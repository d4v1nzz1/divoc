# DIVOC · Project Overview

Operations adds a Cotizaciones workspace for proposals before reservations: quantity-based passenger intake, multiple segments, existing quote pricing, versioned PDF/email, rejection, duplication and conversion on acceptance. Existing reservation quotes remain accessible in their services. See docs/COTIZACIONES.md.


## What It Is

DIVOC is a digital operations ecosystem for Comercializadora DIVOC, S.A. de C.V., a Mexican
executive transportation company based in Ciudad Juárez, Chihuahua. The system replaces a
fully manual, WhatsApp-based operation with a centralized platform while preserving existing
client communication channels.

## Who It Serves

| User | Role | Primary Surface |
|------|------|-----------------|
| **Lic. Janeth Esparza** | Director General | divochub.com — live dashboard, strategic KPIs |
| **Beatriz Guzmán** | Sales / Negotiation | divochub.com — client module |
| **Ilich Álvarez** | Operations Coordinator | divochub.com — reservations + assignment |
| **Mariana** | Reservations + Billing | divochub.com — reservations + CxC |
| **Jonathan Saucedo** | Accounting | divochub.com — payments module |
| **Corporate Clients** | External | midivoc.com (Fase 2) |
| **General Public** | External prospects | cdivoc.com — booking form |
| **Passengers with an assigned trip** | External | pasajero.cdivoc.com — temporary trip link |

## Goals

1. Give Janeth a live dashboard: daily revenue, active trips, real-time KPIs.
2. Centralize all reservations (replacing 6 WhatsApp groups + Outlook Calendar + Excel).
3. Provide full traceability of corporate billing (CxC): pending invoices, aging, credit terms.
4. Create a modern public presence at cdivoc.com to capture new clients.
5. Professionalize the client relationship for corporate accounts (midivoc.com, Fase 2).
6. Keep all data under DIVOC's sovereign control — no vendor lock-in.

## Core User Flows

### Public Prospect (cdivoc.com)
1. Visits cdivoc.com.
2. Browses services and coverage area (Juárez ↔ El Paso).
3. Fills reservation request form (Zod-validated).
4. Receives confirmation screen.
5. Request appears in divochub.com with a **WEB** badge.

### Operations Team (divochub.com)
1. Signs in with email + password.
2. Sees dashboard: today's trips, revenue, active drivers.
3. Processes pending reservations (confirm → assign driver + vehicle → track).
4. Tracks the granular operational journey and its immutable event timeline.
5. Selects the payment method for each direct-payment segment in **Cierre y documentos** before
   publishing its quote, or records a 50%/100% prepayment before the trip; Jonathan reconciles
   every receipt against the final service and invoice.
6. Manages corporate client accounts: invoices, credit, aging.

### Driver Journey (drivoc.com)
1. Receives an assigned trip and opens its details.
2. Advances through: assigned, on the way to pickup, passenger on board and in transit.
3. Can enter and leave waiting time repeatedly while the trip is in progress.
4. Moves to finishing and, for direct payment, registers the tip, optionally changes the actual
   payment method at the passenger's request, and confirms collection.
5. The server derives the collectible fare from the accepted quote line plus registered Waiting
   Time. The quote preserves the agreed method; the receipt stores the actual method and an
   immutable event records any change. The driver cannot enter the fare.

### Real-time Coordination
- New reservation appears instantly in divochub.com via Socket.io (no page refresh).
- Dashboard KPIs update live as trips start and complete.
- Driver status changes are reflected immediately in the assignment module.

## Features

### Authentication & Authorization
- Email + password login with JWT (15-min access token + 7-day httpOnly refresh token).
- Roles: `admin`, `ops`, `driver` (future), `client` (Fase 2).
- Full audit log of every login, logout, and critical action.

### Reservations (core of the business)
- CRUD with status machine: `pending → confirmed → assigned → in_progress → completed`.
- Separate granular operational state for Driver and Ops:
  `assigned → en_route_pickup → passenger_on_board → in_transit ↔ waiting → finishing → completed`.
- Immutable `reservation_events` timeline for creation, assignments/reassignments, schedule and
  destination changes, every operational transition, cancellations/no-show and financial close.
- Soft-delete for cancellations with reason.
- Channel tracking: `web`, `whatsapp`, `phone`, `email`, `in_person`.
- WEB badge for public-form requests.
- Driver + vehicle assignment with availability check.
- Filters by status, date range, client, driver, channel.

### Fleet Management
- CRUD for vehicles with status: `available`, `in_service`, `maintenance`, `inactive`.
- Unique plate validation.
- Passenger capacity respected in assignment.
- Patrimonial interventions reference the same vehicle record and automatically block or
  release operational availability.
- A single performance log unifies fuel loads, odometer readings and their related operational
  services per vehicle; authoritative calculations and the current odometer are committed atomically.

### Drivers
- CRUD with status: `available`, `busy`, `off_duty`, `vacation`, `inactive`.
- License + expiry tracking.
- Modality: `commission`, `salary`, `mixed`.
- Quick status toggle (Ilich's key workflow).

### Corporate Clients (CxC)
- CRUD with RFC validation (Mexican format).
- Configurable credit terms per client (credit_days, credit_limit).
- Account statement with aging.
- Payment schemes: CxC, direct collection, courtesy, 50% prepayment and 100% prepayment.
- Prepayment requests are commercial, not fiscal; each receipt remains immutable and is applied
  to final passenger charges without being counted twice as revenue or CxC.
- Fiscal treatment is explicit: partial payment for a determined operation, or tax advance when
  the operation is not yet determined. DIVOC references the external Advans/PAC document.

### Dashboard (live, Janeth's primary view)
- Today's revenue, trips count, fleet occupancy.
- Weekly / monthly comparisons.
- Recent events timeline.
- Real-time updates via Socket.io (no manual refresh).

### Audit Logs (contractual obligation)
- Immutable append-only log in `audit_logs` table.
- Captures: login, logout, login failures, reservation mutations, payment records,
  client/credit changes, admin access.
- Admin-only endpoint with filters.
- Minimum 5-year retention (confidentiality clause).

### Public Service Catalog
- `GET /api/public/services` feeds cdivoc.com services page.
- Managed from admin module via `service_catalog` table.

### Temporary Passenger Trip Link
- An assigned reservation receives a 64-character token that expires 48 hours after its scheduled time.
- The passenger can view trip status, route, assigned driver and vehicle without creating an account.
- Route-change requests are appended to the reservation notes, audited and emitted to the operations panel.
- This extension is implemented but is not an acceptance criterion for Hito 3.

## Scope

### In Scope (Hito 3 / Fase 1)
- `cdivoc.com` — landing, services, coverage, contact, booking form
- `divochub.com` — auth, dashboard, reservations, fleet, drivers, clients
- `divoc-api` — all backend endpoints, Socket.io, audit logs
- Full Docker stack running in production on Hetzner
- PostgreSQL schema, versioned migrations, automated daily backups
- Operational documentation (runbook, user manual)

### In Scope (Fase 2, after Hito 3)
- `midivoc.com` — corporate client portal (self-service account view, balance, trip history)
- `drivoc.com` (`apps/divoc-drivers`) — dedicated driver workstation:
  - Login with `driver` role account
  - Today's trips: list ordered by time, clean and scannable
  - Trip detail: passenger name, pickup, dropoff, notes, assigned vehicle
  - Status control with one primary action per step; dedicated waiting/resume and finish actions
  - Upcoming schedule: next 7 days of assigned trips
  - My profile: personal info, license status, document alerts (read-only)
  - Real-time notifications via Socket.io `/driver` namespace: new assignments, cancellations
  - Mobile-first, offline-tolerant UI — designed for a driver behind the wheel, not a desk
- Advanced reporting and exports (ops module addition)

### Out of Scope
- CFDI electronic invoice issuance (uses Advans externally — system references, not issues)
- Payment gateway integrations (Zettle is manual terminal, not API)
- Native mobile apps
- Historical data migration from Excel / WhatsApp
- Graphic design, photography, branding assets (client provides)
- SMS or email-blast campaigns

## Success Criteria (Hito 3)

1. Janeth logs into divochub.com and navigates all modules without error.
2. A public reservation via cdivoc.com appears in divochub.com with WEB badge.
3. Dashboard updates live when someone makes changes (Socket.io validated).
4. At least one full DIVOC workday processed entirely through the system.
5. All checklist items in `docs/HITO_3_CHECKLIST.md` marked complete.
6. Janeth signs the Acta de Aceptación (Anexo D).

## Current Operations (What the System Replaces)

DIVOC currently runs entirely on manual, conversational tooling:
- **6 WhatsApp Business groups** for different operational flows
- **Outlook Calendar** as the only shared "source of truth" for scheduling
- **Personal, unshared Excel files** per team member
- **Advans** for CFDI issuance (external; system references invoices, never issues them)
- **Zettle** as card payment terminal (manual; no API integration)

**Implication:** Every feature we build is new to the team. UX must be self-explanatory.
The system complements WhatsApp — it does not replace it. Clients are accustomed to WhatsApp.

## Geography

- **Primary origin:** Ciudad Juárez, Chihuahua, México
- **Primary destination:** El Paso, Texas, USA
- **Border crossings:** Puente Libre / Puente Internacional Córdova de las Américas / Puente Zaragoza
- **Local services:** within Ciudad Juárez
- **Special services:** events in El Paso, airports (CJS Abraham González · ELP El Paso International)

## What DIVOC Does NOT Want

1. **No abandoning WhatsApp** — clients are accustomed; system must complement, not replace.
2. **No long-term dependency on external vendors** — homelab migration planned in 12–36 months.
3. **No complex tool training** — UX must be self-explanatory for a 6-person non-technical team.
4. **No loss of data sovereignty** — all data under DIVOC's control at all times.
5. **No mobile app** — web responsive only; no native iOS/Android in this contract.

## Operational Constraints

These are known friction points from the current workflow. Each one has a specific implication
for how we build features:

| Person | Constraint | Design implication |
|--------|-----------|-------------------|
| **Mariana** | Takes reservations via WhatsApp; sometimes misses fields | Booking form validates all critical fields server-side; partial saves are not acceptable for required data |
| **Jonathan** | Reconciles tips manually at end of day | Payment registration must separate `fare` from `tip` as distinct fields; never collapse them |
| **Ilich** | Coordinates drivers with constantly changing availability | Driver status must be changeable in one tap; no confirmation dialogs for status toggle |
| **Drivers** | Sometimes forget the initial odometer photo | System must accept reservations without photos; photos are optional, never blocking |
| **Corporate clients** | Sometimes pay at 45 days despite a 30-day agreement | Invoice module must show clear aging (days overdue), not just due date |
