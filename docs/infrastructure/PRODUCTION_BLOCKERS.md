# DIVOC — bloqueadores de producción

## Veredicto

**NOT READY FOR DEPLOYMENT** sobre el workspace auditado. La arquitectura objetivo está definida, pero el artefacto no es reproducible desde un SHA limpio y el build productivo de los cinco frontends es estáticamente inconsistente con la dependencia nueva `@divoc/ui-tokens`. Además faltan validaciones operativas obligatorias.

## P0 — BLOCKER

| ID | Hallazgo | Evidencia | Condición de cierre |
|---|---|---|---|
| P0-01 | Los cinco Dockerfiles frontend no copian `packages/ui-tokens/package.json` antes de `pnpm install` ni el source antes del build, pero cada app declara/importa `@divoc/ui-tokens`. El build de imagen actual no dispone del workspace package. | apps `package.json`; `tailwind.config.ts:2`; Dockerfiles `:10-21` | Corregir Docker build context/steps y demostrar cinco builds productivos desde checkout limpio |
| P0-02 | El workspace auditado no corresponde a un release reproducible: múltiples cambios y una migración están sin commit. | `git status` al 2026-08-11; HEAD registrado | Commit/review, SHA aprobado, working tree limpio y release trazable |

## P1 — MUST FIX BEFORE PRODUCTION

| ID | Hallazgo | Riesgo/evidencia | Condición de cierre |
|---|---|---|---|
| P1-01 | Variables legales/funcionales de cotización del example prod no se inyectan al API | Documentos con defaults/null o URL de verificación ausente; prod compose `:56-81` vs quote service `:233-328` | Alinear contrato de env y validar PDF/email en imagen productiva |
| P1-02 | No hay evidencia de restore completo probado | Backup sin restore no acredita recuperación; audit backup `:9-17` | Ensayo en DB aislada, tiempos y evidencia; definir RPO/RTO |
| P1-03 | Restic off-site es opcional en runtime y su estado real es desconocido | Script permite backup solo local (`backup.sh:52-75`) | Bucket privado, credenciales, `restic init`, snapshot y `restic check` verificados |
| P1-04 | No se ejecutó validación del release actual | Por restricción de auditoría no se corrieron typecheck/test/build/config | Pipeline/control previo aprobado: frozen install, typecheck, tests, builds y `compose config --quiet` |
| P1-05 | No existe CI/CD observado | `.github` no contiene workflows; validaciones dependen de operación manual | Definir gate reproducible o checklist firmado previo al deploy |
| P1-06 | Secretos productivos, DNS, SSH CIDR y ownership no son verificables desde repo | Son acciones externas | Completar checklist sin exponer valores; probar acceso key-only y DNS/TLS |
| P1-07 | No hay alertas/monitoring para host, DB, job, backup, certificado o email | `docs/auditoria-divoc/09-observabilidad.md:13-19` | Monitoreo mínimo y canal de alertas operativo |
| P1-08 | La política de persistencia/root disk y capacidad no está validada | Named volumes locales; sin métricas | Decidir disk/Volume, umbrales y headroom; evitar DB/backups/logs sin control de capacidad |

## P2 — SHOULD FIX

| ID | Hallazgo | Evidencia/recomendación |
|---|---|---|
| P2-01 | API/SPA/Caddy/backup sin healthchecks de Compose | Solo PostgreSQL tiene healthcheck (`prod compose:21-25`) |
| P2-02 | Algunas imágenes base todavía usan tags móviles | Node y pnpm están fijados en `node:22.23.2-alpine` y `pnpm@9.12.0`; `postgres:17-alpine` y `caddy:2-alpine` aún requieren estrategia de updates/digests |
| P2-03 | Contenedores no declaran usuario no-root, FS read-only, cap drops ni no-new-privileges | Dockerfiles/Compose; evaluar hardening compatible |
| P2-04 | Docker stdout logs sin límites declarados; Caddy puede retener varios GB | cinco logs, 100 MB y 10 rollovers cada uno (`Caddyfile.prod`) |
| P2-05 | Variables declaradas pero no efectivas (`JWT_REFRESH_*`, `BACKUP_RETENTION_DAYS`, geocoding verification) | Environment matrix; eliminar drift o implementar consumo/inyección |
| P2-06 | Refresh cookie no declara `domain`; `sameSite=lax` | Funciona same-origin por subdominio, pero validar refresh por cada portal (`auth.ts:6-13`) |
| P2-07 | Compose dev publica DB/API y usa credencial placeholder | No usar jamás `docker-compose.yml` en producción; prod compose sí mantiene DB privada |
| P2-08 | `docker/Caddyfile` legacy contiene dominios y email ACME distintos | Prod monta `Caddyfile.prod`; retirar ambigüedad o proteger procedimiento |
| P2-09 | Scheduler embebido presupone una instancia | No escalar API horizontalmente sin coordinación/leader/lock distribuido |
| P2-10 | Ubuntu 26.04 y ARM64 no validados | Mantener Ubuntu 24.04/x86_64 para este release |

## P3 — IMPROVEMENT

- Separar liveness de readiness y evitar que el único health público exponga más detalle del necesario.
- Definir SLOs, dashboard, correlation IDs y retención/auditoría de logs.
- Evaluar CSP para SPAs y self-host de fuentes/assets externos.
- Formalizar rollback de migraciones retrocompatibles y restore para las no retrocompatibles.
- Evaluar HA (segundo nodo, DB managed/replicada, scheduler desacoplado) después del primer go-live.

## Top 10 acciones antes de crear el servidor

1. Congelar un SHA limpio y aprobado que incluya todas las migraciones requeridas.
2. Corregir los cinco Dockerfiles para incluir `@divoc/ui-tokens` y demostrar builds productivos limpios.
3. Alinear todas las variables de cotización/geocoding/retención con `docker-compose.prod.yml`.
4. Ejecutar el gate de release (install frozen, typecheck, tests, builds y validación de Compose) sin efectos externos.
5. Definir y aprobar secretos, proveedor de email/geocoding y datos legales sin registrarlos en Git.
6. Probar backup + restore aislado y aprobar RPO/RTO.
7. Crear/validar el diseño de Object Storage privado Restic y su monitoreo.
8. Confirmar capacidad del CCX23, política de disco/Volume y alertas de capacidad.
9. Obtener CIDR SSH, llave pública, ownership del dominio y plan DNS/TLS.
10. Implantar monitoreo/alertas mínimo y aprobar runbook de incidente/rollback.
