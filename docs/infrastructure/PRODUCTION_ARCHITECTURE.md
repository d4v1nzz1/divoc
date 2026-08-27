# DIVOC — arquitectura de producción observada

## Alcance y línea base

Auditoría estática realizada el 2026-08-11 sobre `HEAD 195319b611868c5d8cde7603ada05c06db1925fd` más el working tree observado. El árbol tenía cambios y migraciones sin commit; por tanto, esta arquitectura describe el workspace, no un artefacto reproducible publicado. No se ejecutaron builds, tests, contenedores, migraciones ni llamadas externas.

## Topología real

```text
Internet
  | TCP 80/443, UDP 443
  v
Caddy 2 (TLS/ACME, headers, routing, access logs)
  |
  +-- www.cdivoc.com ----------> cdivoc-web:80 (SPA pública)
  |       +-- /api/public/* ---> divoc-api:3000
  +-- ops.cdivoc.com ----------> divoc-ops:80 (SPA administrativa)
  |       +-- /api/* ----------> divoc-api:3000
  |       +-- /socket.io/* ----> divoc-api:3000
  +-- clientes.cdivoc.com -----> midivoc-client:80
  |       +-- /api/* ----------> divoc-api:3000
  |       +-- /socket.io/* ----> divoc-api:3000
  +-- conductores.cdivoc.com --> divoc-drivers:80
  |       +-- /api/* ----------> divoc-api:3000
  |       +-- /socket.io/* ----> divoc-api:3000
  +-- pasajero.cdivoc.com -----> divoc-passenger:80
          +-- /api/public/passenger/* -> divoc-api:3000
          +-- /socket.io/* -----------> divoc-api:3000

divoc-api:3000 (Fastify + Socket.io + cron cada minuto)
  +-- PostgreSQL 17:5432 (Prisma; única fuente de verdad)
  +-- volumen de backups montado read-only
  +-- HTTPS -> Google Maps o Nominatim
  +-- HTTPS -> Microsoft Graph (M365), Resend o SendGrid para email

divoc-backup (cron diario 02:00, pg_dump + gzip + SHA-256)
  +-- PostgreSQL 17:5432
  +-- postgres_backups
  +-- HTTPS -> Object Storage S3 mediante Restic, si se configura

divoc-migrate (one-shot antes del API)
  +-- prisma migrate deploy -> PostgreSQL
```

Evidencia: `docker-compose.prod.yml:9-204`, `docker/Caddyfile.prod:19-131`, `apps/divoc-api/src/server.ts:6-16`, `apps/divoc-api/src/realtime/socket.ts:8-88`, `apps/divoc-api/src/jobs/waiting-time.job.ts:18-36`.

## Inventario de aplicaciones y procesos

| Componente | Tecnología/runtime | Build / inicio | Puerto/bind | Dependencias | Persistencia | Exposición |
|---|---|---|---|---|---|---|
| `cdivoc-web` | React 18, Vite 5; build Node 22.23.2 Alpine; Caddy 2 Alpine en runtime | `pnpm build`; Caddy `:80` | 80/tcp interno | API pública, Google Fonts | Imagen estática, regenerable | Pública vía `www` |
| `divoc-ops` | React 18, Vite 5, Leaflet, Socket.io client | `pnpm build`; Caddy `:80` | 80/tcp interno | API, WebSocket, OSM/CARTO, Google Fonts | Regenerable | Pública en red, autenticación de aplicación |
| `midivoc-client` | React 18, Vite 5 | `pnpm build`; Caddy `:80` | 80/tcp interno | API, Google Fonts | Regenerable | Pública en red, autenticación de aplicación |
| `divoc-drivers` | React 18, Vite 5, Socket.io client | `pnpm build`; Caddy `:80` | 80/tcp interno | API, WebSocket, Google Maps link | Regenerable | Pública en red, autenticación de aplicación |
| `divoc-passenger` | React 18, Vite 5, Leaflet, Socket.io client | `pnpm build`; Caddy `:80` | 80/tcp interno | API por token, WebSocket, OSM, Google Fonts/unpkg | Regenerable | Pública por token |
| `divoc-api` | Node 22.23.2 Alpine, TypeScript, Fastify 5, Socket.io 4, Prisma 5 | `pnpm build`; `node dist/server.js` | 3000/tcp, `0.0.0.0` dentro de red Docker | PostgreSQL, geocoding, email | PostgreSQL; lectura de backups | Solo Caddy, no publicado al host |
| `waiting-time job` | `node-cron`, embebido en API | inicia con API; `*/1 * * * *` | ninguno | PostgreSQL, Socket.io | escribe eventos/auditoría en DB | Interno |
| `divoc-migrate` | Imagen de API/Prisma | `prisma migrate deploy`, one-shot | ninguno | PostgreSQL sano | modifica esquema | Interno, debe terminar antes del API |
| `postgres` | `postgres:17-alpine` | entrypoint oficial | 5432/tcp interno | volumen e init SQL | `postgres_data` | Privado en `divoc-net` |
| `divoc-backup` | PostgreSQL 17 Alpine + Restic + cron | `crond -f`; script diario | ninguno | PostgreSQL, S3 opcional | `postgres_backups` | Interno; salida HTTPS opcional |
| `caddy` ingress | `caddy:2-alpine` | entrypoint oficial | 80/tcp, 443/tcp+udp host | DNS público, ACME, servicios internos | certificados/config/logs | Único servicio público |

