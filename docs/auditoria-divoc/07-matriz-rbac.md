# 07 - Matriz RBAC

| Rol | Superficie | Permisos encontrados | Riesgo |
|---|---|---|---|
| admin | Ops/admin | audit logs, backups, rate admin, ops modules | Alto impacto; requiere MFA/controles operativos no verificados |
| ops | Operaciones | reservaciones, clientes, drivers, vehicles, patrimonial, invoices, reports | Muy amplio; revisar segregacion facturacion/direccion |
| driver | Driver portal | mis viajes, status, contacto, cobro, ubicacion | Ownership en servicios; E2E acceso cruzado pendiente |
| client | MiDIVOC | mis itinerarios, pasajeros, invoices, cotizaciones | Ownership en servicios; E2E acceso cruzado pendiente |
| public | Sitio/Passenger token | reserva/contacto, passenger token scoped | Rate limit y abuso requieren hardening |

