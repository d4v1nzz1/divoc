# 14 - Plan de cierre al 100%

## Ola 0 - Proteccion inmediata

1. Retirar/rotar credenciales iniciales estaticas y forzar primer cambio de password. Aceptacion: ningun script productivo contiene passwords reutilizables.
2. Ejecutar audit de dependencias con aprobacion explicita o registry privado. Aceptacion: reporte sin vulnerabilidades criticas/altas abiertas.
3. Comprobar backup y restore en entorno no productivo. Aceptacion: restore exitoso documentado con RPO/RTO.

## Ola 1 - Flujos bloqueantes

1. Playwright para reserva publica, multi-tramo, asignacion, driver, cierre financiero, cliente.
2. UAT con DIVOC sobre datos reales y firmas.
3. Validar CFDI: hoy el sistema registra referencias/invoices, no emision CFDI completa verificada.

## Ola 2 - Integridad e idempotencia

1. Activar pruebas DB reales.
2. Pruebas de concurrencia: doble asignacion, doble cobro, doble nota/quote.
3. Ejecutar scripts `scripts/audit/*.sql` y anexar resultados.

## Ola 3 - Calidad y regresion

1. Agregar ESLint/Prettier check.
2. Crear CI con install, typecheck, test, build, lint, migrate deploy dry-run donde aplique.
3. Catalogo OpenAPI estatico versionado.

## Ola 4 - Operacion

1. Alertas minimas: API down, DB down, backup fallido, job WT detenido, errores email, disco.
2. Logs con correlation ID.
3. Runbooks de incidentes.

## Ola 5 - UAT y entrega

1. Ejecutar casos UAT de `17-casos-uat.csv`.
2. Capacitar usuarios.
3. Acta de aceptacion con pendientes post-entrega, si aplica.

