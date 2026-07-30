# Diagnóstico técnico — Paso 2: Construir itinerario DYBOOK

> Diagnóstico de solo lectura. No se modificó código, schema.prisma ni configuración durante su elaboración.
> Fecha: 2026-07-08 · Autor: Claude Code (revisión con Daniel Gutiérrez Fernández)

## 0. Aclaración de nombres de apps

La referencia visual y la solicitud original mencionan "divoc-web, divoc-ops y divoc-client". Los nombres reales en el monorepo son distintos; este diagnóstico usa los nombres reales:

| Mencionado en la solicitud | Carpeta real | Rol |
|---|---|---|
| divoc-web | `apps/cdivoc-web` | Landing pública de marketing (sin login), sección "Reservar" |
| divoc-client | `apps/midivoc-client` | Portal de clientes corporativos, página "Solicitar servicio" |
| divoc-ops | `apps/divoc-ops` | Panel operativo interno — el formulario más completo de los tres |

Adicionalmente existen `apps/divoc-passenger` (portal del pasajero, solo consulta de status/tracking, no crea reservaciones) y `apps/divoc-drivers` (app de choferes, no relevante a creación de reservaciones), y `apps/divoc-api` (backend Fastify).

Existen **tres formularios de creación de reservación duplicados y no compartidos**: `Reservar.tsx` (cdivoc-web), `SolicitarServicio.tsx` (midivoc-client) y `NewReservationModal` dentro de `Reservaciones.tsx` (divoc-ops). No hay ningún componente de "wizard" de itinerario, calendario de rango, ni lista de tramos en ninguno de los tres.

---

## 1. Resumen ejecutivo

**Qué existe hoy.** El sistema actual modela una reservación (`Reservation`, tabla `reservations`) como un registro **plano y único**: un origen (texto libre + lat/lng opcional), un destino (ídem), una fecha de inicio (`scheduledAt`) y opcionalmente una fecha de fin (`scheduledEndAt`), un chofer, un vehículo, un conteo de pasajeros y uno de equipaje. No existe, en ninguna parte del schema de Prisma, del backend ni del frontend, el concepto de "tramo" o "segmento" dentro de una reservación: **una reservación siempre ha sido, por diseño, un solo viaje de un punto A a un punto B**. El soporte de "multi-día" existente (`isMultiDay` + `scheduledEndAt` + `Service.dayCount`/`dailyRate`) es una decisión de producto ya tomada deliberadamente: cubre la facturación de un viaje de disposición que dura varios días, no un itinerario con paradas distintas por día.

**Qué tan compatible es el sistema actual con la propuesta visual.** Parcialmente compatible en los campos atómicos (origen, destino, hora, pasajeros, equipaje, notas, cliente, chofer, vehículo asignado, estados) — todos existen y están bien modelados a nivel de una reservación individual. **Incompatible en la estructura**: la propuesta visual asume que una "reservación"/"itinerario" es un contenedor de N tramos repartidos en varios días, con subtotal por tramo, por día y total acumulado — nada de esa jerarquía existe hoy. Tampoco existe cotización automática: el `fare`/`tip`/`total` que hoy tiene el sistema se captura **manualmente, al cerrar el viaje**, no al momento de reservar.

**Riesgos principales:**
1. **Riesgo de malinterpretar el alcance real.** El propio historial del proyecto (`divoc-adn/progress-tracker.md`) muestra que el equipo ya evaluó modelar tramos/itinerarios y decidió conscientemente **no** hacerlo, resolviendo "multi-día" con un flag simple porque bastaba para la necesidad real de negocio documentada por la clienta. Construir un modelo de tramos completo sin validar que realmente se necesita sería sobre-ingeniería.
2. **Riesgo de duplicar más divergencia de tipos.** Ya existen 3 definiciones no sincronizadas del payload de reservación (Zod en `packages/shared-types`, interfaces manuales en `divoc-ops`, interfaces manuales en `midivoc-client`). Cualquier cambio debe consolidar, no sumar una cuarta definición.
3. **Riesgo de tocar el pipeline financiero.** `Reservation → Service (1:1) → Invoice (N:1)` es una cadena ya probada con 93+ tests. Un nuevo modelo de itinerario que reparta N tramos bajo un solo "total" debe respetar esa cadena o migrarla con cuidado — no reemplazarla.
4. **Riesgo contractual/comercial.** Hito 3 (deploy en Hetzner, $25,000 MXN) sigue bloqueado externamente por Janeth y es la prioridad #1 del proyecto; nada de este rediseño debe tocar el código ya congelado para ese deploy. Además, CO-002 (ajuste de monto del contrato) sigue sin firma formal — sumar alcance nuevo no confirmado antes de resolver eso incrementa el riesgo contractual ya identificado por Daniel.

