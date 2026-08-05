# 06 - Reglas de negocio

| Regla | Implementacion encontrada | Backend | DB | Pruebas | Resultado |
|---|---|---|---|---|---|
| Cobro directo vs CxC/cortesia | `PaymentType`, cierre financiero, scheduledCollectionAt | Si | Parcial via enum/campos | Parcial | Implementada |
| Credito 15/30 dias | `Client.creditDays`, servicios/invoices | Si | Campo en client | Parcial | Implementada, UAT pendiente |
| Registrar cobro | `markCollected`, estado de servicios | Si | Payment unique por service | Parcial | Implementada, concurrencia pendiente |
| Tarifarios personalizados | RateGroup/TariffRate | Si | Unique por grupo/clase/tipo/moneda | Parcial | Implementada |
| Calculo por tramo/acumulado | Itinerary + budgetAmount + quote/note | Si | Itinerary/Reservation | Si API | Implementada |
| Waiting times | cron + ReservationEvent unique | Si | Unique WT mark | Si | Implementada |
| Estados driver | operational flow service | Si | enums | Si | Implementada |
| Conflictos de asignacion | conflict detection/services | Si | Parcial | Si unit | Requiere prueba concurrente |
| Disponibilidad/bloqueo Patrimonial | patrimonial service transactions | Si | registros + status | Si | Implementada |
| Condiciones para facturar/nota | service notes/invoices | Si | relaciones | Parcial | CFDI real no verificado |
| Visibilidad por rol | RBAC + service ownership | Si | FK client/driver | Parcial | E2E pendiente |
| Cancelacion/reasignacion | reservation services | Si | eventos | Parcial | Implementada |

Defecto clave: cualquier regla critica sin prueba e2e/browser o prueba concurrente queda como no verificada para produccion.

