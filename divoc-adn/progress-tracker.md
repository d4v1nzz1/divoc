# Progress Tracker · DIVOC

Update this file after every meaningful implementation change.

---

## Current Phase

**Fase 1 - Fundamentos** · Código completo — en espera de producción
Objective: Hito 3 ($25,000 MXN / $23,833.32 MXN netos) - Deploy en Hetzner + demo a Janeth + firma del Acta de Aceptación.

## Current Goal

**Desbloquear el deploy de producción con Janeth.**
- Daniel envía email de seguimiento (plantilla lista en `deliverables/email-seguimiento-janeth-2026-06-05.md`)
- Janeth entrega: acceso DNS cdivoc.com, datos reales del negocio, fecha de capacitación
- En paralelo (sin Janeth): fine-tuning accesibilidad y performance si se desea

## Bloqueadores externos (Janeth)

1. Acceso al panel DNS de cdivoc.com
2. Confirmación/registro de drivoc.com y midivoc.com
3. Datos reales: catálogo de servicios, clientes, choferes, flotilla
4. Fecha de capacitación (4 hrs contractuales)

Cuando estén listos → deploy Hetzner (2-4 hrs) → smoke tests → demo → firma Acta → cobro $25,000 MXN ($23,833.32 MXN netos)

## Completed

- [x] All `divoc-adn/` context files written and aligned to DIVOC specs (2026-05-22)
- [x] `docs/` and `config/` cleaned up - merged into `divoc-adn/`, orphans deleted
- [x] `context/` renamed to `divoc-adn/` - single source of truth
- [x] Monorepo directory structure created: `apps/`, `packages/`, `docker/`
- [x] Root `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.env.example`
- [x] `docker/Caddyfile` - fixed (HSTS preload removed, `/api/public/*` proxy added to cdivoc.com)
- [x] `docker/postgres/init.sql` - extensions: uuid-ossp, pgcrypto, pg_trgm
- [x] `docker-compose.yml` - postgres + api + caddy (caddy gated behind `production` profile)
- [x] `packages/db` - Prisma 5 schema (11 tables) + client singleton + seed stub
- [x] `packages/shared-types` - Zod package structure ready
- [x] `packages/ui` - shared component package structure ready
- [x] `apps/divoc-api` - Fastify 5 skeleton, health endpoint with DB check, Dockerfile (dev)
- [x] `apps/cdivoc-web`, `apps/divoc-ops`, `apps/midivoc-client` - workspace placeholders
- [x] `pnpm install` - 202 packages, argon2 native compiled OK
- [x] `pnpm db:generate` - Prisma client generated from schema
- [x] `pnpm typecheck` - passes clean across all 8 workspace projects
- [x] PostgreSQL 17 container running healthy on port 5434 (port 5432 conflicts with native Windows PG)
- [x] Prisma migration `initial-schema` applied - 11 tables created in DB (2026-05-22)
- [x] `GET /api/public/health` returns `{ status: "ok", db: "ok" }` (2026-05-22)
- [x] `.dockerignore` created - prevents Windows `node_modules` from polluting Alpine container
- [x] Dockerfile fixed: `openssl` + `binaryTargets` for Prisma Alpine compatibility
- [x] Auth endpoints: POST /login, POST /refresh, POST /logout, GET /me (2026-05-23)
  - Argon2 password verify, JWT HS256 15m access token, httpOnly cookie refresh token (7d)
  - Single-use refresh token rotation with sha256 hash stored in DB
  - Audit logs: LOGIN, LOGIN_FAILED (with payload), LOGOUT all confirmed in DB
  - Rate limit 10req/min on /login
  - cors + helmet + @fastify/rate-limit registered globally
- [x] Reservations CRUD + workflow endpoints implemented in `apps/divoc-api` (2026-05-23)
  - Public booking endpoint: POST /api/public/reservations
  - Ops endpoints: create/list/detail/update plus confirm/assign/start/complete/cancel
  - Service layer enforces reservation status transitions
  - Audit logs for reservation mutations
- [x] `packages/shared-types` - reservation + vehicle schemas available (2026-05-23)
- [x] Drivers CRUD implemented in `apps/divoc-api` (2026-05-23)
  - GET/POST /api/drivers, GET/PATCH /api/drivers/:id (opsAdmin only)
  - `packages/shared-types`: DRIVER_STATUSES, DRIVER_MODALITIES, driverDocumentsSchema, createDriverSchema, updateDriverSchema, driverFiltersSchema
  - Service layer: listDrivers (paginated + status/modality filters), getDriver, createDriver, updateDriver
  - Audit logs: CREATE, UPDATE
  - P2002 → 409 on duplicate license
