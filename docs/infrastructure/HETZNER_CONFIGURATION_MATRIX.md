# DIVOC — matriz de configuración Hetzner

## Condición de uso

Esta matriz traduce la evidencia del repositorio al panel **Create Server**. No autoriza crear el servidor. El runbook existente prescribe un primer go-live single-host; no ofrece alta disponibilidad. SOURCE: `docs/DEVOPS.md:3-25`.

| HETZNER OPTION | RECOMMENDED VALUE | WHY | EVIDENCE | CONFIDENCE |
|---|---|---|---|---|
| Location | Ashburn (`ash`) | Está fijado en el runbook vigente; proximidad real a usuarios no está demostrada | `docs/DEVOPS.md:9,43` | HIGH sobre intención; LOW sobre sizing/latencia |
| Server type | CCX23, si aún está disponible en el panel | Es la selección explícita actual; no hay load test que la valide | `docs/DEVOPS.md:9,43` | MEDIUM |
| CPU architecture | x86_64 | CCX documentado y menor incertidumbre para `argon2`/Prisma; ARM no fue validado | API Dockerfile `:9-12`; Prisma schema `:6-9` | MEDIUM |
| Image / OS distribution | Ubuntu | El script usa apt y repo Docker para Ubuntu | `scripts/provision-ubuntu-production.sh:1-35` | HIGH |
| OS version | Ubuntu 24.04 LTS | Única versión expresamente soportada por documentación/scripts | provision script `:2`; `docs/DEVOPS.md:9,43` | HIGH |
| Ubuntu 26.04 | **NO seleccionar todavía** | No aparece ni fue validado; repositorio Docker/Compose para esa release no es demostrable desde el repo | misma evidencia | HIGH |
| Public IPv4 | YES | DNS documentado usa seis registros A y Caddy debe recibir tráfico público | `docs/DEVOPS.md:43-61` | HIGH |
| Public IPv6 | NO para el primer go-live | No hay AAAA ni dependencia IPv6; reduce superficie. Habilitar solo con reglas/AAAA deliberadas | DNS runbook `:57-70`; ausencia de AAAA | MEDIUM |
| Private Network | YES; Network `divoc-prod`, rango/subnet documentados | Runbook la requiere aunque el despliegue sea un solo nodo; facilita crecimiento/recuperación | `docs/DEVOPS.md:33-36,43` | HIGH |
| SSH key | REQUIRED; cargar llave pública del operador | No usar contraseña; no generar clave privada en esta auditoría | `docs/DEVOPS.md:31-32` | HIGH |
| Volumes | NO requerido por el Compose actual; **RECOMMENDED antes de datos reales si se adapta Compose** | Named volumes actuales viven en root disk. Un Hetzner Volume no se usa automáticamente | prod compose `:190-200` | HIGH |
| Volume capacity | UNKNOWN / REQUIRES OPERATOR DECISION | Sin tamaño/crecimiento DB, PDFs, logs o backups | schema PDFs `:1245-1248`; ausencia de métricas | HIGH |
| Volume mount purpose | PostgreSQL primario y, preferentemente, área local de backups separada lógicamente | Son los únicos datos críticos/persistentes de aplicación | prod compose `:18-20,82-83,115-118` | HIGH |
| Filesystem | ext4 como opción conservadora; validar operación/snapshots | El repositorio no prescribe filesystem | UNKNOWN | LOW |
| Firewall | YES, adjuntar `divoc-prod` | Deny-by-default y solo SSH/HTTP(S) | `docs/DEVOPS.md:37-42`; network matrix | HIGH |
| Backups | YES, activar Hetzner Backups | Runbook explícito; complementa, no reemplaza, dumps Restic | `docs/DEVOPS.md:43-45,162-164` | HIGH |
| Placement group | NO para single-host | Un solo servidor no obtiene anti-affinity; reconsiderar con HA | `docs/DEVOPS.md:24-25` | HIGH |
| Labels | `app=divoc`, `environment=production`, `role=all-in-one`, `managed-by=operator` | Identificación operativa; labels exactas no están definidas en repo | Recomendación | LOW |
| Cloud config | Dejar vacío en esta creación hasta revisar cloud-init; usar luego automatización aprobada | Existe script imperativo, no cloud-init definitivo | provision script completo | HIGH |
| Server name | `divoc-prod-01` | Coherente con nombres `divoc-prod` y admite futuros nodos; no está fijado literalmente | compose `name: divoc-prod`; Restic host default | MEDIUM |
| Primary disk | Capacidad del CCX23 documentado; confirmar headroom antes de go-live | Sin telemetría no se puede certificar suficiencia | ausencia de métricas | LOW |

