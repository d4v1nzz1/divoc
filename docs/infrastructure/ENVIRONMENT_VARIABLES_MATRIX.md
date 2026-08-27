# DIVOC — matriz de variables de entorno

## Manejo de secretos

Se observaron `.env`, `.env.example` y `.env.production.example`. Este documento registra únicamente nombres/estado; no contiene valores. `.env` existe localmente, está ignorado por `.gitignore:14-20` y no está rastreado por Git en la línea base auditada.

Leyenda: **R** requerida; **C** condicional; **O** opcional/default; **UNUSED** declarada pero sin consumo efectivo observado; **NOT FORWARDED** el código la consume pero `docker-compose.prod.yml` no la inyecta.

## Base, runtime, autenticación y red

| Variable | Estado prod | Consumidor/uso | Evidencia |
|---|---|---|---|
| `POSTGRES_USER` | R, secreto operacional parcial | PostgreSQL, migrate, backup | prod compose `15,22,40,101` |
| `POSTGRES_PASSWORD` | R, secreto | PostgreSQL, URL de DB, backup | prod compose `16,40,58,102` |
| `POSTGRES_DB` | O | nombre de DB | prod compose `17,40,58,103` |
| `DATABASE_URL` | R para proceso fuera de Compose; derivada dentro | Prisma API/migrate | `schema.prisma:11-13`; prod compose `40,58` |
| `NODE_ENV` | R/fijada a production | API, cookies, Swagger/logging, Prisma | prod compose `57`; `app.ts:48-60`; `auth.ts:7-12` |
| `PORT` | O/fijada | API | prod compose `63`; `server.ts:10` |
| `HOST` | O/fijada | API bind | prod compose `64`; `server.ts:11` |
| `LOG_LEVEL` | O | Pino | prod compose `65`; `app.ts:46-55` |
| `TRUST_PROXY` | R/fijada true en arquitectura actual | IP cliente detrás de Caddy | prod compose `67`; `app.ts:42-45` |
| `CORS_ORIGINS` | R | CORS HTTP/Socket.io | prod compose `66`; `app.ts:84-89`; `socket.ts:9-13` |
| `RATE_LIMIT_MAX` | O | rate limit global | prod compose `68`; `app.ts:91-95` |
| `RATE_LIMIT_WINDOW` | O | ventana global | prod compose `69`; `app.ts:91-95` |
| `JWT_SECRET` | R, secreto | firma/verificación access JWT; fallback geocoding | prod compose `59`; `app.ts:100-104`; `socket.ts:23,45` |
| `JWT_ACCESS_EXPIRY` | O | expiración access JWT | prod compose `61`; `app.ts:103` |
| `JWT_REFRESH_SECRET` | UNUSED | Declarada/pasada, sin referencia productiva observada | prod compose `60`; búsqueda de código |
| `JWT_REFRESH_EXPIRY` | UNUSED | Declarada/pasada; servicio usa constante de 7 días | prod compose `62`; `auth.service.ts:7,69,114` |
| `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD` | C, secretos/PII | comando manual de creación inicial | `packages/db/src/create-production-admin.ts:4-26`; `docs/DEVOPS.md:166-184` |
| `ACME_EMAIL` | R | Caddy/ACME | prod compose `176-177`; `Caddyfile.prod:3-5` |

## Geocoding

| Variable | Estado prod | Consumidor/uso | Evidencia |
|---|---|---|---|
| `GEOCODING_PROVIDER` | O; Google por defecto en Compose | selección Google/Nominatim | prod compose `70`; `geocoding.ts:86-89` |
| `GOOGLE_MAPS_API_KEY_SERVER` | C, secreto; requerida si provider=google | Google Places/Geocoding | prod compose `71`; `geocoding.ts:230-249` |
| `GOOGLE_MAPS_API_KEY` | alias C, **NOT FORWARDED** | fallback de key | `geocoding.ts:230,247` |
| `GEOCODING_RATE_LIMIT_MAX` | O | límite específico | prod compose `72`; `geocoding.ts:92-95` |
| `GEOCODING_RATE_LIMIT_WINDOW` | O | ventana específica | prod compose `73`; `geocoding.ts:92-95` |
| `GEOCODING_CACHE_TTL_MS` | O | cache en memoria | prod compose `74`; `geocoding.ts:249` |
| `GOOGLE_MAPS_RESULT_LIMIT` | O | resultados máximos | prod compose `75`; `geocoding.ts:148` |
| `GEOCODING_VERIFICATION_SECRET` | R, secreto | firma de ubicación independiente del JWT | prod compose; `geocoding.ts:231-233`; verification service `:45` |
| `GEOCODING_VERIFICATION_TOKEN_TTL_SECONDS` | O | TTL token | prod compose; `geocoding.ts:104` |

## Cotizaciones y email