- [x] `apps/divoc-ops` — Panel operativo React 18 + Vite 5 + TypeScript + Tailwind (2026-05-23)
  - 28 archivos: config (vite, tailwind, tsconfig), layout (Sidebar, TopBar, AppLayout), 8 páginas
  - Auth: Login con split-panel navy/sand, JWT en localStorage, AuthContext, ProtectedRoute
  - Dashboard: 4 KPI cards, BarChart revenue, PieChart status, tabla upcoming, alertas — datos reales de la API
  - Reservaciones, Flotilla, Choferes, Clientes: tablas paginadas con filtros, StatusBadge, datos de la API
  - Operaciones: live polling cada 15s, tarjetas de servicios en curso
  - Facturación: shell para Fase 2
  - Colores DIVOC: navy #0B1B2B, gold #C9A961, sand #F5F1E8 — tipografía Playfair + Inter
  - Proxy Vite: /api → localhost:3000, /socket.io → localhost:3000 (ws)
  - Typecheck limpio, dev server corriendo en localhost:5173
- [x] Socket.io setup (2026-05-23)
  - Namespace `/ops` con JWT auth en handshake (HS256 verify manual, zero deps extra)
  - Roles permitidos: admin, ops — rechaza todo lo demás
  - Eventos emitidos: `reservation:created`, `reservation:updated`, `reservation:status_changed`, `driver:status_changed`
  - Emit desde servicios: reservations.service + drivers.service
  - Verificado: polling handshake responde con SID `{ upgrades: ["websocket"] }`
- [x] Dashboard KPI endpoint `GET /api/dashboard/kpis` (2026-05-23)
  - 19 queries en paralelo con Promise.all: reservation counts por status, fleet counts, driver counts, revenue agregado (hoy/semana/mes), próximas 5 reservaciones
  - Protected by requireRole('admin', 'ops')
- [x] Clients CRUD + account statement implemented in `apps/divoc-api` (2026-05-23)
  - GET/POST /api/clients, GET/PATCH /api/clients/:id, GET /api/clients/:id/statement (opsAdmin)
  - `packages/shared-types`: createClientSchema (RFC regex MX), updateClientSchema, clientFiltersSchema (search by name/rfc/commercialName)
  - Service layer: listClients (paginated + active filter + text search), getClient, createClient, updateClient, getClientStatement
  - Account statement: balance (emitted+overdue invoices), totalInvoiced, totalPaid, overdueCount, reservationCount
  - Audit logs: CREATE, UPDATE
  - P2002 → 409 on duplicate RFC

- [x] `apps/cdivoc-web` — landing pública completa (2026-05-23)
  - Hero (carousel 3 slides), AcercaDe (stats + misión/visión), PorQueElegirnos (6 cards),
    Flotilla (3 categorías), Reservar (formulario completo con Zod + publicBookingSchema),
    Contacto (info cards + formulario)
  - Navbar fija + Footer · Typecheck limpio · Dev server localhost:5174
- [x] `docker-compose.prod.yml` + Dockerfiles de producción (divoc-api, cdivoc-web, divoc-ops) (2026-05-23)
  - Multi-stage Dockerfiles para las 3 apps
  - Caddyfile.prod con TLS automático via Let's Encrypt
  - Postgres sin puertos expuestos, solo red interna divoc-net
- [x] Script de backup `scripts/backup.sh` con retención 30 días (2026-05-23)
  - pg_dump → gzip → timestamp, limpieza automática de backups >30 días
  - Path corregido en docker-compose.prod.yml (2026-05-30)
- [x] `GET /api/public/contact` endpoint (2026-05-23) — registrado en app.ts, rate limit 5req/15min
- [x] SEO cdivoc-web: robots.txt, sitemap.xml, meta OG + Twitter Card (2026-05-23)
- [x] Honeypot anti-spam en formulario de reservaciones públicas (2026-05-30)
  - Frontend: campo oculto `website` fuera de pantalla, tabIndex=-1
  - Backend: validación en `/api/public/reservations` — si `website` viene relleno → 201 silencioso
- [x] Runbook DevOps `docs/DEVOPS.md` (2026-05-23) — arranque, deploy, rollback, backup, monitoreo
- [x] Backend — 4 endpoints adicionales (2026-05-23)
  - `GET /api/public/services` — catálogo público de servicios (ServiceCatalog, activos, ordenados)
  - `GET /api/audit-logs` — admin only, paginado, filtros: action/resource/userId/from/to
  - `GET /api/drivers/:id/availability` — estado, licencia expirada, próximas reservaciones
  - Evento `dashboard:update` vía Socket.io — emite en: reservation:created, status_changed, driver:status_changed
  - Typecheck limpio en todo el monorepo

- [x] `apps/divoc-ops` — modales + CRUD completo (2026-05-23)
  - Modal base reutilizable (Esc para cerrar, scroll interno, tamaños md/lg/xl)
  - Reservaciones: modal detalle completo, asignar driver+vehicle (dropdowns con disponibles), cambio de estatus (confirm/start/complete/cancel/no_show), formulario nueva reservación, badge WEB
  - Flotilla: crear/editar vehículo (todos los campos + estado), fila clickeable
  - Choferes: crear/editar chofer, cambio rápido de estatus inline (un tap, sin confirmación)
  - Clientes: crear/editar con tabs (Info / Estado de cuenta con KPIs balance/facturado/cobrado/vencidos)
  - Dashboard: Socket.io live (indicator "En vivo" / "Offline"), refetch KPIs en `dashboard:update`
  - AuthContext: token refresh silencioso cada 13 min (evita logout en demos)
  - TopBar: acepta `children` para badges/acciones contextuales
  - Typecheck limpio en todo el monorepo

