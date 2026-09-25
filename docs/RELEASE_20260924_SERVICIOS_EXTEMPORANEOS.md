# Registro extemporáneo de servicios

Implementación: 2026-09-24. Acceso: **Reservaciones → Servicio extemporáneo**, para admin y ops.

Permite dar de alta servicios nunca registrados, con hasta 20 tramos y 20 pasajeros, directamente como realizados. Captura fechas históricas, recursos utilizados, condiciones económicas y pagos recibidos. Continúa la documentación y cobranza en los módulos existentes.

## Modalidades

- CxC: cierre y vencimiento pactado, con saldo derivado de pagos reales.
- Cobro directo: recepción histórica por el importe completo, sin generar otro cobro al cerrar.
- Cortesía íntegra: ejecución con importe cero, sin recepción ficticia ni deuda.
- Prepago 50%: base acordada, recepción previa y saldo pendiente o liquidación posterior.
- Prepago 100%: recepción previa aplicada al cierre. Los adicionales pueden dejar saldo.

El porcentaje de prepago se verifica contra el importe acordado, no contra una tarifa vigente. El operador captura base, propina, porcentajes de servicio/nocturnidad e IVA; el servidor calcula importes con Decimal y las reglas de centavos existentes. Los importes del formulario son MXN; IVA soportado: 8% y 16%.

Se requieren programación, inicio y finalización con hora, en zona America/Ciudad_Juarez. No se implementa captura con precisión solo día, importación masiva ni un gestor de borradores generales. Una confirmación pendiente se conserva en sessionStorage para recuperar el mismo comando tras recargar la pestaña.

## Integridad

Un comando transaccional crea itinerario, tramos, manifiesto, paradas, cierres, cargos, recepciones/aplicaciones y auditoría. Clave idempotente persistida con hash y usuario, más lock por comando: el mismo envío no genera una segunda alta. Clave repetida con otro contenido/usuario produce conflicto.

No se simulan transiciones de operación ni se modifican disponibilidad, odómetro, GPS o timers actuales. La bitácora distingue alta extemporánea y muestra ejecución y pagos declarados. Los recursos del catálogo pueden estar actualmente inactivos.

Los pagos previos usan PaymentRequest/Payment y sus aplicaciones existentes. Las liquidaciones históricas usan Payment.kind=historical con aplicaciones a cargos; no requieren factura ficticia. La facturación posterior conserva ambos tipos de recepción y su cancelación libera cobertura documental sin borrar el dinero recibido.

Para un cobro conjunto, indicar el mismo identificador, fecha, medio y referencia en sus tramos y capturar solo la parte correspondiente a cada uno. Se crea un único Payment por la suma, con aplicaciones a los cargos de cada tramo. Los pagos previos se capturan por tramo conforme al modelo existente de solicitudes de anticipo.

La distribución por pasajero se protege cuando el servicio extemporáneo tiene pagos aplicados: cambiarla requeriría redistribuir aplicaciones. Sobrepagos, pagos futuros, importes incongruentes y fechas invertidas se rechazan antes de publicar.

## Reportes y cartera

Reportes de viajes/ingresos permiten elegir **Realización (finalización)** o **Programación**. JSON, CSV y exportaciones conservan esa selección; las exportaciones muestran procedencia y fechas. Las consultas API sin selector mantienen programación por compatibilidad.

Caja reconoce cada Payment en su fecha de recepción; los servicios históricos quedan fuera del fallback antiguo que infería cobros desde paidAt, evitando doble conteo. Cobros programados y exposición de crédito descuentan aplicaciones. El balance gerencial incorpora saldos históricos aún no facturados; al facturar pasan a la cobertura del documento sin sumarse otra vez.

El sistema sigue siendo contabilidad gerencial sin cierre formal de períodos ni reconstrucción bitemporal de balances. Las declaraciones fiscales y el timbrado externo no se modifican automáticamente.

## Migración y compatibilidad

Migración: 20260924120000_historical_services. Agrega procedencia/motivo a Reservation, el registro durable HistoricalRegistration y los valores historical_registered y historical de los enums de eventos y pagos. Los registros existentes conservan procedencia regular.

Aplicar migración y regenerar Prisma antes de servir API/UI nuevas. La migración se verificó en una base PostgreSQL local aislada y se aplicó después a la base de desarrollo local. Previamente se generó un respaldo local en .logs/divoc-before-historical-20260924.dump y se verificó que pg_restore pudiera leer su catálogo. No se ha desplegado a producción.

Para revertir la interfaz/API, conservar las columnas, enums, hechos y pagos incorporados. No desplegar lectores financieros antiguos que ignoren aplicaciones historical: antes de volver atrás se debe mantener la compatibilidad de lectura/cálculo de esos pagos.

## Verificación

- 189 pruebas de reglas, permisos y regresión: cierres, pagos, anticipos, facturas, reparto por pasajero, reportes, contabilidad, recursos y operación ordinaria.
- 11 pruebas contra PostgreSQL migrado: cinco modalidades, concurrencia/reintento, rollback tras fallo de auditoría, recepción de ambas mitades, factura/cancelación, saldo sin facturar, varios tramos y cobro conjunto único.
- Cinco recorridos de navegador con API simulada: captura → resumen → confirmación; conversión horaria, envío único y recuperación tras recarga. Revisión visual en escritorio y móvil.
- Typecheck de API, shared-types y realtime-client; compilación de Ops.
- API local reconstruida y reiniciada: salud de API/DB correcta, vistas previas reales de las cinco modalidades y consultas JSON/CSV por realización verificadas sin publicar servicios de prueba.

Las pruebas de negocio en PostgreSQL son independientes del smoke visual con API simulada. No se crearon servicios ficticios en la base de desarrollo compartida.
