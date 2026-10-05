Public web 2026-10-05: Vehicle agrega publicName/publicSize/luggageCapacity nullable con migracion aditiva y sin backfill. Public fleet comparte esa fuente con OPS. Regreso usa segments existente y un solo SOL; snapshot de correo agrega segments opcional compatible con anteriores. POST /api/public/analytics valida exclusivamente event/locale y registra eventos sin datos personales en logs de aplicacion. Ver docs/RELEASE_20261005_PUBLIC_WEB.md.

# Architecture Context · DIVOC

Centro de Aprendizaje (OPS): catálogo tipado local y HTML autónomos/versionados en public/manuales, servidos como recursos estáticos sin datos privados. HTML obtenido por fetch y montado en iframe srcDoc separa estilos y conserva X-Frame-Options DENY del servidor; integración de teclado respeta el diálogo nativo de imágenes. Sólo documentos revisados del repositorio, sin cargas ni URLs externas. Sin endpoints o migraciones.

## 2026-10-04 — Frozen quoted waiting evidence

New quote documents include optional line.quotedWaiting with version
registered-waiting.v1 and amount from registered close evidence. A line without
a financial close contributes zero to the current quote calculation; a closed
line without reliable evidence keeps null. The accepted allocation reader requires
complete valid evidence if any line provides it, and the existing kernel reconciles
its sum with quoted waiting. Legacy zero-wait documents retain compatibility;
positive waiting without evidence remains unavailable. No historic backfill,
current-rate lookup, schema migration or allocation-write capability is added.

Cierre guiado B4.1: preview añade totals.newCharges calculado con Decimal sobre nuevos cierres, separado del acumulado selected. Misma transacción, fórmulas, hash de versión y comando existentes; campo aditivo opcional para consumidores previos. Sin migración. Ver docs/GUIDED_SERVICE_CLOSE.md.

Accesos B3.4: GET /invoice-accounts/:id/access devuelve sólo accountId o null y reutiliza invoiceAccountEligibility, con los mismos roles de Cuenta. La UI usa el ID de itinerario; no calcula admisión a partir de la última cotización ni confunde IDs de tramos/versiones. Sin migración ni comandos nuevos. Ver docs/ACCOUNT_SOURCE_ACCESS.md.

Cuenta B5.2: GET /invoice-accounts/:id usa RepeatableRead desde elegibilidad hasta todos sus lectores internos (incluidos esperas/tarifas, cambios de cotización/términos, notas, cargos y anticipos). Añade overview, generado con el lector existente del preview en ese mismo cliente transaccional. El endpoint de preview independiente conserva su propia transacción para editores. Sin migración, cambios de fórmulas ni movimientos. Ver docs/ACCOUNT_DETAIL_SNAPSHOT.md.

Consistencia de cobros B5.2: calendario usa RepeatableRead para facturas/cierres/operación/patrimonio; getUnbilledCollections recibe el mismo cliente. Saldo documental Decimal positivo, moneda explícita y seguimiento por fecha guardada con clasificador de Cuenta. Nuevas facturas granulares reconocen aplicaciones explícitas por cargo de facturas canceladas, conservando recibos/aplicaciones/documentos originales y reglas de anticipos/purpose. Sin migración ni backfill. Ver docs/CALENDAR_COLLECTION_CONSISTENCY.md.

Notas de Cuenta B5.1: ServiceNoteLineView expone passengerChargeId existente; la cobertura fiscal devuelve IDs únicos de cargos sólo de la cuenta consultada. Vínculo documental por referencia directa o intersección de cargos, sin inferir por tramo/importe. Proyección fiscal conserva ADMIN/OPS; no hay migración ni nuevos movimientos. Ver docs/ACCOUNT_NOTE_COVERAGE.md.

