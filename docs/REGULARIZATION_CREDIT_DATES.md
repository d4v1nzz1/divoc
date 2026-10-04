# D06 — Vencimientos en regularización

Unidad local sobre `57036c3`, rama `feat/regularization-credit-20261004`.
Implementación probada localmente; sin despliegue ni cambios en bases compartidas.

## Comportamiento

- Inicio y término reales ausentes quedan vacíos. La programación se mantiene
  visible como referencia; no acredita la realización ni inicia el crédito.
- Para un cierre nuevo, el operador elige días de crédito desde el término real
  capturado o una fecha/hora pactadas. Un acuerdo previamente registrado para el
  mismo cliente se precarga como fecha expresa. El motivo de regularización y
  la evidencia existente documentan la captura.
- El servidor usa el cliente seleccionado, suma días civiles de Ciudad Juárez
  y muestra la fecha resultante en la revisión antes de confirmar. Cambiar cliente,
  sus días de crédito o el término invalida una revisión obsoleta.
- Un cierre existente conserva exactamente su vencimiento, incluido null y los
  segundos/milisegundos. La interfaz lo muestra en consulta; API rechaza intentos
  de reemplazarlo desde la regularización. No hay backfill de fechas históricas.
- La confirmación registra la fecha resuelta en el expediente de regularización
  y, para cierres nuevos, la base/días/fecha en `creditTermsAtClose`. Se conserva
  la idempotencia del comando original. No modifica comisiones ni políticas fiscales.

## Contrato y compatibilidad

`RegularizationProposal.dueDateBasis` es opcional: `completedAt`, `agreement` o
`stored`. Ausente conserva el tratamiento previo de fecha expresa. `dueAt` puede
estar vacío sólo en cálculo desde término o conservación de una fecha null; API
impide usar `stored` sin cierre existente. El cálculo automático se hace al revisar
y confirmar, no confía en un vencimiento calculado por la interfaz.

No hay migración nueva. API y OPS deben publicarse compatibles; la versión anterior
no interpreta los nuevos comandos automáticos. Revertir debe conservar lectores
de `dueDateBasis`, fechas resueltas y versiones monetarias de entregas previas.

La regla del plazo para remanentes ordinarios de anticipos continúa pendiente de
la respuesta de Daniel: días de crédito desde fin real o exigible al finalizar,
en ambos casos salvo acuerdo expreso. Esta unidad mantiene el tratamiento del
anticipo dentro de regularización: fecha revisada si queda saldo, null si se liquida.

## Verificación

- PostgreSQL aislado, puerto 5552, base `regularization_test`: 17 aprobadas,
  incluidas cinco nuevas (horarios vacíos, días civiles alrededor del cambio
  de horario, revisión obsoleta, acuerdo expreso y fecha histórica/null).
  Regresión de cobros, anticipos, comisiones, idempotencia y rollback aprobada.
- API general: 955 aprobadas / 137 omitidas (las suites de base son optativas).
  Typecheck de los 11 paquetes; build OPS TypeScript/Vite y 15 pruebas aprobados.
- Ocho recorridos ADMIN en 390/1440 px: cálculo automático, acuerdo, fecha guardada
  y null guardado; revisión y confirmación sintéticas, navegador Asia/Tokyo.
  Sin errores ni desbordamiento; capturas inspeccionadas. Reproducible con
  `scripts/verify-regularization-credit.cjs`. Dos fallos iniciales del arnés
  (respuesta incompleta de dashboard y selector de etiqueta) corregidos.
- Docker builder aprobado; los dos archivos API/contrato coinciden por SHA-256.
  Imagen `divoc-regularization-credit:verify-20261004`, ID
  `sha256:e4c2e80e51b1c068af8e73e3a1b1dd4fbb1adabe88ca267ea04f1af4061a9482`.
- Compose aislado de PostgreSQL, migraciones y API arrancó: base saludable,
  migraciones exit 0 y `/api/public/health` HTTP 200 con `db: ok` en puerto 3108.
  Configuración propia, imagen builder y credenciales de prueba; sin montar `.env`
  ni usar servicios compartidos. Esto no ensaya frontends, proxy o release productiva.
- Lint sin scripts: no cuenta como validación. Revisión independiente, operador
  y release siguen pendientes. Evidencia local en `.logs/regularization-credit-*`.