Sources: `package.json:8-36`; `apps/*/package.json`; `apps/*/Dockerfile`; `docker-compose.prod.yml:10-200`; `docker/backup.cron:1-8`.

No se encontraron workers separados, Redis, queues, Kubernetes, PM2, systemd de aplicación, Supervisor, Nginx, Traefik, aplicaciones móviles nativas ni múltiples repositorios anidados. `scripts/provision-ubuntu-production.sh` sí administra servicios host (`docker`, `fail2ban`, `unattended-upgrades`) mediante systemd. SOURCE: inventario recursivo; `scripts/provision-ubuntu-production.sh:17-36`.

## Stack y compatibilidad

| Requisito | Evidencia | Evaluación para Ubuntu 26.04 |
|---|---|---|
| Host | El runbook y aprovisionador especifican Ubuntu 24.04 LTS | **REQUIRES VALIDATION**: 26.04 no está contemplado ni probado por el repositorio |
| Node.js | `22.23.2`; `.nvmrc` 22.23.2; imágenes `node:22.23.2-alpine` | **PINNED** dentro de Docker; host Node no es necesario para el stack productivo documentado |
| pnpm | `packageManager pnpm@9.12.0`; Docker prepara `pnpm@9.12.0` | **PINNED** para desarrollo y builds Docker |
| Docker / Compose | Docker CE y compose plugin instalados desde repo oficial | **REQUIRES VALIDATION** en 26.04: no hay versión mínima/fijada ni evidencia del repo Docker para esa release |
| PostgreSQL | `postgres:17-alpine`; extensiones `uuid-ossp`, `pgcrypto`, `pg_trgm` | **PROBABLY COMPATIBLE** dentro de Docker |
| Caddy / Restic | tags Alpine no fijados a patch | **PROBABLY COMPATIBLE**, con riesgo de deriva de imagen |
| CPU | No hay arquitectura fijada; Prisma declara `native` y musl/OpenSSL 3 | **REQUIRES VALIDATION** para ARM64; x86_64 es la arquitectura del CCX23 documentado |
| Python, gcc/make/g++, OpenSSL | Solo en builder API para `argon2`/Prisma; OpenSSL en runtime | **PROBABLY COMPATIBLE** dentro del Dockerfile |
| Java, Go, PHP, ffmpeg, Chromium, ImageMagick, canvas, sharp, Playwright/Puppeteer | No encontrados | **NOT REQUIRED** por evidencia actual |

Sources: `package.json:8-10,36`; `.nvmrc:1`; `apps/divoc-api/Dockerfile:9-12,43-45`; `packages/db/prisma/schema.prisma:6-13`; `scripts/provision-ubuntu-production.sh:1-35`.

## Base de datos

```text
Todas las SPAs
      ↓ HTTP
divoc-api / cron / migrate / backup
      ↓ Prisma o protocolo PostgreSQL
PostgreSQL 17 / base POSTGRES_DB
      ↓
36 modelos/tablas observados, 37 enums, 36 directorios de migración
```

- Motor: PostgreSQL 17 Alpine. ORM: Prisma 5.22 (rango declarado `^5.22.0`).
- Conexión: `DATABASE_URL` para API/migraciones; variables `POSTGRES_*` para servidor/backup. No hay PgBouncer desplegado.
- Pooling: configuración explícita no encontrada; se usan valores por defecto de Prisma. `connection_limit` aparece solo como ejemplo comentado.
- SSL: no se configura en la URL de producción; el tráfico DB queda en bridge Docker del mismo host. Para DB remota/managed: **UNKNOWN / REQUIRES OPERATOR DECISION**.
- Init: tres extensiones y timezone; solo se ejecuta al crear por primera vez un volumen vacío.
- Seeds/imports: existen, pero no forman parte de `docker-compose.prod.yml` y no deben ejecutarse automáticamente.
- Fuente de verdad: PostgreSQL. No se encontró otra base, cache o réplica con datos duplicados.
- El schema contiene datos críticos de identidad, clientes, pasajeros, conductores, reservaciones, operaciones, flota/patrimonio, tarifas, cotizaciones y PDFs binarios, facturación/pagos, contabilidad, refresh tokens y audit logs.

Sources: `packages/db/prisma/schema.prisma:6-13,324-1529`; `docker/postgres/init.sql:6-12`; `packages/db/package.json`; `docker-compose.prod.yml:10-43`.

## Persistencia y filesystem