## ✅ BASE 100% COMPLETA — 2026-05-30

Todo el código técnico está listo. Lo que resta es infraestructura de producción (bloqueada por Janeth).

### Completado en cierre de base (2026-05-30)
- [x] OpenAPI / Swagger en `/api/docs` (dev only)
- [x] 37 tests pasando: 18 unit + 19 integración (auth + reservaciones)
- [x] `docs/MANUAL.md` — manual de usuario
- [x] `docs/FAQ.md` — 11 preguntas frecuentes del equipo ops
- [x] `HITO_3_CHECKLIST.md` actualizado — refleja estado real
- [x] Código limpio: sin TODOs ni console.logs de debug
- [x] `git tag v1.0.0-fase-1` y `v2.0.0-fase-2`
- [x] 5 bugs post-mockup corregidos (clientId, realtime, driver status, token loop, audit)
- [x] PostgreSQL 18 nativo configurado — sin dependencia de Docker para dev

### Pendiente — bloqueado por Janeth (externo)
1. Seguimiento a Janeth: DNS, datos semilla y aprobación del video — Alta
2. Deploy en Hetzner + SSL + smoke tests en producción
3. Cron job de backups activo en servidor
4. Prueba de restore validada
5. Capacitación inicial (4 hrs contractuales)
6. Firma Acta de Aceptación → cobro $25,000 MXN ($23,833.32 MXN netos)

### Sesión 2026-06-03 / 2026-06-05

- [x] Entorno de desarrollo restaurado — PostgreSQL 18.4 nativo en puerto 5432, usuario `divoc`, DB `divoc`, 11 tablas, usuarios de prueba (admin, driver, client)
- [x] `GET /api/public/health` → `{ status: "ok", db: "ok" }` confirmado en entorno restaurado
- [x] Login `admin@divoc.mx` verificado — JWT generado correctamente
- [x] Migraciones sincronizadas en PG 18.4 nativo (`migrate resolve --applied` para ambas migrations)
- [x] 37 tests pasando en PG 18.4 nativo
- [x] UX polish divoc-ops: SkeletonRow + EmptyState (4 páginas), fade-in-up en KPI cards
- [x] Mapa dinámico Fase A: multi-marcadores, Socket.io live, clic-to-select bidireccional
- [x] HITO_3_CHECKLIST.md actualizado — tests de integración marcados como completos
- [x] Reporte semanal 2026-06-02 al 2026-06-05 generado
- [x] `packages/db/prisma/seed.ts` — seed data completo e idempotente para demo:
  - 4 servicios en catálogo: Traslado Aeropuerto, Ejecutivo/Hora, Tour Corporativo, Eventos
  - 4 clientes corporativos con RFC, crédito y contacto (Grupo Norteño, DistPacífico, CEN Consultores, TecAvanzada)
  - 4 choferes con licencias, estados y modalidades distintas (Carlos, Roberto, Luis, Miguel)
  - 5 vehículos (Lincoln, Suburban, Sprinter, BMW Serie 7, Hiace en mantenimiento)
  - 14 reservaciones en 7 estados distintos (pending×2, confirmed×2, assigned×2, in_progress×1, completed×4, cancelled×2, no_show×1)
  - 4 servicios completados con tarifas, propinas y odómetros
  - 3 facturas (emitted, overdue, paid) para clientes corporativos
  - Dashboard KPIs verificados: revenue $9,250 semanal, 4 upcoming con choferes asignados

## Fine-tuning disponible (sin Janeth)

- Accesibilidad WCAG AA en cdivoc-web y divoc-ops
- Performance: lazy loading de módulos en divoc-ops, LCP cdivoc-web
- [x] ~~Seed data con datos ficticios realistas para demo a Janeth~~ — completado 2026-06-03
- [x] ~~Mapa interactivo en `/operaciones`~~ — completado 2026-06-05
  - Fase A: multi-marcadores (todos los viajes activos), Socket.io live, clic en marcador selecciona viaje
- Reporte semanal en PDF automático (scripts/generate_weekly_report_pdf.ps1 ya existe)
- [x] ~~UX polish: skeletons, estados vacíos con ilustraciones, animaciones de entrada KPI~~ — completado 2026-06-05

### Sesión 2026-06-05 / 2026-06-06