**Qué se puede implementar sin tocar base de datos:** la experiencia visual completa del builder (calendario de dos meses, chips de día, tarjetas de día colapsables, agregar/editar/eliminar tramo, duplicar día, copiar itinerario, "usar destino anterior como origen") puede construirse **enteramente en estado de cliente**, usando el endpoint de creación de reservación ya existente (`POST /api/reservations`) una vez por tramo al confirmar. El "subtotal por día" y "total acumulado" pueden calcularse en el cliente reutilizando la lógica de cotización en vivo que ya existe en `dashboard-today.service.ts` (`resolveVehicleClass`/`resolveServiceType` contra `TariffRate`), etiquetados como estimados.

**Qué requiere nuevos campos, tablas o relaciones:** agrupar N tramos bajo un folio de itinerario único, verlos/facturarlos como una unidad en ops, o persistir una cotización real con IVA y moneda — todo esto requiere migración de Prisma (modelo `Itinerary` o campo `itineraryId` en `Reservation`) y debe evaluarse como candidato a Change Order, en el mismo tratamiento que ya se le dio a CFDI/PAC real y notificaciones automáticas.

---

## 2. Mapa de elementos UI vs base de datos

| Elemento visual propuesto | Dato requerido | ¿Existe en BD? | Tabla / campo / modelo encontrado | API / servicio relacionado | Estado | Observaciones |
|---|---|---|---|---|---|---|
| Fecha inicial del servicio | Fecha de inicio | Sí | `Reservation.scheduledAt` (`packages/db/prisma/schema.prisma`) | `POST /api/reservations`, `createReservationSchema` | Existe | Campo obligatorio, DateTime |
| Fecha final del servicio | Fecha de fin | Sí | `Reservation.scheduledEndAt` (nullable) | mismo endpoint, `isMultiDay`/`scheduledEndAt` | Existe | Opcional; solo se usa si `isMultiDay=true` |
| Rango multiday | Rango de fechas coherente | Parcial | `Reservation.isMultiDay` (boolean) + `scheduledEndAt` | `.refine()` en `createReservationSchema` exige `scheduledEndAt` si `isMultiDay` | Parcial | Es un flag sobre una sola fila, no una colección de días |
| Servicios que cruzan de mes a otro | — | Sí | `scheduledAt`/`scheduledEndAt` son `DateTime` nativos | — | Existe | No requiere modelado especial, es aritmética de fechas |
| Calendario de dos meses (UI) | — | No aplica (BD) | — | — | No existe | Es un componente de UI; no hay ninguno hoy en ninguna app. No requiere BD nueva |
| Chips compactos por día | Lista de días del rango | No existe | — | — | No existe | Se puede derivar en cliente de `scheduledAt`↔`scheduledEndAt`; no hay tabla de "días" |
| Día seleccionado | Estado de UI | No aplica | — | — | No existe | Estado de cliente, no requiere BD |
| Conteo de traslados por día | Número de tramos por día | No existe | — | — | No existe | Depende de que existan tramos, que no existen |
| Subtotal por día | Suma de tarifas del día | No existe | — | Existe cálculo análogo en `dashboard-today.service.ts::computeFare()` | No existe | No hay campo persistido; se podría calcular en cliente reutilizando `resolveVehicleClass`/`resolveServiceType` |
| Total acumulado provisional | Suma de todos los tramos | No existe | — | ídem | No existe | Mismo caso; hoy el "total" solo existe post-cierre (`Service.total = fare + tip`) |
| Navegación izq/der entre días | Estado de UI | No aplica | — | — | No existe | Estado de cliente |
| Día del itinerario | Agrupador de tramos | No existe | — | — | No existe | No hay tabla `ReservationDay` ni similar |
| Lista de tramos del día | Colección de tramos | No existe | — | — | No existe | `Reservation` no tiene relación 1:N hacia ningún tramo |
| Hora de cada tramo | Hora del tramo | Parcial | `Reservation.scheduledAt` | — | Parcial | Existe, pero una sola por reservación, no una por tramo |
| Origen | Texto/lat/lng de origen | Sí | `Reservation.pickup`, `pickupLat`, `pickupLng` | `LocationAutocomplete` + `GET /api/public/geocoding/search` (cdivoc-web, divoc-ops) | Existe | Uno solo por reservación; midivoc-client no tiene autocomplete, solo texto libre |
| Destino | Texto/lat/lng de destino | Sí | `Reservation.dropoff`, `dropoffLat`, `dropoffLng` | ídem | Existe | Uno solo por reservación |
| Pasajeros (por tramo) | Entero | Parcial | `Reservation.passengers` | `createReservationSchema` | Parcial | Existe a nivel de reservación completa, no por tramo |
| Equipaje (por tramo) | Entero | Parcial | `Reservation.luggage` | ídem | Parcial | Mismo caso que pasajeros |
| Tipo de vehículo (selección al reservar) | Clase de vehículo | Parcial | Enum `RateVehicleClass` (`sedan`, `suv`, `suv_blindada`, `van_s`, `van_m`, `van_l`) | Solo usado dentro de `TariffRate`; expuesto como `RATE_VEHICLE_CLASSES` en `packages/shared-types` | Parcial | El enum existe pero está desconectado de `Reservation`; no se selecciona clase al crear, solo se asigna unidad física después, en ops |
| Estado del tramo | Enum de estado | No existe | — | `OperationalStatus` existe pero a nivel de reservación completa | No existe | No hay granularidad de "estado por tramo" |
| Editar tramo | Mutación de un tramo | Parcial | `PATCH /api/reservations/:id` | `updateReservationSchema` | Parcial | Existe edición de la reservación completa, no de un tramo individual dentro de ella |
| Eliminar tramo | Eliminación de un tramo | No existe | — | No hay `DELETE /reservations/:id`; solo `cancel`/`no_show` (soft-delete vía estado) | No existe | Coherente con la regla de soft-deletes del proyecto, pero no aplica a "tramos" porque no existen |
| Hora manual (input) | — | Sí | `scheduledAt` capturado vía `<input type="time">` | los 3 formularios | Existe | Input nativo, sin picker custom |
| Sugerencias rápidas de horario | Slots predefinidos | No aplica (BD) | — | — | No existe | Ningún formulario tiene esto; es puramente de UI |
| Lugares guardados | Catálogo de direcciones frecuentes | No existe | — | — | No existe | No hay modelo `Place`/`Address`/`SavedLocation` |
| Lugares recientes | Historial de direcciones usadas | No existe | — | — | No existe | El geocoding es en vivo (Nominatim), sin persistencia de historial |
| Usar destino anterior como nuevo origen | Lógica de encadenado de tramos | No existe | — | — | No existe | Requiere que existan tramos ordenados, que no existen; es 100% viable en estado de cliente sin BD |
| Guardar tramo | Persistencia del tramo | Parcial | `POST /api/reservations` crea una reservación completa | `createReservationSchema` | Parcial | Se puede reusar 1:1 como "guardar tramo" si cada tramo se modela como una `Reservation` independiente |
| Agregar tramo (acción rápida) | — | No aplica (BD) | — | mismo endpoint reutilizable | No existe | UI nueva sobre endpoint existente |
| Duplicar día | Clonar N tramos de un día | No existe | — | No hay endpoint de clonado/duplicado en todo el backend | No existe | Se puede resolver en el estado del builder (cliente), sin endpoint nuevo |
| Copiar itinerario | Clonar todos los tramos de un rango | No existe | — | ídem | No existe | Mismo caso que "duplicar día" |
| Colapsar/expandir día | Estado de UI | No aplica | — | — | No existe | Estado de cliente |
| Vista por día / vista por viaje | Agrupación visual | No aplica (BD) | — | — | No existe | Hoy solo existe "vista por viaje" (1 reservación = 1 vista); "vista por día" requiere agrupar client-side |
| Subtotal por traslado | Tarifa de un tramo | No existe | — | `Service.fare` existe pero solo post-cierre financiero, no como cotización previa | No existe | No hay cotización persistida al momento de reservar |
| Subtotal por día | ídem, agregado por día | No existe | — | — | No existe | — |
| Total acumulado provisional | Suma proyectada | No existe | — | `dashboard-today.service.ts::computeFare()` calcula un estimado en vivo, no persistido, solo para KPIs del día | No existe | Reutilizable como base de cálculo cliente, no como fuente de verdad persistida |
| IVA o impuestos | Campo de impuesto | No existe | — | — | No existe | Ningún modelo (`Reservation`, `Service`, `Invoice`) tiene campo de IVA/tax |
| Moneda | Campo de moneda | Parcial | `TariffRate.currency` (default `"MXN"`), `Invoice.currency` | — | Parcial | No existe en `Reservation` ni en `Service` — el viaje individual no registra moneda propia |
| Tarifa estimada | Cotización previa a confirmar | No existe | — | `computeFare()` en dashboard únicamente | No existe | No hay motor de pricing conectado a la creación de reservación |
| Disponibilidad del vehículo | Chequeo de conflictos | Sí | `Vehicle.status`, `Driver.status` | `findSchedulingConflicts()` (`apps/divoc-api/src/lib/conflict-detection.ts`) | Existe | No bloqueante por decisión explícita del cliente (solo warnings) |
| Cambios por tráfico/espera/ajustes operativos | Estado operativo dinámico | Parcial | `OperationalStatus` (`waiting`, `finishing`, etc.) | `operational-flow.service.ts` | Parcial | Cubre estado operativo, no ajustes de tarifa por espera |
| Cliente / pasajero | Identidad del cliente | Sí | `Client`, `Passenger` (+ snapshot `passengerName/Phone/Email` en `Reservation`) | `clients.service.ts`, `passengers.service.ts` | Existe | Bien modelado, incluye pasajeros frecuentes |
| Empresa / razón social | Datos fiscales del cliente | Sí | `Client.name`, `rfc`, `commercialName` | `clients.service.ts` | Existe | — |
| Número de pasajeros | Entero | Sí | `Reservation.passengers` | — | Existe | A nivel reservación, no por tramo (ver arriba) |
| Maletas / bultos | Entero | Sí | `Reservation.luggage` | — | Existe | A nivel reservación, no por tramo |
| Tipo de unidad (info operacional) | Descripción del vehículo | Parcial | `Vehicle.vehicleType` (texto libre, nullable) | `vehicles.service.ts` | Parcial | No es un catálogo cerrado; el enum `RateVehicleClass` está desconectado |
| Chofer asignado | Relación a chofer | Sí | `Reservation.driverId` → `Driver` | `assignReservation()` | Existe | 1 reservación : 1 chofer |
| Unidad asignada | Relación a vehículo | Sí | `Reservation.vehicleId` → `Vehicle` | `assignReservation()` | Existe | 1 reservación : 1 vehículo físico (no clase abstracta) |
| Estado de la solicitud | Enum de estado | Sí | `ReservationStatus` (pending/confirmed/assigned/in_progress/completed/cancelled/no_show) | `reservation-transitions.ts` | Existe | — |
| Estado de la reservación | Enum operativo | Sí | `OperationalStatus` (assigned→…→completed) | `operational-flow.service.ts` | Existe | Complementa a `ReservationStatus` |
| Estado de cada tramo | Enum por tramo | No existe | — | — | No existe | No hay tramos; el estado vive a nivel de la reservación completa |
| Notas especiales | Texto libre | Sí | `Reservation.notes`, `internalNotes` | — | Existe | También existe `OperationalNote` para alertas operativas separadas |

