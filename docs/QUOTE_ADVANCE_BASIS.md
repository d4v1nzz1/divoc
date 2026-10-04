# Anticipos sobre el total cotizado — D04 / B2

Implementación local, 2026-10-03. Rama `feat/quote-total-advance-20261003`,
base `9e10316`. No desplegada. Unidad acotada de B2.1/B2.4/B2.5.

## Comportamiento

Las nuevas cotizaciones incluyen `advancePaymentBasis.version = quoted-total.v1`
en su documento inmutable. La base es el total ya calculado de la cotización,
con IVA, descuento y cargos acordados; este módulo no vuelve a calcular impuestos.
El PDF muestra base y anticipo por tramo en las condiciones de pago.
Ejemplo: total $1,160 → 50% $580 o 100% $1,160.

El total se asigna proporcionalmente a las tarifas de los tramos, en centavos
enteros (`bigint`). El residuo va al último tramo de peso positivo. Dentro de cada
grupo de 50%/100% se calcula y trunca el requerido global una sola vez y se reparte
sin perder centavos. El residuo recorre los últimos tramos si es necesario para
no superar su base. Un tramo CxC/directo/cortesía no recibe solicitud de anticipo.
Tres tarifas iguales y total $100.01 producen bases $33.33/$33.33/$33.35 y
anticipos al 50% de $16.66/$16.66/$16.68: suma $50.00.

La publicación conserva la restricción vigente de solicitudes positivas:
un tramo anticipado bonificado al 100% o con requerido cero se rechaza con 422
y mensaje para revisar su esquema de pago. No se crea un pago de cero ni se
eluden las restricciones de PostgreSQL. Un total positivo sin tarifas de reparto
también requiere corrección antes de publicar.

## Aceptación e historial

- Al aceptar, se verifica que el cálculo y los porcentajes sigan coincidiendo
  con el documento publicado. Un cambio obliga a publicar una nueva cotización.
- Aceptación, conversión de diseños, confirmación y solicitudes nuevas se guardan
  en la misma transacción serializable. Los eventos existentes permanecen después
  del commit. Una solicitud incompatible con pagos hace fallar toda la aceptación.
- Una solicitud previa sin pagos se cancela y se crea la siguiente versión;
  se conservan su fila y sus importes. No se registra recepción de dinero.
- Sin marcador nuevo se mantiene el cálculo histórico sobre presupuesto de
  reservación y su redondeo HALF_UP. No hay migración ni actualización masiva.
- Un marcador desconocido/inválido genera error; nunca activa el cálculo antiguo.
- Extras posteriores no modifican la solicitud congelada. El cierre y la
  aplicación de anticipos conservan sus mecanismos actuales.
- La auditoría identifica versión de base, cotización, moneda y requerido.
- Repetir sincronización conserva una solicitud activa. La idempotencia de
  recepción existente conserva un solo recibo. Ante una carrera serializable,
  puede devolverse P2034 y el llamador debe reintentar; no hay reintento automático nuevo.

## Verificación reproducible

Pruebas puras: `quote-advance-basis.test.ts`; pruebas PostgreSQL:
`quote-advance-basis.db.test.ts`. Estas últimas sólo se habilitan con
`RUN_ADVANCE_BASIS_DB=1` y rechazan conexiones distintas de
`127.0.0.1:5548/advance_basis_test`. Usar una base desechable con las migraciones
existentes y `vitest run src/services/quote-advance-basis.db.test.ts --testTimeout=30000`.
Los fixtures y recibos son sintéticos; no se envían correos ni se timbra.

Cobertura: montos brutos, grupos mixtos, centavos, valores grandes, versiones
inválidas, publicación/PDF, aceptación ordinaria y conversión comercial,
históricos, rollback con recibos, extras posteriores, idempotencia, auditoría,
rechazo de requerido cero y concurrencia con reintento explícito.

Resultado de esta unidad: 922 pruebas API aprobadas, 107 omitidas explícitamente;
9 pruebas PostgreSQL aprobadas por separado sobre 88 migraciones existentes;
TypeScript final aprobado. Docker target `builder` aprobado y 52 pruebas del
alcance aprobadas dentro de la imagen. Los cuatro archivos de implementación
coinciden por SHA-256 entre imagen y checkout. Imagen local:
`divoc-quote-advance:verify-20261003`,
`sha256:4e6da5ac56f932a15d2dd44e978e7f44c5e8a198ab636fb74f745bc592fe0341`.
El noveno caso de integración se agregó después del build; se ejecutó y comprobó
su tipo en el checkout final. No cambia código de ejecución de la imagen.
`pnpm lint` no encuentra scripts, por lo que no cuenta como lint validado.
No se ejecutó arranque del stack completo ni ensayo de imagen de producción.

## Límites

No unifica todavía los motores de cotización/cierre (D12/D13), vencimientos D06,
repartos compartidos D09 ni las políticas contables pendientes de propina y
reconocimiento de comisión. Las solicitudes previas a aceptar cotización o sin
cotización aceptada conservan su comportamiento anterior. La nueva política
entra en solicitudes vinculadas a una nueva cotización aceptada.

Antes de desplegar falta revisión de la unidad, recorridos con operador y ensayo
de release completa. Revertir a código que ignore `quoted-total.v1` podría
recalcular solicitudes nuevas: cualquier reversión debe conservar este lector.
