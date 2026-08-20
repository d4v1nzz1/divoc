# DIVOC — auditoría de infraestructura pre-deployment Hetzner

Fecha: 2026-08-11
Baseline: `HEAD 195319b611868c5d8cde7603ada05c06db1925fd` + working tree observado
Método: inspección estática, read-only respecto del sistema; únicamente se creó documentación en `docs/infrastructure`.

## 1. Executive Summary

DIVOC es un monorepo pnpm con cinco SPAs React/Vite, una API Node/Fastify, Socket.io, un cron embebido, PostgreSQL 17, un job one-shot de migraciones, un contenedor de backups y Caddy como único ingress. El diseño productivo es single-host en Hetzner (CCX23/Ashburn/Ubuntu 24.04) y no ofrece alta disponibilidad.

La topología, dominios, TLS, firewall básico, backup y runbook existen. PostgreSQL queda correctamente privado en producción y Caddy expone solo 80/443. Sin embargo, el workspace no es un release reproducible: hay cambios/migración sin commit y los cinco Dockerfiles frontend no incluyen el nuevo paquete workspace `@divoc/ui-tokens`, requerido durante build. Tampoco existe evidencia actual de build productivo, restore ensayado, alertas ni configuración externa. Resultado: **NOT READY FOR DEPLOYMENT**.

Fuentes primarias: `package.json`, `pnpm-lock.yaml`, `docker-compose.prod.yml`, `docker/Caddyfile.prod`, `apps/*/Dockerfile`, `apps/divoc-api/src`, `packages/db/prisma`, `scripts/provision-ubuntu-production.sh`, `docs/DEVOPS.md`.

## 2. Current Architecture

```text
Internet -> Hetzner Firewall -> Caddy :80/:443
                                  |-> 5 Caddy estáticos internos :80
                                  |-> Fastify/Socket.io :3000
                                             |-> PostgreSQL :5432
                                             |-> cron waiting-time
                                             |-> geocoding/email HTTPS
                         backup cron -> PostgreSQL -> dump local -> Restic/S3 opcional
                         migrate one-shot ---------> PostgreSQL
```

Caddy enruta `www`, `ops`, `clientes`, `conductores` y `pasajero` bajo `cdivoc.com`; el apex redirige a `www`. Detalle: [PRODUCTION_ARCHITECTURE.md](PRODUCTION_ARCHITECTURE.md). SOURCE: `docker-compose.prod.yml:9-204`; `docker/Caddyfile.prod:19-131`.

## 3. Application Inventory

| Componente | Rol | Proceso/puerto | Datos | Público/interno |
|---|---|---|---|---|
| `cdivoc-web` | sitio/reserva pública | Caddy interno :80 | ninguno local | público vía `www` |
| `divoc-ops` | dashboard/admin | Caddy interno :80 | API/WS | público con auth de app |
| `midivoc-client` | portal cliente | Caddy interno :80 | API | público con auth de app |
| `divoc-drivers` | portal conductor | Caddy interno :80 | API/WS | público con auth de app |
| `divoc-passenger` | seguimiento pasajero | Caddy interno :80 | API/WS token | público por token |
| `divoc-api` | REST, auth, realtime, exports | Node :3000 | PostgreSQL/backups | solo red Docker |
| waiting-time cron | scheduler cada minuto | dentro del API | escribe DB/eventos | interno |
| `divoc-migrate` | migración Prisma | one-shot | esquema DB | interno |
| `postgres` | sistema de registro | :5432 | volumen crítico | interno |
| `divoc-backup` | dump/retención/off-site | cron 02:00 | backup volume | interno |
| `caddy` | TLS/reverse proxy/logs | :80/:443 TCP, :443 UDP | certificados/logs | público |

No se encontraron otras bases, caches, queues, workers separados, apps móviles, Kubernetes, PM2, Supervisor, Nginx o Traefik.

## 4. Technology Stack

- Node `>=22 <23`, `.nvmrc` 22, pnpm declarado `9.12.0`; Docker prepara pnpm major 9. SOURCE: `package.json:8-10,36`, `.nvmrc:1`, Dockerfiles.
- React 18.3, Vite 5.4, TypeScript 5.6/5.7, Tailwind 3.4 en cinco SPAs.
- Fastify 5, Socket.io 4.8, Prisma 5.22, Pino 9, node-cron 3, Argon2, PDFKit y ExcelJS.
- PostgreSQL `17-alpine`; Caddy `2-alpine`; Restic instalado desde Alpine.
- Builder nativo API: Python 3, make, g++, OpenSSL. Runtime API: OpenSSL.
- No se hallaron Python/Java/Go/PHP como runtimes de aplicación, ni ffmpeg/Chromium/ImageMagick/canvas/sharp/browser automation.