---

## 3. Elementos que NO cuentan con concepto en base de datos

```md
- Elemento: Tramo/segmento de viaje (Segment/Tramo/Leg)
  - Qué representa: una unidad de traslado individual (hora + origen + destino + pasajeros + equipaje + vehículo + estado) dentro de un día del itinerario.
  - Por qué no existe actualmente: `Reservation` fue diseñada desde el inicio como "un viaje = un registro" (un solo pickup/dropoff/scheduledAt por fila). El equipo evaluó y descartó deliberadamente modelar tramos al resolver "multi-día" con un flag simple (`isMultiDay`), porque bastaba para la necesidad real documentada por la clienta.
  - Qué tabla/campo/relación podría requerir: tabla `Segment` o `Tramo` con FK a un nuevo `Itinerary` (o a `Reservation` si se reutiliza como contenedor), moviendo pickup/dropoff/passengers/luggage/vehicleId/driverId/status a esa tabla hija.
  - Riesgo de implementarlo solo en frontend: alto si se pretende que ops/facturación/reportes traten el itinerario como una unidad real — un array en el cliente no sobrevive un refresh de página, no es auditable, no es reportable, y no puede facturarse ni asignarse por chofer/vehículo de forma persistente.

- Elemento: Catálogo de lugares guardados/recientes
  - Qué representa: direcciones frecuentes o recientes del cliente/empresa reutilizables al construir un tramo.
  - Por qué no existe actualmente: el geocoding (`LocationAutocomplete` + Nominatim) siempre fue diseñado como búsqueda en vivo, sin persistencia de resultados.
  - Qué tabla/campo/relación podría requerir: modelo `SavedPlace`/`FrequentLocation` con FK opcional a `Client` y/o `Passenger`.
  - Riesgo de implementarlo solo en frontend: bajo-medio — se puede simular con `localStorage` para "recientes" a corto plazo, pero "guardados" compartidos entre usuarios de una misma empresa sí requieren persistencia en servidor.

- Elemento: Cotización / tarifa estimada al momento de reservar
  - Qué representa: un subtotal por tramo, subtotal por día y total acumulado que el usuario ve mientras arma el itinerario, antes de confirmar.
  - Por qué no existe actualmente: el `fare`/`tip`/`total` del sistema se captura manualmente al **cerrar** el viaje (`POST /reservations/:id/complete`), no al crearlo. El tarifario (`RateGroup`/`TariffRate`) existe y tiene ~330 tarifas reales, pero solo se consulta automáticamente dentro de `dashboard-today.service.ts` para KPIs del día — no está conectado al flujo de creación de reservación.
  - Qué tabla/campo/relación podría requerir: ninguna tabla nueva necesariamente — se puede calcular en cliente reutilizando `resolveVehicleClass`/`resolveServiceType` contra `TariffRate` vía un endpoint de solo lectura. Persistir la cotización como "oficial" sí requeriría un campo nuevo (p. ej. `Reservation.quotedTotal`) o un modelo `Quote`.
  - Riesgo de implementarlo solo en frontend: medio — como estimado informativo (etiquetado "sujeto a confirmación") es aceptable y de bajo riesgo; el riesgo aparece si se presenta como precio final sin persistirlo, generando disputas con el cliente sobre "lo que decía la pantalla".

- Elemento: IVA / impuestos
  - Qué representa: desglose fiscal del monto cobrado.
  - Por qué no existe actualmente: ningún modelo (`Reservation`, `Service`, `Invoice`) tiene campo de impuesto; `Invoice.amount` es un monto único sin desglose.
  - Qué tabla/campo/relación podría requerir: campo `taxAmount`/`taxRate` en `Service` y/o `Invoice`.
  - Riesgo de implementarlo solo en frontend: alto — es un dato fiscal, calcularlo solo en el cliente sin persistirlo es inaceptable para efectos de facturación real (CFDI ya está marcado como candidato a Change Order aparte).

- Elemento: Moneda a nivel de reservación/viaje
  - Qué representa: la moneda en la que se cotiza y cobra un viaje específico.
  - Por qué no existe actualmente: `currency` solo vive en `TariffRate` e `Invoice` (ambos default `"MXN"`); `Reservation`/`Service` no lo registran, aunque el tarifario sí contempla tarifas en USD (CORP 5, CORP 10).
  - Qué tabla/campo/relación podría requerir: campo `currency` en `Reservation` o `Service`.
  - Riesgo de implementarlo solo en frontend: medio — mostrar un símbolo de moneda en la UI sin persistirlo puede desalinearse silenciosamente del tarifario real usado en backend.

- Elemento: Tipo/clase de vehículo seleccionable al reservar
  - Qué representa: que el cliente/ops elija "Sedan" / "SUV" / "SUV Blindada" etc. al construir el tramo, antes de que se asigne una unidad física.
  - Por qué no existe actualmente: la asignación de vehículo ocurre después, manualmente, en ops, sobre unidades físicas concretas (`Vehicle`, por placa) — no sobre una clase abstracta. El enum `RateVehicleClass` existe pero solo se usa dentro de `TariffRate`.
  - Qué tabla/campo/relación podría requerir: campo opcional `requestedVehicleClass: RateVehicleClass` en `Reservation` (o en el futuro modelo de tramo), sin FK a `Vehicle` — es una preferencia, no una asignación.
  - Riesgo de implementarlo solo en frontend: bajo — es una selección informativa/preferencial; el riesgo real sería no comunicarle a ops que fue solo una preferencia y no una garantía de disponibilidad.

- Elemento: Estado de cada tramo
  - Qué representa: estado operativo individual de un tramo (p. ej. un tramo completado y el siguiente aún pendiente dentro del mismo día).
  - Por qué no existe actualmente: `OperationalStatus` vive a nivel de la reservación completa porque no hay tramos que diferenciar.
  - Qué tabla/campo/relación podría requerir: campo `status`/`operationalStatus` en la futura tabla de tramos.
  - Riesgo de implementarlo solo en frontend: alto — el estado operativo real lo reporta el chofer desde `divoc-drivers`; un estado que solo existe en el cliente del builder no se sincroniza con la operación real.

- Elemento: Duplicar día / copiar itinerario (persistente)
  - Qué representa: clonar la estructura de un día o de todo el itinerario para replicarla en otras fechas.
  - Por qué no existe actualmente: no hay ningún endpoint de clonado/duplicado en todo el backend (`apps/divoc-api`); tampoco hay entidad "día" o "itinerario" que clonar.
  - Qué tabla/campo/relación podría requerir: ninguna si se resuelve como operación sobre el estado del builder en cliente (copiar el array de tramos en memoria antes de confirmar); si se quisiera "duplicar un itinerario ya confirmado y persistido", sí requeriría el modelo de tramos/itinerario de la Fase 2.
  - Riesgo de implementarlo solo en frontend: bajo si es antes de confirmar (es solo edición de un borrador); alto si se pretende duplicar una reservación ya persistida sin pasar por el backend (se perdería auditoría/validación de conflictos).

- Elemento: Agrupador de itinerario (folio común para N tramos)
  - Qué representa: que ops/facturación puedan ver y tratar un conjunto de tramos de varios días como una sola unidad de negocio (un "viaje" del cliente), no como N reservaciones sueltas.
  - Por qué no existe actualmente: cada `Reservation` es independiente por diseño; no hay relación de agrupación entre reservaciones.
  - Qué tabla/campo/relación podría requerir: campo `itineraryId`/`groupId` en `Reservation`, o modelo `Itinerary` nuevo (folio, cliente, rango de fechas, estado, total) con relación 1:N a `Reservation`.
  - Riesgo de implementarlo solo en frontend: alto para reporting/facturación real (ops vería N reservaciones sin relación visible entre sí); aceptable como riesgo temporal en un MVP de Fase 1 si se documenta explícitamente como gap conocido.
```