Si `CCX23` o Ashburn no están disponibles en el panel actual, la sustitución es **OPERATOR DECISION REQUIRED**; no se debe inferir un SKU contemporáneo desde este repositorio.

## SSH

| Control | Recomendación | Estado de evidencia |
|---|---|---|
| SSH public key | REQUIRED | Explícito en runbook |
| Puerto | 22/tcp | Explícito en UFW; cambiarlo sería decisión operacional, no control sustitutivo |
| Root login | Inicial solo con key durante bootstrap; luego `PermitRootLogin no` tras validar segundo acceso | El script deliberadamente no lo deshabilita automáticamente (`:3-4`) |
| Password authentication | `PasswordAuthentication no` tras validar acceso por key | Runbook exige no habilitar contraseña |
| Admin user | `divoc`, sin contraseña, con sudo/Docker según política | Script crea `DEPLOY_USER=divoc`; pertenencia a grupo Docker equivale prácticamente a root |
| CIDR fuente | UNKNOWN / OPERATOR INPUT REQUIRED | Deben proporcionarse IP/CIDR administrativos |

## Cloud-init requirements (sin generar cloud-init)

| Acción | Clasificación | Evidencia/nota |
|---|---|---|
| system updates + unattended security updates | REQUIRED | provision script `:17-18,36` |
| admin user + authorized key | REQUIRED | `:38-47` |
| SSH hardening después de verificación | REQUIRED | runbook `:31-32,46-48`; no automatizado actualmente |
| host firewall/UFW | REQUIRED defensa en profundidad | script `:51-57`; además Hetzner Firewall |
| Docker CE + Compose plugin | REQUIRED | script `:20-36` |
| Node/pnpm host | NOT REQUIRED para despliegue Docker | runtimes dentro de imágenes |
| reverse proxy | REQUIRED dentro de Compose | Caddy service |
| directories/permissions (`/opt/divoc`, `.env` 0600) | REQUIRED | script `:49`; runbook `:108-118` |
| log directories/rotation | RECOMMENDED | Caddy rota; Docker logs no tienen límites declarados |
| monitoring agent/alerting | RECOMMENDED, proveedor UNKNOWN | no existe agente/dashboard/alertas |
| timezone/time sync | REQUIRED | cron/tokens/TLS; timezone de backup y DB están declarados, host no |
| fail2ban | RECOMMENDED y ya contemplado | script `:18,36` |
| backup bootstrap/Restic init | REQUIRED antes de go-live, no en cloud-init con secretos | runbook `:147-164` |
| clone/deploy/migrate/seed | NOT REQUIRED en cloud-init | separar provisioning de release; seed no automático |

## Datos y backup

| DATA | LOCATION | BACKUP REQUIRED | METHOD | RPO | RTO |
|---|---|---|---|---|---|
| PostgreSQL | `postgres_data` | YES, CRITICAL | dump diario cifrado Restic + Hetzner Backup; restauración ensayada | OPERATOR DECISION REQUIRED; schedule actual permite hasta ~24 h | OPERATOR DECISION REQUIRED |
| PDFs oficiales en DB | columnas `bytea` | YES, CRITICAL | incluidos en dump PostgreSQL | Igual que DB | Igual que DB |
| Dumps/checksums locales | `postgres_backups` | YES como staging, no única copia | Restic off-site | diario actual | OPERATOR DECISION REQUIRED |
| Certificados ACME | `caddy_data` | opcional | reemisión / Hetzner Backup | no crítico | minutos-horas, no validado |
| Access logs | `caddy_logs` | OPERATOR DECISION | ship/backup si hay requisito forense | UNKNOWN | UNKNOWN |
| Imágenes/estáticos/código | imágenes + Git | No, regenerable | rebuild desde SHA aprobado | N/A | depende del pipeline, no medido |
| URLs externas de recibos/PDF/XML | proveedores externos | UNKNOWN | contrato/política externa | OPERATOR DECISION REQUIRED | OPERATOR DECISION REQUIRED |

No hay evidencia de una restauración exitosa reciente (`docs/auditoria-divoc/10-backup-restore.md:9-17`).

## Capacidad y criterio de aceptación

El `CCX23` es la baseline documental, no una conclusión de carga. Antes de server creation idealmente obtener DB size y crecimiento, pero la solicitud prohíbe llamadas a producción y no hay datos en repo. Tras un staging representativo: medir p95/p99 de CPU, RSS por contenedor, conexiones PostgreSQL/WS, RPS, latencia, IOPS, tamaño/duración de backup, crecimiento diario DB/logs y margen de disco. Aceptación y umbrales: **OPERATOR DECISION REQUIRED**.
