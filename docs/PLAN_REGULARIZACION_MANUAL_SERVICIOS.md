# Regularización manual de servicios realizados

Fecha: 2026-09-30. Estado: implementación y despliegue autorizados por el usuario.

Decisiones confirmadas: Gerencia/Dirección corresponde a ADMIN; las comisiones se reconocen al cobrar. Estas decisiones sustituyen las alternativas de permisos y momento de reconocimiento planteadas en este documento. Implementación documentada en `REGULARIZACION_MANUAL.md`.

Esta entrega contiene análisis y diseño. La implementación, las migraciones y el despliegue en Hetzner comenzarán después del go solicitado por el usuario.

## 1. Resultado esperado

Desde una reservación existente, una persona autorizada de Gerencia/Dirección podrá registrar la ejecución real omitida y continuar con cobro y facturación. Se conservarán el ID, folio, itinerario y vínculos originales; todos los cambios tendrán historial.

Ejemplo de aceptación: una reservación cancelada por falta de programación conserva su folio, recibe chofer, unidad, horarios y condiciones reales, queda como **Realizado – regularización manual**, sale del conteo actual de cancelados y entra una sola vez a realizados y a los procesos financieros que correspondan.

## 2. Hallazgos del repositorio

La revisión se hizo sobre el árbol local. Hay numerosos cambios previos pendientes, incluidos archivos de reservaciones, finanzas y reportes. No se verificó el estado remoto actual de Hetzner.

| Hallazgo | Consecuencia para el diseño |
|---|---|
| `reservation-transitions.ts` define `cancelled` como terminal. | Implementar un comando excepcional autorizado, conservando las reglas del flujo ordinario. |
| La reservación tiene estados administrativo y operativo. | Actualizar ambos de forma atómica para evitar discrepancias entre Reservaciones y Centro Operativo. |
| `invoices.service.ts` exige `reservation.status === completed`. | Conservar `completed` como estado canónico y agregar una distinción persistente para la regularización. |
| Existe Servicio extemporáneo; `historical-services.service.ts` crea itinerario y reservaciones. | Reutilizar componentes y reglas compatibles; este nuevo comando debe actuar sobre la reservación existente. El plan extemporáneo excluía expresamente esta recuperación. |
| `Service.reservationId` es único. | Mantener un solo cierre por reservación y controlar expresamente si ya existe. |
| Existen `ReservationEvent`, `AuditLog`, cargos por pasajero, pagos y aplicaciones. | Integrar el historial y el saldo en esas estructuras. |
| `completeReservation` considera cobrado hoy un servicio de cobro directo. | Adaptar el cierre para separar ejecución, cargo y recepción real de dinero. |
| `registrationMode` distingue `regular` e `historical`; contabilidad tiene filtros específicos por origen. | Usar una marca independiente de regularización y revisar la inclusión de saldos sin factura. Cambiar una etiqueta no integra por sí solo la cartera. |
| Roles actuales: `admin`, `ops`, `coordinador`, `driver`, `client`. | Definir autorización explícita para las cuentas de Gerencia/Dirección; no inferirla de `ops`. |
| Hay porcentaje/modalidad de comisión por chofer y categoría de gasto, pero no se encontró un cálculo completo de comisión por servicio. | Incluir cálculo/atribución verificables en el alcance y confirmar la regla comercial. |
| No se encontró un mecanismo general de adjuntos para esta función. | Incorporar almacenamiento privado y persistente de evidencias con acceso autenticado. |

Fuentes principales: `packages/db/prisma/schema.prisma`, `packages/shared-types/src/index.ts`, `apps/divoc-api/src/lib/reservation-transitions.ts`, servicios de reservaciones, cierre financiero, históricos, contabilidad, reportes y facturación; `apps/divoc-ops/src/pages/Reservaciones.tsx`; `docs/PLAN_REGISTRO_EXTEMPORANEO.md`.

## 3. Experiencia en OPS

Acción **Regularizar servicio realizado**, desde el detalle de la reservación, accesible también desde Centro Operativo mediante el mismo formulario. Disponible únicamente a usuarios autorizados y para registros elegibles.

