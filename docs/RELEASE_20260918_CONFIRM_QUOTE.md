# Confirmación operativa con aceptación de cotización

Release: `release-20260918-confirm-quote`.

Confirmar reservación desde ADMIN/OPS acepta la cotización mediante el mismo servicio transaccional que la aceptación del cliente. Si no existe una cotización, primero publica la estructura financiera guardada. La aceptación congela el PDF y la forma de pago, registra al actor, confirma los tramos pendientes y habilita el cobro del conductor. Una cotización vencida, cancelada o modificada conserva las validaciones de aceptación existentes; una publicación fallida no confirma la reserva.

El diálogo de OPS explica el efecto comercial. Repetir la confirmación de un servicio ya aceptado es idempotente. Los servicios históricos confirmados sin cotización pueden completar el proceso conservando su avance operativo.

Caso de producción inspeccionado: `RSV-202609-000248`, itinerario `0cc3a147-8613-49c5-845a-736ae0fb85a9`. Tenía estado `in_progress` / `finishing`, confirmación operativa del 2026-09-18 a las 14:10:55 UTC, presupuesto de tramo de 450 MXN, método `card_zettle`, estructura financiera guardada y cero cotizaciones. No se registra ni simula ningún pago al corregir la aceptación.

Validación local:

- Instalación con lockfile congelado, typecheck integral, build integral y `git diff --check` aprobados.
- 623 pruebas aprobadas, 11 pruebas opcionales de base de datos omitidas por configuración.
- `scripts/verify-reservation-confirmation.ts` pasó contra PostgreSQL local con servicios y documentos reales: publicación automática, aceptación de publicación existente, reparación de reserva iniciada, idempotencia, lectura del cobro por DRIVER y rechazo por falta de forma de pago. Limpia exclusivamente sus propios datos de prueba.
- No requiere migraciones ni cambios de dependencias; desplegar API y OPS.