Costos de Cuenta B5.4: GET /api/invoice-accounts/:id/costs conserva elegibilidad de Cuenta y permisos de combustible (ADMIN/OPS/Coordinación). Consulta FuelLog.reservation y FuelLogService, deduplica la carga y sus tramos, y calcula conteo/cobertura/subtotal completo en snapshot RepeatableRead antes de paginar. Una compra con vínculos fuera de los tramos visibles de la cuenta se muestra como compartida, sin atribuir ni sumar su importe al subtotal. El subtotal sólo describe compras vinculadas exclusivamente a esa cuenta, no consumo ni margen. Incluye estado needs_review como evidencia pendiente. Sin migración ni escrituras.

Seguimiento por cuenta B5.3: `view=unbilled` filtra cuentas con cierres que conservan saldo sin factura emitida. `unbilledCloses` cuenta cierres mediante `getUnbilledCollections` restringido a cada lote y usando el mismo cliente transaccional del listado (RepeatableRead). Conteos y resumen existentes se calculan antes de paginar, con importes de la cuenta completa; no se agrega un segundo saldo. Conciliación conserva anticipos sin aplicar y abonos compartidos sin asignación. Sin migraciones ni comandos nuevos.

Bandeja documental B5.3: filtro opcional followUp en GET /api/invoices conserva listado previo cuando se omite. Snapshot RepeatableRead, clasificación única al leer, recorrido por lotes y agregados antes de paginar; una factura por ID, saldos por moneda y borradores excluidos de cartera. Permisos ADMIN/OPS existentes. API/shared `b20033e`; sin migración ni mutaciones. Ver `docs/INVOICE_FOLLOW_UP_QUEUE.md`.

Cobertura documental de Cuenta: selección y proyección dedicadas, receptor guardado y responsable relacionado; referencias deduplicadas entre partidas, servicios, notas y solicitud de pago. Importe de la cuenta sólo cuando el total de partidas coincide con el documento; null en evidencia insuficiente. Sin asignar abonos ni cambiar ledger. Datos fiscales mantienen acceso ADMIN/OPS. API/shared `aaaf4dc`; sin migración. Ver `docs/ACCOUNT_DOCUMENT_COVERAGE.md`.

Cierres sin factura emitida: `getUnbilledCollections` comparte saldo/fecha entre Cuenta, CxC y calendario. Cargos menos aplicaciones existentes; borradores/cancelaciones no ocultan saldo, documentos ordinarios/finales emitidos representan su porción. Legados sin cargos usan cierre y enlace documental guardados. Límite de próximos cobros se aplica después de filtrar saldos; lectura por lotes. Sin migración ni redistribución. API/shared `febe1b9`; ver `docs/UNBILLED_ACCOUNT_COLLECTIONS.md`.

Fechas documentales en Cuenta: InvoiceAccountDetail proyecta issuedAt/dueAt,
documentType/purpose y collectionStatus calculado al leer, sin persistir cambios.
Indicador del documento completo: borrador/cancelado primero, luego cobertura y
fecha en facturas ordinarias/finales; otros documentos conservan su tratamiento.
No suma deuda ni reinicia crédito. API/shared `2a882c8`, sin migración.
Ver `docs/ACCOUNT_DOCUMENT_DEADLINES.md`.

D11 local: listado, clientes y detalle comparten elegibilidad de itinerarios no
fusionados con cotización aceptada o Service existente en tramo no archivado ni
borrador. quoteFolio/quoted admiten null. openedAtSource distingue aceptación de
captura del primer cierre (Service.createdAt); no modifica fechas de ejecución,
recibos o vencimientos. Cierres sin COT usan MXN y el ledger existente. Sin
migración, backfill ni ampliación de comandos. API/shared `4ad4db8`, rama
`feat/accounts-without-quote-20261004`; ver `docs/ACCOUNTS_WITHOUT_QUOTE.md`.

New reviewed invoice receipts persist `invoice-payment-allocation.v1` plans in
audit and existing PaymentApplications with BOTH invoiceId and passengerChargeId.
One Payment represents cash; applications represent its reviewed destinations.
Preview uses integer cents/largest remainders or validated manual allocations;
Serializable confirmation checks the version/balances hash and writes atomically.
Existing account/commission readers consume those charge applications without a
second invoice-level distribution. Legacy unallocated receipts remain unchanged;
their reconciliation is separate. No migration. See `docs/INVOICE_PAYMENT_ALLOCATION.md`.