1. Mostrar folio, estado actual, cliente, asignación, programación y situación financiera existentes.
2. Precargar los datos conocidos; capturar o corregir la ejecución real.
3. Presentar una vista previa con diferencias antes/después, desglose económico, pagos existentes, saldo resultante e impacto en reportes.
4. Confirmar explícitamente que el servicio sí se realizó y guardar la regularización.
5. Mostrar el nuevo estado, evento de auditoría y acceso al cobro/facturación aplicables.

| Bloque | Captura y validación |
|---|---|
| Ejecución | Chofer y unidad obligatorios; inicio y término reales obligatorios, término posterior al inicio y ejecución concluida. Zona de negocio: `America/Ciudad_Juarez`. |
| Servicio | Origen, destino y tipo de servicio obligatorios. Respetar paradas y asignaciones por pasajero cuando existan varios puntos. |
| Personas | Cliente/responsable de cobro y uno o varios pasajeros; conservar relaciones del itinerario y modificar únicamente el tramo seleccionado. |
| Importe | Tarifa, moneda utilizada por el sistema y desglose de impuestos/recargos conforme a las condiciones pactadas. Aclarar si el importe capturado incluye impuestos para evitar sumarlos dos veces. |
| Adicionales | Tiempo de espera y cargo, kilómetros adicionales y cargo, conceptos extraordinarios con descripción e importe. Validar cantidades y conservar el desglose, no solo un ajuste total. |
| Justificación | Motivo obligatorio, con texto significativo; observaciones separadas y opcionales. |
| Evidencia | Archivos opcionales: PDF, JPG, PNG o WebP; propuesta de hasta cinco archivos de 10 MB cada uno. No exigir evidencia universalmente. |

Propuesta: guardar solo con la información obligatoria completa. No inferir horarios exactos, kilómetros, espera, confirmación del conductor o ubicación GPS. La programación original y las fechas de creación permanecen como hechos históricos distintos de la ejecución real.

## 4. Estados y elegibilidad

| Presentación en OPS | Estado canónico | Distinción persistente |
|---|---|---|
| Cancelado | `cancelled` | El servicio no se realizó según el registro vigente. |
| Realizado | `completed` | Ejecución ordinaria. |
| Realizado – regularización manual | `completed` | Referencia a una regularización confirmada. |

Aplicar la etiqueta y filtros de forma compartida en listados, detalle, itinerarios, Centro Operativo, reportes y exportaciones. El registro extemporáneo conserva su procedencia propia. Los portales muestran el estado operativo coherente sin exponer motivo interno ni evidencias.

Reglas propuestas para la primera entrega:

- Admitir `cancelled` y también `pending`, `confirmed` o `assigned` cuando se declare una ejecución pasada omitida y se cumplan todas las validaciones.
- Excluir borradores de solicitudes, registros archivados/sustituidos y reservaciones absorbidas por una fusión. Mostrar el registro vigente cuando exista una relación de sustitución.
- `no_show` requiere una política adicional de corrección y queda fuera de esta primera entrega. Un servicio `in_progress` se finaliza por el flujo operativo vigente.
- Un servicio ya completado o regularizado no acepta una segunda regularización. Un reintento del mismo comando devuelve el resultado original.
- Si existe un cierre financiero, conservarlo cuando la corrección sea exclusivamente operativa y compatible con sus documentos/asignaciones. Si los cambios solicitados afectan importes, cliente, pasajeros facturados o atribuciones ya liquidadas, detener la confirmación con una explicación y dirigir al procedimiento de corrección correspondiente.
- Si hay una operación activa incompatible, un movimiento financiero concurrente o datos cambiados desde la vista previa, exigir recarga/revisión. Ningún estado actual de disponibilidad del chofer/unidad debe alterarse por registrar un viaje pasado.

## 5. Autorización

Propuesta pendiente de preferencia del usuario: permiso específico `reservations.regularize_completed`, asignado únicamente a cuentas identificadas de Gerencia/Dirección. No concederlo automáticamente a todos los administradores, operadores o coordinadores.