Las versiones de imagen no fijan patch/digest. Los valores exactos resueltos de paquetes JS residen en `pnpm-lock.yaml`; los rangos anteriores son los manifiestos de intención.

## 5. Runtime Requirements

Host documentado: Ubuntu 24.04 LTS x86_64, Docker CE, Buildx y Compose plugin, Git, UFW, Fail2ban, unattended-upgrades. SOURCE: `scripts/provision-ubuntu-production.sh:1-36`; `docs/DEVOPS.md:9`.

Ubuntu 26.04: **REQUIRES VALIDATION**. No existe evidencia de soporte ni prueba; no seleccionarlo para este release. Node/PostgreSQL/Caddy están aislados en Alpine y son **PROBABLY COMPATIBLE**, pero Docker CE/Compose/repo apt sobre 26.04 y el proceso completo siguen sin demostrarse. ARM64 también **REQUIRES VALIDATION** por dependencias nativas y Prisma; la matriz recomienda x86_64.

## 6. Production Processes

| Servicio | Working dir | Build | Start | Host/port | Health/logs/restart |
|---|---|---|---|---|---|
| API | `/app/apps/divoc-api` | DB generate/build, shared build, `tsc` | `node dist/server.js` | `0.0.0.0:3000` interno | endpoint DB-aware; stdout/Pino; always |
| 5 SPAs | `/app/apps/<app>` | `tsc && vite build` | Caddy interno | `:80` interno | sin healthcheck; stdout; always |
| DB | imagen oficial | N/A | entrypoint PostgreSQL | `5432` interno | `pg_isready`; stdout; always |
| migrate | `/app`/imagen API | imagen API | `prisma migrate deploy` | N/A | exit status; no restart |
| backup | imagen backup | apk Restic/tzdata | crond foreground | N/A | stdout, sin healthcheck; always |
| ingress | imagen Caddy | N/A | entrypoint | host 80/443 | access files + stdout; always |

No se ejecutaron comandos de build/start por restricción. El build se considera bloqueado estáticamente por ausencia de `ui-tokens` en los Dockerfiles frontend.

## 7. Networking

Producción crea bridge `divoc-net`. Solo Caddy publica puertos al host; PostgreSQL, API y frontends no. CORS usa allowlist y credenciales; Socket.io comparte allowlist. `TRUST_PROXY=true` es coherente mientras Caddy siga siendo el único ingress. El API escucha todas las interfaces del contenedor; no debe recibir mapping de host. IPv6 no es dependencia demostrada.

Detalle y firewall: [NETWORK_PORT_MATRIX.md](NETWORK_PORT_MATRIX.md).

## 8. Ports

Internet requerido: TCP 80/443 y, si se conserva HTTP/3, UDP 443; SSH TCP 22 solo desde CIDR administrativo. Internos: 3000 API, 80 SPAs, 5432 PostgreSQL. Desarrollo solamente: 5434, 3000 y 5173-5177. Deny all restante.

SOURCE: `docker-compose.prod.yml:178-181`; `docker-compose.yml:12-13,71-72`; `apps/*/vite.config.ts:26`.

## 9. Database Architecture

PostgreSQL 17 es la única fuente de verdad. Prisma declara provider PostgreSQL y `DATABASE_URL`. Se observaron 36 modelos, 37 enums y 36 directorios de migración en el workspace, uno de ellos sin commit al iniciar esta auditoría. Extensiones: `uuid-ossp`, `pgcrypto`, `pg_trgm`. No hay pooling explícito/PgBouncer ni SSL DB configurado; el canal es privado dentro del host.

Datos principales: usuarios/refresh tokens, clientes/pasajeros/conductores, itinerarios/reservaciones/stops/merges/eventos, notificaciones, servicios/notas/cotizaciones/PDFs, flota/patrimonio/gastos/combustible, tarifas, facturas/pagos/contabilidad y auditoría. SOURCE: `schema.prisma:324-1529`.

Seeds e imports existen, pero no forman parte del arranque productivo. Database name no secreto: se deriva de `POSTGRES_DB`, con default documentado; el valor operativo real no se reproduce aquí.

## 10. Persistence / Storage

Críticos: `postgres_data` y los PDFs binarios almacenados dentro de DB. Persistentes: dumps/checksums locales, certificados ACME. Regenerables: imágenes, SPAs, config runtime. Logs son operacionales y su retención es decisión del operador. No hay uploads locales; facturas/recibos usan URLs externas y su ownership/backup es desconocido.