- [x] `divoc-passenger` — portal temporal del pasajero implementado y verificado en dev
  - Magic link por token: 64-char hex generado en `assignReservation`, expira `scheduledAt + 48h`
  - `packages/db/prisma/schema.prisma` — 2 campos en Reservation: `passengerToken`, `passengerTokenExpiresAt`
  - Migración `20260605000000_add_passenger_token` aplicada en PG 18.4 nativo
  - `packages/shared-types` — `passengerTripSchema` + `changeRequestSchema` agregados
  - `apps/divoc-api/src/routes/passenger-portal.ts` + servicio — 2 endpoints públicos:
    - `GET /api/public/passenger/:token` — datos del viaje sin autenticación
    - `POST /api/public/passenger/:token/change-request` — solicitud de cambio de ruta
  - `apps/divoc-api/src/realtime/socket.ts` — namespace `/passenger` (auth por token DB), `emitToPassenger()`
  - `reservations.service.ts` — emit `trip:status_changed` al pasajero en `in_progress`, `completed`, `cancelled`
  - `divoc-ops/Reservaciones.tsx` — sección "Enlace del pasajero" con botón copiar + toast change_request
  - `apps/divoc-passenger/` — app React 18 mobile-first (port 5177):
    - Página única, token en URL `/viaje/:token`
    - TripStatus badge (colores por estado, pulso en `in_progress`)
    - RouteMap: Leaflet con marcadores pickup/dropoff
    - DriverCard: nombre chofer + vehículo (cuando `assigned`/`in_progress`)
    - TripDetails: fecha, folio, pasajeros, equipaje, notas
    - ChangeRequestForm: formulario expandible con mensaje + nuevas direcciones
    - Socket.io `/passenger`: actualiza badge en tiempo real sin refetch
    - Pantalla de enlace inválido/expirado
  - Infraestructura: `apps/divoc-passenger/Dockerfile`, `docker-compose.prod.yml`, `Caddyfile.prod`
  - Dominio de producción: `pasajero.cdivoc.com` (subdominio de cdivoc.com)
  - CORS actualizado: `localhost:5177` + `pasajero.cdivoc.com`
  - Fix 2026-06-06: `apps/divoc-passenger/postcss.config.js` agregado — Tailwind no procesaba sin él
  - `pnpm typecheck` limpio en todo el monorepo (9 workspaces)

### Estabilización P0 — 2026-06-18

- [x] Estado previo preservado en `backup/pre-stabilization-20260618`
- [x] Cambios reorganizados en `stabilization/p0-20260618`
- [x] Migraciones Prisma SQL incluidas en Git; se eliminó el bloqueo causado por `*.sql`
- [x] Migraciones validadas desde PostgreSQL 17 vacío: esquema inicial, vínculo usuario-chofer y token de pasajero
- [x] Seed demo ejecutado dos veces sobre base limpia sin duplicar registros
- [x] `pnpm typecheck` limpio en 9 workspaces
- [x] Suite completa: 37 pruebas pasando
- [x] `pnpm build`: API y cinco frontends compilados
- [x] Docker Compose de desarrollo y producción valida su configuración
- [x] API configurada para esperar `prisma migrate deploy` antes de arrancar en Docker
- [x] Siete imágenes de producción construidas desde un clon limpio
- [x] Smoke tests Docker: health DB, login admin y cinco frontends respondiendo correctamente
- [x] Permisos de `/api/audit-logs` conservados como `admin only`
- [x] README alineado nuevamente al contrato de $160,000 MXN y cinco hitos de $32,000 MXN

### DIVOC Patrimonial — 2026-06-18

- [x] Nueva ruta `/divoc-patrimonial` integrada al panel y al sidebar de `divoc-ops`
- [x] Registro, consulta, edición, historial y liberación de intervenciones patrimoniales
- [x] Nueva tabla `patrimonial_records`, relacionada por FK con la tabla existente `vehicles`
- [x] Tipos cubiertos: mantenimientos, limpiezas, lavado, detallado, revisión y verificación
- [x] Estados cubiertos: programado, mantenimiento, limpieza, revisión, listo, liberado y cancelado
- [x] Una intervención activa cambia la unidad a `maintenance` dentro de la misma transacción
- [x] Liberar/cancelar devuelve la unidad a `available` cuando no quedan bloqueos activos
- [x] La asignación de reservaciones rechaza unidades con intervención patrimonial activa
- [x] Índice único parcial evita dos intervenciones activas simultáneas para una unidad
- [x] Migración aplicada en PostgreSQL local; smoke real `available → maintenance → available`
- [x] `pnpm typecheck`, `pnpm build` y 40 pruebas pasan correctamente
- [x] Flotilla muestra la intervención patrimonial activa por unidad y enlaza al detalle filtrado
- [x] Alertas operativas para intervenciones vencidas y unidades listas para liberar

## Fase 2 — Plan (inicia tras cobro de Hito 3)

### `divoc-drivers` — Plataforma para choferes (`drivoc.com`)
- [x] Migración de schema: `User.driverId → Driver` — schema actualizado + Prisma Client regenerado (2026-05-30)
  - Pendiente: correr `pnpm db:migrate` cuando Docker esté activo para aplicar la migración a la DB
