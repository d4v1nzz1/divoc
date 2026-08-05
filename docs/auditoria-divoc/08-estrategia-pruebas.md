# 08 - Estrategia de pruebas

Prioridad inmediata:

1. Mantener suite API Vitest como gate obligatorio.
2. Activar pruebas DB reales no omitidas en entorno efimero PostgreSQL.
3. Agregar Playwright para flujos criticos: reserva publica, login ops, multi-tramo, asignacion, driver status, cierre financiero, portal cliente.
4. Agregar pruebas de concurrencia/idempotencia: asignacion doble de unidad, doble cierre financiero, doble cobro, doble publicacion de quote/nota.
5. Agregar contrato API/frontend para campos consumidos por `apps/*/src/lib/api.ts`.
6. Configurar lint real y CI.