El root disk puede alojar imágenes/capas/temporales/logs controlados. DB y staging de backups deberían tener persistencia y capacidad monitorizada; un Hetzner Volume es recomendable solo después de adaptar mounts, porque el Compose actual usa named volumes locales. Capacidad: **UNKNOWN**.

## 11. External Services

| Servicio | Finalidad | Config prod | Callback/webhook/DNS |
|---|---|---|---|
| ACME | certificados | email + 80/443 + DNS | depende de seis hosts DNS |
| Google Maps APIs o Nominatim | geocoding | provider; key condicional | sin callback |
| Resend o SendGrid | email de cotizaciones | provider/key/from condicional | sin webhook observado |
| S3 Object Storage + Restic | backup cifrado off-site | repo/región/credenciales/password | endpoint DNS; sin callback |
| Google Fonts, OSM/CARTO tiles, unpkg, maps.google.com | assets/mapas cliente | URLs hardcoded | tráfico desde navegador |

No se encontraron pagos, SMTP directo, WhatsApp, Supabase, Sentry o telemetría externa.

## 12. Environment Variables

Obligatorias/condicionales principales: `POSTGRES_*`, JWT access secret, `CORS_ORIGINS`, `ACME_EMAIL`, Google key si se elige Google, credenciales Restic/S3 si se habilita off-site y proveedor/key de email si se envía email. El `.env` local está presente pero ignorado/no trackeado; no se reportaron valores.

Hay drift material: variables legales/funcionales de cotización aparecen en el example y código, pero no se pasan al contenedor API; `BACKUP_RETENTION_DAYS` tampoco se pasa. `JWT_REFRESH_SECRET/EXPIRY` se pasan pero no son consumidas por la lógica observada. Matriz completa: [ENVIRONMENT_VARIABLES_MATRIX.md](ENVIRONMENT_VARIABLES_MATRIX.md).

## 13. DNS / Domains

Seis registros A a la IPv4 del servidor: apex, `www`, `ops`, `clientes`, `conductores`, `pasajero`. TLS requerido en todos; apex redirige a `www`. No hay necesidad demostrada de AAAA. Propiedad, proveedor, TTL, IP final y estado de DNSSEC: **UNKNOWN / REQUIRES OPERATOR DECISION**.

Los dominios `divochub.com` y `midivoc.com` son referencias legacy de README/Caddyfile no productivo; no forman parte de `Caddyfile.prod`.

## 14. Security Findings

| Severidad | Hallazgo | Evidencia/impacto |
|---|---|---|
| CRITICAL | Ninguno confirmado por inspección estática | Esto no equivale a un secret scan histórico ni a una auditoría de dependencias |
| HIGH | Compose de desarrollo expone DB/API y contiene placeholder de credencial; usarlo en prod abriría superficie | `docker-compose.yml:4-76`; prod compose corrige esto |
| HIGH | Backup off-site puede quedar deshabilitado silenciosamente como configuración válida | `docker/backup.sh:52-75`; pérdida junto con host |
| HIGH | Descarga admin de dump completo vía API tiene impacto máximo si una cuenta admin es comprometida | `routes/backups.ts:8-28`; está protegida por rol y registra export |
| MEDIUM | Contenedores sin hardening explícito (usuario no-root/cap drops/read-only/no-new-privileges) | Dockerfiles/Compose |
| MEDIUM | Tags de imágenes no fijados a digest/patch introducen deriva/supply-chain operativa | Dockerfiles y Compose |
| MEDIUM | No hay monitoreo/alertas ni límites de logs/recursos | docs auditoría observabilidad; Compose |
| MEDIUM | `TRUST_PROXY=true` confiaría forwarding si API se publicara accidentalmente | hoy mitigado porque no tiene `ports` |
| LOW | Caddyfile legacy contiene un correo ACME literal y dominios antiguos | `docker/Caddyfile:5-11,45,85`; producción monta otro archivo |
| INFORMATIONAL | Helmet, rate limit, CORS allowlist, cookies HttpOnly/Secure prod, JWT/RBAC y namespaces WS autenticados están presentes | `app.ts:81-104`; `auth.ts:6-12`; `realtime/socket.ts:16-85` |

No se confirmó ningún secreto productivo hardcoded en archivos rastreados. `.env` está ignorado/no trackeado. Permisos reales del `.env` del futuro servidor, calidad/rotación de secretos, configuración SSH efectiva, historial Git remoto, seguridad de proveedor/DNS y vulnerabilidades de dependencias: **UNKNOWN**. No se ejecutó auditoría online de paquetes.

## 15. Backup Requirements

El cron diario hace `pg_dump` plain + gzip a archivo parcial, valida gzip, renombra atómicamente, calcula SHA-256 y retiene localmente. Si Restic está configurado, cifra/sube, aplica retención y ejecuta `restic check`. Hetzner Backups está requerido por runbook como segunda capa.