Validar cuenta activa y permiso vigente en backend al consultar la función, generar vista previa y confirmar. La interfaz oculta la acción cuando falta el permiso. Proteger igualmente evidencias e historial interno.

La asignación/revocación del permiso será administrativa y auditada, sin permitir autoasignación desde la regularización. La lista de cuentas iniciales deberá quedar definida antes de activar la función; si todavía no se define, mantenerla deshabilitada para todas las cuentas. No agregar una segunda aprobación por servicio.

## 6. Persistencia, auditoría y concurrencia

Migración aditiva propuesta:

- `ReservationRegularization`: vínculo único a la reservación, identificador de comando único, hash del contenido, autor y nombre/identidad capturados, fecha de registro, motivo, observaciones, estado anterior, snapshot completo antes/después de los datos afectados y resultado del comando.
- Evento `service_manually_regularized` en la cronología de la reservación y entrada en `AuditLog`, vinculados al mismo comando.
- Detalle estructurado de adicionales para el cierre y sus documentos/reportes; conservar cantidad, unidad, precio e importe con `Decimal`.
- Metadatos de evidencias: propietario, clave privada de almacenamiento, nombre, tipo, tamaño, checksum, autor y fecha; vínculo a la regularización.
- Referencia/marca consultable de regularización, independiente de `registrationMode`. Definir índices para filtros y reportes.
- Soporte de permiso y snapshot de comisión según las decisiones comerciales.

El snapshot incluye asignaciones, pasajeros, paradas/ruta, condiciones económicas y la cancelación previa cuando resulten afectados. Conservar el evento original de cancelación, su fecha y motivo; la UI lo presenta como antecedente. No atribuir al usuario regularizador la creación original de la reservación.

Endpoints propuestos:

```text
POST /api/reservations/:id/regularization/preview
POST /api/reservations/:id/regularization
```

Vista previa sin efectos de negocio. Confirmación en una transacción que revalida permisos, elegibilidad, versión actual y relaciones; actualiza ejecución, crea/reutiliza el cierre, integra cargos/aplicaciones compatibles y escribe auditoría. Un fallo revierte todos los cambios de negocio.

Bloquear la reservación y, cuando aplique, el itinerario para cobro conjunto. Coordinar el orden de locks y los controles de concurrencia con asignación, cancelación, fusiones, cierre y pagos existentes; el bloqueo solo en el endpoint nuevo no basta. Revalidar el conjunto de datos usado para la vista previa.

Misma clave, usuario y contenido: devolver el resultado guardado. Clave reutilizada con otros datos: conflicto. Dos claves diferentes sobre la misma reservación: solo una puede confirmar. La unicidad por reservación y la de `Service.reservationId` complementan la protección por comando.

Las evidencias se cargan antes de confirmar en almacenamiento privado persistente y se vinculan después de validar existencia y propiedad. Validar contenido/tipo/tamaño y servirlas solo mediante acceso autenticado. Limpiar cargas huérfanas sin eliminar evidencia confirmada; incluir archivos y metadatos en respaldos. Evitar operaciones de archivos dentro de la transacción de base de datos.

Después del commit, invalidar cachés/vistas de los módulos afectados. No producir avisos de asignación, salida, llegada, solicitud de anticipo o encuesta por simular la operación pasada. La disponibilidad presente, odómetro, GPS y cronómetros permanecen independientes de esta captura.

## 7. Cobro y facturación

Regularizar confirma una ejecución y su valoración; no prueba que se haya recibido dinero.