Manual regularization accepts optional dueDateBasis (completion/agreement/stored).
The server resolves civil credit days from the captured actual end and selected
client during preview/confirm; its hash includes client terms. Existing close
dates, including null, cannot be replaced through regularization. The resolved
date/basis is recorded with the regularization and new-close audit. Missing actual
times remain blank in context; scheduled times are reference only. No migration.
See `docs/REGULARIZATION_CREDIT_DATES.md`; local implementation, not deployed.

Pre-close explicit agreements use nullable Reservation.creditAgreement JSONB,
strict `service-credit-agreement.v1`, tied to the current client. The additive
migration also adds agreement/evidence events; no historical backfill. Individual,
INVOICE and consolidated closes snapshot the agreement. Missing completion can
be attested before financial close without overwriting existing evidence. Writes
are serializable, versioned and atomic with event/audit; individual close locks
and rechecks the reservation. See `docs/SERVICE_CREDIT_AGREEMENTS.md`. Local only.

New live credit closes use `service-credit-date.v1`: actual `completedAt` plus
client credit days as civil days in America/Ciudad_Juarez, due at local day end.
The existing Service deadline is retained; basis/terms are snapshotted in close
events and audit. No migration/recalculation of historical deadlines. Invoice
creation preserves source dates in audit and requires a documented reason when
its date does not match all source civil dates. Invoice date corrections are
audited atomically and use optimistic date comparison. See
`docs/SERVICE_CREDIT_DATES.md` for remaining D06 coverage and release constraints.

New quote writes use `ordinary-quote.v2` in Itinerary.quotePricing and immutable
ServiceQuote financial breakdowns. An integer-cent calculator in shared-types
is consumed by the API and OPS editor; it includes registered waiting in service
and eligible ordinary nighttime charges before discount/VAT. No marker preserves
legacy pricing. Close engines and tip rules are unchanged; full close allocation
remains separate. See `docs/ORDINARY_QUOTE_PRICING.md`. Local only.

New ServiceQuote snapshots carry `advancePaymentBasis: quoted-total.v1`: the
gross quoted amount and exact per-segment advance allocations. Quote acceptance
and request synchronization share one serializable transaction. Snapshots without
the marker keep historical budget-based requests; no backfill or schema change.
The marker must remain readable across rollback releases. Details and limits:
`docs/QUOTE_ADVANCE_BASIS.md`. Implemented locally, not deployed.

Service INVOICE is a read projection and atomic command over existing itinerary,
quote, service, charge and payment entities. Preview and close endpoints under
/api/itineraries/:id/invoice use validated inputs, serializable financial writes,
preview fingerprints and audited idempotency. No new invoice entity or schema.
Rules and limitations: docs/SERVICE_INVOICE.md.

Commercial quotations use validated Itinerary.commercialDraft JSON, an optimistic commercialRevision and an optional rejection reason. Draft Reservation rows remain requestDraft=true and allocate no RSV folios until the existing quote acceptance transaction converts them. Immutable ServiceQuote PDFs and delivery/acceptance remain shared. See docs/COTIZACIONES.md.


## Stack

