# 09 - Observabilidad

## Encontrado

- Fastify con Pino.
- Health check publico con DB: `/api/public/health`.
- Docker healthcheck para Postgres.
- Socket.io para eventos ops/driver/passenger.
- Audit logs en DB.
- Waiting time job con eventos.
- Caddy logs en volumen productivo `caddy_logs`.

## Brechas

- No se encontraron dashboards/alertas externas.
- No se verificaron correlation IDs end-to-end.
- No se verifico alerta por job detenido, backup fallido, correos fallidos, cobros/CFDI fallidos.
- No se verifico monitoreo CPU/memoria/disco/conexiones DB/slow queries.
- No hay readiness/liveness separados por dependencia para API mas alla de health publico.

