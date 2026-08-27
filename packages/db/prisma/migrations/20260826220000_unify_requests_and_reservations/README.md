# Despliegue SOL/RSV

Esta migración es expand/backfill y no elimina registros, eventos ni auditoría. La migración anterior agrega y confirma primero los nuevos estados del enum requeridos por PostgreSQL.

## Orden operativo

1. Detener mutaciones del API y registrar el SHA del release.
2. Ejecutar y verificar un backup completo antes de migrar.
3. Aplicar `prisma migrate deploy`; no ejecutar SQL manual por separado.
4. Activar el API y los frontends del mismo release.
5. Ejecutar `reconcile.sql` en modo de solo lectura y conservar su salida con la evidencia del release.

Las consultas de anomalÃ­as deben producir cero:

- SOL activas visibles como reservaciÃ³n operativa;
- solicitudes `converted` sin RSV;
- RSV digitales sin solicitud;
- conversiones parciales;
- cotizaciones con más de un enlace de aceptación activo;
- enlaces consumidos sin cotización aceptada;
- aceptaciones por enlace sin entrega consumida;
- hashes de token malformados;
- cotizaciones digitales aceptadas sin conversión completa.

La consulta final verifica específicamente el alias `SOL-202608-000031`, su encabezado canónico y el borrador financiero migrado. Si una anomalía no es cero, no se debe improvisar una reversión SQL: mantener el API fuera de mutación, conservar evidencias y restaurar el backup en una base aislada conforme al runbook de despliegue.
