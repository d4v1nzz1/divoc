# Servicios Foráneos

Release preparada desde el commit productivo `085cdece1019f9e999c03ec1162af8dfec874107`.

## Operación

1. Crear el servicio y elegir **Foráneo** en cada tramo aplicable. CORP es opcional
   cuando todos los tramos son foráneos; un servicio mixto conserva el CORP de sus
   tramos tarifados. La selección explícita se conserva al cambiar direcciones.
2. En **Estructura de cotización → Foráneo → Presupuesto COT**, capturar km
   cobrables, importe por km y conceptos con **Agregar concepto**. Hasta 40 conceptos
   por tramo. Km e importe/km positivos; importes de conceptos no negativos.
3. Guardar el presupuesto y luego la estructura de cotización, con sus adicionales,
   porcentaje de servicio, descuento e IVA habituales. El cálculo monetario del
   servidor usa decimales y trunca fracciones de centavo.
4. Publicar y aceptar la COT. La versión aceptada conserva distancia, conceptos y
   condiciones; cambiar una descripción sin cambiar el total también requiere
   republicar antes de aceptar.
5. Si el viaje cambia, usar **Importe definitivo**, registrar distancia/conceptos
   definitivos y el motivo. El cierre y el cobro utilizan este desglose. Si no hay
   cambios, se utiliza lo cotizado. El cierre bloquea posteriores modificaciones.

Los km se capturan manualmente y deben incluir los recorridos cobrables acordados,
incluido regreso cuando corresponda. No se estima ni cobra distancia automáticamente
desde mapas. Hospedaje, viáticos, espera o cargos por horario se negocian como
conceptos; Foráneo no consulta CORP para base ni Waiting Time, ni agrega recargo
nocturno automático. Los campos fijos de la COT se conservan y no deben duplicarse
como conceptos. Los adicionales generales y descuentos fijos se distribuyen entre
tramos según su presupuesto cotizado, conservando los centavos de la distribución.
Los tramos de categorías anteriores conservan su flujo financiero existente.

El cierre foráneo conserva las condiciones de la COT aceptada, incluido porcentaje
de servicio, IVA y descuento; la nota, cargos por pasajero, invoice y cobro consumen
el total calculado. El desglose de un documento parcial se identifica como el total
del tramo, mientras la tabla financiera muestra el cargo correspondiente al pasajero.
La app del conductor recibe del servidor los totales por porcentaje de propina.

## Datos y compatibilidad

- Migración aditiva `20260925160000_foraneo_pricing`: enum `foraneo`, presupuesto y
  definitivo JSON en reservaciones, y desglose congelado en servicio, nota e invoice.
- La grilla de tarifas CORP no recibe una columna Foráneo.
- PDF de COT `2026.09.5`; conserva el renderizado de versiones anteriores.
- Las fusiones que cambian el recorrido requieren recapturar el desglose; su
  reversión recupera los datos anteriores.
- Endpoint de escritura con los permisos actuales de COT: admin, ops y coordinador. Guardado auditable, transacciones y
  validación de versión al cerrar evitan cobrar importes obsoletos.
- No requiere secretos nuevos, dependencias nuevas ni seeds productivos.

## Verificación y publicación

Evidencia local en el checkout `release/foraneo-20260925`: pruebas de cálculo,
permisos, PostgreSQL aislado, publicación/aceptación, cambios definitivos, nota,
invoice, cobro por tramo y Todo al Final con reintento. Prueba de navegador con los
componentes reales y API simulada: captura, totales, descuento, recarga, bloqueo
de COT aceptada, definitivo separado y móvil. Build y typecheck del workspace.

Respaldo de ensayo productivo: `/backups/divoc_20260925_093038.sql.gz`.
SHA-256: `1b72c774192b646634c94bee1788eb0794a7902cabce968b20be02d019d7b302`.
Se restauró en PostgreSQL temporal aislado y se aplicó la migración conservando
los conteos de reservaciones y pagos. El ensayo no escribió en la base productiva.

## Reversión

Antes de activar se preservan imágenes de API, OPS y portal cliente. Si existen
reservaciones Foráneo o una release posterior, corregir hacia adelante: un lector
anterior no interpreta el enum ni el desglose. Nunca borrar registros ni restaurar
automáticamente la base para revertir código. Si no hay registros nuevos y la
release sigue vigente, se puede restaurar exclusivamente las imágenes anteriores,
conservando el esquema expandido.

Los SHA, evidencia de activación y resultados definitivos se registran después de
verificar Hetzner.