| Layer | Technology | Role |
|-------|-----------|------|
| Public frontend | React 18 + Vite + TypeScript + Tailwind | cdivoc.com — SEO-optimized public site |
| Ops frontend | React 18 + Vite + TypeScript + Tailwind | divochub.com — internal dashboard |
| Client portal | React 18 + Vite + TypeScript + Tailwind | midivoc.com — corporate client (Fase 2) |
| Driver portal | React 18 + Vite + TypeScript + Tailwind | drivoc.com — driver workstation (Fase 2) |
| Passenger portal | React 18 + Vite + TypeScript + Tailwind | pasajero.cdivoc.com — temporary trip link |
| Backend | Node.js 22.23.2 + Fastify 5 + TypeScript | REST API + Socket.io |
| ORM | Prisma 5 | Type-safe DB access, versioned migrations |
| Database | PostgreSQL 17 | Primary data store |
| Auth | JWT (access 15min) + Argon2 + httpOnly refresh cookies | Authentication |
| Realtime | Socket.io | Live dashboard and reservation updates |
| Validation | Zod (shared via `@divoc/shared-types`) | All input boundaries, front + back |
| HTTP client | Axios + JWT refresh interceptor | Frontend → API calls |
| State (server) | TanStack Query v5 | Server state, caching, invalidation |
| State (client) | Zustand | Lightweight UI state |
| Routing | React Router v6 | Frontend navigation |
| Forms | React Hook Form + Zod | All form handling |
| Logging | Pino | Structured JSON logs |
| Proxy | Caddy 2 | Reverse proxy, automatic HTTPS |
| Infra | Docker + docker-compose | All services containerized |
| Hosting | Hetzner Cloud (CX21) | Initial production deployment |

## Monorepo Structure

```
divoc/
├── apps/
│   ├── cdivoc-web/          # cdivoc.com — public site
│   ├── divoc-ops/           # divochub.com — operations dashboard
│   ├── midivoc-client/      # midivoc.com — corporate portal (Fase 2)
│   ├── divoc-drivers/       # drivoc.com — driver workstation (Fase 2)
│   ├── divoc-passenger/     # pasajero.cdivoc.com — temporary trip link
│   └── divoc-api/           # Fastify backend
│       └── src/
│           ├── routes/      # auth/, reservations/, vehicles/, drivers/, clients/, dashboard/, public/
│           ├── plugins/     # Fastify plugins: jwt, cors, helmet, rate-limit
│           ├── services/    # business logic (pure functions, no Fastify coupling)
│           ├── lib/         # utilities, helpers
│           ├── socket/      # Socket.io handlers and namespaces
│           ├── jobs/        # node-cron scheduled tasks
│           └── types/       # TypeScript types internal to the API
├── packages/
│   ├── shared-types/        # Zod schemas + inferred TS types (shared front ↔ back)
│   ├── ui/                  # shared React components and Tailwind base config
│   └── db/                  # Prisma schema, migrations, seed, client export
├── docker/
│   ├── docker-compose.yml
│   ├── docker-compose.prod.yml
│   ├── Caddyfile
│   └── postgres/init.sql
├── scripts/
│   ├── backup.sh
│   ├── restore.sh
│   └── deploy.sh
└── docs/
```

## System Boundaries

- **`apps/divoc-api/src/routes/`** — Request entry points. Responsible for: Zod validation,
  auth/RBAC enforcement, calling services, emitting Socket.io events, returning responses.
  No business logic here.
- **`apps/divoc-api/src/services/`** — Business logic. Pure functions, no Fastify types.
  Owns state transitions, aggregate computations, and DB queries via Prisma.
- **`apps/divoc-api/src/socket/`** — Socket.io event handlers. Auth-gated per namespace.
  Emits events after service-layer mutations.
- **`apps/divoc-api/src/jobs/`** — Cron tasks (daily backups, overdue invoice detection,
  automated reports).
- **`packages/shared-types/`** — Single source of truth for request/response shapes.
  Both frontend and backend import from here. Never diverge validation logic.
- **`packages/db/`** — Prisma schema and migrations only. No business logic in schema.
- **Frontend apps** — UI composition and presentation. No direct DB access. All data
  via `divoc-api` HTTP/WebSocket.

## Storage Model

- `Itinerary.directCollectionMode` selects `per_segment` (default, including historical services) or `at_end` for direct-payment itineraries. Deferred intermediate segments complete operationally without a financial close. The last active segment collects all applicable segments in one transaction, retaining each segment's quote, waiting time, tax terms and payment record. An itinerary row lock makes concurrent final confirmations idempotent. The scheme may change only before assignment; mixed payment types and merges between different collection schemes are rejected.

