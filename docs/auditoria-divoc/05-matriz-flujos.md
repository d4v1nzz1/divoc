# 05 - Matriz de trazabilidad de flujos

Estado basado en inspeccion estatica, pruebas unitarias/integracion API y build. Los flujos marcados no verificados requieren UAT/browser o ejecucion e2e.

| ID | Flujo | Actor | Pantalla/API | Estado | Prueba | Riesgo |
|---|---|---|---|---|---|---|
| F01 | Alta de cliente | Ops/Admin | `Clientes.tsx` -> `/api/clients` | Implementado | API service tests parciales | Sin e2e frontend |
| F02 | Edicion de cliente | Ops/Admin | `Clientes.tsx` -> PATCH `/api/clients/:id` | Implementado | Parcial | Sin e2e |
| F03 | Tarifario personalizado | Ops/Admin | rate groups/tariff rates | Implementado | Parcial | Requiere UAT tarifas reales |
| F04 | Creacion de reservacion | Public/Ops/Client | public, ops bulk, client portal | Implementado | API tests | Sin e2e browser |
| F05 | Multi-tramo | Ops/Client | itinerary builder + `Itinerary` | Implementado | API tests | UI no verificada en esta auditoria |
| F06 | Presupuesto por tramo | Ops | itinerary budget/service quotes | Implementado | `service-quotes`, itinerary tests | Requiere UAT |
| F07 | Calculo acumulado | Ops | itinerary totals | Implementado | itinerary tests | Requiere datos reales |
| F08 | Asignacion driver/unidad | Ops | reservations assign | Implementado | reservas/operational tests | Concurrencia requiere prueba DB/e2e |
| F09 | Conflicto horario | Ops/API | conflict detection | Implementado | `conflict-detection.test.ts` | Requiere prueba concurrente real |
| F10 | Patrimonial bloqueo/liberacion | Ops | Patrimonial | Implementado | patrimonial tests | UAT pendiente |
| F11 | Estados driver | Driver/Ops | driver portal/status | Implementado | operational-flow tests | E2E pendiente |
| F12 | Evidencias | Driver/Ops | photo/url fields | Parcial/no verificado | No localizada e2e | Almacenamiento real pendiente |
| F13 | Waiting time | Sistema/Driver/Ops | cron + events | Implementado | 20+ tests previos, job tests actuales | Observabilidad job pendiente |
| F14 | Cobro directo | Driver/Ops | collect-payment/complete | Implementado | Parcial | Doble cobro/concurrencia requiere DB test |
| F15 | CxC 15/30 dias | Ops/Client | invoices/services scheduledCollectionAt | Implementado | Parcial | Requiere UAT calendario |
| F16 | Nota/facturacion/CFDI | Ops | service notes/invoices | Parcial | service-notes/invoices tests | CFDI externo no integrado/verificado |
| F17 | Cancelacion/no show | Ops | endpoints cancel/no_show | Implementado | tests parciales | UAT pendiente |
| F18 | Reportes/export | Ops/Admin | reports/exports | Implementado | exports/reports tests | Archivos resultantes no revisados visualmente |
| F19 | Cliente solo su info | Cliente | `/api/client/me/*` | Implementado en servicios | client portal tests | E2E acceso cruzado pendiente |
| F20 | Driver solo sus viajes | Driver | `/api/driver/me/*` | Implementado en servicios | driver portal tests | E2E acceso cruzado pendiente |