- [x] API: 4 endpoints `/api/driver/me/*` — trips list, detail, status patch, profile (2026-05-30)
  - `apps/divoc-api/src/routes/driver-portal.ts` + `src/services/driver-portal.service.ts`
  - Registrado en `app.ts`
- [x] Socket.io namespace `/driver` — `trip:assigned`, `trip:updated`, `trip:cancelled` (2026-05-30)
  - `emitToDriver(driverUserId, event, data)` exportada para uso desde servicios
- [x] `apps/divoc-drivers/` — React 18 + Vite + TypeScript + Tailwind, mobile-first (2026-05-30)
  - Login, AuthContext, ProtectedRoute, silent token refresh cada 13 min
  - Pantalla Hoy: viajes del día, viaje activo destacado, skeleton loading, refresh manual
  - Pantalla Detalle: ruta con tap-to-maps, info pasajero, vehículo, botones de estado
  - Pantalla Próximos: viajes agrupados por día (7 días)
  - Pantalla Perfil: info chofer, alertas de licencia, logout
  - TripAssignedBanner: Socket.io live, banner gold auto-dismiss 8s
  - Bottom tab nav: Hoy / Próximos / Perfil
- [x] Dockerfile + `docker-compose.prod.yml` + `Caddyfile.prod` para `drivoc.com` (2026-05-30)
- [x] Flujo operativo ampliado solicitado por cliente, integrado como ajuste de Fase 2 (2026-06-18)
  - Estado operativo separado del estado administrativo para conservar dashboard, reportes, pasajero y facturación
  - Flujo: asignado → en camino → pasajero a bordo → en tránsito ↔ waiting → finalizando → completado
  - Chofer avanza exclusivamente sus viajes; Ops puede avanzar o corregir un paso con motivo obligatorio
  - Reasignación de chofer/unidad limitada a `assigned` y `en_route_pickup`
  - Cancelación exclusiva de Ops con motivo; terminales sin corrección
  - Bitácora inmutable `reservation_events` para creación, asignaciones, cambios y estados
  - Cierre operativo separado del financiero; Ops ve “Completado · cobro pendiente”
  - Eventos Socket.io para cambios operativos, reasignaciones y cierre financiero
  - Migración aplicada sobre datos existentes y seed ejecutado dos veces de forma idempotente
  - 53 pruebas, `pnpm typecheck`, `pnpm build` y smoke local de seis servicios verificados
- [ ] Domain: confirmar registro de `drivoc.com` con Daniel/Janeth
- [ ] `pnpm db:migrate` — aplicar migración `add_driver_user_link` a la DB (requiere Docker activo)

### `midivoc-client` — Portal de clientes corporativos (`midivoc.com`)
- [x] Sin migración requerida — `User.clientId → Client` ya existía desde Fase 1
- [x] API: 5 endpoints `/api/client/me/*` — reservaciones, detalle, estado de cuenta, perfil, booking (2026-05-30)
- [x] `apps/midivoc-client/` — React 18 + Vite + TypeScript + Tailwind (2026-05-30)
  - Login corporativo (split-panel navy/white)
  - Dashboard: saldo, vencido, servicios completados, viajes activos
  - Mis servicios: historial paginado con detalle
  - Estado de cuenta: KPIs + tabla de facturas con aging en días
  - Solicitar servicio: form completo con confirmación de folio
  - Mi empresa: perfil corporativo read-only
- [x] Dockerfile + `docker-compose.prod.yml` + Caddyfile.prod para `midivoc.com` (2026-05-30)
- [ ] Domain: confirmar registro de `midivoc.com` con Daniel/Janeth

### Reporting (adición al módulo ops)
- [x] `GET /api/reports/trips` — viajes con filtros de fecha/cliente/chofer/estatus + CSV (2026-05-30)
- [x] `GET /api/reports/revenue` — ingresos con breakdown por método de pago y chofer + CSV (2026-05-30)
- [x] UI en `divoc-ops`: sección Reportes con selector de tipo, rango de fechas, KPIs y descarga CSV (2026-05-30)

### Notas DIVOC — Fase 2: cierre de base operativa — 2026-07-02

Plan maestro para las notas de Janeth (categorías de viaje, patrimonial financiero,
pasajeros, CFDI, reportes) escrito en `C:\Users\dangu\.claude\plans\notas-divoc-tidy-kurzweil.md`
tras auditar el código existente — el flujo operativo del chofer y el módulo patrimonial
(commits `5ac7e49`, `d8e7813`) ya cubrían gran parte de la "Fase 1" del documento del
cliente. Este plan cubre solo los gaps reales, en 5 fases (2-6). Fase 2 completa:

- [x] `TripCategory` enum (local, cruce, local_el_paso, disposicion, patrimonial,
  cruce_express, especial_multidia) en `Reservation` + `ServiceCatalog.defaultCategory`
- [x] Cobro directo (`Reservation.directPayment`) y tarifa multi-día
  (`scheduledEndAt`, `isMultiDay`, `Service.dayCount/dailyRate`)