- **PostgreSQL (primary)**: All operational data — users, reservations, clients, drivers,
  vehicles, invoices, payments, audit logs, service catalog, refresh tokens.
- **File storage (future)**: Driver document uploads, dashboard photo evidence from trips.
  Currently stored as URLs in `Json` fields (linked to external storage or filesystem).
- **No large content in DB columns**: Photos, PDFs, and large blobs are stored as URLs.
  The database holds metadata and references only.

## Auth and Access Model

- Every session requires a valid JWT access token (`Authorization: Bearer <token>`).
- Access tokens expire in 15 minutes. Refresh tokens live in httpOnly cookies, expire in 7 days.
- Refresh tokens are hashed in DB and rotated on every use.
- Logout revokes the refresh token server-side.
- RBAC is enforced at the route level via a Fastify `preHandler` hook.
- Roles: `admin` (full access), `ops` (all ops modules), `driver` (Fase 2 — divoc-drivers), `client` (Fase 2 — midivoc).
- Public endpoints (prefix `/api/public/`) require no auth.

## Database Schema Summary

| Table | Purpose |
|-------|---------|
| `users` | System users with roles; `client_id` links corporate clients; `driver_id` links drivers (Fase 2 migration) |
| `refresh_tokens` | Active refresh token hashes for session management |
| `clients` | Corporate accounts: RFC, credit terms, credit limit |
| `drivers` | Fleet drivers: license, status, modality, commission |
| `vehicles` | Fleet units: plate, capacity, status, insurance metadata |
| `fuel_logs` / `fuel_log_services` | Single per-vehicle performance movement: fuel, odometer, derived metrics and related operational services |
| `patrimonial_records` | Maintenance, cleaning and inspection history linked to fleet units |
| `reservations` | Core entity: pickup, dropoff, schedule, assignment, administrative status, operational status, channel, passenger token |
| `reservation_events` | Immutable operational timeline: creation, assignments, route/time edits, status changes, cancellations and financial close |
| `services` | Completed trip data: odometer, photos, fare, tip, payment |
| `invoices` | Invoice references (issued externally via Advans): amount, due date, status |
| `payments` | Payment records: amount, method, linked to invoice or direct service |
| `audit_logs` | Immutable action log: user, action, resource, payload diff, IP, timestamp |
| `service_catalog` | Public service types for cdivoc.com catalog page |

Full schema in `packages/db/prisma/schema.prisma`.

## Real-time Architecture (Socket.io)

- Namespace `/ops` — authenticated `ops` and `admin` users only.
- Namespace `/client` — authenticated `client` users, isolated in `client:{clientId}` rooms.
- Namespace `/driver` — authenticated `driver` users only (Fase 2).
- Namespace `/passenger` — reservation-scoped room authenticated with an expiring passenger token.
- Auth check on `connection` event using the JWT access token.
- Server → client events (`/ops`): `reservation:created`, `reservation:updated`, `payment:received`,
  `reservation:operational_status_changed`, `reservation:financial_closed`, `dashboard:update`,
  `driver:status`.
- Server → client events (`/driver`): `trip:assigned`, `trip:unassigned`, `trip:updated`,
  `trip:operational_status_changed`, `trip:cancelled`.
- Server → client events (`/passenger`): `trip:status_changed`.
- Clients only authenticate and subscribe by namespace/room; business mutations continue through REST.
- Cross-app invalidation uses the typed `entity:changed` event. Ops receives the
  operational broadcast; client, driver and passenger traffic is room-scoped.
- REST remains authoritative. Clients coalesce invalidations, refetch only active
  server state and use a 60-second visible-tab fallback only while disconnected.

## Invariants

1. **All inputs are Zod-validated before any logic runs.** Routes reject before touching services.
2. **All mutations write to `audit_logs`.** No exception for the 8 critical event types
   (login, logout, reservation changes, payment recording, client/credit changes, admin access).
