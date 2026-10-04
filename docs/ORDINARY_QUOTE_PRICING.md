# Cotización ordinaria versionada — D12/D13

Unidad B2 local sobre `5411491`, rama `feat/quote-ordinary-pricing-20261004`.
No desplegada. No cambia el tratamiento fiscal de propinas ni los cierres guardados.

## Regla nueva

Las estructuras guardadas por los comandos de cotización incorporan
`calculationVersion: ordinary-quote.v2`. API y editor de estructura usan el mismo
cálculo de centavos enteros en `@divoc/shared-types/ordinary-quote-pricing`:

1. Tarifa + adicionales + espera registrada forman la base del servicio.
2. Se trunca el servicio de 0/10% a centavos.
3. Se agrega el recargo de 15% sobre tarifa/adicionales/espera/servicio de los
   tramos ordinarios entre 00:00 y 04:59, horario de Ciudad Juárez.
4. Se aplica el descuento fijo o porcentual, y después el IVA de 8/16%.

Ejemplo diurno: tarifa 1,000 + espera 200 → servicio 120, IVA 211.20,
total 1,531.20. Nocturno: recargo 198; con descuento 10%, descuento 151.80,
IVA 218.59, total 1,584.79. Sin descuento: total 1,760.88.

Los extras globales se distribuyen por tarifa en orden estable de tramo,
con residuo en el último peso positivo. La espera conserva el tramo donde se
registró: no se distribuye entre tramos diurnos/nocturnos. El servicio global se
distribuye por esas bases; el recargo usa sólo la parte nocturna elegible.
Esto calcula el precio cotizado; no crea asignaciones de cobros o cargos.
Foráneos no reciben recargo nocturno ordinario automático. Consolidaciones,
históricos, regularizaciones y liquidaciones de propina conservan sus motores.

## Lectura, publicación y compatibilidad

- Sin marcador se conserva el cálculo anterior: en el ejemplo diurno seguiría
  dando 1,508. Abrir el documento o aceptarlo no lo convierte al nuevo cálculo.
- Guardar explícitamente un borrador habilita la nueva versión. El editor de
  estructura muestra la nueva cuenta antes de guardar y señala el cambio cuando
  viene de una estructura anterior. El editor comercial conserva el importe
  guardado mientras no haya cambios y no guarda un borrador sin modificaciones.
- Una versión desconocida produce error; no recurre silenciosamente al lector viejo.
- Cotización publicada congela versión, bases y recargo en el snapshot y PDF.
  El fingerprint incluye los nuevos campos sólo cuando existen; fingerprints
  anteriores conservan su forma. Cambiar horario impide aceptar una oferta obsoleta.
- Las condiciones del anticipo D04 consumen el total nuevo sin recalcularlo.
- El detalle de la cotización publicada muestra el desglose congelado, incluso
  si la fórmula disponible para preparar una propuesta nueva es diferente.
- El PDF y OPS muestran el recargo separado. Los errores y el cálculo pendiente
  no se presentan como un total vigente del formulario editado.

## Cierre y límites

El cierre ordinario existente ya aplica servicio sobre espera y recargo antes
del IVA. Se comprueba concordancia en casos sin propina ni extras/descuentos
globales, incluida persistencia de un cierre real en PostgreSQL desechable.
No se cambia su fórmula ni se recalculan sus registros.

INVOICE sigue bloqueando el cierre automático cuando hay extras/descuentos
globales pendientes de distribución. Resolver esa distribución y los centavos
entre múltiples cierres es trabajo posterior de B2/B4; no se afirma igualdad
universal entre un total global y la suma de cierres independientes.
Las excepciones de contrato/tasa en otros recorridos de cierre también requieren
la revisión restante de B2. Las propinas D03/D14/D15 siguen con contabilidad.

## Verificación

- `ordinary-quote-pricing.test.ts`: espera, orden de recargo/descuento/IVA,
  fronteras horarias, mezcla diurna/nocturna, exclusión foránea, centavos grandes,
  bases inconsistentes, versiones antiguas/desconocidas y comparación con cierre.
- `ordinary-quote-pricing.db.test.ts`: opt-in `RUN_ORDINARY_PRICING_DB=1`;
  exige `127.0.0.1:5549/ordinary_pricing_test`. Migraciones existentes, datos
  sintéticos y `--testTimeout=30000`. No corre contra bases compartidas.
- Renderer PDF: texto de base con WT, recargo, descuento, IVA y total; lectores
  y plantillas anteriores conservados.
- `scripts/verify-ordinary-quote.cjs`: pantalla real con API simulada,
  tres roles internos y dos anchos, guardado y preservación de cotización antigua.

Resultados: API general 933 aprobadas/108 omitidas antes del último caso PDF;
suite final PDF 15 aprobadas; PostgreSQL 7 aprobadas. Builder Docker aprobado
y 61 pruebas acotadas aprobadas dentro de la imagen, con siete archivos de
implementación idénticos por SHA-256 al checkout. OPS TypeScript/Vite y 15 pruebas
existentes aprobadas; navegador: 18 combinaciones aprobadas, sin errores de página
ni desbordamiento horizontal. Capturas 390/1440 revisadas. Lint sin scripts,
no contado como validación. Avisos existentes de bundles grandes y ui-tokens.
Imagen: `divoc-ordinary-pricing:verify-20261004`,
`sha256:3f294bd82b6c56df34063e6e7b7e34063ac547ff92501d711818561a070f8e6e`.

Antes de release se requiere revisión, validación con operador y ensayo de stack
completo. Una reversión debe conservar el lector de `ordinary-quote.v2` y de
`quoted-total.v1`; no debe recuperar el backend anterior ignorando esos marcadores.