| Variable(s) | Estado prod | Consumidor/uso | Evidencia |
|---|---|---|---|
| `QUOTE_EMAIL_FROM`, `EMAIL_FROM` | O | remitente | prod compose `77-78`; quote service `647` |
| `EMAIL_PROVIDER` | C | `m365` (recomendado), `resend` o `sendgrid` | prod compose; servicio de cotizaciones |
| `RESERVATION_EMAIL_WORKER_ENABLED` | R | activa la cola de avisos de reservaciones web; `false` solo para rollback | prod compose; reservation email worker |
| `M365_TENANT_ID`, `M365_CLIENT_ID` | C | identidad de la aplicación de Microsoft Entra usada por Graph para avisos y cotizaciones | reservation email worker y servicio de cotizaciones |
| `M365_CLIENT_CERTIFICATE_PATH` | C, secreto | ruta dentro del API al PEM con certificado y llave privada | `/run/secrets/m365_graph_certificate` en producción |
| `M365_CLIENT_CERTIFICATE_HOST_PATH` | C, secreto | archivo PEM del host montado como secreto de Docker | default `/opt/divoc/secrets/m365-graph.pem` |
| `RESERVATION_EMAIL_FROM`, `RESERVATIONS_OPS_EMAIL`, `RESERVATION_NOTIFICATION_TO` | R | emisor, audiencia de divoc-ops y destinatario operativo (`RESERVATION_NOTIFICATION_TO` queda como alias compatible) | defaults: `reservaciones@cdivoc.com` |
| `RESERVATION_EMAIL_TIME_ZONE` | O | zona IANA usada en el mensaje | default `America/Ciudad_Juarez` |
| `RESEND_API_KEY`, `SENDGRID_API_KEY` | C, secretos | API del proveedor alternativo seleccionado; no aplican con `m365` | prod compose; servicio de cotizaciones |
| `QUOTE_ISSUER_LEGAL_NAME` | C contractual | identidad del emisor | prod compose/example; quote service `239` |
| `QUOTE_ISSUER_COMMERCIAL_NAME` | O | identidad comercial | prod compose/example; quote service `240` |
| `QUOTE_ISSUER_RFC`, `QUOTE_ISSUER_ADDRESS`, `QUOTE_ISSUER_EMAIL`, `QUOTE_ISSUER_PHONE` | C contractual | datos legales/contacto | prod compose/example; quote service `241-244` |
| `QUOTE_VALIDITY_DAYS`, `QUOTE_TIME_ZONE`, `QUOTE_VERIFY_BASE_URL`, `QUOTE_ACCEPT_BASE_URL` | C/O | vigencia, timezone, verificación y enlace seguro de aceptación | prod compose/example; servicio de cotizaciones |
| `QUOTE_INCLUSIONS`, `QUOTE_EXCLUSIONS`, `QUOTE_TAX_DISCLOSURE`, `QUOTE_ADDITIONAL_CHARGES`, `QUOTE_CANCELLATION_POLICY` | O/C | términos del documento | prod compose/example; quote service `319-328` |

Compose inyecta explícitamente estas variables al contenedor API; editar el `.env` productivo configura el documento y su verificación sin montar el archivo dentro del contenedor.

## Backups y Object Storage

| Variable | Estado prod | Consumidor/uso | Evidencia |
|---|---|---|---|
| `POSTGRES_HOST`, `POSTGRES_PORT` | fijadas | `pg_dump` | prod compose `99-100`; backup script `18-30` |
| `BACKUP_DIR` | fijada | backup y API read-only | prod compose `76,104`; backup service `9-10` |
| `BACKUP_RETENTION_DAYS` | O | retención local | prod compose/example; backup script `11-12` |
| `RESTIC_REPOSITORY` | C | habilita copia off-site | prod compose `109`; backup script `52-54` |
| `RESTIC_PASSWORD` | C, secreto | cifrado Restic | prod compose `110`; backup script `58` |
| `AWS_DEFAULT_REGION` | C | S3 | prod compose `106`; backup script `55` |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | C, secretos | S3 | prod compose `107-108`; backup script `56-57` |
| `RESTIC_HOST` | O | etiqueta de snapshots | prod compose `111`; backup script `62-65` |
| `RESTIC_KEEP_DAILY`, `RESTIC_KEEP_WEEKLY`, `RESTIC_KEEP_MONTHLY` | O | retención off-site | prod compose `112-114`; backup script `67-69` |

## Variables documentales/legacy

`PUBLIC_API_URL`, `PUBLIC_WS_URL`, `PUBLIC_OPS_URL`, `PUBLIC_CDIVOC_URL`, `PUBLIC_DRIVERS_URL`, `PUBLIC_MIDIVOC_URL` y `PUBLIC_PASSENGER_URL` aparecen en `.env.example`/README, pero no se encontraron lecturas `import.meta.env` ni `process.env` en las aplicaciones. Las SPAs usan rutas same-origin `/api` y `/socket.io`; clasificación: **UNUSED en el build productivo observado**.

`LOKI_HOST` y `BACKUP_REMOTE_DESTINATION` aparecen comentadas/documentadas en rutas legacy; no existe servicio Loki ni rsync habilitado en el stack productivo. `RUN_DB_INTEGRATION` es solo de tests.

## Decisiones pendientes

1. Generar y custodiar secretos productivos; presencia local no acredita calidad, unicidad ni rotación.
2. Elegir Google vs Nominatim y restringir la key por API/servidor.
3. Elegir proveedor de email y verificar dominio/remitente.
4. Definir información legal de cotizaciones y corregir su inyección antes del go-live.
5. Inicializar y probar Restic; definir RPO/RTO.
6. Decidir si se separa el secreto de verificación geográfica del JWT.