---

## 4. Recomendaciones y hoja de ruta

**Validar el alcance real antes de modelar tramos.** El historial del proyecto muestra que ya se evitó deliberadamente modelar segmentos para "multi-día", resolviendo con un flag simple porque cubría la necesidad real de Janeth. Antes de construir un modelo de tramos completo, vale la pena confirmar si lo que realmente se necesita es (a) una UI más profesional para reservar viajes — alcanzable sin tocar BD — o (b) itinerarios genuinamente multi-tramo con agrupación y facturación conjunta — que sí requiere schema nuevo y evaluación de Change Order.

**Fase 1 — Rediseño de UX sobre el modelo actual (bajo riesgo, sin migración, sin Change Order).**
Construir la experiencia visual completa del builder (calendario de rango, chips de día, tarjetas de día, agregar/editar/eliminar tramo, "usar destino anterior como origen", duplicar día, copiar itinerario) **en estado de cliente**, donde cada "tramo" es, en el fondo, el payload de una `Reservation` ya soportado por `createReservationSchema`. Al confirmar, se crean N reservaciones reales vía `POST /api/reservations` existente. Subtotal por día/total acumulado se calculan en cliente reutilizando la lógica ya construida en `dashboard-today.service.ts`. De paso, esta fase resuelve la deuda técnica ya identificada de 3 formularios duplicados, consolidándolos en `packages/ui` (hoy vacío). Gap aceptado conscientemente: sin agrupación real en BD, ops vería N reservaciones sueltas por fecha, no un itinerario único.

**Fase 2 — Agrupación real de itinerario (requiere migración + evaluación de Change Order).**
Solo si el uso real de Fase 1 demuestra que hace falta ver/facturar/reportar el conjunto como una unidad. Requiere `schema.prisma` nuevo (campo `itineraryId` o modelo `Itinerary`) y debe tratarse con el mismo criterio que CFDI/PAC real y notificaciones automáticas: candidato a Change Order, no alcance a implementar sin confirmar con Daniel/Janeth — especialmente mientras CO-002 siga sin firma formal.

**Fase 3 — Motor de cotización real conectado a la reservación.**
Solo si Fase 2 se aprueba. Conectar `TariffRate` a la creación de reservación como cotización persistida (no solo estimado de dashboard), extender `resolveServiceType` para cubrir `disposicion`/`patrimonial`/`especial_multidia` (hoy sin cobertura), y evaluar si se requiere IVA/moneda como campos reales.

**Ninguna fase debe tocar el código ya congelado para el deploy de Hito 3**, que sigue bloqueado externamente por Janeth (DNS, datos semilla, fecha de capacitación) y es la prioridad #1 del proyecto.