- [x] Geo + duración en `ReservationEvent` (`eventLat/eventLng/durationSeconds`);
  se captura al entrar/salir de `waiting`
- [x] Evento `first_passenger_contact` — endpoint `POST /api/driver/me/trips/:id/contact`,
  idempotente, geolocalización best-effort desde `divoc-drivers`
- [x] Semáforo de 4 colores (verde/amarillo/naranja/rojo) — `computeSeverity()` en
  `packages/shared-types/src/severity.ts`, fuente única para `divoc-ops` y `divoc-drivers`
- [x] Multiasignación con alerta preventiva no bloqueante — `apps/divoc-api/src/lib/conflict-detection.ts`,
  ventana de solape de ±75min (`AVERAGE_SERVICE_DURATION_MIN`), warnings devueltos en
  `POST /reservations/:id/assign` sin bloquear la asignación
- [x] Migración aditiva `20260703011312_extend_operational_base_fase2` aplicada
  (más `20260703011956_restore_vehicle_sentri_index` — restauró un índice declarado en
  la migración pendiente de flotilla que no estaba reflejado en el schema)
- [x] 8 pruebas nuevas (2 assignReservation con/sin conflicto + 6 conflict-detection) —
  61 pruebas totales pasando
- [x] `pnpm typecheck` limpio en los 9 workspaces, `pnpm build` limpio en apps afectadas

### Notas DIVOC — Fase 3: clientes (cuentas por pagar) + pasajeros — 2026-07-03

- [x] `Client`: 10 campos nuevos de cuentas por pagar (contacto AP, proceso de
  facturación: a quién se envía/quién autoriza/quién paga, días de recepción)
- [x] Nuevo modelo `Passenger` (frecuente/único, relación opcional a `Client`,
  historial de viajes vía `Reservation.passengerId`)
- [x] `Reservation.passengerId` opcional — `passengerName/Phone/Email` se conservan
  como snapshot inmutable al momento de la reservación aunque el pasajero esté vinculado
- [x] Migración aditiva `20260703015947_add_client_ap_fields_and_passengers` aplicada limpio
- [x] Backend: `passengers.service.ts` + `routes/passengers.ts` (CRUD, búsqueda,
  historial de viajes con ingreso/gasto por servicio), registrado en `app.ts`
- [x] `apps/divoc-ops/src/pages/Pasajeros.tsx` — nueva página (lista, alta/edición,
  historial con KPIs de inversión), agregada a router y sidebar
- [x] `apps/divoc-ops/src/pages/Clientes.tsx` — nuevo tab "Datos de cobranza"
- [x] `apps/divoc-ops/src/pages/Reservaciones.tsx` — autocomplete de pasajero
  (selecciona existente o crea uno nuevo al vuelo) en el formulario de alta
- [x] 6 pruebas nuevas (4 passengers.service + 2 createReservation con passengerId) —
  67 pruebas totales pasando
- [x] `pnpm typecheck` limpio en los 9 workspaces, `pnpm build` limpio en apps afectadas

### Notas DIVOC — Fase 4: patrimonial financiero — 2026-07-03

- [x] `VehicleStatus`: 6 estados (agregados `cleaning`, `incident`); `VehicleExpenseCategory`
  (estacionamiento, lavado, casetas, insumos, focos, ponchaduras, otro); nuevo modelo
  `VehicleExpense`; `Vehicle.pettyCashBalance` (ajuste manual, MVP)
- [x] Corrección de fondo en `patrimonial-records.service.ts`: antes, **cualquier**
  intervención (incluida limpieza) ponía la unidad en `maintenance` sin distinción de
  tipo — ahora `interior_cleaning/exterior_cleaning/full_wash/detailing` mandan la unidad
  a `cleaning`, el resto a `maintenance`. Sin esta corrección el estado `cleaning` habría
  quedado sin usarse en ningún flujo real
  - `createPatrimonialRecord` y `updatePatrimonialRecord` derivan el estado del tipo de
    intervención; `releaseVehicleIfUnblocked` no cambió (libera a `available`)
- [x] `vehicles.service.ts`: guard de `updateVehicle` endurecido — con una intervención
  patrimonial activa, se bloquea **cualquier** cambio manual de estado (antes solo
  bloqueaba si el destino no era `maintenance`, lo cual dejaba escapar `cleaning → available`)
  - `incident` queda disponible como estado manual directo (sin pasar por patrimonial)
  - Nuevo `getVehicleBalance(id, {from,to})`: ingresos (`Service.total`) − costos
    (`VehicleExpense` + `PatrimonialRecord.finalCost`) = utilidad; `GET /api/vehicles/:id/balance`
- [x] Backend: `vehicle-expenses.service.ts` + `routes/vehicle-expenses.ts` (CRUD completo
  incl. delete), registrado en `app.ts`
