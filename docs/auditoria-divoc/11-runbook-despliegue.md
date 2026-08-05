# 11 - Runbook de despliegue

1. Confirmar Node/Docker/pnpm compatibles, usando Node 22 LTS.
2. Confirmar `.env` productivo sin imprimir secretos.
3. Ejecutar `pnpm install --frozen-lockfile`.
4. Ejecutar `pnpm typecheck`, `pnpm test`, `pnpm build`.
5. Ejecutar auditoria de dependencias con aprobacion explicita para compartir metadatos con npm registry, o mirror privado.
6. Generar backup previo si hay DB existente.
7. Desplegar con `docker compose -f docker-compose.prod.yml up -d --build`.
8. Confirmar `divoc-migrate` exitoso.
9. Smoke: health API, login admin, dashboards, reserva publica, driver portal, client portal.
10. Confirmar cron backup y primer backup.
11. Registrar evidencia y version.

