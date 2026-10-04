# B3.3/B4.3 — Cobros y conciliación desde Cuenta

Unidad OPS sobre `7f431a3`, rama `feat/account-collection-actions-20261004`.
Implementación local, sin despliegue. Los comandos financieros y permisos de API
se conservan; no cambia el esquema de datos ni requiere migración.

## Recorrido del operador

- Resumen muestra los documentos vinculados con importe total, pagado y moneda,
  y accesos para revisar cobro, aplicación de abonos o documento/historial.
- Si hay una única factura vigente y el siguiente paso corresponde a cobranza,
  el botón principal abre directamente el cobro o la conciliación compartida.
  Los anticipos sin aplicar conservan su seguimiento y no generan una sugerencia
  automática de otro cobro. Con varias facturas, el operador elige el documento.
- El detalle permanece dentro del mismo diálogo de Cuenta. La sección de pagos
  recibe foco y muestra el folio de la cuenta de origen. Explica que la factura
  puede cubrir otras cuentas y que se deben revisar todos los destinos.
- El detalle actual del servidor valida tipo, moneda y estado antes de abrir la
  intención solicitada. Un resumen anterior no autoriza un movimiento.
- Los formularios existentes conservan propuesta, ajustes, revisión, confirmación,
  motivo, auditoría y recuperación con la misma clave. Las facturas pagadas permiten
  verificar un comando pendiente sin ofrecer otro pago cuando no queda saldo.
- ADMIN/OPS conservan sus facultades. Coordinación no ve los accesos ordinarios ni
  consulta esos endpoints; sus anticipos y consulta de Cuenta siguen disponibles.

## Actualización y errores

Después de guardar se invalidan las consultas de cuentas, lista y resúmenes por
prefijo, incluyendo cuentas previamente consultadas que compartan factura.
El saldo siempre vuelve del servidor; la pantalla no distribuye dinero ni modifica
importes en caché por su cuenta.

Si falla la actualización posterior al guardado, se indica que el cambio quedó
registrado, se ocultan los datos anteriores y se pide actualizar la cuenta antes
de continuar. Un fallo de lectura del detalle elimina la copia anterior y ofrece
reintento. Los errores de consulta del resumen conservan su reintento específico.

## Alcance restante

La consulta sigue usando el acceso vigente a cuentas con cotización aceptada.
Acceso a históricos/regularizados sin cotización, proyección completa del dinero,
otras aplicaciones y recepción independiente continúan pendientes. B3/B4 no se
declaran completos. D06 remanentes y D03/D14/D15 siguen pendientes de definición.

## Verificación

- Typecheck del workspace (11 paquetes), build OPS final y 15 pruebas OPS existentes
  aprobados. El build final incluye su revisión TypeScript. Lint no tiene scripts.
- 34 recorridos nuevos de navegador con API sintética: ADMIN/OPS en 390/1440 px,
  pago compartido, conciliación, respuesta perdida con factura liquidada, error de
  actualización después de guardar, reintento de detalle, documento no admitido,
  selección entre varios documentos y anticipos sin aplicar. Dos recorridos
  adicionales incluidos en esos 34 verifican Coordinación sin consultas fiscales.
- Regresión: 16 recorridos de nuevos pagos, 20 de conciliación y 48 del resumen
  existentes aprobados. Total: 118 escenarios de navegador; errores JavaScript y
  desbordamientos no detectados en las comprobaciones realizadas. Capturas móvil
  y escritorio inspeccionadas; la prueba de resumen se ejecutó sobre Docker.
- Docker OPS final aprobado. Compose aislado sirve `/invoice` con HTTP 200; ocho
  archivos (índice y assets) iguales por SHA-256 al build usado en navegador.
  Imagen `sha256:10143e86e17c2beeccce24a4344e25bc344911c70237a5f4a0f5b4687489ba0c`.
- Contenedor y red propios retirados tras verificar identidad/etiqueta; compartidos
  conservados. No se ejecutaron migraciones ni escrituras a bases compartidas.
- Las regresiones de permisos/guardado de API de D09 pertenecen a las unidades
  previas; esta unidad no las declara ejecutadas nuevamente. Integración del stack
  completo, revisión independiente, aceptación del operador y despliegue pendientes.

Se ajustó la prueba de error de detalle para mantener el fallo durante los
reintentos automáticos del cliente, y una aserción del script de conciliación para
esperar la respuesta visible antes de comparar comandos. No se alteraron los
contratos para hacer pasar esos escenarios. Evidencia local: `.logs/account-actions-*`.