| Ruta/volumen | Servicio | Datos | Clase | Regenerable | Backup |
|---|---|---|---|---|---|
| `postgres_data:/var/lib/postgresql/data` | PostgreSQL | Toda la base, incluidos PDFs `bytea` | CRITICAL | No | Sí, dump + snapshot/volume según política |
| `postgres_backups:/backups` | backup/API | dumps gzip y checksums | PERSISTENT | Sí desde DB mientras DB exista | Debe copiarse off-site; no confiar en copia local única |
| `caddy_data:/data` | Caddy | certificados/estado ACME | PERSISTENT operacional | Sí, reemisión posible | Opcional |
| `caddy_config:/config` | Caddy | estado de runtime | REGENERABLE | Sí | No requerido |
| `caddy_logs:/var/log/caddy` | Caddy | cinco access logs rotados | EPHEMERAL/auditoría operacional | No, pero no es sistema de registro contractual | Retención/operator decision |
| capa de contenedores / Docker logs | todos | binarios, estáticos, stdout/stderr | EPHEMERAL | Sí | No |
| URLs `pdfUrl`, `xmlUrl`, `receiptUrl` | DB referencia recursos externos | documentos fuera del repositorio | UNKNOWN | UNKNOWN | OPERATOR DECISION REQUIRED |

No se encontró un directorio de uploads. Los PDF de cotización publicados/aceptados se guardan como `Bytes` en PostgreSQL (`schema.prisma:1245-1248`); exportaciones PDF/XLSX/CSV se generan en memoria y se transmiten como respuesta. El crecimiento dominante no puede estimarse sin métricas de filas, tamaño de PDFs, logs y retención.

El Compose usa named volumes locales: todos residen en el disco del servidor salvo reconfiguración externa. Un Hetzner Volume separado no será usado automáticamente por el Compose actual; requeriría una decisión y cambio posterior de mounts. SOURCE: `docker-compose.prod.yml:18-20,82-83,115-118,182-200`.

## Servicios externos

| Servicio | Propósito | Red servidor | Config/callback |
|---|---|---|---|
| Let's Encrypt/ACME | TLS automático Caddy | HTTPS/ACME saliente y 80/443 entrante | `ACME_EMAIL`; DNS debe resolver antes de emitir |
| Google Places + Geocoding | autocomplete y verificación | HTTPS | key server-side; sin callback/webhook |
| Nominatim/OpenStreetMap | fallback de geocoding | HTTPS | user-agent hardcoded; sin key |
| Microsoft Graph, Resend o SendGrid | enviar PDFs de cotización | HTTPS | M365 usa certificado y buzón restringido; los alternativos usan provider + key + remitente |
| S3-compatible Object Storage + Restic | backup cifrado off-site | HTTPS | endpoint/repo, región, access key, secret, contraseña Restic |
| OSM/CARTO tiles, Google Fonts, unpkg, maps.google.com | mapas, fuentes, CSS/enlace en navegador | salida HTTPS desde clientes, no necesariamente servidor | CSP/privacidad/availability operator decision |

No se encontraron Stripe, WhatsApp, SMTP directo, Supabase, telemetría, Sentry ni webhooks entrantes. Sources: `apps/divoc-api/src/routes/geocoding.ts:56-58,86-249`; `apps/divoc-api/src/services/service-quotes.service.ts:647-686`; `docker/backup.sh:52-75`; archivos `index.html` y mapas de frontends.

## Procesos: operación y escala

- `restart: always` para servicios persistentes; migración `restart: "no"`. SOURCE: `docker-compose.prod.yml:13,35,51,92,128-175`.
- Solo PostgreSQL tiene healthcheck de Compose. El API tiene `/api/public/health` que incluye `SELECT 1`, pero no está conectado a `healthcheck`; SPAs, Caddy y backup tampoco tienen healthcheck.
- API y PostgreSQL registran a stdout/stderr; Caddy registra acceso a archivos rotados; backup redirige cron a stdout/stderr.
- El cron de waiting-time presupone un solo contenedor y su lock es solo en proceso. Escalar el API horizontalmente requiere validar coordinación del scheduler. SOURCE: `waiting-time.job.ts:31-36`.
- No se declaran límites/reservas CPU/RAM, concurrencia, pool DB ni límites de Docker logs.

## Capacidad

Requisitos estáticos: Linux con Docker/Compose, almacenamiento persistente para DB, espacio temporal para construir seis imágenes, RAM suficiente para PostgreSQL + Node + siete Caddy/servicios auxiliares, y salida HTTPS. No hay mínimos cuantificados verificables.

El runbook vigente nombra `CCX23` en Ashburn (`docs/DEVOPS.md:9,43`); esto es una decisión documental existente, no una capacidad demostrada. Antes de confirmar tamaño se requieren: CPU/RAM p50/p95/p99, latencia y RPS HTTP/WS, conexiones concurrentes, tamaño/crecimiento DB, tamaño/frecuencia de PDFs, duración de queries, pool/conexiones DB, tiempo/tamaño de backup, espacio de imágenes/logs y carga del cron. Todo sizing distinto del CCX23 documentado **REQUIRES LOAD TEST / OPERATOR DECISION**.