- Si no existe cierre, reutilizar el motor financiero mediante un contexto explícito de regularización, sin el supuesto de cobro directo automático. Crear un solo cierre y sus cargos por pasajero.
- Mostrar tarifa/adicionales y condiciones pactadas en la vista previa. Conservar snapshots vigentes cuando sigan siendo aplicables; no recalcular un viaje pasado con tarifas actuales silenciosamente.
- Conservar anticipos, pagos, devoluciones, solicitudes de pago y documentos existentes. Aplicar únicamente saldos disponibles y compatibles; no recrear recepciones ni revivir solicitudes canceladas sin revisar su efecto.
- CxC y cobro directo pendiente quedan con saldo exigible y vía de cobro funcional en los módulos actuales. Corregir lectores o acciones que supongan que todo servicio directo completado ya está pagado.
- Si ya existe un pago, su aplicación no constituye una nueva entrada de caja. Si se informa un cobro real aún no registrado, utilizar el flujo de recepción autorizado con importe, fecha y referencia explícitos; nunca crear un pago por el simple cambio de estado.
- Prepago parcial/completo, cortesía, importes cero válidos y cobro de varios tramos deben conservar las reglas económicas existentes. Anticipos reembolsados no pueden aplicarse nuevamente.
- En cobro «Todo al Final», recalcular la posición del itinerario sin multiplicar el pago ni modificar importes de otros tramos inadvertidamente.
- Una factura emitida o comisión liquidada conserva su contenido. Cualquier corrección incompatible requiere el procedimiento de ajuste correspondiente; el endpoint de regularización no lo sustituye.

Habilitar selección en facturación y notas de servicio conforme a las reglas vigentes de cargos y documentos. No emitir automáticamente documentos por regularizar.

## 8. Reportes y comisiones

| Vista | Tratamiento |
|---|---|
| Operación | Contar una vez por reservación; pasar de cancelado a realizado regularizado; permitir filtro/subtotal de regularizaciones. |
| Ventas/ingresos por servicio | Integrar el cierre una vez y usar la fecha real de realización en vistas por ejecución. Conservar la opción explícita por programación. |
| Facturación | Reflejar documentos efectivamente emitidos y los servicios pendientes de documentar, con la fecha documental correspondiente. |
| Caja | Contar únicamente recepciones/devoluciones reales por su fecha, sin repetir aplicaciones. |
| Cartera | Saldo de cargos menos aplicaciones válidas, incluido servicio regularizado aún sin factura; conservar vencimiento pactado. |
| Chofer/unidad | Atribuir la ejecución al recurso real, sin modificar su disponibilidad actual. |
| Auditoría | Autor y fecha actuales de regularización, motivo y diferencia de datos; acceso al antecedente de cancelación. |
| Comisiones | Atribuir al chofer real, identificar una única comisión por servicio y conservar base, porcentaje, regla y período aplicados. |

Alinear JSON, CSV, Excel, dashboards y consultas de portal que dependan de estos estados/saldos. Evitar multiplicación de importes por joins de pasajeros o evidencias. No alterar la semántica de puntualidad con tiempos inventados; mostrar procedencia manual cuando la medición carezca de eventos operativos.

Las consultas recalculadas de períodos pasados reflejarán la regularización; exportaciones/documentos anteriores conservan su contenido. No usar la fecha de captura como fecha de ejecución ni de recepción.

**Decisión comercial pendiente de comisiones:** base (tarifa sin IVA, total cobrado u otra), componentes incluidos, reconocimiento al realizar o cobrar y porcentaje aplicable al momento del servicio. No asumir que el porcentaje actual era el histórico ni registrar automáticamente un pago al chofer. La implementación debe incorporar un reporte/exportación calculado y trazable con esa regla, incluyendo servicios ordinarios para permitir comparación; no se considera satisfecha esta parte solo por asignar el chofer. La creación de una nómina o motor de pagos a choferes queda fuera de alcance.

## 9. Secuencia de implementación tras el go

1. Verificar versión realmente desplegada y preparar un checkout aislado sobre ella. Comparar cambios locales pertinentes y preservar trabajos previos ajenos a esta función.
2. Cerrar autorización y regla de comisiones; definir contratos compartidos, esquema y migración aditiva.
3. Implementar comando, vista previa, permisos, adjuntos privados, auditoría y transacción con controles de concurrencia.
4. Integrar cierre/cartera/facturación y reporte de comisiones con sus condiciones históricas.
5. Construir formulario, comparación antes/después, estados compartidos, filtros y cronología.
6. Ejecutar pruebas automatizadas, recorridos de interfaz y ensayar migración sobre una restauración aislada.
7. Preparar release y desplegar en Hetzner según el apartado siguiente. Si el go autoriza implementar y desplegar este plan, continuar ambas fases sin pedir una confirmación redundante.

