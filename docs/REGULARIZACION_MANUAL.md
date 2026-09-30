# Regularizar un servicio realizado

Función disponible para **ADMIN**. Gerencia/Dirección corresponde al rol ADMIN, conforme a la confirmación del usuario del 30 de septiembre de 2026.

## Uso

1. Abrir la reservación existente en Reservaciones o Centro Operativo.
2. Elegir **Regularizar servicio realizado**.
3. Confirmar chofer, unidad, cliente, pasajeros, origen/destino y tipo; capturar inicio y término reales en horario de Ciudad Juárez.
4. Revisar tarifa en MXN antes de IVA/recargos, espera, kilómetros y conceptos extraordinarios. Confirmar porcentajes pactados y el porcentaje de comisión aplicable al servicio.
5. Capturar el motivo obligatorio y, opcionalmente, observaciones y hasta cinco evidencias PDF/JPG/PNG/WebP de 10 MB cada una.
6. Revisar datos antes/después, total, anticipos aplicables y saldo; confirmar que el servicio sí se realizó.

Se conserva el folio y la reservación original. La etiqueta es **Realizado – regularización manual**; los estados canónicos administrativo y operativo son `completed`. La cancelación previa conserva fecha, motivo e historial. No se envían avisos de asignación, salida o llegada de un viaje pasado.

La operación actual del chofer y unidad no cambia. Pueden seleccionarse recursos que hoy estén ocupados o inactivos. No se generan ubicaciones GPS, confirmaciones del chofer ni marcas automáticas de espera.

## Cobro, documentos y comisiones

La regularización no registra dinero recibido. Desde **Ver regularización / registrar cobro**, un ADMIN puede capturar abonos reales con fecha, medio y referencia cuando el saldo todavía no está facturado. Si está facturado, registrar el pago en Facturación. Los anticipos existentes se aplican una sola vez.

En Todo al Final, el cobro conjunto reconoce únicamente el saldo pendiente del tramo regularizado y conserva su cierre financiero. Si un tramo regularizado ya está facturado, el cobro debe gestionarse en Facturación.

Las comisiones se reconocen **al cobrar**, según la decisión del usuario. Regla implementada por defecto: porcentaje sobre la base cobrada sin IVA ni propina, proporcional a cada abono; los redondeos acumulados conservan el importe de la comisión total. El formulario exige confirmar el porcentaje y lo conserva como snapshot.

Acceso al reporte: **Reportes → Comisiones al cobrar**. Incluye desglose y CSV; no registra un pago al chofer. Los nuevos cierres ordinarios capturan la regla vigente del chofer. Los registros antiguos que carecen de regla histórica se identifican como pendientes de regla, sin estimar su comisión con porcentajes actuales.

Los reportes por realización usan la fecha real del servicio; caja/comisión usan la fecha del cobro. Las vistas por programación conservan la programación original. Los servicios regularizados aparecen una vez y sus saldos sin factura entran a cartera.

## Controles

- ADMIN validado también en base de datos, incluida cuenta activa; un token anterior no conserva un permiso revocado.
- Motivo e información indispensable obligatorios; término posterior al inicio y ejecución ya concluida.
- Vista previa ligada a los datos vigentes; si cambian, se exige revisarla de nuevo.
- Comando idempotente y unicidad por reservación y cierre; doble clic, reintento y solicitudes concurrentes conservan el mismo resultado.
- Auditoría atómica con actor, fecha actual, datos antes/después, motivo, captura completa y evidencia vinculada.
- Historia y evidencias confirmadas protegidas contra actualización/borrado por las rutas ordinarias.
- Evidencias privadas almacenadas en PostgreSQL y cubiertas por sus respaldos; descargas autenticadas para ADMIN. Archivos temporales propios sin vincular se depuran después de siete días al cargar nuevas evidencias.

## Casos que requieren revisión previa

La primera entrega admite estados cancelado, pendiente, confirmado o asignado. No admite solicitudes en borrador, archivadas, fusionadas, participantes en consolidación, no-show ni operaciones en curso. Para un servicio ya completado, aplicar el procedimiento normal de corrección.

Un cierre existente conserva sus importes y pasajeros; los cambios incompatibles requieren un ajuste previo. Devoluciones o anticipos vinculados a solicitudes canceladas requieren conciliar su disponibilidad. Un cobro antiguo marcado como pagado sin aplicaciones completas debe conciliarse antes de regularizar.

La regularización conserva hechos históricos: los cambios posteriores de ejecución no se permiten mediante las rutas ordinarias. La corrección de una regularización requiere un procedimiento explícito auditado.

## Operación técnica

Migración aditiva: `20260930120000_manual_regularization`. Incorpora historial, evidencias privadas, claves de cobro y snapshots de comisión; conserva las tablas de reservaciones, cierre y ledger existentes.

Para suspender nuevas regularizaciones, configurar `MANUAL_REGULARIZATION_ENABLED=false` y recrear únicamente la API mediante Compose. Los lectores y cobros de registros ya confirmados deben permanecer disponibles. No restaurar un respaldo sobre operaciones posteriores ni volver a lectores que omitan sus saldos.

Endpoints de la función:

```text
GET  /api/reservations/:id/regularization
POST /api/reservations/:id/regularization/preview
POST /api/reservations/:id/regularization
POST /api/reservations/:id/regularization/collect
POST /api/regularization-evidence
GET  /api/regularization-evidence/:id
GET  /api/reports/commissions
```

La validación de producción se realiza sin crear servicios o cobros ficticios. La primera regularización real la confirma un ADMIN desde la reservación correspondiente.

## Interfaz DIVOC

La captura se organiza en ejecución real, pasajeros, importe y justificación. Los catálogos permiten buscar y elegir con teclado (flechas, Enter y Escape). La revisión compara los datos anteriores y posteriores, presenta el desglose financiero y exige confirmar que el servicio se realizó.

La vista del servicio regularizado separa total, cobrado y saldo; conserva el detalle de ejecución, el motivo, el autor y las evidencias. El formulario de cobro aparece cuando corresponde. Si se pierde la respuesta, los datos enviados permanecen bloqueados y la acción **Verificar cobro registrado** reintenta con la misma referencia de operación, incluso después de recargar.

El reporte de comisiones presenta indicadores y tabla en escritorio, tarjetas en móvil, estados de carga, consulta vacía y error recuperable. El CSV solo está disponible para una consulta válida y cargada.

El estilo sigue los tokens semánticos de DIVOC y la escala Arial de OPS, con controles de 44 px, foco visible y avisos accesibles. No cambia las reglas de regularización, permisos, facturación o cálculo de comisión.