- [x] Migración aditiva `20260703171713_add_vehicle_expenses_and_status` aplicada limpio
- [x] Frontend: `Flotilla.tsx` — 6 estados en selector/badges (`STATUSES`/`STATUS_LABELS`
  locales, no vienen de shared-types) + widget de balance operativo en ficha de unidad;
  `StatusBadge` (`variant="vehicle"`) actualizado con `cleaning`/`incident`
- [x] Frontend: `Patrimonial.tsx` — nueva sección "Gastos de unidad" (alta + lista,
  filtrable por unidad); filtro de unidades elegibles para intervención ampliado para
  incluir `cleaning`/`incident` (antes solo `available`/`maintenance`)
- [x] 12 pruebas nuevas (2 derivación cleaning/maintenance + 4 vehicles.service +
  4 vehicle-expenses + 2 assign previas) — 77 pruebas totales pasando
- [x] `pnpm typecheck` limpio en los 9 workspaces, `pnpm build` limpio en apps afectadas

### Notas DIVOC — Fase 5: CFDI (alcance realista) + recordatorios manuales — 2026-07-03

Sin integración PAC/SAT real y sin envío de correo automatizado — ambos quedan
señalados como candidatos a Change Order (ver plan maestro). Esta fase construye lo
que sí es responsabilidad del sistema hoy: CRUD de facturas y bitácora de cobranza.

- [x] `Invoice`: + `evidenceNotes`, `reminderSentAt`, `lastReminderChannel`; nuevo
  modelo `InvoiceReminder` (bitácora de recordatorios, mismo patrón que `ReservationEvent`)
- [x] Migración aditiva `20260703180319_add_invoice_reminders` aplicada limpio
- [x] Backend: `invoices.service.ts` + `routes/invoices.ts` — crear factura a partir de
  `Service` completados y sin facturar de un cliente (suma automática del monto,
  vincula los servicios en la misma transacción), editar folio/UUID/PDF/XML/estado,
  registrar recordatorios, `GET /api/invoices/uninvoiced-services?clientId=` para el
  flujo "crear desde servicios"
- [x] `isOverdue` computado en cada lectura (`status === 'emitted' && dueAt < ahora`) sin
  mutar la base — no hay cron en el stack, así que "vencida" se calcula al vuelo en
  vez de transicionar el estado automáticamente; ops puede fijar el estado real con
  "Marcar vencida"
- [x] Marcar como pagada liquida el monto completo si no había pagos parciales
  registrados (`amountPaid = amount`) — no hay libro de pagos parciales en este MVP
- [x] Frontend: reemplazado el placeholder `Facturacion.tsx` — lista con filtro por
  estado y aviso de vencidas, flujo "nueva factura" (selección de cliente → servicios
  pendientes con checkboxes → folio/UUID/fechas/PDF/XML manuales), detalle con
  evidencia administrativa, bitácora de recordatorios y acciones marcar pagada/vencida
- [x] `StatusBadge` — nueva variante `invoice` (draft/emitted/paid/overdue/cancelled)
- [x] 7 pruebas nuevas (creación con validación de elegibilidad, suma de montos,
  bloqueo de facturas canceladas, liquidación al marcar pagada, recordatorios) —
  84 pruebas totales pasando
- [x] `pnpm typecheck` limpio en los 9 workspaces, `pnpm build` limpio en apps afectadas

### Notas DIVOC — Fase 6: reportes — 2026-07-03 — CIERRA EL PLAN MAESTRO (Fases 2-6)

- [x] Nuevo modelo `FuelLog` (litros, costo, odómetro, relación opcional a
  reservación/chofer) — combustible nunca se había registrado en el sistema
- [x] Corrección de deuda técnica al tocar `routes/reports.ts`: el `parseFilters` manual
  sin validación se reemplazó por `reportFiltersSchema` (Zod) — cumple la regla de
  CLAUDE.md que antes no se cumplía en este archivo
- [x] **Bug preexistente corregido**: `Reportes.tsx` leía `localStorage.getItem('divoc_ops_token')`
  en vez de `divoc_token` (la llave real usada en toda la app) — los reportes corrían
  sin autenticación efectiva. Se corrigió al migrar la página a `lib/api.ts`, que ya
  usa la llave correcta
- [x] `reports.service.ts`: `category` agregado a `getTripsReport` (filtro + desglose
  `byCategory`), filtro `vehicleId` en viajes/ingresos, `getFuelReport` (por unidad),
  `getVehicleReport` (reutiliza `getVehicleBalance` de Fase 4 + costo de combustible),
  `getPassengerReport` (viajes + inversión total de un pasajero)
- [x] Backend: `fuel-logs.service.ts` + `routes/fuel-logs.ts` (mismo patrón CRUD que
  `vehicle-expenses.service.ts`), 3 endpoints nuevos en `routes/reports.ts`
  (`/fuel`, `/vehicles/:id`, `/passengers/:id`)
- [x] Migración aditiva `20260703183936_add_fuel_logs` aplicada limpio
- [x] Frontend: `Reportes.tsx` reescrito por completo — tema claro consistente con el
  resto del panel (antes tenía un tema oscuro huérfano), presets diario/semanal/mensual
  además del rango libre, 5 tipos de reporte (viajes/ingresos/combustible/por unidad/por
  pasajero), descarga CSV vía `lib/api.ts` (ya no query-param token hack)