Clasificación: DB/PDFs críticos; dumps persistentes; código/estáticos regenerables; logs y caches efímeros salvo requisitos regulatorios. RPO técnico máximo implícito del cron: hasta aproximadamente 24 horas, pero el RPO aceptable y RTO son **OPERATOR DECISION REQUIRED**. Restore no verificado: P1.

## 16. Capacity Requirements

Estático: Docker host Linux x86_64 recomendado, almacenamiento persistente, salida HTTPS, capacidad de build y recursos para PostgreSQL + Node + múltiples contenedores Caddy. El repositorio propone CCX23, pero no hay carga, volumen ni concurrencia que lo valide.

Requiere load test/telemetría: RPS y latencias p95/p99, usuarios/WS simultáneos, job duration, pool/conexiones DB, CPU/RSS, IOPS, DB/PDF/log growth, tamaño/duración backup, ancho de banda y headroom. No se inventan cantidades de RAM/disk/tráfico.

## 17. Hetzner Configuration

Selección soportada por repo: Ashburn, CCX23 si disponible, x86_64, Ubuntu 24.04 LTS, IPv4 pública sí, IPv6 no requerida, Private Network sí, SSH key requerida, Firewall sí, Hetzner Backups sí, Placement Group no, cloud config vacío hasta revisión. Volume: no consumido por Compose actual; recomendado condicional con capacidad desconocida.

Matriz y razones: [HETZNER_CONFIGURATION_MATRIX.md](HETZNER_CONFIGURATION_MATRIX.md).

## 18. Deployment Blockers

P0: Dockerfiles frontend sin paquete `ui-tokens`; working tree no reproducible. P1: env de cotizaciones no inyectado, restore/off-site/monitoring/release gates/capacidad/config externa no verificados. P2: healthchecks, hardening, tags, logs, env drift y scheduler single-instance.

Registro: [PRODUCTION_BLOCKERS.md](PRODUCTION_BLOCKERS.md).

## 19. Unknowns / Operator Decisions

1. Si el SHA/working tree observado será el release y qué cambios pendientes entran.
2. Disponibilidad actual de CCX23/Ashburn y aprobación de costo.
3. Sizing validado, disk/Volume y umbrales de capacidad.
4. CIDR SSH, custodios de keys, política sudo/Docker y hardening final.
5. Propiedad/proveedor/TTL/DNSSEC/Cloudflare y ventana DNS.
6. Valores/rotación/custodia de secretos; no inferibles por presencia.
7. Google vs Nominatim, proveedor de email, datos legales de cotización.
8. Bucket/endpoint/credenciales Restic y evidencia de restore.
9. RPO, RTO, retención de audit/access logs y documentos externos por URL.
10. SLOs, monitoreo, alertas, respuesta a incidentes y ventana de mantenimiento.
11. Compatibilidad Ubuntu 26.04/ARM64 si se insiste en desviarse del runbook.
12. Necesidad futura de HA, réplica DB, scheduler separado y private networking multi-node.

## 20. Final Production Readiness Verdict

La infraestructura objetivo es coherente para un primer despliegue single-host y aplica controles básicos correctos: ingress único, TLS automático, DB privada, migraciones one-shot, health DB, firewall y backups diseñados. No obstante, el release actual tiene dos P0 y no existe evidencia de gates/restore/operación externa. Crear el servidor antes de cerrarlos produciría capacidad ociosa y presión para desplegar un artefacto no reproducible.

## TOP 10 ACTIONS BEFORE SERVER CREATION

1. Congelar un SHA limpio y aprobado que incluya migraciones y todos los cambios destinados a producción.
2. Corregir los cinco Dockerfiles para incluir `@divoc/ui-tokens` y validar builds desde checkout limpio.
3. Alinear `docker-compose.prod.yml` con todas las variables de cotización, geocoding y retención realmente consumidas.
4. Ejecutar el gate de release: install frozen, typecheck, tests, builds y validación de Compose.
5. Aprobar datos legales, proveedor de geocoding/email y estrategia segura de secretos.
6. Inicializar Restic y demostrar backup, checksum, snapshot off-site y restore aislado.
7. Definir RPO/RTO, retenciones y responsables operativos.
8. Validar CCX23/disk/Volume con métricas o prueba de carga y definir alertas de capacidad.
9. Confirmar llave/CIDR SSH, propiedad DNS y los seis registros A con plan TLS.
10. Implantar monitoreo/alertas y aprobar runbooks de go-live, rollback e incidente.

**NOT READY FOR DEPLOYMENT**