3. **Business logic lives in services, not routes.** Routes coordinate; services decide.
4. **No raw SQL.** All queries go through Prisma. Schema changes go through `prisma migrate`.
5. **All services run in Docker.** Nothing requires manual host setup to run the stack.
6. **Refresh tokens are single-use.** Each refresh rotates the token and revokes the previous.
7. **Reservation status transitions are validated.** `completed → pending` is not a valid
   transition; the service layer enforces the state machine.
8. **Secrets never appear in logs, responses, or commits.** Use `.env`; `.env.example` only
   shows key names with placeholder values.
9. **Administrative and operational reservation state are separate.** Existing consumers keep
   using `Reservation.status`; Driver and Ops use `operational_status` for the granular trip flow.
10. **Operational events are append-only.** `reservation_events` is written in the same
    transaction as the change it describes and is not exposed through update/delete endpoints.
11. **Operational completion and financial close are separate.** A reservation may be
    `completed` without a `Service`; creating the first `Service` closes payment and a second
    financial close is rejected.
12. **Commercial payment schemes and fiscal documents are independent.** `PaymentRequest`
    represents the non-fiscal request for a 50% or 100% prepayment, `Payment` is the immutable
    cash receipt, `PaymentApplication` applies that cash to final passenger charges, and
    `Invoice` only references fiscal documents emitted by Advans/PAC.
13. **A prepaid trip cannot start unpaid.** The transition to `en_route_pickup` requires the
    active payment request to be paid, unless Ops recorded a reasoned, audited override.
14. **Auxiliary fiscal documents do not inflate operating CxC.** Documents with purpose
    `advance` or `payment_receipt` remain visible for traceability; credit exposure, aging and
    account balances use only `standard` and `final` documents.

## API Endpoints (Hito 3 minimum viable)

### Public (no auth)
- `GET  /api/public/health` — health check, includes DB status
- `GET  /api/public/services` — service catalog for cdivoc.com
- `POST /api/public/reservations` — booking form submission