- [x] `Flotilla.tsx`: formulario de carga de combustible + historial reciente en la
  ficha de cada unidad
- [x] 9 pruebas nuevas (3 fuel-logs + 6 reports: categoría, filtros, combustible por
  unidad, reporte de unidad con combustible, reporte de pasajero) — 93 pruebas totales
- [x] `pnpm typecheck` limpio en los 9 workspaces, `pnpm build` limpio, `divoc-api`
  reiniciado y verificado con smoke test (rutas nuevas responden 401 sin auth, no 404 —
  confirma registro correcto)

**Plan maestro completo.** Fases 2-6 de "Notas DIVOC" implementadas y verificadas.
Solo queda la Fase 6-futura (arnés vehicular, tablets, Starlink), explícitamente fuera
de alcance por decisión del propio documento del cliente. No afecta producción — Hito 3
sigue bloqueado por Janeth (DNS/datos/capacitación); este trabajo completo es la
"Fase 2 del proyecto" (post-Hito 3) y no toca el código ya validado para el deploy
pendiente.

### Ajuste de presupuesto y cierre de deuda técnica — 2026-07-05

- [x] **Corrección de presupuesto**: el monto del contrato se había actualizado con
  Janeth desde el inicio del proyecto pero nunca se reflejó en la documentación.
  Monto total ahora $100,000 MXN + IVA (antes $160,000), 4 hitos de $25,000 MXN
  ($23,833.32 MXN netos c/u, antes 5 hitos de $32,000). El Hito 3 (objetivo actual)
  conserva su número y criterios de aceptación, solo cambia el monto. Sin folio de
  Change Order formal todavía — pendiente de emitir CO-002.
- [x] Vínculo de `Driver` para los 7 choferes con nombre (licencia real + modalidad
  `mixed` para todos) — cierra Track 2.2, quedaba pendiente desde la creación de
  credenciales de operadores.
- [x] Track 2.5 (deuda técnica menor) cerrado: cobertura de tests para los 9 servicios
  sin `.test.ts`, code-splitting en los 5 `vite.config.ts`, y accesibilidad
  (`htmlFor`/`aria-label`) en Pasajeros/Patrimonial/Facturación.

## Open Questions

- **Brand palette:** Janeth has not delivered logo or definitive color palette.
  Using placeholder tokens (navy + gold) until received.
  -> Required before cdivoc.com visual polish and final frontend delivery.

- **Seed data:** Need from Janeth:
  - Current service catalog (types + approximate fares) for `service_catalog` seed
  - List of current corporate clients with credit terms
  - Current driver roster with modality
  - Current fleet list with plates and capacity
  -> Required before `db:seed` and demo to Janeth.

- **Domain registration:** Confirm cdivoc.com, divochub.com, midivoc.com are registered
  and DNS manageable (Cloudflare assumed). -> Required before Hetzner deploy.

- **Corporate email:** DIVOC business email for system notifications.
  -> Required before production launch, not blocking dev.

## Architecture Decisions

- **Stack E Soberano locked by CO-001:** React 18 + Vite + TS + Tailwind /
  Node 22 + Fastify 5 + Prisma 5 + PostgreSQL 17 / Docker + Caddy.
  No deviations without signed Change Order.
- **No shadcn/ui:** Custom component package (`packages/ui`) - no external style lock-in,
  lean bundle for 6-year maintenance horizon.
- **Shared Zod schemas in `packages/shared-types`:** Single source of truth for validation.
  Frontend and backend import the same schemas - no schema drift possible.
- **Soft-deletes via status fields:** Reservations use `cancelled`. Drivers/vehicles use
  `inactive`. No `deletedAt` columns - keeps queries simple, audit trail in `audit_logs`.
- **tsconfig `module: CommonJS` for backend:** Avoids `.js` extension requirement in relative
  imports. tsx handles transpilation; no compile step needed for dev or initial prod.
- **Caddyfile HSTS without `preload`:** Domain is new. `preload` added after 6+ months stable
  in production to avoid irreversible browser preload list registration.

## Session Notes

**2026-05-22 - Bootstrap + DB migration session**
Monorepo fully scaffolded. Migration applied. Health endpoint returning `db: "ok"`.

Key issues resolved during session:
- Native Windows PostgreSQL (postgres.exe) occupies port 5432 -> Docker postgres mapped to 5434
- No `.dockerignore` caused Windows `node_modules` to pollute Alpine container build
- Prisma binaryTargets needed `linux-musl-openssl-3.0.x` + `openssl` apk package for detection
- DATABASE_URL with `localhost` connects to native PG, not Docker -> must use port 5434

Next session starts here: Dashboard KPI endpoint, then Socket.io setup.

Pending from client (Janeth): brand palette, seed data, domain confirmation.
Not blocking development, blocking demo/delivery.