## 10. Criterios de aceptación y pruebas

1. Caso real cancelado sin chofer/unidad: conserva ID/folio/itinerario, registra datos reales, queda realizado regularizado y disponible para cobro/facturación.
2. Motivo vacío, asignación faltante, fechas inválidas/futuras o importe inválido: rechazo sin cambios parciales.
3. Usuario sin permiso, revocado o inactivo: rechazo en API aunque manipule la interfaz; evidencia igualmente protegida.
4. Doble clic, timeout posterior a commit, misma clave y dos claves simultáneas: una sola regularización, cierre y juego de cargos.
5. Cancelación, asignación, fusión, cierre y pago concurrentes: conflicto/revalidación consistente, sin perder cambios.
6. Fallo al escribir cargos, aplicaciones o auditoría: rollback completo y reintento seguro.
7. Cancelación original, datos previos y autor conservados; historial recuperable aun si cambian los nombres de catálogos.
8. Espera, kilómetros y extras: desglose coincide con cierre, cargos, documentos y reportes; no se suman dos veces.
9. CxC, directo pendiente, anticipo parcial/completo, cortesía y cobro conjunto: saldo real, sin entradas de caja ficticias ni duplicadas.
10. Cierre/documento/pago ya existente: conservación o bloqueo explicable según compatibilidad; ningún segundo cierre.
11. Viaje, pago y regularización en meses diferentes: cada reporte usa la fecha correspondiente.
12. Varios pasajeros/tramos/evidencias: conteos e importes no se multiplican; otros tramos permanecen consistentes.
13. Chofer/unidad hoy ocupados o inactivos: captura histórica válida sin reactivación ni alteración de operación en vivo.
14. Comisión: base y porcentaje históricos visibles, atribución al chofer real, regla de devengo consistente y ausencia de duplicados.
15. Regresión del flujo normal y del registro extemporáneo; etiquetas/filtros/cronología en escritorio y móvil.
16. Adjuntos persisten tras recrear contenedores y se recuperan con el respaldo; cargas inválidas/ajenas rechazadas.

Validaciones previstas: typecheck y build del alcance afectado; pruebas unitarias de elegibilidad/cálculo; integración PostgreSQL para atomicidad, concurrencia, saldo y reportes; recorrido de navegador completo. En esta etapa de diseño no se ejecutaron pruebas de aplicación.

## 11. Despliegue en Hetzner tras autorización

- Confirmar commit, migraciones y servicios activos; no asumir que una release documentada sigue siendo la actual.
- Construir artefactos trazables de la release aislada, incorporar persistencia/backup de evidencias y ensayar la migración aditiva en restauración temporal.
- Tomar respaldo inmediato verificable antes de migrar y conservar las imágenes/configuración anteriores.
- Aplicar migración y desplegar API/OPS y cualquier consumidor cuyo contrato haya cambiado; ejecutar healthchecks y smoke de permisos, vista previa, estados, saldo y reportes.
- Activar mediante flag y permiso explícito para las cuentas acordadas. No regularizar reservaciones reales automáticamente ni crear datos de prueba en producción; validar la primera operación con el folio real elegido por el usuario autorizado.
- Verificar producción sin habilitar mensajes de operación pasada; entregar commit, evidencia de validación y ruta de reversión.
- Reversión: deshabilitar nuevas regularizaciones y conservar los registros, evidencias y lectores financieros compatibles. Si ya existen operaciones confirmadas, no restaurar automáticamente un respaldo ni regresar a un lector que ignore sus saldos; corregir hacia adelante.

## 12. Pendientes para cerrar el diseño

1. Preferencia de autorización: permiso por usuario (recomendado) o nuevos roles Gerencia/Dirección. Identificar las cuentas antes de activar.
2. Regla comercial de comisiones, incluida la base y el momento de reconocimiento.

El resto del documento constituye la propuesta por defecto para aprobación. Estado final de esta entrega: análisis y plan preparados; implementación y despliegue pendientes de go.