### Auth
- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`
- `GET  /api/auth/me`

### Reservations (`ops`, `admin`)
- `GET    /api/reservations` — paginated list with filters (status, date, client, driver, channel)
- `POST   /api/reservations` — create
- `GET    /api/reservations/:id` — detail
- `GET    /api/reservations/:id/events` — immutable operational timeline
- `PATCH  /api/reservations/:id` — update (assign driver/vehicle, change status)
- `PATCH  /api/reservations/:id/operational-status` — Ops advance or one-step correction
- `DELETE /api/reservations/:id` — soft-delete (cancel)

### Advance payments (`ops`, `admin`)
- `GET|POST /api/reservations/:id/payment-request` — read or generate the active commercial request
- `PATCH /api/payment-requests/:id` — update due date or fiscal treatment
- `POST /api/payment-requests/:id/payments` — record an idempotent advance receipt
- `POST /api/payment-requests/:id/fiscal-documents` — reference an externally issued advance CFDI or payment receipt
- `POST /api/reservations/:id/payment-request/override` — audited authorization to start without full prepayment

### Fleet (`ops`, `admin`)
- `GET   /api/vehicles` — list
- `POST  /api/vehicles` — create
- `GET   /api/vehicles/:id` — detail
- `PATCH /api/vehicles/:id` — update
- `GET /api/vehicles/:id/performance/context|summary|entries|analytics` — performance log reads
- `POST /api/vehicles/:id/performance/entries` — atomic, idempotent fuel and odometer movement

### Patrimonial (`ops`, `admin`)
- `GET   /api/patrimonial-records` — paginated intervention list and history
- `POST  /api/patrimonial-records` — create an intervention for an existing vehicle
- `PATCH /api/patrimonial-records/:id` — update intervention details and state
- `POST  /api/patrimonial-records/:id/release` — close intervention and release the vehicle

### Drivers (`ops`, `admin`)
- `GET   /api/drivers` — list
- `POST  /api/drivers` — create
- `GET   /api/drivers/:id` — detail
- `PATCH /api/drivers/:id` — update
- `GET   /api/drivers/:id/availability` — availability check

### Clients / CxC (`ops`, `admin`)
- `GET   /api/clients` — list with outstanding balances
- `POST  /api/clients` — create
- `GET   /api/clients/:id` — detail + service history
- `PATCH /api/clients/:id` — update
- `GET   /api/clients/:id/statement` — account statement with aging

### Dashboard (`ops`, `admin`)
- `GET /api/dashboard/kpis` — today/week/month KPIs
- `GET /api/dashboard/timeline` — recent event timeline

### Audit (`admin` only)
- `GET /api/audit-logs` — filterable audit log

### Driver portal — `driver` role only (Fase 2)
- `GET  /api/driver/me/trips` — mis viajes asignados (hoy + próximos, ordenados por `scheduled_at`)
- `GET  /api/driver/me/trips/:id` — detalle del viaje (pasajero, pickup, dropoff, vehículo, notas)
- `PATCH /api/driver/me/trips/:id/status` — avance operativo del viaje propio:
  `assigned → en_route_pickup → passenger_on_board → in_transit ↔ waiting → finishing → completed`
- `GET  /api/driver/me/profile` — mi perfil de chofer (solo lectura)
- `POST /api/driver/me/trips/:id/collect-payment` — atomic direct collection with optional
  actual `paymentMethod` and `paymentMethodChangeReason`. Omission preserves the quoted
  method. Quotes/authorizations remain unchanged; Service and Payment use the effective
  method. `quotedPaymentMethodAtClose` is retained in financial events/audits, and changes
  create a `direct_payment_method_set` event with driver, previous/new values and reason.
  An explicit method applies to every collected leg of Todo al Final, including early
  closure. Concurrent submissions and retries return the first committed receipt.

## Operational Reservation State

- `Reservation.status` remains the compatibility state used by dashboard, reports, passenger
  portal and existing billing flows.
- `Reservation.operational_status` is nullable until assignment and follows:
  `assigned → en_route_pickup → passenger_on_board → in_transit ↔ waiting → finishing → completed`.
- `cancelled` is terminal. Ops must provide a reason. Drivers may also cancel the unstarted later segments of their own Todo al Final itinerary when confirming early financial closure from a finishing/completed segment, with a recorded reason.
- Early closure previews are read-only. Confirmation locks the itinerary and atomically closes all completed earlier segments plus the current segment, including each segment's WT, while cancelling later unstarted segments. A started or financially closed later segment blocks early closure. Conditional writes prevent concurrent starts or assignments from restoring a cancelled segment. Cancellation events, audits and financial records commit together; realtime notifications follow the commit.
- Drivers can only advance their own assigned trip. Ops can advance normally or move back one
  step with a mandatory correction reason; terminal states cannot be corrected.
- Driver/vehicle reassignment is allowed only in `assigned` and `en_route_pickup`.
- Starting the route marks the driver `busy` and vehicle `in_service`. Completion or cancellation
  recalculates availability without releasing a vehicle blocked by an active patrimonial record.

## Performance Targets

### Backend
- p95 < 200ms for simple read endpoints
- p95 < 500ms for aggregation endpoints (dashboard, statement)
- Throughput: 100+ req/s on Hetzner CX21 (well above DIVOC's scale)

### Frontend
- LCP < 2.5s on cdivoc.com (public, SEO critical)
- LCP < 1.5s on divochub.com (internal, warm cache)
- Initial bundle < 250KB gzipped per app

## Service schedule traceability (2026-09-25)

Reservation stores immutable originalScheduledAt/source (trigger across all creation paths), mutable planned scheduledAt/EndAt before completion, and separately corrected actualServiceAt. The latter is customer service start, not the existing en-route startedAt. Legacy values are labeled migration_baseline. Dedicated serializable PATCH schedule writes time, ReservationEvent and AuditLog atomically with expectedUpdatedAt. Existing realtime mutation audiences refresh consumers. Financial snapshots are unchanged. See docs/SERVICE_SCHEDULES.md.

## 2026-10-04 — Historical invoice payment reconciliation

InvoicePaymentReconciliation is an immutable durable command with preview snapshot,
actor and reason. PaymentApplication gains optional sourceApplicationId and
reconciliationId; reconciliation appends charge destinations and preserves the
original invoice-only application and Payment. Invoice-level current applications
must filter replacements.none; source applications remain evidence, never a second
receipt. Charge readers naturally see only the appended destinations. Preview uses
RepeatableRead; confirmation uses Serializable, version hash and idempotent UUID,
with audit and settlement markers in the same transaction. No backfill or cash,
due-date, fiscal-document or commission-recognition policy change. Ordinary emitted,
overdue or paid MXN invoices with coherent granular charges only.

Cash/balance legacy paidAt fallback now excludes services backed by receipts on
charges or their invoices: Payment already supplies that income. Genuine old
paid services without receipt evidence retain the fallback. No ledger rewrite.

## 2026-10-04 — Collection actions within Account

OPS reuses the invoice payment and reconciliation commands from Account. No API,
storage or permission changes. Invalidate all invoice-account, invoice-accounts,
service-invoice and service-invoice-card query prefixes after financial updates
so related accounts sharing a document refresh their authoritative balances.
Never apply optimistic monetary changes. On post-save refresh failure, preserve
the successful-write notice and suppress stale account data until refreshed.

## 2026-10-04 — Quoted global concept diagnostic B4.2

ServiceInvoiceView adds optional quotedGlobalConcepts from the accepted quote
snapshot. Read frozen amounts per concept; never recalculate discount percentages
or infer historical allocation from fare adjustments. Include explicit legacy
totals.discount; conflicting/malformed amounts are invalid, not zero. Positive
or invalid globals block new closes in the existing transaction. An absent
breakdown alone preserves prior eligibility and is disclosed as unavailable.
The projection participates in the preview version. No allocation persistence,
new ledger, migration, monetary formula or fiscal policy change. See
docs/QUOTED_GLOBAL_DIAGNOSTIC.md. Daniel subsequently confirmed G01/G02 on
2026-10-04; their allocation engine and persistence remain unimplemented.

## 2026-10-04 — Ordinary quote allocation kernel B4.2

shared-types exports a pure ordinary-quote-allocation.v1 proposal for unchanged
ordinary-quote.v2 MXN pricing. Integer cents, full accepted identity/sequence,
frozen discount amount and reconciliation of all monetary totals are required.
General-extra matrix preserves concept and legacy aggregate column totals;
service keeps the v2 residual. New night/discount/VAT line shares use largest
fractional remainders with accepted-sequence ties. Cuts select, never reallocate.
Explicit whole-concept destinations that change accepted night base are rejected.
The kernel does not attest source acceptance, operational eligibility or prior
consumption. It is not yet wired to routes, persistence or close commands. Those
must validate authoritative snapshots, immutable review, reason/evidence and
atomic once-only consumption. No historical backfill or fiscal policy change.
See docs/ORDINARY_QUOTE_ALLOCATION.md. G01/G02 remain confirmed.

## 2026-10-04 — Accepted allocation proposal in service preview

ServiceInvoiceView adds optional quoteAllocation within the existing preview
transaction/version: full immutable-quote reference or unavailable with reason.
Match accepted identity, complete quote/document lines and financial totals/IVA;
never source tariff, waiting or schedule from current reservations/client settings.
Only ordinary v2 MXN with zero quoted waiting is currently supported: v1 documents
do not reliably snapshot positive waiting cost per line. Archived quote lines stay
in the denominator; missing bindings or mismatches prevent a proposal.
This read does not certify eligibility, express destinations, conditions or prior
consumption. No changes to global close blocks, mutation commands or persistence.
See docs/ACCEPTED_ALLOCATION_PREVIEW.md. G01/G02 remain confirmed.
