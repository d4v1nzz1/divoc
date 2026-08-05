# 15 - Scorecard readiness

| Categoria | Peso | Puntaje | Evidencia | Pendiente | Confianza |
|---|---:|---:|---|---|---|
| Alcance funcional | 10 | 7 | 6 apps, API amplia, modelos completos | UAT/alcance contractual exacto | Media |
| Flujos end-to-end | 20 | 11 | Servicios API probados | Sin e2e navegador/UAT | Media-baja |
| API e integraciones | 15 | 11 | 141 rutas, tests API, build | OpenAPI estatico/audit por endpoint | Media |
| Datos e integridad | 15 | 10 | 37 tablas, 33 migraciones, checks basicos 0 | Auditoria profunda/restauracion | Media |
| Seguridad y permisos | 10 | 6 | RBAC/JWT/helmet/rate limit | passwords iniciales, audit deps, pruebas dinamicas | Media-baja |
| Pruebas y calidad | 10 | 6 | 251 API tests pasan | frontends/e2e/lint/CI | Media |
| Infra y observabilidad | 10 | 5 | Docker/Caddy/backups/health | restore/alertas/metrics | Baja |
| Documentacion, UAT y entrega | 10 | 6 | docs/runbooks generados | UAT no ejecutado | Media |

Puntaje bruto: 62%.

Limites aplicados:

- P1 abiertos en seguridad/operacion/flujos criticos: maximo 75%.
- Restore no comprobado: maximo 90%.
- UAT no ejecutado: maximo 95%.
- Build pasa, por lo que no aplica bloqueo por build.

Porcentaje real recomendado: 62%.
Recomendacion: NO-GO para produccion formal hasta cerrar P1.

