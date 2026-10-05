## 2026-10-05 - Landing: requerimientos implementados, preparacion de release

Autorizada implementacion y publicacion en Hetzner por Daniel. Datos de equipaje, documentos y politicas se completaran despues por instruccion expresa. Se implementaron contenido, regreso, FAQ, idiomas, metadatos de flotilla editables y analitica sin datos personales. Pruebas locales y pendientes en docs/RELEASE_20261005_PUBLIC_WEB.md. Todavia no desplegado.

## 2026-10-05 — Manuales 7 y 8 preparados con acceso exclusivo ADMIN

- Administración, talento y permisos; Reportes y control administrativo: quince pasos y once capturas ficticias sobre interfaces/documentos reales. Fuentes Markdown y HTML autónomos.
- Biblioteca: nueve guías ADMIN y siete para OPS/Coordinación. HTML nuevos alojados en API privada, autorización con rol vigente y descarga autenticada; no se publican como assets de OPS.
- Nueve pruebas de autorización API y veinte pruebas OPS aprobadas. Compilación y recorridos finales en curso; despliegue directo autorizado. Evidencia en docs/MANUALES_ADMIN_78.md.
- Continúan los pendientes contables y de aceptación del plan financiero documentados previamente.

## 2026-10-05 — Diseño documental de reportes publicado en Hetzner

- API `a616408`: identidad documental DIVOC en los 20 reportes PDF/Excel y bitácoras. Consultas, cálculos, agrupaciones y permisos conservados.
- Logotipo oficial, paleta documental, filtros, resumen, tablas y paginación. PDF conserva columnas posteriores a la novena y textos extensos; Excel conserva valores/tipos, filtros y paneles.
- 32 pruebas, build de producción, seis muestras revisadas con PyMuPDF y tres libros abiertos/exportados con Excel. 40 descargas por API local y 42 de producción (40 internas y dos por HTTPS); eventos de auditoría normales, sin movimientos de negocio.
- Localhost actualizado. Sólo API recreada; ocho contenedores restantes intactos y cinco portales HTTP 200. Respaldo, evidencia y reversión en docs/DISENO_DOCUMENTAL_REPORTES.md. Sin migraciones.
- Siguiente trabajo pendiente: manual Administración y permisos.

## 2026-10-05 — Diseño documental de reportes implementado

- Generador PDF/Excel de los 20 reportes del catálogo y bitácoras adaptado a la identidad documental existente: logotipo oficial, paleta, encabezados, filtros, resúmenes, tablas y pies.
- PDF conserva todas las columnas y textos largos mediante continuaciones. Excel conserva tipos, valores, filtros y panel congelado con portada por hoja.
- 32 pruebas aprobadas y seis muestras sintéticas revisadas con PyMuPDF; archivos abiertos y exportados en Microsoft Excel. Sin cambios a consultas, cálculos ni permisos.
- Publicación directa en Hetzner autorizada; validación de despliegue en docs/DISENO_DOCUMENTAL_REPORTES.md. Manual Administración y permisos pendiente.

## 2026-10-05 — Manuales 4, 5 y 6 publicados en Hetzner

- OPS `112f845`, tag release-20261005-manuals-456. Siete guías en el Centro de Aprendizaje; nuevas guías de especiales/correcciones, flotilla/patrimonio y clientes/pasajeros/autoservicio.
- 22 pasos y 16 capturas ficticias sobre interfaces reales; fuentes Markdown y HTML autónomos. Búsqueda, índice, ampliación, impresión y descarga sin conexión.
- Build y 20 pruebas OPS aprobados. 18 recorridos locales y doce de producción aprobados, descargas verificadas por SHA-256. Cero errores JS y escrituras de negocio en las comprobaciones finales.
- Sólo OPS recreado; ocho contenedores restantes intactos. Cinco portales HTTP 200 y API saludable. Localhost:5198 actualizado. Respaldo, evidencia y reversión en docs/MANUALES_456.md.
- Prioridades 7 y 8 pendientes. Se conserva el estado de las políticas contables y aceptación del plan financiero.

## 2026-10-05 — Manuales 4, 5 y 6 preparados para publicar

- Servicios especiales y correcciones operativas; Flotilla y patrimonio; Clientes, pasajeros y autoservicio. 22 pasos y 16 capturas de interfaces reales con datos ficticios.
- Catálogo ampliado a siete manuales, fuentes Markdown y HTML autónomos. Búsqueda, ampliación, descarga e impresión reutilizan el Centro de Aprendizaje existente.
- 20 pruebas OPS aprobadas; publicación directa en Hetzner autorizada por Daniel. Validación final y evidencia se registran en docs/MANUALES_456.md.
- Continúan pendientes las prioridades 7 y 8 y las decisiones financieras/contables previamente documentadas.

## 2026-10-05 — Tres manuales operativos publicados en Hetzner

- Autorización directa de Daniel; OPS 48ffcfa, tag release-20261005-operational-manuals. Centro de Aprendizaje reúne dinero, operación/despacho, comercial/reservaciones y conductor.
- Nuevas guías: 22 pasos, 17 capturas originales y 19 apariciones, ejemplos y listas de comprobación. HTML autónomos, impresión/PDF, ampliación y consulta sin red; fuentes Markdown conservadas.
- Build/tipos, 20 pruebas OPS, 12 recorridos locales y seis reales en producción aprobados. Descargas cotejadas por SHA-256. Cero errores JS o escrituras de negocio en la comprobación final.
- Sólo OPS recreado; ocho contenedores restantes intactos, cinco portales 200, API saludable. Localhost conserva datos. Respaldo y reversión documentados en docs/MANUALES_OPERATIVOS.md.
- El plan financiero y las políticas contables pendientes conservan su estado; los manuales no sustituyen la aceptación de operadores.

## 2026-10-05 — Tres manuales operativos preparados para publicar

- Daniel autorizó los manuales de Operación diaria y despacho; Solicitudes, cotizaciones y reservaciones; Trabajo del conductor, con despliegue directo a Hetzner.
- Fuentes Markdown y HTML autónomos: 22 pasos, 17 capturas originales y 19 apariciones, ejemplos ficticios y listas de comprobación. Catálogo OPS ampliado a cuatro manuales.
- Capturas desde interfaz publicada con API interceptada. Sin registros reales. Tipos/build de OPS, 20 pruebas existentes y seis recorridos de guías a 1440/390 px aprobados: índice, imágenes, impresión, descarga y archivo sin red.
- Detalle en docs/MANUALES_OPERATIVOS.md. Reglas y aceptación operativa pendientes del plan financiero sin cambios.

## 2026-10-05 — Centro de Aprendizaje publicado y verificado

- OPS ad0cebf, tag release-20261005-learning-center-final. Biblioteca modal en el menú lateral, búsqueda, manual ilustrado del Flujo del dinero, lectura, descarga HTML y apertura independiente. Preparada para más manuales.
- Lector compatible con X-Frame-Options DENY; índice interno, zoom/Escape, foco y reintento verificados. Tipos/build, 20 pruebas OPS, seis recorridos por rol/resolución y dos recorridos reales productivos aprobados; cero errores JS o escrituras de negocio en la corrida final.
- Sólo OPS recreado; ocho contenedores restantes intactos, cinco portales 200. Localhost actualizado con datos preservados. Sin migraciones ni cambios de reglas financieras. Plan completo y aceptación operativa siguen pendientes.
- Evidencia, reversión y ocho manuales recomendados: docs/CENTRO_DE_APRENDIZAJE.md; docs/evidencia/centro-aprendizaje/.

## 2026-10-05 — Centro de Aprendizaje implementado

- Acceso lateral OPS, biblioteca con búsqueda por tema y lector del manual ilustrado de Flujo del dinero. Apertura independiente, descarga HTML, imágenes ampliables, regreso y teclado entre modal/documento.
- Catálogo extensible de documentos revisados; carga del HTML sólo al abrirlo. Error/reintento ante archivo ausente. No hay cambios API/DB ni ampliación de permisos.
- Tipos, build Docker, 20 pruebas OPS y seis recorridos ADMIN/OPS/Coordinación a 1440/390 px aprobados. Cero errores JS, desbordamiento y escrituras de negocio.
- Alcance, mantenimiento y ocho manuales recomendados en docs/CENTRO_DE_APRENDIZAJE.md. Pendientes financieros/contables del plan conservados.


## 2026-10-04 — Release del flujo del dinero activada en Hetzner

- Autorización directa de Daniel. API/OPS ff837ec, tag release-20261004-money-flow,
  activos desde 2026-10-05 04:38:08 UTC (4 de octubre local), base 6176baf.
- 1,057 API + 137 DB + 20 OPS aprobadas, tipos globales y builds production;
  162 casos de navegador y dos recorridos reales productivos. Lint sin scripts.
- Espera registrada por línea congelada en nuevos documentos; propuesta admite
  espera positiva con evidencia íntegra. Históricos sin datos siguen explícitos.
- Dos migraciones aditivas ensayadas sobre respaldo restaurado: 88 → 90;
  conteos y totales financieros invariantes. Respaldo fresco antes de activar.
- Roles 200/403/401 verificados; diez cuentas en lectura. Cinco portales 200,
  API/DB saludables, cero reinicios/errores API en revisión; siete contenedores
  ajenos intactos. Reversión de UI conserva API compatible con nuevos abonos.
- Manual creado: docs/Manual de Usuario - Flujo del dinero.md. Release y riesgos:
  docs/RELEASE_20261004_FLUJO_DINERO.md. Evidencia en docs/evidencia/flujo-dinero/.
- El plan NO está al 100%: reparto global aún sin guardado/consumo/variaciones,
  recepción independiente y correcciones adicionales pendientes; reglas de
  propinas/comisiones, remanentes y validación con operadores sin cerrar.
  Consultas a Daniel pendientes; no se inventan aprobaciones por silencio.
- Siguiente implementación: revisión persistida del reparto global, destinos
  documentados y consumo transaccional, con variaciones explícitas. Despliegue
  no equivale a finalizar esas fases ni a aceptación contable u operativa.

## 2026-10-04 — B4.2.c propuesta desde cotización aceptada en localhost

- Rama `feat/accepted-allocation-preview-20261004`, base `e1cc92c`; API/shared `a398310`. Vista previa incluye propuesta completa de lo cotizado o motivo de indisponibilidad; misma transacción y versión existentes. No registra reparto ni cambia bloques/mandato de cierre.
- Adaptador coteja documento v1 y cálculo ordinario v2, aceptación/moneda, identidad, totales/IVA y todas las líneas por secuencia, folio, importe, categoría y fecha. No usa valores actuales para reconstruir la cotización ni elimina líneas archivadas del reparto.
- Alcance inicial: MXN con espera cotizada cero. Documentos actuales no conservan importe fiable de espera positiva por tramo: se informa la limitación. No interpreta destinos ni condiciones en texto libre. Propuesta general requiere revisión antes de cualquier aplicación.
- Realizado muestra propuesta de consulta y desglose expandible por tramo, sin sustituir cargos nuevos ni saldo. Identifica cierres existentes, corte y tramos inactivos; no acredita reparto previo. Sin botones de guardar ni ampliación de permisos.
- 93 pruebas únicas aprobadas: 51 unitarias/API (9 adaptador, 12 núcleo con 240 combinaciones, 11 cotización, 12 diagnóstico, 7 permisos), 22 PostgreSQL (7 publicación/aceptación y 15 cierres) y 20 OPS. Adaptador y 7 DB repetidos tras reforzar cotejo de IVA; pasaron. Dos bases propias con 90 migraciones cada una, retiradas.
- Fixture inicial intentó cambiar horario de un tramo completado y el guard de operación lo rechazó. Se corrigió para probar cambios de cliente/espera permitidos y archivo; propuesta original permanece igual y cierre global bloqueado sin crear servicios ni cambiar snapshot. Corrida final aprobada.
- 78 recorridos de navegador sobre imagen final, tres roles y 1440/390 px; propuesta disponible/no disponible y regresión guiada. Sin errores JS ni desbordamiento. Tipos globales/API final y Docker API development/OPS aprobados. Lint sin scripts.
- La primera automatización se detuvo al finalizar páginas; el cierre normal de Chrome también agotó el tiempo en el siguiente intento. El verificador ahora usa un proceso propio por rol/resolución, cierre de páginas acotado y terminación de ese proceso con Playwright. La corrida final completa aprobó; no se modificó la aplicación para resolverlo.
- Localhost conserva datos/usuarios: 30 cuentas consultadas, cobertura {"available": 0, "unavailable": 9, "unquoted": 21}. Estado mostrado en navegador real: unavailable; cero escrituras. Las propuestas disponibles se comprobaron con publicación/aceptación reales en DB aislada y navegador sintético, no se sembraron cuentas locales.
- Evidencia: docs/ACCEPTED_ALLOCATION_PREVIEW.md y reporte raíz docs/IMPLEMENTACION_PROPUESTA_COTIZADA_B4.md. B4.2.c parcial por espera positiva/destinos/condiciones/variaciones reales. Siguiente: congelar evidencia por tramo al publicar nuevas cotizaciones, con compatibilidad sin inventar datos históricos; luego revisión persistida, consumo atómico y habilitación B4.2.d/e. G01/G02 confirmadas; D06 remanentes y D03/D14/D15 contables pendientes.

## 2026-10-04 — B4.2 matriz de centavos y núcleo ordinario implementados

- Rama `feat/ordinary-quote-allocation-20261004`, base `6890a61`. Nuevo módulo puro ordinary-quote-allocation.v1 en shared-types; no cambia la cotización v2 ni se conecta todavía a rutas/cierres. G01/G02 siguen confirmadas.
- Matriz de extras conserva simultáneamente conceptos y objetivos agregados por tramo v2; servicio conserva su residuo previo. Horario/descuento/IVA usan mayor fracción con empate por secuencia aceptada. Descuento absoluto, sin bases negativas; cortes seleccionan importes existentes sin redistribuir.
- Destinos expresos de conceptos completos se respetan cuando las bases aceptadas concilian; un cambio de base nocturna exige revisar el acuerdo. Cotizaciones incompletas/incompatibles, identidad duplicada, precisión inválida y cortes ajenos se rechazan. El futuro adaptador debe validar fuente aceptada, evidencia y todas sus líneas; el núcleo no acredita operación, aceptación en DB ni consumo.
- 27 pruebas aprobadas: 12 nuevas y 15 regresiones de cotización/caracterización. Una de las nuevas explora 240 combinaciones deterministas (1–8 tramos, espera, cuatro extras, horario, servicio/IVA y descuento). Conservación de filas/columnas, totales por concepto, bases no negativas, orden de entrada y partición en cortes comprobados.
- Typecheck global secuencial y build de shared-types aprobados. Lint ejecutado sin scripts disponibles. Sin nuevas pruebas DB/navegador ni reconstrucción de imágenes: no hay ruta, migración ni interfaz nueva; localhost conserva el diagnóstico anterior. No se crearon movimientos de negocio.
- Evidencia técnica: docs/ORDINARY_QUOTE_ALLOCATION.md; reporte raíz docs/IMPLEMENTACION_MATRIZ_CENTAVOS_B4.md. B4.2.b matriz de referencia definida/probada para ordinario v2 sin cambios; B4.2.c parcial, núcleo disponible. Falta adaptador de snapshots aceptados y proyección de consulta, diferencias reales posteriores y revisión por operador.
- Siguiente B4.2.c: conectar la propuesta en lectura desde evidencia aceptada completa, con restricciones explícitas de compatibilidad. Mantener bloqueado el guardado de globales hasta B4.2.d/e: revisión persistida, consumo transaccional, competencia con cierres individuales y reintentos. Modalidades restantes, revisión independiente y aceptación integral pendientes; D06 remanentes y D03/D14/D15 conservan su estado.

## 2026-10-04 — G01/G02 confirmadas expresamente

- Evidencia: Daniel respondió «Confirmo ambas reglas.» a la propuesta comercial de extras/descuento y controles asociados. G01/G02 dejan de ser preguntas abiertas; no volver a pedir la misma confirmación.
- G01: destino expreso cuando exista evidencia; extras generales proporcionales a tarifa base de todos los tramos aceptados, con revisión antes de guardar. G02: importe absoluto del descuento aceptado, proporcional al subtotal cotizado antes de descuento/IVA, incluyendo servicio/horario; extras posteriores sin descuento automático.
- Cortes parciales sólo consumen su asignación. Cancelaciones no trasladan extras/descuento a realizados; cargos incurridos o descuentos condicionados requieren revisar el acuerdo particular. Cambios con motivo, totales conservados y centavos estables entre cortes.
- Contrato y ejemplo en docs/CONFIRMED_GLOBAL_ALLOCATION_RULES.md (worktree) y docs/REGLAS_REPARTO_GLOBALES_B4.md (raíz). Dos tramos: 1,263.24 y 2,526.48; total 3,789.72; extras 300 y descuento 363 conservados. Aritmética verificada con Decimal; no prueba un motor implementado.
- Unidad documental: plan, B1, diseño, arquitectura y estado sincronizados. Sin cambios de runtime, base, migraciones o localhost; no se repitieron pruebas de aplicación. Continúa el diagnóstico entregado, sin reparto habilitado.
- Siguiente: completar matriz técnica/residuos y sus escenarios de B4.2.b para pasar al calculador versionado B4.2.c. Es trabajo técnico autorizado, no otra aprobación de G01/G02. D06 remanentes y D03/D14/D15 mantienen sus pendientes; histórico de sesiones anterior conserva el estado que tenía al entregarse.

## 2026-10-04 — B4.2 diagnóstico de globales disponible en localhost

- Rama `feat/quoted-global-diagnostic-20261004`, base `0e1e894`; API/shared `f844e50`. Cierre muestra casetas, piso, mascotas, compras y descuento desde cotización aceptada, separados por concepto y con moneda. Importes de referencia; no agrega deuda ni propone un reparto.
- Lector distingue desglose ausente e importes ilegibles/contradictorios; conserva el importe aceptado del descuento sin recalcular porcentaje. Detecta también descuento explícito legado en totals.discount. Nuevos cierres con globales positivos o inválidos se bloquean; ausencia de desglose sola mantiene elegibilidad previa, sin certificar importes históricos.
- Sustituida la indicación de distribuir mediante ajustes de cierres individuales. El diagnóstico no acredita qué globales se aplicaron en cierres anteriores ni ofrece un editor de reparto inexistente. Sin migraciones, cambio de fórmula/permisos, backfill ni nueva política fiscal.
- 69 pruebas aprobadas: 12 lector, 15 caracterización/cotización, 7 API, 15 PostgreSQL y 20 OPS. Base aislada con 90 migraciones. Se corrigió un fixture que intentaba cambiar un documento aceptado inmutable; cada caso ahora nace con su snapshot. Corrida final aprobada, snapshots y registros intactos tras intentos bloqueados.
- 66 recorridos de navegador, tres roles y 1440/390 px: globales, descuento legado, importe inválido, desglose ausente y regresiones B4.1. Sin errores JS ni desbordamiento horizontal. Typecheck global y API final; Docker API development/OPS aprobados. Lint ejecutado sin scripts disponibles.
- Localhost actualizado conservando datos/usuarios: 30 cuentas consultadas, diagnóstico visible: True, conceptos en la cuenta seleccionada: False. Cero escrituras de negocio. Cobertura local por estado: {"readable": 0, "unavailable": 9, "invalid": 0, "withConcepts": 0}. Evidencia raíz `docs/evidencia/diagnostico-globales`; documento técnico `docs/QUOTED_GLOBAL_DIAGNOSTIC.md`.
- B4.2.b parcial: diagnóstico entregado, contrato comercial/matriz todavía pendientes. G01/G02 siguen sin respuesta; no asumirlas por D09 ni por continuar el plan. D06 remanentes y D03/D14/D15 contables permanecen pendientes. Siguiente: resolver contrato del reparto y luego motor/persistencia/interfaz revisable. Aceptación operativa, revisión independiente y producción pendientes.

## 2026-10-04 — B4.2 inventario y caracterización de globales

- Rama `docs/global-close-allocation-20261004`, base `dce1a71`. Inventario terminado de cotización, preview, cierre y persistencia. Contrato y fases preparados; reparto sin implementar ni habilitar.
- Cuatro pruebas nuevas demuestran brechas reales: descuento de 100 como ajuste cambia el total en 30.74; servicio/IVA globales difieren del truncamiento por tramo; repartir cada extra por separado puede cambiar la base nocturna. Incluye diferencia de IVA sin globales, pendiente de B2.1. No son pruebas de aceptación de un motor nuevo.
- 15 pruebas aprobadas (4 caracterización + 11 cotización), typecheck global aprobado. Lint ejecutado sin scripts disponibles. Preview API/OPS/PostgreSQL activos, salud HTTP 200. Sin escrituras de negocio, migraciones ni reconstrucción de imágenes; localhost conserva B4.1.
- Ver `docs/GLOBAL_CLOSE_ALLOCATION.md` en worktree y `docs/DISENO_REPARTO_GLOBALES_B4.md` en raíz. Prueba: `apps/divoc-api/src/services/global-close-allocation.characterization.test.ts`. No cambia fórmulas, permisos, históricos ni políticas fiscales.
- Open Questions: G01 extras por tarifa base de todos los tramos cotizados respetando destino expreso, o asignación manual; G02 conservar descuento absoluto aceptado y repartir por subtotal previo al descuento, o revisión manual. Consultas enviadas a Daniel, sin respuesta todavía. D09 abonos no confirma estas decisiones. D06 remanentes y D03/D14/D15 conservan sus pendientes.
- Siguiente B4.2.b: incorporar decisiones y cerrar contrato/matriz de centavos antes de motor, persistencia atómica e interfaz. Corregir entonces la guía actual que remite a ajustes individuales sin representación suficiente del descuento ordinario. Aceptación operativa, revisión independiente y producción pendientes.

## 2026-10-04 — B4.1 cierre guiado disponible en localhost

- Rama `feat/guided-service-close-20261004`, base `1b91206`. Tres pasos: realizado, importes y efectos/confirmación. Revisión inmóvil y confirmación expresa de cobro directo. Los históricos sin cotización conservan consulta de cierres/documentos.
- newCharges aditivo calculado con Decimal en el servidor diferencia cargos nuevos del acumulado. Caso probado: corte 522, cierre previo 145, cargos nuevos 377. No cambia fórmulas ni reparte globales.
- Resultado incierto conserva comando exacto (clave/versión/campos) y bloquea otra acción hasta reintentar. Conflicto exige nueva revisión. Guardado confirmado seguido de fallo de lectura muestra aviso en Cuenta y sólo pide actualizar. Recuperación del editor en memoria, no persistencia tras recarga.
- 41 pruebas aprobadas: 14 PostgreSQL, 7 permisos/validación API y 20 OPS. Base propia con 90 migraciones, retirada. Parcial/anticipado, cobro directo concurrente/idempotente, anticipos, conflicto, cargos previos, restricciones y rollback cubiertos.
- 48 recorridos nuevos + 18 históricos sin cotización en imagen final: tres roles y escritorio/móvil. Revisión no escribe; respuesta perdida reintenta igual; guardado/lectura fallida no ofrece duplicar. Tipos globales y OPS final aprobados; Docker API development/OPS; lint sin scripts.
- Se corrigió una inserción JSX durante implementación, un rótulo estrecho de pasos en móvil y el selector histórico que aún suponía una tarjeta móvil completa como botón. Corridas finales aprobadas.
- Localhost conserva base/usuarios. 30 proyecciones verificadas contra sus filas de nuevos cierres. La copia local no tenía una propuesta habilitada para llegar a confirmación; los tres pasos se verificaron con casos aislados. Cero confirmaciones de cierre en datos locales. Ver `docs/GUIDED_SERVICE_CLOSE.md` y reporte raíz `docs/IMPLEMENTACION_CIERRE_GUIADO_B4.md`.
- B4.1 implementado localmente; aceptación operativa y revisión independiente B2.5 pendientes. Siguiente B4.2: inventariar y definir distribución de extras/descuentos globales antes de habilitarla. D06 remanentes y D03/D14/D15 siguen pendientes.

## 2026-10-04 — B3.4 accesos a Cuenta disponibles en localhost

- Rama `feat/account-source-access-20261004`, base `f660c65`. Cotizaciones actuales/anteriores y detalle de reservación abren la Cuenta del mismo itinerario. Regreso por botón, cierre y Escape, sin cambiar ruta ni perder captura local.
- Origen suspendido visualmente y para teclado; sus componentes siguen montados. Cuenta conserva permisos, error/reintento y validaciones vigentes. Nueva consulta ligera de disponibilidad reutiliza el criterio de admisión de listado/detalle; no duplica reglas ni crea movimientos.
- 31 pruebas aprobadas: 7 API de permisos/parámetros, 4 PostgreSQL (incluyen elegibilidad y lectura concurrente) y 20 OPS. Base propia con 90 migraciones, retirada. Cotización aceptada anterior, cierre archivado/de borrador, servicio fusionado e ID inexistente cubiertos.
- 18 recorridos nuevos: tres roles, tres orígenes, 1440/390 px; ausencia/error de acceso, reintento, error del detalle, permisos fiscales y captura sin guardar conservada en los tres regresos. 48 escenarios de resumen como regresión del modal. Sin escrituras de negocio ni errores JS. Ajustado el fixture de navegación: Reservaciones consume el parámetro open y no lo conserva al recargar.
- Tipos globales de 11 paquetes, revisión final API y builds Docker API development/OPS aprobados. Lint ejecutado sin scripts.
- Localhost:5198 conserva datos y usuarios. 30 cuentas verificadas por disponibilidad y un ID ausente devuelve null. Navegador real abre la misma Cuenta desde cotización y reservación y regresa al origen. Evidencia: `docs/ACCOUNT_SOURCE_ACCESS.md` y reporte raíz `docs/IMPLEMENTACION_ACCESOS_CUENTA_B3.md`.
- B3.4 implementado localmente; aceptación operativa/revisión integral y producción pendientes. Siguiente unidad: B4.1, revisar controles de integridad B2.5 y simplificar el cierre guiado con reglas ya definidas. D06 remanentes/D03/D14/D15 y reparto de globales siguen pendientes.

## 2026-10-04 — B5.2 detalle y resumen coherentes de Cuenta disponibles en localhost

- Rama `feat/account-detail-snapshot-20261004`, base `e71af11`; API/shared `a8d73a7`. Detalle y resumen financiero comparten RepeatableRead: lectores internos de cotización/términos, esperas, notas, anticipos, cargos, facturas e historial. Sin migración ni cambio de fórmulas.
- OPS consume `overview` incluido en Cuenta; no consulta otro preview. Actualizar cuenta invalida primero la caché de las rutas de Cuenta. Navegador detectó y permitió corregir la reutilización de una respuesta durante 30 segundos. Carga/error/resumen ausente no inventan importes.
- 102 pruebas aprobadas: 66 unitarias/permisos API, 16 PostgreSQL y 20 OPS. Dos conexiones verifican una escritura concurrente durante la lectura; respuesta anterior completa y siguiente estado nuevo, con/sin acceso fiscal. Base propia con 90 migraciones, retirada.
- 48 escenarios de resumen y 34 de cobro/conciliación en navegador, sobre imagen final: tres roles, escritorio/móvil, actualización inmediata, carga/error/reintento, ausencia de resumen, pagos compartidos y cuenta relacionada. Sin errores JS. Escrituras de los casos de cobro sólo sintéticas.
- Typecheck global de 11 paquetes, comprobación final OPS y builds Docker aprobados. Lint sin scripts. Ajustes de fixtures de transacciones y del instrumento Prisma durante validación; corridas finales aprobadas.
- Localhost:5198 conserva base y usuarios: 30 cuentas comparadas con su resumen y listado, 3 referencias documentales y 4 cierres sin factura. Actualización en navegador real sin petición independiente de preview ni errores.
- Evidencia: `docs/ACCOUNT_DETAIL_SNAPSHOT.md` y reporte raíz `docs/IMPLEMENTACION_DETALLE_COHERENTE_CUENTA_B5.md`. Lectura coherente por respuesta; consultas separadas no prometen un mismo instante. Costos y editores conservan lecturas propias. Aceptación/revisión integral restante, release y D06 remanentes/D03/D14/D15 pendientes.
- Siguiente unidad: B3.4, accesos a la misma Cuenta desde cotizaciones y reservaciones.

## 2026-10-04 — B5.2 calendario y refacturación implementados en localhost

- Rama `feat/calendar-collection-consistency-20261004`, base `c4534a9`; API/shared `08af206`. Calendario lee facturas/cierres en RepeatableRead; saldo Decimal positivo, moneda documental e indicador por fecha guardada. No reinicia crédito ni agrega vencimientos liquidados.
- Prueba integral detectó abono explícito omitido al crear factura de reemplazo. Nuevas facturas granulares reconocen aplicaciones por cargo provenientes de documentos cancelados. Ejemplo 1160 - 290 - 145 = 725; recibo/aplicación/factura original conservados, sin redistribución ni backfill. Anticipos y purpose mantienen sus reglas.
- 91 pruebas aprobadas: 55 unitarias API, 16 PostgreSQL y 20 OPS. Ciclo de borrador/emisión parcial/abono/cancelación/reemplazo/liquidación, factura compartida, originales conservados y fecha ausente. Base propia con 90 migraciones; retirada tras las pruebas.
- 24 recorridos en imagen final: tres roles, 1440/390 px, ida/vuelta Cuenta-calendario, MXN/USD e indicadores con navegador Asia/Tokyo. Sin escrituras de prueba, errores JS ni desbordamiento horizontal. Tipos de 11 paquetes y Docker API development/OPS aprobados; lint sin scripts.
- La validación corrigió supuestos de fixtures sobre fecha obligatoria y tipos del preview, además de una referencia de variable durante implementación. Corridas finales aprobadas. Arranque del preview excedió la espera inicial de salud; comprobación HTTP/API/navegador posterior aprobada.
- Localhost:5198 conserva base/usuarios. 30 cuentas, tres documentos y cuatro cierres pendientes consultados: dos con fecha coinciden en calendario; los dos sin fecha permanecen fuera. En esta copia no hubo facturas elegibles como vencimientos; ese recorrido se probó en PostgreSQL y navegador sintético. Calendario real sin errores.
- Evidencia en `docs/CALENDAR_COLLECTION_CONSISTENCY.md` y reporte raíz `docs/IMPLEMENTACION_CONSISTENCIA_CALENDARIO_B5.md`. Recursos de prueba retirados; preview activo. B5.2 parcial: siguiente unidad, snapshot del detalle agregado de Cuenta. Aceptación/release y D06 remanentes/D03/D14/D15 pendientes.

## 2026-10-04 — B5.1 cobertura de notas implementada y disponible en localhost

- Rama `feat/account-note-coverage-20261004`, base `8020126`; API/shared `9723534`. Historial propio en Cuenta, visible aun sin cargos editables: receptor guardado, alcance, conceptos, tramos, versión, emisor y cancelación.
- Referencias directas y cargos compartidos identifican documentos relacionados; borradores/cancelados conservan estado, sin inferir vínculos por importe/tramo ni acreditar cobro. IDs fiscales limitados a la cuenta; Coordinación conserva consulta de notas. Foráneo muestra una referencia por tramo, sin sumarla al total de nota.
- Se conservan PDF y cancelación con motivo. Receptor no se sustituye por cliente actual ni se presume responsable. Sin migración, nuevos movimientos ni cambios de política fiscal.
- 44 pruebas aprobadas: 23 API/permisos, 20 OPS y una PostgreSQL con 90 migraciones. Ciclo de nota/factura parcial/cancelación conserva snapshots y no crea recibos. Cinco pruebas de vínculos repetidas tras completar el fixture de tipos, aprobadas.
- 12 recorridos sobre la imagen final: 6 de notas y 6 de regresión de documentos, tres roles/escritorio/móvil; sin escrituras ni errores JavaScript. Typecheck de 11 paquetes y Docker API development/OPS aprobados. Se corrigieron dos fixtures durante typecheck; lint ejecutado sin scripts disponibles.
- Localhost:5198 actualizado conservando base/usuarios. Consulta de 30 cuentas con nueve notas; proyección y pestaña real verificadas sin errores. Contenedores desechables de prueba/artefacto retirados; preview continúa activo.
- Evidencia: `docs/ACCOUNT_NOTE_COVERAGE.md` en worktree y `docs/IMPLEMENTACION_COBERTURA_NOTAS_B5.md` en checkout raíz. B5.1 sigue parcial por demás flujos y aceptación; siguiente unidad B5.2, revisión integral de Cuenta/CxC/calendario. D06 remanentes y D03/D14/D15 permanecen pendientes.

## 2026-10-04 — B5.4 costos vinculados implementados y disponibles en localhost

- Rama `feat/account-linked-costs-20261004`, base `972913e`; API/shared `db468a7`.
- Cuenta incorpora Costos vinculados: compras de combustible con vínculos legados y de Rendimiento, tramos, unidad, litros y fecha. Subtotal de compras vinculadas sólo a esta cuenta, cobertura de tramos y pendientes de revisión sobre todas las páginas.
- Compras con enlaces a otras cuentas/tramos fuera de alcance se muestran una vez, con importe de referencia fuera del subtotal y sin reparto. Ausencia de registros no equivale a costo cero; no se calcula margen ni cambia el saldo del cliente.
- Inventario documentado: gastos de unidad, patrimoniales y contabilidad general sin vínculo a cuenta; propinas entregadas y comisiones reconocidas fuera del subtotal. Sin reclasificación fiscal, migración ni nuevos movimientos.
- 29 pruebas aprobadas (9 API/permisos, 5 PostgreSQL y 15 OPS); 201 compras cruzando lotes, vínculos duplicados/compartidos, tramos ocultos y cancelados. Tipos de 11 paquetes aprobados; primera corrida corrigió sólo modalidad faltante del chofer de prueba. Lint sin scripts.
- Docker API development/OPS y doce recorridos finales (6 costos + 6 seguimiento) aprobados. Consulta con caché único para actualizar/reintentar y corregir paginación. Sin escrituras ni errores JS en navegador.
- Localhost:5198 actualizado sobre la misma copia persistente. API verificó 30 cuentas, subtotal y cobertura; diez apariciones de cargas vinculadas entre esas cuentas. Pestaña real abierta sin errores. Comprobación inicial coincidió con arranque del proxy/API (502); verificación completa posterior aprobada. Recursos desechables retirados.
- B5.4 implementado localmente dentro de la cobertura comprobable; aceptación/revisión integral y atribución de otros gastos pendientes. Próximo B5.1: alcance/cobertura de notas. D06 remanentes y D03/D14/D15 siguen pendientes; sin despliegue productivo.
- Reporte técnico: `docs/ACCOUNT_LINKED_COSTS.md`; reporte raíz: `docs/IMPLEMENTACION_COSTOS_VINCULADOS_B5.md`.

## 2026-10-04 — B5.3 seguimiento por cuenta implementado y disponible en localhost

- Rama `feat/account-follow-up-20261004`, base `4373e65`; API/shared `aed7108`.
- Facturación enlaza a cierres sin factura y conciliación. Cuentas agrega filtro `unbilled`, conteo de cierres y acciones por motivo: Resumen, Anticipos y Facturas/pagos según rol. Móvil conserva botones independientes; regresar conserva filtros.
- Lector compartido dentro del snapshot de cuentas; conteos antes de paginar, cada cuenta una vez y saldo existente de cuenta completa. Sin sumar facturas, asignar abonos ni cambiar fechas/permisos.
- 24 API unitarias/permisos + 27 PostgreSQL + 15 OPS aprobadas. 202 cuentas/dos lotes, monedas separadas y ciclo borrador/parcial/cancelación/cobertura completa. Las suites DB pasan en serie; corrida concurrente inicial tuvo interferencia entre fixtures.
- Tipos de 11 paquetes y Docker API development/OPS aprobados; lint sin scripts. Seis recorridos nuevos repetidos sobre imagen final y diez regresiones aprobados, sin escrituras ni errores JS.
- Localhost:5198 actualizado preservando datos. API/navegador reales: cuatro cuentas/cuatro cierres sin factura, $4,300 MXN de saldo de cuentas y coincidencia con detalle; cero conciliaciones en la copia (casos sintéticos verificados). Recursos desechables retirados.
- B5.3 implementado localmente para los pendientes definidos; aceptación operativa y revisión integral B5.1/B5.2 pendientes. Próximo: B5.4, costos vinculados y cobertura de atribución. D06 remanentes y D03/D14/D15 siguen pendientes; sin despliegue productivo.
- Reporte técnico: `docs/ACCOUNT_FOLLOW_UP.md`; reporte raíz: `docs/IMPLEMENTACION_SEGUIMIENTO_CUENTAS_B5.md`.

## 2026-10-04 — B5.3 bandeja documental implementada y disponible en localhost

- Rama `feat/invoice-follow-up-queue-20261004`, base `038d172`; API/shared `b20033e`.
- Facturación filtra borradores/vencidos/por vencer/sin fecha; acciones abren documento exacto. Conteos de todas las categorías y saldos de todo el filtro, por moneda, anteriores a paginación. Borradores fuera de cartera; sin sumar cierres ni repartir abonos.
- Snapshot por lotes de 200, permisos ADMIN/OPS y listado normal conservados. Interfaz descarta respuestas obsoletas y oculta cifras al cargar/fallar; etiquetas por seguimiento actual.
- 37 API unitarias/permisos + 5 PostgreSQL + 15 OPS aprobadas. Base de 221 documentos, 214 pendientes/11 páginas. Tipos de 11 paquetes y Docker API development/OPS aprobados; lint sin scripts.
- Diez recorridos finales (4 nuevos y 6 regresiones) aprobados. Localhost:5198/facturacion actualizado: API/navegador reales verifican 2 documentos/$1,800 MXN y apertura exacta. Copia persistente conservada; recursos desechables retirados.
- B5.3 parcial: siguen cierres sin factura y conciliación. Sin despliegue productivo; revisión independiente, stack completo y operador pendientes. D06 remanentes y D03/D14/D15 pendientes.
- Reporte: `docs/INVOICE_FOLLOW_UP_QUEUE.md`.

## 2026-10-04 — B5.1/B3.4 cobertura documental implementada y disponible en localhost

- Rama `feat/account-document-coverage-20261004`, base `1ca7c0f`; API/shared `aaaf4dc`.
- Cuenta distingue receptor, responsable, alcance, tramos/notas propios y otras cuentas vinculadas. Importe por cuenta sólo desde partidas completas y consistentes; sin inferir importes antiguos ni distribuir abonos.
- Calendario abre factura exacta por URL; cierre conserva otros parámetros, identificadores inválidos no consultan detalle y faltantes muestran error existente.
- 15 API/permisos + 27 PostgreSQL + 15 OPS aprobadas; seis recorridos de roles/anchos con 16 estados y 34 regresiones de cobro. Tipos de 11 paquetes y builds Docker API development/OPS aprobados.
- Localhost:5198 actualizado sobre la misma copia persistente. API/navegador reales verifican una cuenta y apertura de su factura, sin errores JS. Recursos desechables retirados; preview activo.
- Lint sin scripts; stack completo, revisión independiente, operador y producción pendientes. B5.1/B3.4 parciales; siguiente B5.3. D06 remanentes y D03/D14/D15 pendientes.
- Reporte: `docs/ACCOUNT_DOCUMENT_COVERAGE.md`.

## 2026-10-04 — B3.3/B3.4/B5.2 cierres sin factura implementados y probados

- Rama `feat/unbilled-account-collections-20261004`, base `e2f30ca`; API/shared `febe1b9`.
- Lectura compartida de saldo de cierres para Cuenta, CxC y calendario. Borradores conservan deuda, emisión parcial separa importes y cancelación recupera el pendiente. Aplicaciones de abonos y fechas guardadas intactas; null permanece sin fecha.
- Cuenta enlaza al día del calendario; eventos CxC y tabla de próximos cobros abren la misma cuenta. Fiscalidad y comandos de pago conservan permisos.
- 28 API/permisos + 45 PostgreSQL + 15 OPS aprobadas; 24 nuevos recorridos y 34 de regresión de cobros. Typecheck de 11 paquetes y builds Docker API development/OPS aprobados.
- PostgreSQL tuvo una expectativa inicial equivocada sobre un abono histórico explícito; se corrigió solo el test y los 13 casos históricos pasaron. Compose aislado saludable: ocho saldos coinciden vía API real. Recursos propios retirados.
- Lint sin scripts; stack completo, revisión independiente, operador y release pendientes. Sin despliegue. B3.3/B3.4/B5.2 parciales; siguiente: alcance/cobertura documental y accesos exactos.
- D06 remanentes y D03/D14/D15 siguen pendientes. Reporte: `docs/UNBILLED_ACCOUNT_COLLECTIONS.md`.

## 2026-10-04 — B3.3/B5.1 fechas documentales implementadas y probadas

- Rama `feat/account-document-deadlines-20261004`, base `a59b37f`; API/shared `2a882c8`.
- Cuenta muestra fechas guardadas con año y horario de Juárez. Distingue borrador,
  cancelado, cubierto, vencido, por vencer y fecha ausente; indicador del documento
  completo, sin sumarlo al saldo de cuenta. Revisar borrador abre el editor exacto.
- ADMIN/OPS en resumen y Facturas/pagos; Coordinación sin facturas. Conserva
  comandos y recuperación de pagos. No modifica plazos, saldos ni política fiscal.
- Typecheck 11 paquetes, build Docker OPS, 15 pruebas OPS y 34 API aprobados
  (13 indicador, 7 permisos, 14 PostgreSQL). 6 recorridos nuevos con 32 estados
  documentales y 34 de regresión de cobro = 40 recorridos sintéticos aprobados.
- Docker API development/OPS y Compose aislado: salud y /invoice 200; lectura
  real de factura compartida en dos cuentas. Recursos propios retirados.
  Lint sin scripts; stack completo, revisión independiente y operador pendientes.
- Sin despliegue. Próximo: vencimientos de cierres sin factura y vínculo con
  CxC/calendario; B3.3/B5.1 parciales. D06 remanentes y D03/D14/D15 pendientes.
  Reporte: `docs/ACCOUNT_DOCUMENT_DEADLINES.md`.

## 2026-10-04 — B3.3/D11 implementado y probado localmente

- Rama `feat/accounts-without-quote-20261004`, base `3ee710f`; API/shared `4ad4db8`.
  Cuenta admite históricos, regularizados y cierres previos sin cotización.
  Listado, clientes y detalle comparten elegibilidad; borradores sin cierre,
  evidencia archivada e itinerarios fusionados no habilitan acceso.
- Cotizado/folio ausentes null. Fecha identificada: aceptación o captura del
  primer cierre; ejecución, cobros y vencimientos conservados. Sin migración.
- OPS muestra importes registrados y omite formulario/cifras de nuevo corte
  cuando no hay cotización. Acceso desde lista y tarjeta de Reservaciones.
  Permisos de documentos/cobros conservados; Coordinación sin facturas.
- Typecheck 11 paquetes, build OPS y 15 pruebas OPS aprobados. 44 PostgreSQL
  y 7 rutas/permisos = 51 aprobadas. 18 escenarios nuevos y 48 de regresión
  del resumen sobre artefactos Docker finales, con API sintética.
- Docker API development/OPS y Compose aislado: salud y /invoice 200; API real
  valida cuatro cuentas sin COT, listado/preview coincidentes, anónimo 401.
  Lint no ejecuta análisis porque los paquetes no tienen scripts.
- Sin despliegue; stack completo, operador y revisión independiente pendientes.
  B3.3 sigue parcial: próximos pendientes y seguimiento documental/CxC.
  D06 remanentes y D03/D14/D15 pendientes. Reporte:
  `docs/ACCOUNTS_WITHOUT_QUOTE.md`.


## 2026-10-04 — B3.3/B4.3 cobro desde Cuenta implementado y probado

- Rama `feat/account-collection-actions-20261004`, base `7f431a3`.
  Resumen y Facturas/pagos abren cobro/conciliación dentro del mismo diálogo.
  Siguiente paso abre directamente una única factura cuando corresponde; con varias,
  se elige el documento. Se explican los destinos en facturas compartidas.
- Conserva los comandos y permisos de D09. Coordinación no consulta facturas.
  Refresca también cuentas relacionadas; un fallo posterior al guardado informa
  que el cambio quedó registrado y oculta cifras anteriores. Recupera respuestas
  perdidas incluso después de liquidar la factura, usando la misma clave.
- Typecheck de 11 paquetes, build final y 15 pruebas OPS aprobados. 34 escenarios
  nuevos + 16 pagos + 20 conciliación + 48 resumen = 118 recorridos de navegador
  con API sintética aprobados. Capturas inspeccionadas. Lint sin scripts.
- Docker OPS/Compose aislado: HTTP 200 en /invoice, ocho SHA-256 iguales.
  Recursos propios retirados; compartidos preservados. Sin API/migración/despliegue.
  Stack completo, revisión independiente y aceptación humana pendientes.
- Próximo: acceso a cuentas históricas/regularizadas sin cotización (D11) y resto
  de proyección B3.3. B3/B4 permanecen parciales. D06 remanentes y D03/D14/D15
  siguen pendientes. Detalle: `docs/ACCOUNT_COLLECTION_ACTIONS.md`.

## 2026-10-04 - OPS historical receipt reconciliation

- Separate OPS commit consumes API `17fbc73`. Review existing receipts, adjust
  destinations, require reason and preserve pending commands across reloads.
  Confirmed history shows actor/date/reason; original payment metadata stays read-only.
- Final OPS build, 15 existing tests and 20 synthetic browser cases passed.
  Mobile/desktop captures inspected. No errors or overflow; human acceptance pending.
- Unit documentation and next steps follow below. No deployment.

## 2026-10-04 — D09 conciliación histórica implementada y probada localmente

- Rama `feat/historical-payment-reconciliation-20261004`, base `e3835bf`.
  ADMIN/OPS revisan todos los abonos sin atribuir, con propuesta por saldo, ajuste
  manual, estimación previa y motivo. Incluye facturas pagadas y recuperación
  segura tras recarga. Recibos y aplicaciones originales conservados; destinos
  enlazados, comando durable y auditoría atómica, sin duplicar el ingreso.
- Caja/balance excluyen del fallback de servicios pagados los cobros ya respaldados
  por recibos de factura o cargo; conserva el fallback antiguo sin recibos.
- 974 pruebas generales API antes de esa corrección; 16 focalizadas posteriores.
  PostgreSQL: 15 nuevas + 13 Cuenta + 17 regularización = 45 aprobadas.
  Typecheck del workspace y API final aprobados. OPS build + 15 pruebas y 20
  recorridos sintéticos ADMIN/OPS en 390/1440 px aprobados; capturas inspeccionadas.
- Docker final + 45 pruebas y diez SHA-256 iguales. Compose aislado de base,
  migración y API: exit 0, HTTP 200/db ok. Recursos propios retirados y compartidos
  preservados. Lint sin scripts; stack completo, revisión independiente, operador
  y release productiva pendientes. Sin despliegue.
- API y OPS se guardan en commits separados. Detalle:
  `docs/HISTORICAL_PAYMENT_RECONCILIATION.md`. Próximo: integrar acciones/proyección
  en Cuenta; otras aplicaciones y casos no conciliables siguen pendientes.
  D06 remanentes y D03/D14/D15 esperan definición; no se cambiaron por inferencia.

## 2026-10-04 — OPS payment allocation review and recovery

- Separate OPS commit consumes API `8988d68`. Proportional/manual review, explicit
  confirmation, visible saved applications and reload-safe uncertain commands.
  Legacy invoices retain payment entry with explicit attribution warning.
- Final OPS TypeScript/Vite, 15 existing tests and 16 synthetic browser cases
  passed (ADMIN/OPS, 390/1440 px, Asia/Tokyo). Captures inspected; no errors or
  overflow. Independent/operator review and production release remain pending.

## 2026-10-04 — D09 reviewed invoice payment allocations

- API/shared on `140c025`: cent-based proportional/manual preview and versioned
  atomic confirmation through existing Payment/PaymentApplication records. New
  applications target both invoice and charge; account/commission readers use
  them directly. No migration or historical reallocation; legacy API supported.
- 966 general API tests, nine new PostgreSQL cases and 30 PostgreSQL regressions
  passed. Includes N05, custom distribution, idempotency, stale balances, rollback,
  concurrency and refunded charges outside the invoice. Full workspace typecheck
  passed; final API/Docker verification covers the last refund guard. Final image
  passed 29 focused tests and five implementation hashes match. Isolated Compose
  PostgreSQL/migrate/API is healthy (HTTP 200/db ok). No lint tasks exist.
- Scope/compatibility in `docs/INVOICE_PAYMENT_ALLOCATION.md`. D09 remains partial:
  historical reconciliation and other applications are separate. D06 prepaid
  residual term still awaits Daniel. No deployment or accounting-policy change.

## 2026-10-03 — OPS regularization deadline review

- Separate OPS change consumes API `deec29e`: choose actual completion credit
  days or an explicit agreement, review the resolved deadline, preserve existing
  close dates in read-only form. TypeScript/Vite and 15 OPS tests passed.
- Eight synthetic browser cases, ADMIN at 390/1440 px, passed with reviewed
  captures. No errors or overflow; no deployment. The ordinary prepaid residual
  decision remains pending. Evidence: `scripts/verify-regularization-credit.cjs`.

## 2026-10-03 — D06 actual dates for manual regularization

- API/shared on `57036c3`: blank missing actual times, server-resolved civil
  credit days from captured completion or explicit agreement; existing financial
  deadline (including null) preserved. Preview exposes the resolved date and
  detects changed client terms. No migration; old explicit commands supported.
- Passed: 17 PostgreSQL cases, 955 general API tests (137 skipped), all 11
  workspace typechecks and Docker builder. Two implementation files match image
  SHA-256. Isolated Compose PostgreSQL/migrate/API starts; health HTTP 200/db ok.
  Full production stack and release remain separate; no lint scripts exist.
- Ordinary prepaid residual term awaits Daniel's answer (credit days versus
  immediately at actual completion, unless agreed). No inferred policy change.
  See `docs/REGULARIZATION_CREDIT_DATES.md`.

## 2026-10-03 — OPS agreement and evidence panel

- Separate OPS commit consumes API `ae8b934`: register/change/withdraw an agreed
  deadline and attest a missing actual end, with reason/reference and history.
  Stale edits require reload; financially closed records remain read-only.
- TypeScript/Vite and 15 OPS tests passed. Six browser runs across ADMIN/OPS/
  COORDINADOR and 390/1440 px passed, including 24 synthetic saves, six conflicts,
  history and closed-state checks. Asia/Tokyo browser, no errors or overflow.
- Local implementation only. D06 remains partial; independent/operator review
  and full-stack release rehearsal are outstanding. No accounting policy changed.

## 2026-10-03 — D06 pre-close agreements and missing completion evidence

- API/shared on `a14126c`, branch `feat/service-credit-agreements-20261004`:
  explicit client-bound payment dates, documented withdrawal and attested missing
  completion. Additive JSONB/event migration, no historical date rewrites.
  Serializable commands and individual-close version checks protect concurrency.
- Passed: 955 general API tests (132 skipped), 36 isolated PostgreSQL cases,
  full workspace typecheck and final Docker builder plus 82 focused tests inside
  that image. Ten implementation files match by SHA-256. Final route fixture
  typing correction verified in Docker. No lint scripts; full stack/release pending.
- D06 remains partial: regularization suggestion and prepaid residual dates next.
  Details and rollback compatibility: `docs/SERVICE_CREDIT_AGREEMENTS.md`.

## 2026-10-03 — OPS stored deadlines and invoice agreement prompts

- Separate OPS commit consumes API/shared `c0d8325`. Emission edits preserve
  payment deadlines; mixed or missing dates require a reviewed document date
  and reason. Calendar uses Ciudad Juarez dates; source deadline is shown before
  financial close. No permissions expanded.
- OPS TypeScript/Vite, 15 existing tests and 16 synthetic browser cases passed.
  Mobile/desktop screenshots inspected. No lint tasks exist. No deployment.
  Final workspace typecheck passed for all 11 participating packages. Owned test
  database container and browser preview are stopped after verification.

## 2026-10-03 — D06 live credit deadlines and invoice source dates

- API/shared on `8338620`: individual, INVOICE and consolidated credit closes
  use actual completion and civil credit days; missing evidence blocks a new
  credit close. Invoice exceptions require a reason, source dates remain intact,
  and deadline edits preserve old/new dates in transactional audit.
- Validated: 947 general API tests; 52 isolated PostgreSQL tests across six
  suites; 95 focused tests inside the final Docker builder. Eight implementation
  files match that image by SHA-256. No data migration or deployment.
- D06 partial; remaining intake of pre-close agreements, historical missing
  completion evidence, regularization suggestion and prepaid residual dates are
  explicit in `docs/SERVICE_CREDIT_DATES.md`. Shared stack/release not rehearsed.

## 2026-10-03 — OPS consumer of ordinary quote calculation

- Separate OPS change consumes the shared calculator from API/shared commit
  `8efe768`. Explicit service-with-waiting base and nighttime charge; preserved
  saved quote details; recalculation loading guard and unchanged-draft save guard.
- Final TypeScript/Vite build and 15 OPS tests passed. Browser: 18 combinations
  (admin/ops/coordinador, 390/1440, daytime/nighttime/legacy accepted), synthetic
  API save and reload, no page errors or horizontal overflow; captures inspected.
- No production activation. Release API and OPS together. B2 remains partial.

## 2026-10-03 — Cuenta del servicio B2: ordinary quote calculation

- Implemented D12/D13 for new saved quote pricing in branch
  `feat/quote-ordinary-pricing-20261004`, parent `5411491`. Integer-cent shared
  calculation includes waiting in service and nighttime surcharge before discount
  and VAT. Published documents retain their frozen rules; explicit draft saves
  opt into the new version. No database migration or deployment.
- API regression: 933 passed, 108 skipped before the final added PDF case;
  final focused PDF suite 15 passed. Seven dedicated PostgreSQL cases passed,
  including quote/advance/close agreement, registered waiting, legacy documents,
  stale schedules, unknown versions and explicit upgrade/idempotent retry.
- Contract and limits: `docs/ORDINARY_QUOTE_PRICING.md`. Global discount/extra
  allocation at close remains blocked pending B4. Tip policy remains unchanged.
- Docker builder and 61 scoped tests passed; seven implementation files matched
  by SHA-256. OPS TypeScript/Vite and 15 existing tests passed. Browser: 18 cases
  across three roles and two widths passed using synthetic API; captures reviewed.
  No lint scripts; full stack/runtime rehearsal remains pending. API and UI are
  committed separately and require a coordinated release.

## 2026-10-03 — Cuenta del servicio B2: quoted-total advances

- Implemented D04 in isolated branch `feat/quote-total-advance-20261003`, based on
  `9e10316`. New accepted quotes require 50/100% of gross quoted totals, keeping
  exact cents and frozen history. Acceptance and request creation are atomic;
  incompatible existing receipts roll back acceptance. No deployment or migration.
- API suite: 922 passed, 107 explicitly skipped. Dedicated PostgreSQL 17:
  88 existing migrations applied and 9 integration cases passed, including
  commercial conversion, rollback, legacy rounding, idempotency and concurrent
  synchronization with explicit retry. No shared database used.
- Zero required advances are rejected before publication, preserving existing
  positive-amount constraints. No zero receipt, tax treatment or commission change.
- Final API typecheck and Docker builder passed; 52 scoped tests passed in the
  image and four implementation files matched the checkout by SHA-256. Lint has
  no tasks. Full stack startup and production runtime rehearsal remain pending.
- Scope/verification: `docs/QUOTE_ADVANCE_BASIS.md`. B2 remains partial;
  D12/D13 calculation alignment, D06 dates and D09 applications are next.
  D03/D14/D15 still require accounting decisions. No additional agents used.

## 2026-09-30 — Modal typing focus correction

## 2026-09-30 — Commercial quotations deployed to Hetzner

- Isolated branch feat/quotations-20260930 on production base 951e4ae. New quote intake, quantity-only passengers, draft states, immutable versions, manual/digital acceptance, one-time RSV conversion and manifest assignment guard.
- Full baseline regression: 845 tests passed; six dedicated local PostgreSQL scenarios and desktop/mobile browser workflows passed. Published dec1b4c at 17:09:30 UTC. Eight exact frontend files, authenticated production reads, migration, health, five portals and unchanged unrelated containers verified. Evidence: docs/RELEASE_20260930_QUOTATIONS.md.


- Shared OPS Modal initializes and restores focus only on mount/unmount. Callback
  changes update keyboard handling without interrupting input or textarea editing.
- Browser regression passed on desktop/mobile in development StrictMode and production:
  continuous typing, caret editing, multiline spaces, Tab wrapping, disabled controls,
  latest busy closure, Escape, focus restoration and reopening.
- Prepared on production base bea5b4bb in isolated worktree divoc-modal-focus-20260930.
  Deployment status and rollback are recorded in docs/RELEASE_20260930_MODAL_FOCUS.md.

## 2026-09-25 — Service schedule traceability, validated locally

- Original/known-at-migration schedule, current schedule and actual customer service start separated.
- Authorized audited corrections, strict completed-service guard, concurrency handling, pending-stop shifts, reports and exports.
- 812 general API tests passed; 11 isolated PostgreSQL schedule tests and 6 consolidation integration tests passed. Browser desktop/admin and mobile/coordinador passed with intercepted APIs. Workspace typecheck and build passed.
- Release based on production a455f65 in isolated worktree divoc-schedules-20260925; deployment pending. User guide: docs/SERVICE_SCHEDULES.md.

# Progress Tracker · DIVOC

## 2026-10-04 — Money flow release preparation and operator manual

- Daniel requested completion, direct Hetzner deployment and an operator manual,
  within the remaining usage. Deployment is authorized; pending accounting policy
  and operator acceptance are not inferred from that authorization.
- Branch feat/money-flow-release-20261004, base 97dc030. Production confirmed at
  6176baf575c37e839be98900dc89e26efbb4ee08 with 88 migrations; two additive migrations
  accumulated in the release. Root checkout remains untouched for application code.
- New documents freeze registered waiting by line; the allocation preview supports
  positive waiting with complete, reconciled evidence. Historical gaps remain explicit.
- 1,057 API unit/regression tests and 7 real quotation DB tests passed; 184 DB-gated
  tests skipped in the unit run are not counted as passing. Global types and 20 OPS
  tests passed. Lint has no package scripts. Broader database release tests in progress.
- Manual: docs/Manual de Usuario - Flujo del dinero.md. Covers quotation, advance,
  execution, close, notes, invoices, payments, reconciliation, CxC, costs and incidents.
  Distinguishes available actions from pending allocation/refund/tip functionality.
- No claim of full plan completion. G01/G02 confirmed; accounting decisions,
  prepaid remainder maturity, allocation persistence/deviations, further receipt and
  correction flows, and operator validation remain pending. Release evidence follows.

## 2026-10-03 — INVOICE account overview, local implementation

- New initial Resumen tab reuses the existing preview contract and navigates to
  existing editors. No API/schema or monetary-rule changes. Shared receipt
  attribution, partial closure and foreign-currency advances are explicit.
- TypeScript/Vite passed; 15 existing OPS tests passed. Lint command reports
  no configured tasks, so it is not counted as validation.
- Specific browser check passed 48 scenario/role/viewport combinations with
  loading/errors/retries/refresh and no business writes. Existing INVOICE browser
  regression passed all six role/viewport combinations with mocked writes.
- Docker panel image built and started in isolation: `/invoice` HTTP 200, index
  and seven assets match the browser-tested build by SHA-256. Test container
  stopped. No shared stack startup, migrations or production changes. Complete account projection,
  new financial policies and operator review remain pending.
- Scope and reproduction: `docs/SERVICE_INVOICE.md` and
  `scripts/verify-account-overview.cjs`. Base `2a5b78e`; isolated branch
  `feat/account-overview-20261003`. Main workspace edits preserved.

## 2026-10-01 — Invoice opens the account list directly

- Menu/title/cards/modal now use Invoice. The module shows account cards and
  filters directly, without an opening button. Account details remain in a modal;
  closing it restores the list and its filters.
- OPS-only release a1b0f391 deployed at 23:59:18 UTC; other eight containers
  unchanged. TypeScript/build, three-role desktop/mobile browser flows and exact
  published asset hashes verified. See docs/RELEASE_20261001_INVOICE_DIRECT_LIST.md.

## 2026-10-01 — Central INVOICE account administration

- INVOICE menu and existing service cards share one account administration modal.
  Search/pagination, financial cuts, notes, scoped invoice registration, payments,
  advances and event history reuse current records and permissions.
- Account totals recognize attributable invoice payments; shared partial invoice
  receipts are flagged without duplicating money across service accounts.
- 909 regression tests, 11 isolated PostgreSQL scenarios and three-role browser
  checks at 1440/390 px passed. Deployed application 29eb907 to Hetzner at
  23:39:38 UTC; real account reads, permissions, balances and asset hashes verified.
  Deployment evidence: docs/RELEASE_20261001_INVOICE_ACCOUNTS.md.

## 2026-10-01 — Service INVOICE deployed

- Accepted quotes expose an INVOICE account in Quotations and Reservations.
- Atomic partial/early cuts retain existing closes and accepted quote snapshots,
  include executed-leg WT and cancel only unstarted later legs.
- Direct receipt acknowledgment, advance application, audit/idempotency,
  stale-preview protection and role checks reuse existing financial records.
- Deployed c0c66ea to Hetzner at 23:13:23 UTC. API/OPS only; no migration.
  Isolated PostgreSQL, role checks, browser flows and published assets verified.
  Details: docs/RELEASE_20261001_SERVICE_INVOICE.md.
  Functional rules: docs/SERVICE_INVOICE.md.

Update this file after every meaningful implementation change.

## 2026-09-25 — Driver actual payment method release

- Driver collection accepts an optional actual payment method, stores it on the
  service/receipt and preserves the accepted quote. Method changes are audited and
  visible in Ops. Includes Todo al Final, early closure and idempotent retries.
- Prepared in an isolated release worktree; unrelated local work and demo seeds
  are excluded. Release record: `docs/RELEASE_20260925_DRIVER_PAYMENT_METHOD.md`.

## 2026-09-18 — Manual route endpoints in Operations

- Operations trip details allow selecting pickup/dropoff on the map or entering coordinates, including reservations whose descriptions cannot be resolved by Google. Descriptions remain unchanged; endpoint coordinates and corresponding terminal stops are saved atomically with an audit record.
- ADMIN, OPS and Coordinador can edit active reservations. Invalid coordinates and closed/archived reservations are rejected. Saving refreshes the operations queue and route; cancelling discards the draft.
- Full workspace install/typecheck/build and 678 tests passed (17 optional DB tests skipped); local API/database persistence and desktop/mobile browser checks passed. Live Google routing is blocked locally by the server key IP restriction.
- Deployed to Hetzner as `db91ff3` at 21:03 UTC with Daniel's authorization. Verified deployed persistence in a fully rolled-back PostgreSQL transaction and a real Google route (8,728 m / 203 points). Published desktop/mobile browser checks and exact OPS asset comparison passed; API/database healthy and five canonical portals HTTP 200. Release and rollback: `docs/RELEASE_20260918_MANUAL_ROUTE_ENDPOINTS.md`.

## 2026-09-17 — Early financial closure of Todo al Final

- Drivers can use **Finalizar servicio y cobrar** from a finishing/completed deferred segment. The preview shows performed segments with individual WT and the future cancellation list; confirmation requires a reason and acknowledgement.
- One transaction closes performed segments and cancels the unstarted remainder with audit/events. Later started segments and incomplete earlier segments block closure; concurrent confirmation/retries cannot duplicate payments, and stale starts/assignments cannot restore cancelled segments.
- Six-segment PostgreSQL scenario verified: collect 1–3 with WT, cancel 4–6; preview without writes, driver ownership, double confirmation, retry and complete rollback on financial failure. Five database integration tests and 614 default API tests passed; full workspace typecheck passed.
- Full workspace build and mobile browser checks passed, including normal final collection regression. Deployed to Hetzner as `97fe4f8` at 22:51 UTC: verified backup, exact API revision, healthy API/database, five canonical portals HTTP 200 and no API error-level logs. Mobile tests against production assets passed with synthetic intercepted APIs. Release and rollback record: `docs/RELEASE_20260917_EARLY_DIRECT_COLLECTION.md`.

## 2026-09-17 — Direct collection by segment or at the end

- Added “Tramo x Tramo” / “Todo al Final” after Cobro Directo in reservation creation and the multi-segment reservation edit modal.
- The driver completes initial/intermediate segments without payments when collection is deferred; the final segment collects every applicable segment, preserving per-segment financial records.
- Verified the three-segment workflow against a dedicated migrated local PostgreSQL database, including concurrent final confirmations and retries without duplicate payments. Browser checks cover selection, modal persistence, intermediate completion and aggregate final collection.
- Deployment and release evidence: `docs/RELEASE_20260917_DIRECT_COLLECTION.md`.
- Deployed to Hetzner as `fe3dad7` on 2026-09-17: migration exit 0, API/database healthy, five canonical portals HTTP 200 and production browser checks passed. The 63 existing itineraries retained `per_segment`.

---

## Current Phase

**Fase 1 - Fundamentos** · Código completo — en espera de producción
Objective: Hito 3 ($25,000 MXN / $23,833.32 MXN netos) - Deploy en Hetzner + demo a Janeth + firma del Acta de Aceptación.

## Current Goal

**Desbloquear el deploy de producción con Janeth.**
- Demo del ecosistema completo a Janeth y su equipo realizada 2026-07-10 (vía túneles temporales, ver sesión abajo) — resultado: aprobación total, "le encantó a ella y a todo el equipo, absolutamente todo"
- Queda pendiente: registro de drivoc.com/midivoc.com (mañana, 2026-07-11) y completar las 2 hrs de capacitación restantes (2026-07-13)
- En paralelo (sin Janeth): fine-tuning accesibilidad y performance si se desea

## Bloqueadores externos (Janeth)

1. ~~Acceso al panel DNS de cdivoc.com~~ — ✅ resuelto 2026-07-10, Daniel ya tiene acceso
2. Confirmación/registro de drivoc.com y midivoc.com — pendiente, Janeth lo resuelve 2026-07-11
3. ~~Datos reales: catálogo de servicios, clientes, choferes, flotilla~~ — ✅ resuelto (ver sesiones 2026-07-06/07: flotilla real, tarifario real, 36 clientes reales, 7 choferes reales). Quedan 2 cabos sueltos menores, no bloqueantes: RFC real por cliente (hoy placeholder) y capacidad 14 vs 20 pax de las Sprinter reales
4. Fecha de capacitación (4 hrs contractuales) — en progreso: 2 hrs invertidas 2026-07-10, 2 hrs restantes agendadas para 2026-07-13 (lunes)
5. ~~Aprobación del video~~ — ✅ aprobado 2026-07-10

Cuando estén listos (solo falta #2 y completar #4) → deploy Hetzner (2-4 hrs) → smoke tests → firma Acta → cobro $25,000 MXN ($23,833.32 MXN netos)

## Completed

- [x] Día operativo canónico y confirmación SOL → RSV (2026-08-25)
  - `America/Ciudad_Juarez` centralizado para captura, rangos, clasificación y presentación; FdH 00:00–04:59, Matutino 05:00–11:59 y Vespertino 12:00–23:59.
  - Centro de Control y agenda de Reservaciones muestran las tres secciones y KPIs; FdH conserva el recargo de 15%.
  - Confirmación atómica por itinerario exige la cotización vigente aceptada, confirma todos los tramos y cambia sus folios SOL a RSV; la acción individual delega al mismo flujo.
  - Migraciones `20260825180000_migrate_reservation_folios_sol_rsv` y `20260825183000_repair_confirmed_itinerary_status` aplicadas: 47 folios migrados, cero `DIV-*` restantes, encabezados confirmados reparados y auditoría por registro.
  - Verificación real: `RSV-202608-000045`, 2026-08-25 21:00 de Ciudad Juárez, aparece en `afternoonTrips` del día operativo 2026-08-25.
  - Calidad: 421 pruebas API aprobadas, typecheck de 11 proyectos y build completo del monorepo aprobados.

- [x] All `divoc-adn/` context files written and aligned to DIVOC specs (2026-05-22)
- [x] `docs/` and `config/` cleaned up - merged into `divoc-adn/`, orphans deleted
- [x] `context/` renamed to `divoc-adn/` - single source of truth
- [x] Monorepo directory structure created: `apps/`, `packages/`, `docker/`
- [x] Root `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.env.example`
- [x] `docker/Caddyfile` - fixed (HSTS preload removed, `/api/public/*` proxy added to cdivoc.com)
- [x] `docker/postgres/init.sql` - extensions: uuid-ossp, pgcrypto, pg_trgm
- [x] `docker-compose.yml` - postgres + api + caddy (caddy gated behind `production` profile)
- [x] `packages/db` - Prisma 5 schema (11 tables) + client singleton + seed stub
- [x] `packages/shared-types` - Zod package structure ready
- [x] `packages/ui` - shared component package structure ready
- [x] `apps/divoc-api` - Fastify 5 skeleton, health endpoint with DB check, Dockerfile (dev)
- [x] `apps/cdivoc-web`, `apps/divoc-ops`, `apps/midivoc-client` - workspace placeholders
- [x] `pnpm install` - 202 packages, argon2 native compiled OK
- [x] `pnpm db:generate` - Prisma client generated from schema
- [x] `pnpm typecheck` - passes clean across all 8 workspace projects
- [x] PostgreSQL 17 container running healthy on port 5434 (port 5432 conflicts with native Windows PG)
- [x] Prisma migration `initial-schema` applied - 11 tables created in DB (2026-05-22)
- [x] `GET /api/public/health` returns `{ status: "ok", db: "ok" }` (2026-05-22)
- [x] `.dockerignore` created - prevents Windows `node_modules` from polluting Alpine container
- [x] Dockerfile fixed: `openssl` + `binaryTargets` for Prisma Alpine compatibility
- [x] Auth endpoints: POST /login, POST /refresh, POST /logout, GET /me (2026-05-23)
  - Argon2 password verify, JWT HS256 15m access token, httpOnly cookie refresh token (7d)
  - Single-use refresh token rotation with sha256 hash stored in DB
  - Audit logs: LOGIN, LOGIN_FAILED (with payload), LOGOUT all confirmed in DB
  - Rate limit 10req/min on /login
  - cors + helmet + @fastify/rate-limit registered globally
- [x] Reservations CRUD + workflow endpoints implemented in `apps/divoc-api` (2026-05-23)
  - Public booking endpoint: POST /api/public/reservations
  - Ops endpoints: create/list/detail/update plus confirm/assign/start/complete/cancel
  - Service layer enforces reservation status transitions
  - Audit logs for reservation mutations
- [x] `packages/shared-types` - reservation + vehicle schemas available (2026-05-23)
- [x] Drivers CRUD implemented in `apps/divoc-api` (2026-05-23)
  - GET/POST /api/drivers, GET/PATCH /api/drivers/:id (opsAdmin only)
  - `packages/shared-types`: DRIVER_STATUSES, DRIVER_MODALITIES, driverDocumentsSchema, createDriverSchema, updateDriverSchema, driverFiltersSchema
  - Service layer: listDrivers (paginated + status/modality filters), getDriver, createDriver, updateDriver
  - Audit logs: CREATE, UPDATE
  - P2002 → 409 on duplicate license
- [x] `apps/divoc-ops` — Panel operativo React 18 + Vite 5 + TypeScript + Tailwind (2026-05-23)
  - 28 archivos: config (vite, tailwind, tsconfig), layout (Sidebar, TopBar, AppLayout), 8 páginas
  - Auth: Login con split-panel navy/sand, JWT en localStorage, AuthContext, ProtectedRoute
  - Dashboard: 4 KPI cards, BarChart revenue, PieChart status, tabla upcoming, alertas — datos reales de la API
  - Reservaciones, Flotilla, Choferes, Clientes: tablas paginadas con filtros, StatusBadge, datos de la API
  - Operaciones: live polling cada 15s, tarjetas de servicios en curso
  - Facturación: shell para Fase 2
  - Colores DIVOC: navy #0B1B2B, gold #C9A961, sand #F5F1E8 — tipografía Playfair + Inter
  - Proxy Vite: /api → localhost:3000, /socket.io → localhost:3000 (ws)
  - Typecheck limpio, dev server corriendo en localhost:5173
- [x] Socket.io setup (2026-05-23)
  - Namespace `/ops` con JWT auth en handshake (HS256 verify manual, zero deps extra)
  - Roles permitidos: admin, ops — rechaza todo lo demás
  - Eventos emitidos: `reservation:created`, `reservation:updated`, `reservation:status_changed`, `driver:status_changed`
  - Emit desde servicios: reservations.service + drivers.service
  - Verificado: polling handshake responde con SID `{ upgrades: ["websocket"] }`
- [x] Dashboard KPI endpoint `GET /api/dashboard/kpis` (2026-05-23)
  - 19 queries en paralelo con Promise.all: reservation counts por status, fleet counts, driver counts, revenue agregado (hoy/semana/mes), próximas 5 reservaciones
  - Protected by requireRole('admin', 'ops')
- [x] Clients CRUD + account statement implemented in `apps/divoc-api` (2026-05-23)
  - GET/POST /api/clients, GET/PATCH /api/clients/:id, GET /api/clients/:id/statement (opsAdmin)
  - `packages/shared-types`: createClientSchema (RFC regex MX), updateClientSchema, clientFiltersSchema (search by name/rfc/commercialName)
  - Service layer: listClients (paginated + active filter + text search), getClient, createClient, updateClient, getClientStatement
  - Account statement: balance (emitted+overdue invoices), totalInvoiced, totalPaid, overdueCount, reservationCount
  - Audit logs: CREATE, UPDATE
  - P2002 → 409 on duplicate RFC

- [x] `apps/cdivoc-web` — landing pública completa (2026-05-23)
  - Hero (carousel 3 slides), AcercaDe (stats + misión/visión), PorQueElegirnos (6 cards),
    Flotilla (3 categorías), Reservar (formulario completo con Zod + publicBookingSchema),
    Contacto (info cards + formulario)
  - Navbar fija + Footer · Typecheck limpio · Dev server localhost:5174
- [x] `docker-compose.prod.yml` + Dockerfiles de producción (divoc-api, cdivoc-web, divoc-ops) (2026-05-23)
  - Multi-stage Dockerfiles para las 3 apps
  - Caddyfile.prod con TLS automático via Let's Encrypt
  - Postgres sin puertos expuestos, solo red interna divoc-net
- [x] Script de backup `scripts/backup.sh` con retención 30 días (2026-05-23)
  - pg_dump → gzip → timestamp, limpieza automática de backups >30 días
  - Path corregido en docker-compose.prod.yml (2026-05-30)
- [x] `GET /api/public/contact` endpoint (2026-05-23) — registrado en app.ts, rate limit 5req/15min
- [x] SEO cdivoc-web: robots.txt, sitemap.xml, meta OG + Twitter Card (2026-05-23)
- [x] Honeypot anti-spam en formulario de reservaciones públicas (2026-05-30)
  - Frontend: campo oculto `website` fuera de pantalla, tabIndex=-1
  - Backend: validación en `/api/public/reservations` — si `website` viene relleno → 201 silencioso
- [x] Runbook DevOps `docs/DEVOPS.md` (2026-05-23) — arranque, deploy, rollback, backup, monitoreo
- [x] Backend — 4 endpoints adicionales (2026-05-23)
  - `GET /api/public/services` — catálogo público de servicios (ServiceCatalog, activos, ordenados)
  - `GET /api/audit-logs` — admin only, paginado, filtros: action/resource/userId/from/to
  - `GET /api/drivers/:id/availability` — estado, licencia expirada, próximas reservaciones
  - Evento `dashboard:update` vía Socket.io — emite en: reservation:created, status_changed, driver:status_changed
  - Typecheck limpio en todo el monorepo

- [x] `apps/divoc-ops` — modales + CRUD completo (2026-05-23)
  - Modal base reutilizable (Esc para cerrar, scroll interno, tamaños md/lg/xl)
  - Reservaciones: modal detalle completo, asignar driver+vehicle (dropdowns con disponibles), cambio de estatus (confirm/start/complete/cancel/no_show), formulario nueva reservación, badge WEB
  - Flotilla: crear/editar vehículo (todos los campos + estado), fila clickeable
  - Choferes: crear/editar chofer, cambio rápido de estatus inline (un tap, sin confirmación)
  - Clientes: crear/editar con tabs (Info / Estado de cuenta con KPIs balance/facturado/cobrado/vencidos)
  - Dashboard: Socket.io live (indicator "En vivo" / "Offline"), refetch KPIs en `dashboard:update`
  - AuthContext: token refresh silencioso cada 13 min (evita logout en demos)
  - TopBar: acepta `children` para badges/acciones contextuales
  - Typecheck limpio en todo el monorepo

## ✅ BASE 100% COMPLETA — 2026-05-30

Todo el código técnico está listo. Lo que resta es infraestructura de producción (bloqueada por Janeth).

### Completado en cierre de base (2026-05-30)
- [x] OpenAPI / Swagger en `/api/docs` (dev only)
- [x] 37 tests pasando: 18 unit + 19 integración (auth + reservaciones)
- [x] `docs/MANUAL.md` — manual de usuario
- [x] `docs/FAQ.md` — 11 preguntas frecuentes del equipo ops
- [x] `HITO_3_CHECKLIST.md` actualizado — refleja estado real
- [x] Código limpio: sin TODOs ni console.logs de debug
- [x] `git tag v1.0.0-fase-1` y `v2.0.0-fase-2`
- [x] 5 bugs post-mockup corregidos (clientId, realtime, driver status, token loop, audit)
- [x] PostgreSQL 18 nativo configurado — sin dependencia de Docker para dev

### Pendiente — bloqueado por Janeth (externo)
1. Seguimiento a Janeth: DNS, datos semilla y aprobación del video — Alta
2. Deploy en Hetzner + SSL + smoke tests en producción
3. Cron job de backups activo en servidor
4. Prueba de restore validada
5. Capacitación inicial (4 hrs contractuales)
6. Firma Acta de Aceptación → cobro $25,000 MXN ($23,833.32 MXN netos)

### Sesión 2026-06-03 / 2026-06-05

- [x] Entorno de desarrollo restaurado — PostgreSQL 18.4 nativo en puerto 5432, usuario `divoc`, DB `divoc`, 11 tablas, usuarios de prueba (admin, driver, client)
- [x] `GET /api/public/health` → `{ status: "ok", db: "ok" }` confirmado en entorno restaurado
- [x] Login `admin@divoc.mx` verificado — JWT generado correctamente
- [x] Migraciones sincronizadas en PG 18.4 nativo (`migrate resolve --applied` para ambas migrations)
- [x] 37 tests pasando en PG 18.4 nativo
- [x] UX polish divoc-ops: SkeletonRow + EmptyState (4 páginas), fade-in-up en KPI cards
- [x] Mapa dinámico Fase A: multi-marcadores, Socket.io live, clic-to-select bidireccional
- [x] HITO_3_CHECKLIST.md actualizado — tests de integración marcados como completos
- [x] Reporte semanal 2026-06-02 al 2026-06-05 generado
- [x] `packages/db/prisma/seed.ts` — seed data completo e idempotente para demo:
  - 4 servicios en catálogo: Traslado Aeropuerto, Ejecutivo/Hora, Tour Corporativo, Eventos
  - 4 clientes corporativos con RFC, crédito y contacto (Grupo Norteño, DistPacífico, CEN Consultores, TecAvanzada)
  - 4 choferes con licencias, estados y modalidades distintas (Carlos, Roberto, Luis, Miguel)
  - 5 vehículos (Lincoln, Suburban, Sprinter, BMW Serie 7, Hiace en mantenimiento)
  - 14 reservaciones en 7 estados distintos (pending×2, confirmed×2, assigned×2, in_progress×1, completed×4, cancelled×2, no_show×1)
  - 4 servicios completados con tarifas, propinas y odómetros
  - 3 facturas (emitted, overdue, paid) para clientes corporativos
  - Dashboard KPIs verificados: revenue $9,250 semanal, 4 upcoming con choferes asignados

## Fine-tuning disponible (sin Janeth)

- Accesibilidad WCAG AA en cdivoc-web y divoc-ops
- Performance: lazy loading de módulos en divoc-ops, LCP cdivoc-web
- [x] ~~Seed data con datos ficticios realistas para demo a Janeth~~ — completado 2026-06-03
- [x] ~~Mapa interactivo en `/operaciones`~~ — completado 2026-06-05
  - Fase A: multi-marcadores (todos los viajes activos), Socket.io live, clic en marcador selecciona viaje
- Reporte semanal en PDF automático (scripts/generate_weekly_report_pdf.ps1 ya existe)
- [x] ~~UX polish: skeletons, estados vacíos con ilustraciones, animaciones de entrada KPI~~ — completado 2026-06-05

### Sesión 2026-06-05 / 2026-06-06

- [x] `divoc-passenger` — portal temporal del pasajero implementado y verificado en dev
  - Magic link por token: 64-char hex generado en `assignReservation`, expira `scheduledAt + 48h`
  - `packages/db/prisma/schema.prisma` — 2 campos en Reservation: `passengerToken`, `passengerTokenExpiresAt`
  - Migración `20260605000000_add_passenger_token` aplicada en PG 18.4 nativo
  - `packages/shared-types` — `passengerTripSchema` + `changeRequestSchema` agregados
  - `apps/divoc-api/src/routes/passenger-portal.ts` + servicio — 2 endpoints públicos:
    - `GET /api/public/passenger/:token` — datos del viaje sin autenticación
    - `POST /api/public/passenger/:token/change-request` — solicitud de cambio de ruta
  - `apps/divoc-api/src/realtime/socket.ts` — namespace `/passenger` (auth por token DB), `emitToPassenger()`
  - `reservations.service.ts` — emit `trip:status_changed` al pasajero en `in_progress`, `completed`, `cancelled`
  - `divoc-ops/Reservaciones.tsx` — sección "Enlace del pasajero" con botón copiar + toast change_request
  - `apps/divoc-passenger/` — app React 18 mobile-first (port 5177):
    - Página única, token en URL `/viaje/:token`
    - TripStatus badge (colores por estado, pulso en `in_progress`)
    - RouteMap: Leaflet con marcadores pickup/dropoff
    - DriverCard: nombre chofer + vehículo (cuando `assigned`/`in_progress`)
    - TripDetails: fecha, folio, pasajeros, equipaje, notas
    - ChangeRequestForm: formulario expandible con mensaje + nuevas direcciones
    - Socket.io `/passenger`: actualiza badge en tiempo real sin refetch
    - Pantalla de enlace inválido/expirado
  - Infraestructura: `apps/divoc-passenger/Dockerfile`, `docker-compose.prod.yml`, `Caddyfile.prod`
  - Dominio de producción: `pasajero.cdivoc.com` (subdominio de cdivoc.com)
  - CORS actualizado: `localhost:5177` + `pasajero.cdivoc.com`
  - Fix 2026-06-06: `apps/divoc-passenger/postcss.config.js` agregado — Tailwind no procesaba sin él
  - `pnpm typecheck` limpio en todo el monorepo (9 workspaces)

### Estabilización P0 — 2026-06-18

- [x] Estado previo preservado en `backup/pre-stabilization-20260618`
- [x] Cambios reorganizados en `stabilization/p0-20260618`
- [x] Migraciones Prisma SQL incluidas en Git; se eliminó el bloqueo causado por `*.sql`
- [x] Migraciones validadas desde PostgreSQL 17 vacío: esquema inicial, vínculo usuario-chofer y token de pasajero
- [x] Seed demo ejecutado dos veces sobre base limpia sin duplicar registros
- [x] `pnpm typecheck` limpio en 9 workspaces
- [x] Suite completa: 37 pruebas pasando
- [x] `pnpm build`: API y cinco frontends compilados
- [x] Docker Compose de desarrollo y producción valida su configuración
- [x] API configurada para esperar `prisma migrate deploy` antes de arrancar en Docker
- [x] Siete imágenes de producción construidas desde un clon limpio
- [x] Smoke tests Docker: health DB, login admin y cinco frontends respondiendo correctamente
- [x] Permisos de `/api/audit-logs` conservados como `admin only`
- [x] README alineado nuevamente al contrato de $160,000 MXN y cinco hitos de $32,000 MXN

### DIVOC Patrimonial — 2026-06-18

- [x] Nueva ruta `/divoc-patrimonial` integrada al panel y al sidebar de `divoc-ops`
- [x] Registro, consulta, edición, historial y liberación de intervenciones patrimoniales
- [x] Nueva tabla `patrimonial_records`, relacionada por FK con la tabla existente `vehicles`
- [x] Tipos cubiertos: mantenimientos, limpiezas, lavado, detallado, revisión y verificación
- [x] Estados cubiertos: programado, mantenimiento, limpieza, revisión, listo, liberado y cancelado
- [x] Una intervención activa cambia la unidad a `maintenance` dentro de la misma transacción
- [x] Liberar/cancelar devuelve la unidad a `available` cuando no quedan bloqueos activos
- [x] La asignación de reservaciones rechaza unidades con intervención patrimonial activa
- [x] Índice único parcial evita dos intervenciones activas simultáneas para una unidad
- [x] Migración aplicada en PostgreSQL local; smoke real `available → maintenance → available`
- [x] `pnpm typecheck`, `pnpm build` y 40 pruebas pasan correctamente
- [x] Flotilla muestra la intervención patrimonial activa por unidad y enlaza al detalle filtrado
- [x] Alertas operativas para intervenciones vencidas y unidades listas para liberar

## Fase 2 — Plan (inicia tras cobro de Hito 3)

### `divoc-drivers` — Plataforma para choferes (`drivoc.com`)
- [x] Migración de schema: `User.driverId → Driver` — schema actualizado + Prisma Client regenerado (2026-05-30)
  - Pendiente: correr `pnpm db:migrate` cuando Docker esté activo para aplicar la migración a la DB
- [x] API: 4 endpoints `/api/driver/me/*` — trips list, detail, status patch, profile (2026-05-30)
  - `apps/divoc-api/src/routes/driver-portal.ts` + `src/services/driver-portal.service.ts`
  - Registrado en `app.ts`
- [x] Socket.io namespace `/driver` — `trip:assigned`, `trip:updated`, `trip:cancelled` (2026-05-30)
  - `emitToDriver(driverUserId, event, data)` exportada para uso desde servicios
- [x] `apps/divoc-drivers/` — React 18 + Vite + TypeScript + Tailwind, mobile-first (2026-05-30)
  - Login, AuthContext, ProtectedRoute, silent token refresh cada 13 min
  - Pantalla Hoy: viajes del día, viaje activo destacado, skeleton loading, refresh manual
  - Pantalla Detalle: ruta con tap-to-maps, info pasajero, vehículo, botones de estado
  - Pantalla Próximos: viajes agrupados por día (7 días)
  - Pantalla Perfil: info chofer, alertas de licencia, logout
  - TripAssignedBanner: Socket.io live, banner gold auto-dismiss 8s
  - Bottom tab nav: Hoy / Próximos / Perfil
- [x] Dockerfile + `docker-compose.prod.yml` + `Caddyfile.prod` para `drivoc.com` (2026-05-30)
- [x] Flujo operativo ampliado solicitado por cliente, integrado como ajuste de Fase 2 (2026-06-18)
  - Estado operativo separado del estado administrativo para conservar dashboard, reportes, pasajero y facturación
  - Flujo: asignado → en camino → pasajero a bordo → en tránsito ↔ waiting → finalizando → completado
  - Chofer avanza exclusivamente sus viajes; Ops puede avanzar o corregir un paso con motivo obligatorio
  - Reasignación de chofer/unidad limitada a `assigned` y `en_route_pickup`
  - Cancelación exclusiva de Ops con motivo; terminales sin corrección
  - Bitácora inmutable `reservation_events` para creación, asignaciones, cambios y estados
  - Cierre operativo separado del financiero; Ops ve “Completado · cobro pendiente”
  - Eventos Socket.io para cambios operativos, reasignaciones y cierre financiero
  - Migración aplicada sobre datos existentes y seed ejecutado dos veces de forma idempotente
  - 53 pruebas, `pnpm typecheck`, `pnpm build` y smoke local de seis servicios verificados
- [ ] Domain: confirmar registro de `drivoc.com` con Daniel/Janeth
- [ ] `pnpm db:migrate` — aplicar migración `add_driver_user_link` a la DB (requiere Docker activo)

### `midivoc-client` — Portal de clientes corporativos (`midivoc.com`)
- [x] Sin migración requerida — `User.clientId → Client` ya existía desde Fase 1
- [x] API: 5 endpoints `/api/client/me/*` — reservaciones, detalle, estado de cuenta, perfil, booking (2026-05-30)
- [x] `apps/midivoc-client/` — React 18 + Vite + TypeScript + Tailwind (2026-05-30)
  - Login corporativo (split-panel navy/white)
  - Dashboard: saldo, vencido, servicios completados, viajes activos
  - Mis servicios: historial paginado con detalle
  - Estado de cuenta: KPIs + tabla de facturas con aging en días
  - Solicitar servicio: form completo con confirmación de folio
  - Mi empresa: perfil corporativo read-only
- [x] Dockerfile + `docker-compose.prod.yml` + Caddyfile.prod para `midivoc.com` (2026-05-30)
- [ ] Domain: confirmar registro de `midivoc.com` con Daniel/Janeth

### Reporting (adición al módulo ops)
- [x] `GET /api/reports/trips` — viajes con filtros de fecha/cliente/chofer/estatus + CSV (2026-05-30)
- [x] `GET /api/reports/revenue` — ingresos con breakdown por método de pago y chofer + CSV (2026-05-30)
- [x] UI en `divoc-ops`: sección Reportes con selector de tipo, rango de fechas, KPIs y descarga CSV (2026-05-30)

### Notas DIVOC — Fase 2: cierre de base operativa — 2026-07-02

Plan maestro para las notas de Janeth (categorías de viaje, patrimonial financiero,
pasajeros, CFDI, reportes) escrito en `C:\Users\dangu\.claude\plans\notas-divoc-tidy-kurzweil.md`
tras auditar el código existente — el flujo operativo del chofer y el módulo patrimonial
(commits `5ac7e49`, `d8e7813`) ya cubrían gran parte de la "Fase 1" del documento del
cliente. Este plan cubre solo los gaps reales, en 5 fases (2-6). Fase 2 completa:

- [x] `TripCategory` enum (local, cruce, local_el_paso, disposicion, patrimonial,
  cruce_express, especial_multidia) en `Reservation` + `ServiceCatalog.defaultCategory`
- [x] Cobro directo (`Reservation.directPayment`) y tarifa multi-día
  (`scheduledEndAt`, `isMultiDay`, `Service.dayCount/dailyRate`)
- [x] Geo + duración en `ReservationEvent` (`eventLat/eventLng/durationSeconds`);
  se captura al entrar/salir de `waiting`
- [x] Evento `first_passenger_contact` — endpoint `POST /api/driver/me/trips/:id/contact`,
  idempotente, geolocalización best-effort desde `divoc-drivers`
- [x] Semáforo de 4 colores (verde/amarillo/naranja/rojo) — `computeSeverity()` en
  `packages/shared-types/src/severity.ts`, fuente única para `divoc-ops` y `divoc-drivers`
- [x] Multiasignación con alerta preventiva no bloqueante — `apps/divoc-api/src/lib/conflict-detection.ts`,
  ventana de solape de ±75min (`AVERAGE_SERVICE_DURATION_MIN`), warnings devueltos en
  `POST /reservations/:id/assign` sin bloquear la asignación
- [x] Migración aditiva `20260703011312_extend_operational_base_fase2` aplicada
  (más `20260703011956_restore_vehicle_sentri_index` — restauró un índice declarado en
  la migración pendiente de flotilla que no estaba reflejado en el schema)
- [x] 8 pruebas nuevas (2 assignReservation con/sin conflicto + 6 conflict-detection) —
  61 pruebas totales pasando
- [x] `pnpm typecheck` limpio en los 9 workspaces, `pnpm build` limpio en apps afectadas

### Notas DIVOC — Fase 3: clientes (cuentas por pagar) + pasajeros — 2026-07-03

- [x] `Client`: 10 campos nuevos de cuentas por pagar (contacto AP, proceso de
  facturación: a quién se envía/quién autoriza/quién paga, días de recepción)
- [x] Nuevo modelo `Passenger` (frecuente/único, relación opcional a `Client`,
  historial de viajes vía `Reservation.passengerId`)
- [x] `Reservation.passengerId` opcional — `passengerName/Phone/Email` se conservan
  como snapshot inmutable al momento de la reservación aunque el pasajero esté vinculado
- [x] Migración aditiva `20260703015947_add_client_ap_fields_and_passengers` aplicada limpio
- [x] Backend: `passengers.service.ts` + `routes/passengers.ts` (CRUD, búsqueda,
  historial de viajes con ingreso/gasto por servicio), registrado en `app.ts`
- [x] `apps/divoc-ops/src/pages/Pasajeros.tsx` — nueva página (lista, alta/edición,
  historial con KPIs de inversión), agregada a router y sidebar
- [x] `apps/divoc-ops/src/pages/Clientes.tsx` — nuevo tab "Datos de cobranza"
- [x] `apps/divoc-ops/src/pages/Reservaciones.tsx` — autocomplete de pasajero
  (selecciona existente o crea uno nuevo al vuelo) en el formulario de alta
- [x] 6 pruebas nuevas (4 passengers.service + 2 createReservation con passengerId) —
  67 pruebas totales pasando
- [x] `pnpm typecheck` limpio en los 9 workspaces, `pnpm build` limpio en apps afectadas

### Notas DIVOC — Fase 4: patrimonial financiero — 2026-07-03

- [x] `VehicleStatus`: 6 estados (agregados `cleaning`, `incident`); `VehicleExpenseCategory`
  (estacionamiento, lavado, casetas, insumos, focos, ponchaduras, otro); nuevo modelo
  `VehicleExpense`; `Vehicle.pettyCashBalance` (ajuste manual, MVP)
- [x] Corrección de fondo en `patrimonial-records.service.ts`: antes, **cualquier**
  intervención (incluida limpieza) ponía la unidad en `maintenance` sin distinción de
  tipo — ahora `interior_cleaning/exterior_cleaning/full_wash/detailing` mandan la unidad
  a `cleaning`, el resto a `maintenance`. Sin esta corrección el estado `cleaning` habría
  quedado sin usarse en ningún flujo real
  - `createPatrimonialRecord` y `updatePatrimonialRecord` derivan el estado del tipo de
    intervención; `releaseVehicleIfUnblocked` no cambió (libera a `available`)
- [x] `vehicles.service.ts`: guard de `updateVehicle` endurecido — con una intervención
  patrimonial activa, se bloquea **cualquier** cambio manual de estado (antes solo
  bloqueaba si el destino no era `maintenance`, lo cual dejaba escapar `cleaning → available`)
  - `incident` queda disponible como estado manual directo (sin pasar por patrimonial)
  - Nuevo `getVehicleBalance(id, {from,to})`: ingresos (`Service.total`) − costos
    (`VehicleExpense` + `PatrimonialRecord.finalCost`) = utilidad; `GET /api/vehicles/:id/balance`
- [x] Backend: `vehicle-expenses.service.ts` + `routes/vehicle-expenses.ts` (CRUD completo
  incl. delete), registrado en `app.ts`
- [x] Migración aditiva `20260703171713_add_vehicle_expenses_and_status` aplicada limpio
- [x] Frontend: `Flotilla.tsx` — 6 estados en selector/badges (`STATUSES`/`STATUS_LABELS`
  locales, no vienen de shared-types) + widget de balance operativo en ficha de unidad;
  `StatusBadge` (`variant="vehicle"`) actualizado con `cleaning`/`incident`
- [x] Frontend: `Patrimonial.tsx` — nueva sección "Gastos de unidad" (alta + lista,
  filtrable por unidad); filtro de unidades elegibles para intervención ampliado para
  incluir `cleaning`/`incident` (antes solo `available`/`maintenance`)
- [x] 12 pruebas nuevas (2 derivación cleaning/maintenance + 4 vehicles.service +
  4 vehicle-expenses + 2 assign previas) — 77 pruebas totales pasando
- [x] `pnpm typecheck` limpio en los 9 workspaces, `pnpm build` limpio en apps afectadas

### Notas DIVOC — Fase 5: CFDI (alcance realista) + recordatorios manuales — 2026-07-03

Sin integración PAC/SAT real y sin envío de correo automatizado — ambos quedan
señalados como candidatos a Change Order (ver plan maestro). Esta fase construye lo
que sí es responsabilidad del sistema hoy: CRUD de facturas y bitácora de cobranza.

- [x] `Invoice`: + `evidenceNotes`, `reminderSentAt`, `lastReminderChannel`; nuevo
  modelo `InvoiceReminder` (bitácora de recordatorios, mismo patrón que `ReservationEvent`)
- [x] Migración aditiva `20260703180319_add_invoice_reminders` aplicada limpio
- [x] Backend: `invoices.service.ts` + `routes/invoices.ts` — crear factura a partir de
  `Service` completados y sin facturar de un cliente (suma automática del monto,
  vincula los servicios en la misma transacción), editar folio/UUID/PDF/XML/estado,
  registrar recordatorios, `GET /api/invoices/uninvoiced-services?clientId=` para el
  flujo "crear desde servicios"
- [x] `isOverdue` computado en cada lectura (`status === 'emitted' && dueAt < ahora`) sin
  mutar la base — no hay cron en el stack, así que "vencida" se calcula al vuelo en
  vez de transicionar el estado automáticamente; ops puede fijar el estado real con
  "Marcar vencida"
- [x] El libro de pagos parciales e idempotentes quedó incorporado posteriormente;
  `amountPaid` se deriva de recibos y aplicaciones, y el estado `paid` se asigna al liquidar.
- [x] Frontend: reemplazado el placeholder `Facturacion.tsx` — lista con filtro por
  estado y aviso de vencidas, flujo "nueva factura" (selección de cliente → servicios
  pendientes con checkboxes → folio/UUID/fechas/PDF/XML manuales), detalle con
  evidencia administrativa, bitácora de recordatorios y acciones marcar pagada/vencida
- [x] `StatusBadge` — nueva variante `invoice` (draft/emitted/paid/overdue/cancelled)
- [x] 7 pruebas nuevas (creación con validación de elegibilidad, suma de montos,
  bloqueo de facturas canceladas, liquidación al marcar pagada, recordatorios) —
  84 pruebas totales pasando
- [x] `pnpm typecheck` limpio en los 9 workspaces, `pnpm build` limpio en apps afectadas

### Notas DIVOC — Fase 6: reportes — 2026-07-03 — CIERRA EL PLAN MAESTRO (Fases 2-6)

- [x] Nuevo modelo `FuelLog` (litros, costo, odómetro, relación opcional a
  reservación/chofer) — combustible nunca se había registrado en el sistema
- [x] Corrección de deuda técnica al tocar `routes/reports.ts`: el `parseFilters` manual
  sin validación se reemplazó por `reportFiltersSchema` (Zod) — cumple la regla de
  CLAUDE.md que antes no se cumplía en este archivo
- [x] **Bug preexistente corregido**: `Reportes.tsx` leía `localStorage.getItem('divoc_ops_token')`
  en vez de `divoc_token` (la llave real usada en toda la app) — los reportes corrían
  sin autenticación efectiva. Se corrigió al migrar la página a `lib/api.ts`, que ya
  usa la llave correcta
- [x] `reports.service.ts`: `category` agregado a `getTripsReport` (filtro + desglose
  `byCategory`), filtro `vehicleId` en viajes/ingresos, `getFuelReport` (por unidad),
  `getVehicleReport` (reutiliza `getVehicleBalance` de Fase 4 + costo de combustible),
  `getPassengerReport` (viajes + inversión total de un pasajero)
- [x] Backend: `fuel-logs.service.ts` + `routes/fuel-logs.ts` (mismo patrón CRUD que
  `vehicle-expenses.service.ts`), 3 endpoints nuevos en `routes/reports.ts`
  (`/fuel`, `/vehicles/:id`, `/passengers/:id`)
- [x] Migración aditiva `20260703183936_add_fuel_logs` aplicada limpio
- [x] Frontend: `Reportes.tsx` reescrito por completo — tema claro consistente con el
  resto del panel (antes tenía un tema oscuro huérfano), presets diario/semanal/mensual
  además del rango libre, 5 tipos de reporte (viajes/ingresos/combustible/por unidad/por
  pasajero), descarga CSV vía `lib/api.ts` (ya no query-param token hack)
- [x] `Flotilla.tsx`: formulario de carga de combustible + historial reciente en la
  ficha de cada unidad
- [x] 9 pruebas nuevas (3 fuel-logs + 6 reports: categoría, filtros, combustible por
  unidad, reporte de unidad con combustible, reporte de pasajero) — 93 pruebas totales
- [x] `pnpm typecheck` limpio en los 9 workspaces, `pnpm build` limpio, `divoc-api`
  reiniciado y verificado con smoke test (rutas nuevas responden 401 sin auth, no 404 —
  confirma registro correcto)

**Plan maestro completo.** Fases 2-6 de "Notas DIVOC" implementadas y verificadas.
Solo queda la Fase 6-futura (arnés vehicular, tablets, Starlink), explícitamente fuera
de alcance por decisión del propio documento del cliente. No afecta producción — Hito 3
sigue bloqueado por Janeth (DNS/datos/capacitación); este trabajo completo es la
"Fase 2 del proyecto" (post-Hito 3) y no toca el código ya validado para el deploy
pendiente.

### Ajuste de presupuesto y cierre de deuda técnica — 2026-07-05

- [x] **Corrección de presupuesto**: el monto del contrato se había actualizado con
  Janeth desde el inicio del proyecto pero nunca se reflejó en la documentación.
  Monto total ahora $100,000 MXN + IVA (antes $160,000), 4 hitos de $25,000 MXN
  ($23,833.32 MXN netos c/u, antes 5 hitos de $32,000). El Hito 3 (objetivo actual)
  conserva su número y criterios de aceptación, solo cambia el monto. Sin folio de
  Change Order formal todavía — pendiente de emitir CO-002.
- [x] Vínculo de `Driver` para los 7 choferes con nombre (licencia real + modalidad
  `mixed` para todos) — cierra Track 2.2, quedaba pendiente desde la creación de
  credenciales de operadores.
- [x] Track 2.5 (deuda técnica menor) cerrado: cobertura de tests para los 9 servicios
  sin `.test.ts`, code-splitting en los 5 `vite.config.ts`, y accesibilidad
  (`htmlFor`/`aria-label`) en Pasajeros/Patrimonial/Facturación.

### Auditoría de tracker + fusión a master — 2026-07-06

Auditoría de este tracker contra el código real detectó que `master` no se había
movido desde 2026-06-18, mientras 21 commits (Fases 2-6 de "Notas DIVOC", flujo
operativo del chofer, corrección de presupuesto) vivían sin fusionar en
`feat/driver-operational-flow`. Esto significaba que `HITO_3_CHECKLIST.md` y
`CONTRACT_SUMMARY.md` en `master` seguían mostrando el contrato viejo
($160,000 MXN / 5 hitos).

- [x] `feat/driver-operational-flow` fusionado a `master` (fast-forward limpio,
  repo sin remoto configurado, sin conflictos) — `master` ahora refleja el
  monto correcto y todo el trabajo de Fases 2-6
- [x] Borrador de `divoc-adn/CO-002.md` creado — formaliza por escrito el ajuste
  de $160,000 a $100,000 MXN (5→4 hitos) que hasta hoy solo era acuerdo verbal;
  pendiente que Daniel confirme la justificación comercial y lo envíe a firma
- [x] Residual corregido en `CONTRACT_SUMMARY.md` ("incluidos en los $160K" →
  referencia a CO-002); tabla de Change Orders enlaza el nuevo borrador
- [x] Nuevo borrador de seguimiento a Janeth:
  `deliverables/email-seguimiento-janeth-2026-07-06.md` — actualiza el correo
  del 2026-06-05 (sin respuesta en un mes): quita el punto de choferes (ya
  resuelto con los 7 choferes reales vinculados) y mantiene DNS, dominios,
  catálogo/clientes/flotilla reales, y fecha de capacitación

**Nota de riesgo contractual identificada:** CO-002 sigue sin folio formal
firmado — el ajuste de monto solo existe como acuerdo verbal con Janeth, lo
cual contradice la regla propia de CLAUDE.md de no tocar alcance/monto sin
Change Order firmado.

### Flotilla real registrada + fix de entorno — 2026-07-06/07

Janeth compartió el spreadsheet real de flotilla (13 unidades). Diagnóstico
confirmó que el modelo `Vehicle` ya cubre casi todas las columnas del
spreadsheet (propietario, tipo, marca/modelo, serie/VIN, año, color, placas,
aceite, mantenimiento, Aquacar Club, SENTRI) — solo faltaban capacidad de
pasajeros (dato, no de schema) y una segunda póliza de seguro (EUA, porque la
flotilla cruza a El Paso, TX).

- [x] **Fix de entorno**: la DB nativa de desarrollo (`localhost:5432`) tenía
  11 migraciones sin aplicar desde 2026-06-18 y las tablas/tipos enum
  pertenecían a un rol distinto al que usa Prisma (`divoc`) — dos migraciones
  fallaron por permisos (`must be owner of table reservations` / `must be
  owner of type "VehicleStatus"`). Se corrigió el ownership de tablas,
  secuencias y tipos enum del esquema `public` hacia el rol `divoc`, se
  resolvieron las migraciones marcadas como fallidas (`prisma migrate resolve
  --rolled-back`, ninguna había dejado DDL a medias — Postgres revirtió el
  bloque completo) y las 14 migraciones quedaron aplicadas limpio
- [x] `vehicleInsuranceSchema` (`packages/shared-types`) extendido de una
  póliza a `{ mx, us }` — sin migración de Prisma (`Vehicle.insurance` ya era
  `Json?`), solo cambio de validación Zod
- [x] `Flotilla.tsx` — formulario y ficha ahora capturan/muestran seguro
  México y EUA por separado (antes `insurance` no tenía ningún campo de UI,
  solo existía a nivel DB/Zod)
- [x] `packages/db/import-real-fleet.ts` — script idempotente (upsert por
  placa) con las 13 unidades reales transcritas del spreadsheet; las 6
  unidades demo no se tocaron (19 vehículos totales tras el import)
- [x] Verificado end-to-end: login real → `GET /api/vehicles/:id` devuelve
  `insurance: { mx: {...} }` correctamente
- [x] Ecosistema completo levantado en dev (`pnpm dev`): API (3000) + 5
  frontends (5173-5177) respondiendo, `/api/public/health` → `db: ok`

**Pendiente de Daniel:** confirmar contra el spreadsheet original las fechas
de mantenimiento/vencimiento de póliza y montos Aquacar Club — se transcribieron
a mano de las capturas y algunas celdas tenían rangos de fecha que se
simplificaron a una sola fecha.

### Corrección crítica — dos bases de datos, .env apuntaba a la equivocada — 2026-07-07

Al revisar por qué Daniel no podía entrar con las cuentas reales de staff ya
creadas (Janeth, Beatriz, Manuel, Ilich, Mariana x2, Jonathan + 7 choferes),
se descubrió que la máquina tiene **dos PostgreSQL corriendo en paralelo**:
nativo de Windows (`:5432`, con datos de demo) y un contenedor Docker
`divoc-postgres` (`:5434`, con las 18 cuentas reales y migraciones ya al día).

Causa raíz: el `.env` apuntaba originalmente a `:5434`; al no detectar
contenedores Docker corriendo al inicio de la sesión previa (Docker Desktop
estaba apagado en ese momento), se asumió erróneamente que `:5432` era la base
activa y se editó el `.env` — sin notar que Docker se encendió después y la
base real volvió a estar disponible en `:5434`. Todo el trabajo de esa sesión
(fix de ownership, 14 migraciones, import de 13 vehículos) terminó aplicado
sobre la base de demo (`:5432`), no sobre la real.

- [x] `.env` revertido a `:5434`
- [x] Import de flotilla real repetido contra `:5434` (la base correcta) —
  13 unidades reales + 6 demo existentes, ninguna cuenta ni dato tocado
- [x] `:5434` ya tenía las 14 migraciones al día, no necesitó el fix de ownership
- [x] Ecosistema reiniciado (`pnpm dev`) apuntando a la base correcta —
  `/api/public/health` → `db: ok`, 5 frontends respondiendo
- [ ] Pendiente que Daniel confirme login real con las cuentas de staff
  (bloqueado por una salvaguarda del asistente al intentar probarlo con una
  contraseña tomada de una imagen — correcto no forzarlo)
- [x] Base nativa `:5432` eliminada (`DROP DATABASE divoc`) — la base Docker
  `:5434` queda como única fuente de verdad, sin datos de por medio

### GPS real en el mapa de Operaciones + producción — 2026-07-07

Retomado el diagnóstico de GPS pendiente de una sesión anterior (el mapa de
`/operaciones` usaba coordenadas simuladas con hash del texto de la
dirección, ni siquiera consumía los `pickupLat/pickupLng` ya geocodificados).

- [x] **Parte A** — `ReservationSummary` ahora expone `pickupLat/pickupLng/
  dropoffLat/dropoffLng` reales (`reservations.service.ts` select +
  `apps/divoc-ops/src/types`); `OperationsMap.tsx` usa esas coordenadas reales
  cuando existen, con el hash anterior (`guessCoords`) solo como fallback para
  reservaciones viejas sin geocodificación
- [x] **Parte B** — tracking GPS en vivo del chofer:
  - Migración aditiva `20260707084309_add_driver_location` —
    `Driver.lastLat/lastLng/lastLocationAt`
  - `PATCH /api/driver/me/location` (`driver-portal.ts` +
    `driver-portal.service.ts::updateMyLocation`) — actualiza el chofer y
    emite `driver:location` a `/ops` vía `emitToOps` (mismo patrón que el
    resto de eventos operativos)
  - `apps/divoc-drivers/src/lib/api.ts::watchMyLocation()` —
    `navigator.geolocation.watchPosition` con throttle de 15s, activo solo
    en `en_route_pickup`/`passenger_on_board`/`in_transit` (`TripDetail.tsx`)
  - `Operaciones.tsx` escucha `driver:location` y pasa `driverLocations` a
    `OperationsMap`, que prioriza la posición en vivo sobre el punto medio
    pickup/dropoff; badge visual distingue "GPS en vivo" de "posición aproximada"
- [x] Email de contacto ACME agregado a `docker/Caddyfile` y `Caddyfile.prod`
  (placeholder `d4v1nzz1@gmail.com` hasta que exista correo corporativo)
- [x] `pnpm typecheck` limpio en 9 workspaces; build de `divoc-api`,
  `divoc-ops` y `divoc-drivers` limpio; endpoint nuevo verificado registrado
  (401 sin auth, no 404) y campos de schema verificados por consulta directa

**Pendiente (no ejecutado hoy, documentado en la sesión de diagnóstico):**
backups automatizados (cron + prueba de restore), healthchecks/límites de
recursos en `docker-compose.prod.yml`, observabilidad, notificaciones SMS/
WhatsApp, CI/CD.

### Tarifario corporativo real + clientes reales — 2026-07-07

Janeth mandó el tarifario corporativo completo (10 grupos: COPR 1, CORP 2-10,
COPR 6). Se modeló como sistema nuevo en vez del `quotedFare` simple que se
había propuesto antes — el tarifario ya resuelve ese gap de forma más
correcta (tarifa por grupo de cliente × clase de unidad × tipo de servicio).

- [x] Modelos nuevos `RateGroup` + `TariffRate` (`packages/db/prisma/schema.prisma`),
  `Client.rateGroupId` — 2 migraciones aditivas (`add_rate_groups_and_tariffs`,
  `add_suv_compact_rate_class` para distinguir VW Terramont/SUV compacta de
  la SUV estándar de CORP2)
- [x] Backend: `rate-groups.service.ts` + rutas `GET /api/rate-groups`,
  `GET /api/rate-groups/:id`, `PATCH /api/tariff-rates/:id` — mismo patrón
  que `vehicle-expenses.service.ts`
- [x] `packages/db/import-tariffs-and-clients.ts` — script idempotente:
  transcribió el tarifario completo (~330 tarifas, incluye variantes en USD
  para CORP 5 y CORP 10), eliminó los clientes demo (3 no se pudieron borrar
  por tener facturas/reservaciones dependientes — se marcaron inactivos con
  prefijo `[DEMO - INACTIVO]` en vez de perder el historial), y creó/vinculó
  36 clientes reales a su grupo de tarifa correspondiente
  - RFC de los clientes reales: placeholder único por cliente
    (`PEN000001MX0`...`PEN000036MX0`) — **pendiente que Janeth confirme el
    RFC real de cada uno**, el schema exige RFC único así que no se pudo usar
    un mismo valor para todos como se pidió originalmente
- [x] Capacidad de pasajeros corregida en las 13 unidades reales según el
  tarifario (sedán=3, SUV/vagoneta=6, Hiace=11) — **Sprinter (EPM180B,
  31AZA15) quedó en 20 como default; el tarifario distingue 14 vs 20 pax y
  no hay forma de saber cuál Sprinter es cuál configuración, pendiente que
  Daniel/Janeth lo confirmen**
- [x] Frontend: pestaña "Tarifario" nueva en el modal de `Clientes.tsx` —
  muestra el desglose completo del grupo del cliente (una tabla por moneda),
  cada celda de tarifa es editable inline (clic → input → guarda vía PATCH)
- [x] `pnpm typecheck` limpio en 9 workspaces, build de `divoc-api`/`divoc-ops`
  limpio, ecosistema completo verificado arriba (API + 5 frontends respondiendo)

**Pendiente de Janeth/Daniel:** RFC real de cada cliente, y confirmar
capacidad 14 vs 20 pax de cada Sprinter real.

### Centro de Control Operativo — página nueva construida — 2026-07-07

Con el tarifario y los clientes/flotilla reales ya en su lugar, se construyó
la página nueva completa (decisión previa: vive aparte, no reemplaza el
Dashboard mensual existente).

- [x] Modelo `OperationalNote` (alertas manuales del día, `reservationId`
  opcional) — migración aditiva `add_operational_notes`
- [x] `dashboard-today.service.ts` — resumen del día completo: KPIs
  (matutino/vespertino, por categoría, pasajeros, cobro directo/CxC,
  finalizados/activos/incidencias), listas de servicios AM/PM con tarifa
  calculada, panel financiero, ingresos por categoría/vehículo, top
  clientes, cobros pendientes (`Invoice`), alertas automáticas + manuales
  - **Tarifa por viaje**: para reservaciones no completadas, se calcula en
    vivo contra `TariffRate` usando `client.rateGroupId` +
    `resolveVehicleClass(capacity)` (reutiliza la capacidad ya corregida de
    la flotilla, sin campo nuevo) + `resolveServiceType(category)`. No
    resuelve para `disposicion`/`patrimonial`/`especial_multidia` (fuera de
    la grilla estándar) ni si el cliente no tiene grupo de tarifa
  - **Estado de cobro ("COBRAR")**: confirmado sin campo nuevo — se deriva
    de `directPayment=true && !service.paidAt`, tal como se recomendó
- [x] `operational-notes.service.ts` + rutas CRUD (crear, listar abiertas,
  resolver) — mismo patrón que `vehicle-expenses.service.ts`
- [x] Ruta `GET /api/dashboard/today`
- [x] Página nueva `apps/divoc-ops/src/pages/CentroControl.tsx` en
  `/centro-control` (sidebar, ícono Gauge, arriba de Reservaciones) — KPIs,
  tablas matutino/vespertino, panel de alertas (con alta/resolución de
  notas manuales inline), resumen financiero, donut por categoría, barras
  por vehículo, top clientes, cobros pendientes, resumen del día
- [x] `pnpm typecheck` limpio en 9 workspaces (sin errores en el primer
  intento), build de `divoc-api`/`divoc-ops` limpio, rutas nuevas
  verificadas registradas (401 sin auth, no 404), ecosistema completo arriba

**Pendiente:** verificación visual de Daniel en `/centro-control` con datos
reales — no se repitió el login con credenciales reales por la misma
salvaguarda de seguridad que ya bloqueó un intento similar antes en esta
sesión.

### Demo en vivo a Janeth y su equipo — 2026-07-10

Demo del ecosistema completo (las 5 apps) solicitado el mismo día. `pnpm dev`
ya estaba corriendo (API + 5 frontends + Postgres Docker), así que el trabajo
real fue exponerlo públicamente sin tocar producción/Hetzner.

- Primer intento con ngrok (`ngrok start --all`, 1 túnel por app) falló: el
  plan gratuito de ngrok solo entrega 1 hostname público por cuenta — los 5
  túneles quedaron apuntando a la misma URL. Confirmado por investigación
  externa, no era error de configuración.
- Se resolvió con **cloudflared** (Cloudflare Quick Tunnels): gratis, sin
  cuenta, túneles simultáneos ilimitados. Se instaló el binario portable
  (el instalador MSI vía winget se colgó esperando elevación UAC en la
  sesión no interactiva) y se levantaron 5 túneles, uno por puerto Vite
  (5173-5177), cada uno con URL pública `*.trycloudflare.com` independiente.
- Único cambio de código permanente: `allowedHosts` agregado al bloque
  `server` de los 5 `vite.config.ts` (Vite 5.4 bloquea por Host header
  desconocido) — incluye dominios de ngrok y de cloudflare, no afecta build
  de producción.
- Las 5 URLs verificadas (home 200 + `/api/public/health` vía proxy Vite →
  API con `db: ok`) antes de compartirlas.
- **Resultado: aprobación total de Janeth y su equipo.**
- Al cerrar el demo se detuvieron los 5 procesos `cloudflared` — las URLs ya
  no sirven, eran efímeras.

Actualización de bloqueadores obtenida directamente de Janeth durante/después
del demo — ver sección "Bloqueadores externos" arriba.

### Modal "Nueva Reservación" — CxC/Cobro directo/Cortesía + disposición/espera + calendario de vencimientos — 2026-07-17

Petición de Daniel sobre el modal "Construir Itinerario" (ya existente sin commitear
desde la sesión del Centro de Control), diagnosticada primero en
`docs/diagnostico-itinerario-dybook.md`.

- [x] `Reservation.directPayment` (boolean) reemplazado por enum `PaymentType`
  (`cxc | direct | courtesy`) — migración `20260717183946_add_payment_type_disposition_waiting`
  con backfill (68 reservaciones existentes: 26 `direct`, 42 `cxc`, ninguna cortesía previa)
- [x] `Reservation.dispositionHours` (8|12) y `Reservation.waitingHours` (Decimal) nuevos —
  antes "Disposición" y "Waiting Time" eran celdas muertas del tarifario (`RateServiceType`
  ya las tenía: `disposicion_8h/12h`, `waiting_hour`, `disposicion_waiting_hour`), sin
  ningún camino desde `TripCategory` para resolverlas
- [x] `resolveServiceType()` (fuente única cliente/servidor) extendido con
  `dispositionHours`; nueva `resolveWaitingServiceType()` — el tiempo de espera se suma
  como cargo adicional sobre la tarifa base, no reemplaza el tipo de servicio
- [x] Cortesía: mecánica de cierre financiero idéntica a CxC (sigue siendo
  facturable/CxC-elegible), solo cambia el default de la tarifa a $0 editable —
  decisión confirmada con Daniel para cubrir promociones/descuentos parciales
- [x] `packages/ui/src/itinerary/` (builder ya existente) — selector 8h/12h de
  disposición y horas de espera por tramo en `SegmentFormModal`
- [x] `Reservaciones.tsx` — selector de 3 vías reemplaza el checkbox binario,
  badges de pago, cierre financiero pre-llena $0 para cortesía
- [x] Nuevo `DueDateCalendar` (`packages/ui/src/calendar/`) — mensual/semanal/diario,
  sin dependencias nuevas (mismo patrón hand-rolled que `itinerary/dateUtils.ts`),
  alimentado por `Invoice.dueAt` vía filtro nuevo `dueFrom/dueTo` en `GET /api/invoices`
- [x] Alertas de `CentroControl.tsx` separadas en vigente/vencida con montos
  proyectados (antes una sola alerta combinada `emitted+overdue`)
- [x] `pnpm typecheck` limpio en 9 workspaces, 156 pruebas pasando (incluye
  `reservations.service.integration.test.ts` actualizado), migración verificada
  contra la DB real (`:5434`) con columnas y backfill correctos
- [ ] **Pendiente verificación visual de Daniel** — no se pudo probar el flujo end-to-end
  en `pnpm dev` porque la credencial demo (`admin@divoc.mx`) no existe en la base real
  (tiene las cuentas reales del staff); no se intentó adivinar contraseñas reales

**Follow-up mismo día:** Daniel reportó que el calendario solo marcaba vencimientos de
factura (`Invoice.dueAt`), no cobros CxC programados (`Service.scheduledCollectionAt`) —
folio de ejemplo `DIV-20260717-295A1E`, visible en la tabla "Cobros CxC programados" pero
ausente del calendario.

- [x] Nueva función `getScheduledCollections(from, to)` en `dashboard-today.service.ts` —
  mismo `select`/mapeo que `upcomingCollectionServices` (extraído a
  `SCHEDULED_COLLECTION_SELECT`/`mapScheduledCollection` para no duplicar), pero por rango
  de fecha y sin el `take: 20` fijo — separada de `getTodaySummary()` a propósito, misma
  tabla sigue alimentándose de la query original
- [x] Ruta nueva `GET /api/dashboard/collections?from&to`
  (`routes/dashboard-today.ts`), validada con `collectionsRangeSchema` nuevo en
  `packages/shared-types`
- [x] `DueDateEvent` (`packages/ui/src/calendar/DueDateCalendar.tsx`) gana campo `kind`
  (`invoice_due | cxc_collection`) — etiqueta corta por tipo en la lista de detalle del día,
  encabezado genérico ("Vencimientos y cobros el…")
- [x] `CentroControl.tsx::loadDueDateRange` pide facturas y cobros CxC en paralelo y
  fusiona ambos en el mismo arreglo de eventos; un cobro CxC ya vencido
  (`scheduledCollectionAt < ahora`) se marca igual que una factura vencida
- [x] Verificado contra la DB real: el folio de ejemplo tiene
  `scheduled_collection_at = 2026-07-17 19:40:09`, `paid_at` nulo — cae dentro del filtro
  nuevo sin cambios adicionales
- [x] `pnpm typecheck` limpio, 156 pruebas siguen pasando, ruta nueva confirmada
  registrada (401 sin auth)
- [ ] Pendiente verificación visual de Daniel (mismo bloqueo de credenciales que arriba)

### Waiting Time (WT) — temporizador automático de espera — 2026-07-23

Regla de negocio nueva de Janeth: el reloj de espera arranca en la hora programada del
servicio; si el tránsito no ha iniciado a los 15:59 transcurridos, se registra la primera
marca de WT en bitácora al minuto 16, y una marca más cada 60 min adicionales hasta que
inicie el tránsito. La misma regla aplica de forma independiente a cada parada
(`waiting`) que ocurra ya en tránsito — el reloj de esa parada arranca en 0. Antes de esta
sesión, `Reservation.waitingHours` era 100% manual (cotizado en el itinerario), sin
relación con los estados operativos reales ni con ningún temporizador.

Tres decisiones de arquitectura confirmadas con Daniel antes de implementar: (1) "el
tránsito inició" = `operationalStatus === 'in_transit'`; (2) las marcas se generan con un
job cron en backend (cada 60s) en vez de cálculo perezoso al consultar, para que la
bitácora tenga la hora real del umbral aunque nadie tenga la pantalla abierta; (3) el
cierre financiero sigue 100% manual — el WT acumulado solo se muestra como referencia,
nunca se suma automáticamente a `fare`.

- [x] Migración aditiva `20260723120000_add_waiting_time_tracking` — nuevo valor de enum
  `ReservationEventType.waiting_time_registered`, columnas `waitingSessionStartedAt`/
  `waitingMarkNumber` en `ReservationEvent` + índice único compuesto (guardrail de
  idempotencia del job)
- [x] `packages/shared-types/src/waiting-time.ts` — matemática pura de marcas
  (`waitingTimeMarksDue`, `waitingTimeMarkThresholdMin`), constantes de umbral (16 min /
  60 min), mismo patrón que `severity.ts`
- [x] `apps/divoc-api/src/jobs/waiting-time.job.ts` — primer uso real de `node-cron`
  (estaba instalado sin usar) y primer archivo en `src/jobs/` (directorio planeado en
  `architecture.md`, vacío hasta hoy). Tick cada 60s, detecta sesiones pre-tránsito
  (`assigned`/`en_route_pickup`/`passenger_on_board`, ancladas a `scheduledAt`) y sesiones
  de parada (`waiting`, ancladas al evento de entrada más reciente), escribe solo las
  marcas faltantes con `createdAt` reconstruido al momento real del umbral (no "ahora"),
  tolera alcance multi-marca tras downtime, ignora violaciones de unicidad por carrera
- [x] `apps/divoc-api/src/services/waiting-time.service.ts` — `getWaitingTimeState`
  (estado en vivo para APIs de lectura) + `getEstimatedWaitingCost` (referencia contra
  tarifario, `null` si no hay tarifa configurada — nunca inventa un monto)
- [x] WT mezclado en `driver-portal.service.ts` (`getMyTrips`/`getMyTrip`),
  `operational-flow.service.ts` (respuesta de `transitionOperationalStatus`) y
  `reservations.service.ts` (lista y detalle; detalle también trae `estimatedWaitingCost`)
- [x] Eventos Socket.io nuevos `reservation:waiting_time_registered` (`/ops`) y
  `trip:waiting_time_registered` (`/driver`), mismo patrón que los existentes
- [x] Frontend chofer (`divoc-drivers`): socket `/driver` extraído a singleton compartido
  (`lib/socket.ts`, antes vivía inline en `TripAssignedBanner`) para que `TripDetail.tsx`
  también escuche marcas nuevas sin abrir una segunda conexión; reloj en vivo (`setInterval`
  1s) + contador de marcas siempre autoritativo del servidor, nunca adivinado en cliente
- [x] Frontend ops (`divoc-ops`): badge "espera en vivo" (ticking) en `Reservaciones.tsx`
  (lista + detalle), claramente separado del badge estático existente "espera cotizada"
  (`waitingHours`, renombrado para desambiguar); fila de WT en `MetricsTab` de
  `TripDetailPanel.tsx` (mapa de Operaciones) reutilizando el `elapsedLabel()` ya existente;
  referencia de costo estimado visible en el panel de cierre financiero (nunca pre-llena
  `fare`); etiqueta nueva en bitácora (`Reservaciones.tsx` y `EventsTab` del mapa)
- [x] 20 pruebas nuevas (6 matemática de marcas, 8 del job con reloj simulado —
  alcance multi-hora, idempotencia, sesiones independientes, catch-up tras downtime —,
  6 de `waiting-time.service`), 176 pruebas totales pasando
- [x] `pnpm typecheck` y `pnpm build` limpios en los 9 workspaces
- [x] Verificado end-to-end contra la DB real (`:5434`) con `divoc-api` corriendo:
  reservación con `scheduledAt` 20 min atrás → primera marca (`markNumber: 1`,
  `pre_transit`) registrada por el cron con `createdAt` exacto (`scheduledAt` + 16:00,
  verificado al segundo); transición a `in_transit` confirmó que el reloj pre-tránsito se
  detiene para siempre; transición a `waiting` con evento de entrada retrasado 20 min
  confirmó una sesión independiente (`markNumber: 1` de nuevo, no continúa el conteo
  pre-tránsito); ticks repetidos confirmaron que no se duplican marcas. No se pudo probar
  la UI en navegador en esta sesión (sin acceso a browser) — pendiente que Daniel confirme
  visualmente los badges en vivo en `divoc-ops`/`divoc-drivers`
- [ ] Pendiente verificación visual de Daniel (chofer y ops) y decisión sobre si conviene
  agregar una alerta de WT en `CentroControl.tsx` (quedó fuera de este alcance inicial)

### Servicio multi-tramo (Itinerary) + Presupuesto/WT + Drawer de detalle — 2026-07-24

Petición de Daniel: el modal de Reservaciones mostraba un solo tramo aislado, sin forma
de ver el "Servicio" completo (destinos, presupuesto, WT acumulado, nota final) cuando
un itinerario tenía varios tramos — problema que Daniel describió como "no he logrado
desenredar como humano". Diagnóstico confirmó la causa raíz: cada tramo del itinerary
builder se guardaba como una `Reservation` totalmente independiente, sin ningún campo
que las agrupara en BD.

4 decisiones de arquitectura acordadas antes de implementar (ver plan en
`C:\Users\dangu\.claude\plans\en-esta-sesi-n-trabajaremos-rosy-riddle.md`): (1) "WT" del
requerimiento es el sistema de Waiting Time ya existente, formalizado — no un concepto
nuevo; (2) nuevo modelo padre `Itinerary` (evita colisión de nombre con `Service`, el
cierre financiero de un tramo individual, y con el uso informal de "trip" para un tramo
suelto); (3) `Monto Final = Presupuesto + costo WT` pasa a ser la fórmula oficial del
cierre financiero, pre-llenada pero editable por Ops; (4) drawer lateral deslizante con
tabs reemplaza el popup centrado, solo en Reservaciones.

- [x] Migración aditiva `20260724180000_add_itineraries_and_reservation_budget` —
  nuevo modelo `Itinerary` (folio propio `ITN-YYYYMMDD-XXXXXX`), `Reservation` gana
  `itineraryId`/`itinerarySequence`/`budgetAmount`. Backfill: las 94 reservaciones reales
  existentes en `:5434` quedaron cada una como su propio Itinerary de 1 tramo (verificado
  1:1, 0 filas con `itinerary_id` nulo)
- [x] **Hallazgo crítico corregido**: `getWaitingTimeState()` solo contaba marcas de la
  sesión WT *actualmente abierta* — en `completed` (requisito para cerrar financieramente)
  siempre reportaba 0, dejando la fórmula Presupuesto+WT inerte. Nueva
  `getTotalWaitingMarksCount()` en `waiting-time.service.ts` cuenta marcas de toda la
  vida de la reservación; no toca el cronómetro ni `getWaitingTimeState` (sigue siendo
  la fuente del badge "espera en vivo")
- [x] `itineraries.service.ts` (nuevo) — `createItinerary`/`generateItineraryFolio`
  (usado por los 3 puntos de creación de reservaciones: `createReservation`,
  `createReservationsBulk`, y el hallado `client-portal.service.ts::createMyBooking`,
  no cubierto por el plan original) + `getItinerary`/`getItineraryForReservation`
  (tramos ordenados, agregados de presupuesto/WT/monto final, `readyForFinalReceipt`
  cuando todos los tramos están cerrados, `nextPendingSegment`)
- [x] `completeReservation` — snapshot inmutable `budgetAmountAtClose`/
  `waitingCostAtClose`/`waitingMarksAtClose` en el evento `financial_closed` (Ops sigue
  pudiendo sobreescribir `fare` a mano; `tip` se mantiene 100% separado, invariante
  contractual intacta). `getReservation` expone `suggestedFare` (null si no hay
  `budgetAmount` — nunca inventa monto)
- [x] Nueva ruta `GET /api/reservations/:id/itinerary` (`opsAdmin`); se omitió a
  propósito la ruta standalone `/api/itineraries/:id` del diseño original por no tener
  consumidor real (evita código muerto)
- [x] `packages/db/prisma/seed.ts` — cada reservación demo genera su propio Itinerary
  idempotente (upsert por folio derivado)
- [x] Frontend: nuevo `Drawer.tsx` (lateral deslizante, tabs, construido a mano — sin
  librerías de terceros, decisión ya tomada en `ui-context.md`) reemplaza `Modal.tsx`
  solo en `Reservaciones.tsx`; `DetailModal` reorganizado en tabs Detalles / Bitácora /
  Tramos (condicional, solo si `segmentCount > 1`) / Acciones — ninguna acción existente
  se perdió (asignar, transición operativa, cancelar, cobro, autorizar monto, corrección)
- [x] `ItineraryBuilder.tsx` (`packages/ui`) — el presupuesto estimado por tramo
  (ya calculado en pantalla, antes descartado) ahora se envía y persiste como
  `budgetAmount` al confirmar el itinerario
- [x] 12 pruebas nuevas (7 `itineraries.service`, 2 `getTotalWaitingMarksCount`,
  3 integración: snapshot WT al cierre + `suggestedFare`) — 195 pruebas totales.
  `pnpm typecheck` y `pnpm build` limpios en los 9 workspaces
- [x] Backup de la DB real (`:5434`, 94 reservaciones) tomado antes de aplicar la
  migración (`scratchpad/divoc_pre_itinerary_backup.dump`)
- [x] Verificado con `divoc-api`/`divoc-ops` corriendo: `/api/public/health` → `db: ok`,
  ruta nueva `/api/reservations/:id/itinerary` → 401 sin auth (no 404, confirma
  registro), `divoc-ops` sirve el shell en `:5173`
- [ ] **Pendiente verificación visual de Daniel** — no se probó el flujo completo en
  navegador (crear itinerario multi-tramo, abrir el drawer, ver tab Tramos, cerrar
  tramos y ver "listo para nota final") por la misma salvaguarda de credenciales de
  sesiones previas; tampoco se reinició el resto del ecosistema (`cdivoc-web`,
  `divoc-drivers`, `divoc-passenger`, `midivoc-client`) tras detener `pnpm dev` tres
  veces durante la sesión (Prisma generate, backup, y por bloqueo de archivo) — solo
  quedaron corriendo `divoc-api` (3000) y `divoc-ops` (5173)

### 2026-07-29 — Edición de reservaciones antes de asignación

- [x] `divoc-ops`: las pestañas Detalles y Acciones se fusionaron en
  **Detalles y acciones**, conservando Bitácora y Tramos.
- [x] Reservaciones `pending` y `confirmed` muestran **Editar reservación** con
  pasajero/contacto, cliente, fechas, ruta, capacidad, categoría, disposición,
  espera, tipo de pago y notas; guardar y confirmar permanecen como pasos separados.
- [x] El botón de transición ahora se llama **Confirmar reservación** y las acciones
  operativas se ocultan mientras hay una edición abierta.
- [x] `PATCH /api/reservations/:id` acepta limpiar campos opcionales, valida las
  dependencias multidía/disposición y rechaza ediciones desde `assigned` en adelante.
- [x] Cambiar origen o destino invalida sus coordenadas anteriores; la auditoría,
  eventos existentes y `reservation:updated` se conservan.
- [x] La edición afecta únicamente el tramo abierto de un itinerario.
- [x] Verificación limpia: 215 pruebas del API, `pnpm typecheck` en los 9
  workspaces y build de producción de `divoc-ops`.

### 2026-08-05 — Consola operativa `/operaciones`

- [x] Auditoría crítica y revisión cruzada frontend completadas; los hallazgos P0 se
  trataron como hipótesis verificables y fueron contrastados contra el código.
- [x] La vista dejó de inventar coordenadas: sin geocodificación válida, la ubicación
  permanece desconocida y el mapa no fabrica vehículos ni puntos en Monterrey.
- [x] GPS persistido y realtime incluyen la misma hora del servidor. La UI clasifica
  `live` (≤60 s), última ubicación (≤5 min) y expirado; un punto viejo nunca dice “en vivo”.
- [x] Nueva cola operativa con `assigned` + `in_progress`, paginación exhaustiva,
  búsqueda, filtros, selección explícita y orden estable.
- [x] Feed realtime con listeners de referencia exacta, reconciliación al reconectar,
  polling solo sin socket, snapshot preservado y refrescos concurrentes coalescidos.
- [x] Mapa centrado en Juárez–El Paso con selección sincronizada, `fitBounds` no invasivo,
  control para volver a la frontera, referencias honestas y fallback visible de tiles.
- [x] Inspector responsive con protección A→B, errores/reintentos por recurso, tabs APG,
  resumen crítico, cierre, acceso al expediente y siguiente transición segura.
- [x] TopBar restaurado; layout validado visualmente con datos demo a 1440 px y 768 px.
- [x] Verificación: 9 pruebas de `driver-portal.service`, typecheck de `divoc-ops`,
  build Vite de producción y `git diff --check` limpios.

## Open Questions

- **Brand palette:** Janeth has not delivered logo or definitive color palette.
  Using placeholder tokens (navy + gold) until received.
  -> Required before cdivoc.com visual polish and final frontend delivery.

- ~~**Seed data:**~~ — ✅ resuelto (sesiones 2026-07-06/07): flotilla real,
  tarifario real, clientes reales, choferes reales ya importados. Quedan
  2 detalles menores: RFC real por cliente y capacidad exacta de las
  Sprinter (14 vs 20 pax).

- **Domain registration:** cdivoc.com — ✅ DNS access obtenido 2026-07-10.
  drivoc.com / midivoc.com — pendiente, Janeth lo confirma 2026-07-11.
  -> Bloquea Hetzner deploy solo parcialmente ya (cdivoc.com sí se podría
  avanzar).

- **Corporate email:** DIVOC business email for system notifications.
  -> Required before production launch, not blocking dev.

- **UI/UX audit — 15 pending decisions (2026-08-05).** Cross-app UI/UX audit of
  the 5 frontends closed with 239 findings (78 P1) and 15 decisions that no
  agent can take. Full detail, options and consequences:
  `docs/auditoria-divoc/20-decisiones-pendientes-ui-ux.md`. Nothing is
  authorized for implementation until Daniel approves.
  - **Daniel's call (8):** D-06 shared Tailwind preset + `@divoc/ui/primitives`
    (gates the durable fix of ~117 findings — highest downstream impact) ·
    D-03 adopt TanStack Query (firm recommendation; closes the family where a
    network failure renders as a false positive state) · D-04 React Hook Form +
    Zod resolver, or correct `code-standards.md:69` · D-05 one dark theme or
    two · D-07 segment `@divoc/shared-types` · D-13 automated a11y/perf tooling
    · D-14 timed undo in drivers · D-15 (i, ii) secondary ID block and fleet
    platform.
  - **Needs Janeth (7):** D-01 definitive brand palette (already tracked above)
    · D-02 brand typography (Playfair vs Inter vs the real brand manual) ·
    D-09 which contact number gets published and who answers it · D-10 privacy
    notice + published figures and SLA (LFPDPPP exposure today: the public form
    states the user accepts a notice that does not exist) · D-11 map tile
    provider (budget) · D-12 receivables aging buckets · **D-15 (iii) who
    records the direct payment** — `project-overview.md:54-55` contradicts what
    `CobroDirecto` does today in the driver app.
  -> Blocks the accessibility item of `HITO_3_CHECKLIST.md:116`, which is
  currently unmet across all 5 apps at once.

## Architecture Decisions

- **Stack E Soberano locked by CO-001:** React 18 + Vite + TS + Tailwind /
  Node 22.23.2 + Fastify 5 + Prisma 5 + PostgreSQL 17 / Docker + Caddy.
  No deviations without signed Change Order.
- **No shadcn/ui:** Custom component package (`packages/ui`) - no external style lock-in,
  lean bundle for 6-year maintenance horizon.
- **Shared Zod schemas in `packages/shared-types`:** Single source of truth for validation.
  Frontend and backend import the same schemas - no schema drift possible.
- **Soft-deletes via status fields:** Reservations use `cancelled`. Drivers/vehicles use
  `inactive`. No `deletedAt` columns - keeps queries simple, audit trail in `audit_logs`.
- **tsconfig `module: CommonJS` for backend:** Avoids `.js` extension requirement in relative
  imports. tsx handles transpilation; no compile step needed for dev or initial prod.
- **Caddyfile HSTS without `preload`:** Domain is new. `preload` added after 6+ months stable
  in production to avoid irreversible browser preload list registration.

## Session Notes

**2026-05-22 - Bootstrap + DB migration session**
Monorepo fully scaffolded. Migration applied. Health endpoint returning `db: "ok"`.

Key issues resolved during session:
- Native Windows PostgreSQL (postgres.exe) occupies port 5432 -> Docker postgres mapped to 5434
- No `.dockerignore` caused Windows `node_modules` to pollute Alpine container build
- Prisma binaryTargets needed `linux-musl-openssl-3.0.x` + `openssl` apk package for detection
- DATABASE_URL with `localhost` connects to native PG, not Docker -> must use port 5434

Next session starts here: Dashboard KPI endpoint, then Socket.io setup.

Pending from client (Janeth): brand palette, seed data, domain confirmation.
Not blocking development, blocking demo/delivery.
## Pago anticipado 50% / 100% — 2026-09-05

- [x] Contrato de dominio aprobado: `prepaid_50` y `prepaid_100` son esquemas
  comerciales que exigen pago previo al servicio; no determinan por sí solos si
  fiscalmente corresponde parcialidad o anticipo.
- [x] Modelo aditivo definido: `PaymentRequest` separa la solicitud comercial del
  CFDI, `Payment` conserva el ingreso recibido y `PaymentApplication` aplica el
  dinero sin reescribir movimientos históricos.
- [x] Migraciones `20260905120000_add_prepaid_payment_schemes` y
  `20260905123000_harden_prepaid_payment_schemes`, más contratos compartidos;
  registros `cxc`, `direct` y `courtesy` permanecen sin cambios.
- [x] API Ops: consulta/generación de solicitud, actualización de tratamiento fiscal,
  recibos idempotentes, referencias CFDI externas y excepción operativa auditada.
- [x] Regla operativa: el chofer no puede iniciar un tramo anticipado sin cubrir el
  monto requerido; Ops puede autorizar una excepción con motivo antes del inicio.
- [x] Cierre financiero: el anticipo se reparte por centavos sobre cargos de pasajero,
  se aplica a la factura final y deja saldo inmediato o crédito no aplicado sin
  reescribir el recibo original.
- [x] Contabilidad y CxC: caja usa el ledger `Payment`; CFDI auxiliares de anticipo y
  complementos no duplican saldos, exposición de crédito ni aging operativo.
- [x] Interfaces: selectores de 50%/100%, tarjeta de anticipo en Reservaciones,
  KPIs del Centro de Control, propósito fiscal y pagos aplicados en Facturación,
  y visibilidad de solicitudes/documentos en MiDIVOC.
- [x] Migraciones aplicadas en desarrollo; Prisma Client regenerado. Validación:
  `pnpm typecheck`, `pnpm test` y `pnpm build` limpios; API
  `473 passed / 3 skipped`. El repo no define scripts de lint por paquete.

## Centro de Control Operativo · reorganización UI/UX — 2026-09-05

- [x] Jerarquía principal orientada a decisiones: activos, servicios sin asignar,
  unidades operando, pasajeros, finalizados e incidencias aparecen al inicio.
- [x] Servicios del día consolidados en una tabla con filtros por asignación,
  horario y tipo; los grupos vacíos ya no generan bloques verticales separados.
- [x] Vencimientos promovidos a una tarjeta de monitoreo inmediato y a un
  calendario completo ubicado antes del análisis financiero.
- [x] Alertas reemplazadas en el dashboard por una bandeja compacta, priorizada y
  con scroll propio; el detalle completo conserva el drawer compartido existente.
- [x] Indicadores de cobro y gráficas agrupados bajo una sección financiera única;
  se eliminó la tira de KPIs duplicada al final de la página.
- [x] La reorganización inicial no cambió reglas de negocio. Verificación
  completada con `pnpm --filter @divoc/ops typecheck`, build de producción y
  revisión visual a 1920 px y 1024 px.
- [x] Navegador de fecha incorporado en `Operación del día`: permite avanzar,
  retroceder o elegir una fecha desde el calendario y consulta el resumen real
  de esa jornada con el rango horario de Ciudad Juárez. El resto del Centro de
  Control conserva el contexto operativo de hoy.

## Limpieza productiva y respaldo externo — 2026-09-08

- [x] Limpieza controlada de producción completada: solicitudes, reservaciones y
  datos transaccionales relacionados quedaron en cero; se conservaron clientes,
  usuarios, conductores, vehículos, tarifas, catálogos y consecutivos de folios.
- [x] Respaldo previo verificado por checksum y mediante restauración aislada;
  existe una copia manual fuera del servidor para esta diligencia.
- [ ] **Pendiente diferido al cierre final: configurar respaldo off-site
  automatizado con Restic.** Definir un bucket S3 compatible (preferentemente
  Hetzner Object Storage), cargar `RESTIC_REPOSITORY`, `RESTIC_PASSWORD` y las
  credenciales/region requeridas exclusivamente como secretos de producción,
  inicializar el repositorio y comprobar `backup`, `snapshots`, `check` y una
  restauración aislada. Hasta entonces, el cron genera respaldos locales y la
  protección externa depende de copias manuales.

## Calendario general DIVOC en Dashboard — 2026-09-11

- [x] El calendario general se convirtió en el primer bloque y superficie
  principal del Dashboard, antes de KPIs, gráficas y tablas secundarias.
- [x] Fuente unificada y no paginada por rango para reservaciones, vencimientos
  de factura, cobros CxC pendientes e intervenciones patrimoniales.
- [x] Vista mensual responsive con filtros por tipo, contadores, selección de
  día, agenda detallada y enlaces al módulo de origen de cada evento.
- [x] Reservaciones e intervenciones de varios días permanecen visibles durante
  todo su intervalo; el rango usa fechas de negocio de Ciudad Juárez.
- [x] El calendario financiero del Centro de Control permanece especializado en
  vencimientos y cobros programados, sin cambios funcionales.
- [x] Validación local: endpoint autenticado con datos reales, rango inválido
  rechazado con HTTP 400, revisión visual a 1440 px y 1024 px, typecheck limpio,
  build de API/Ops y suite API con 508 pruebas aprobadas y 3 omitidas previstas.
- [x] Desplegado en Hetzner con la release
  `release-20260911-1438-dashboard-calendar` (`68195af735290bcfeee0d395134ba055509a651e`):
  respaldo previo verificado, build 8/8, migrador sin pendientes y con salida 0,
  API/base sanas, dominios vigentes en HTTP 200 y artefacto Ops verificado.

## Bitácora de rendimiento por unidad — 2026-09-11

- [x] `FuelLog` evolucionó de forma aditiva como identidad única para combustible,
  kilometraje, cálculos, responsable, idempotencia, auditoría y relación N:M con
  servicios operativos; no se creó una bitácora paralela.
- [x] Alta transaccional serializable: valida unidad/chofer/servicios, compara el
  odómetro anterior vigente, recalcula distancia, precio por litro y rendimiento,
  actualiza el odómetro de la unidad y rechaza concurrencia divergente con HTTP 409.
- [x] Visor de Flotilla: el formulario inferior fue sustituido por la tarjeta
  `Rendimiento y combustible`, con estados de carga, vacío, error, datos y revisión.
- [x] Modal accesible de registro con catálogos reales, vista previa no autoritativa,
  bloqueo de doble envío y clave de idempotencia por intento.
- [x] Vista `/flotilla/:vehicleId/rendimiento` con filtros, paginación, 18 columnas,
  KPIs, gráficas Recharts, comparación contra flotilla y estado honesto de evidencias.
- [x] Migración `20260911190000_add_fleet_performance_log` aplicada únicamente a la
  base local; pruebas de integración confirmaron commit atómico, rollback,
  idempotencia y conflicto entre dos escrituras simultáneas.
- [x] Validación: 522 pruebas API aprobadas y 6 omitidas previstas; 3 pruebas DB
  específicas aprobadas; typecheck de 11 proyectos, lint disponible y build completo
  del monorepo limpios (advertencias de tamaño de bundle ya informativas).
- [x] Mockdata local idempotente para visualización: unidad `DEMO-R01`, chofer,
  10 cargas del mes vigente con cálculos y servicios relacionados, más una alerta
  intencional de bajo rendimiento. El comando se bloquea fuera de hosts locales.
- [x] Desplegado en Hetzner con la release
  `release-20260911-1606-fleet-performance`
  (`155dff468bda97639fc0579f8725e129c6114b0a`): bundle SHA-256
  `c17419c3ca0b73648661f3290282a5212d6721d7c3bc8806cb8d4c5f275d55e9`,
  respaldo previo `divoc_20260911_160702.sql.gz` verificado, build 8/8,
  migración aplicada, health/API/base sanos y dominios vigentes. El seed demo no
  se ejecutó en producción para no contaminar flotilla, servicios ni indicadores.
- [ ] Distancia estimada permanece nula: el modelo actual guarda intención de ruta,
  pero no persiste la distancia planeada calculada por Google. No se hizo backfill ni
  se convirtió una respuesta transitoria en fuente autoritativa.
- [ ] Carga de evidencias permanece deshabilitada: no existe almacenamiento privado
  por movimiento con permisos; se preparó la interfaz sin crear un subsistema inseguro.

## Campos completos del tramo en Reservaciones — 2026-09-14

- [x] El drawer de detalle proyecta los pasajeros concretos asignados al tramo,
  equipaje, vehículo solicitado, categoría/disposición, espera cotizada,
  CORP, tipo de pago, presupuesto y notas, incluidos sus estados vacíos.
- [x] El editor permite modificar la asignación de pasajeros y la clase de
  vehículo solicitada; la actualización de pasajeros es atómica, valida que
  pertenezcan al mismo servicio y conserva sus paradas personalizadas.
- [x] Origen y destino reutilizan el autocomplete del diseñador de itinerarios,
  conservan metadatos geográficos firmados y mantienen la inferencia automática
  de categoría para trayectos MX/US.
- [x] Validación local: 539 pruebas API aprobadas y 6 omitidas previstas;
  typecheck de Shared Types, API y Ops limpio; builds de producción de API y
  Ops completados (advertencia informativa existente por tamaño de chunks).
- [x] Desplegado en Hetzner con la release
  `release-20260914-1155-reservation-segment-fields`
  (`f2dcb1fbb366ef7a2264d6a9bfba90ddef9b0664`): bundle SHA-256
  `13a6b868749be4885748fa1de90df52a047acbbe6b2e4e06994900cd4b5881b5`,
  respaldo previo `divoc_20260914_115608.sql.gz`, build 8/8, migrador con
  salida 0, API/base sanas, dominios vigentes en HTTP 200 y asset de Ops
  verificado con los nuevos campos del tramo.

## Edición del CORP desde Reservaciones — 2026-09-14

- [x] El editor de la reservación incorpora el catálogo de CORP y proyecta la
  asignación vigente del servicio, incluidos registros históricos sin CORP.
- [x] La actualización se ejecuta de forma atómica sobre el itinerario, aplica
  a todos sus tramos y rechaza tarifarios internos que no sean corporativos.
- [x] Validación local: 541 pruebas API aprobadas y 6 omitidas previstas;
  typecheck de Shared Types, API y Ops limpio; builds de producción de API y
  Ops completados (advertencia informativa existente por tamaño de chunks).
- [x] Desplegado en Hetzner con la release
  `release-20260914-1209-reservation-corp-editor`
  (`a648bd05aebf1dfa2fd7b56c18186503681108ed`): bundle SHA-256
  `0646b096b1cf0ad9a0c92a073d4db1821b1872161bcaa69329816dac3a5ddc0b`,
  respaldo previo `divoc_20260914_120955.sql.gz`, build 8/8, migrador con
  salida 0, API/base sanas, dominios vigentes en HTTP 200 y asset de Ops
  verificado con el editor de CORP.

## Cobro directo automático desde cotización y Waiting Time — 2026-09-15

- [x] Se eliminó el bloque de `SUBTOTAL AUTORIZADO` de Reservaciones y Centro
  de Control; ningún cliente ni conductor captura ahora el importe base del cobro.
- [x] La forma de pago se define por tramo directo en `Cierre y documentos` y
  bloquea la publicación mientras falte; queda congelada en la línea inmutable
  de la cotización y forma parte de su huella de diseño.
- [x] `REGISTRAR COBRO` deriva en servidor el subtotal como importe de la línea
  aceptada + costo del Waiting Time registrado. Si existen marcas sin tarifario,
  falta cotización aceptada o falta forma de pago, el cierre se rechaza sin crear
  registros financieros parciales.
- [x] Migración aditiva `20260915080000_add_quote_line_payment_method`, con
  backfill desde reservaciones y compatibilidad de huellas antiguas. Dos líneas
  directas históricas aceptadas sin método quedaron habilitadas para una captura
  única, auditada y posterior bloqueo; no se inventaron datos financieros.
- [x] Validación local: migración aplicada, typecheck de 11 proyectos limpio,
  546 pruebas API aprobadas y 6 omitidas previstas, build completo del monorepo
  y configuración de Compose válidos.
- [x] Desplegado en Hetzner con la release
  `release-20260915-0021-auto-driver-collection`
  (`1c718ffa45756b10bae74fb1b97be5a208dfe7ae`): bundle SHA-256
  `fce6c94ab67858298f1e1bec92813c3a978a4705f86b6abb06c14e7e7237d924`,
  respaldo previo `divoc_20260915_002148.sql.gz` verificado, build 8/8,
  migrador con salida 0, API/base sanas, cinco portales principales en HTTP 200,
  assets nuevos de Ops/Conductores verificados y sin errores críticos recientes.
- [ ] El alias opcional `pasajeros.cdivoc.com` continúa sin resolución DNS; el
  portal oficial `pasajero.cdivoc.com` está vigente en HTTP 200.

## Sesión 2026-09-17 — diseño de cotización

- Plantilla PDF 2026.09.1 implementada siguiendo la referencia del usuario y los datos existentes.
- Renderer anterior preservado para snapshots históricos y sus copias de aceptación.
- Pruebas del renderer: 9 aprobadas, incluyendo una hoja, importes, documentos largos, datos opcionales, compatibilidad histórica y contenido extenso.
- Revisión visual local de PDF; comparación de elementos en docs/QUOTE_DESIGN_COMPARISON.md.
- Validación aislada del release: instalación frozen/offline, generación Prisma, typecheck y build de todo el workspace aprobados; 601 pruebas API aprobadas y 6 de integración omitidas según su configuración existente.
- Despliegue pendiente: SSH a 5.161.226.173:22 agota el tiempo de conexión desde la computadora local. No se modificó producción.
- Logotipo recibido del usuario (`LOGOS-14.svg`) e integrado como vectores negros en la plantilla `2026.09.2`: encabezado, continuaciones y pie. No requiere dependencias ni cambios Docker. Las versiones `2026.09.1` y `2026.08.1` conservan su apariencia; se verificó igualdad binaria de la plantilla anterior. Pasaron 28 pruebas de cotización, typecheck y build del API. SSH continúa sin responder; release `release-20260917-quote-logo` preparado para despliegue.

## Sesión 2026-09-17 — diseño de nota de servicio

- El usuario confirmó que «invoice» se refiere a la nota de servicio. Su PDF adopta el diseño de cotización y el logotipo vectorial, usando exclusivamente los campos existentes.
- Tabla unificada de tramos, tarjetas de receptor/servicio, conciliación y composición del cobro, total destacado y trazabilidad. Los importes guardados, permisos, rutas, dataset XLSX y registros de cierre permanecen intactos.
- Plantilla `2026.09.2`; 22 pruebas de notas/exportaciones aprobadas, typecheck y build API aprobados. Revisión visual de una nota sencilla y continuaciones; verificación de márgenes en ejemplos de 1, 3 y 15 tramos y textos extensos.
- Vista previa: `deliverables/nota-de-servicio-diseno.pdf`. Release: `release-20260917-service-note-design`. Despliegue pendiente porque SSH a Hetzner sigue agotando el tiempo de conexión.

## Sesión 2026-09-17 — identidad visual del ecosistema

- Logo vectorial a color de la portada integrado en Ops (barra expandida/contraída y acceso), web pública, portal corporativo (incluida aceptación de cotizaciones), Drivers y Pasajeros. Favicons en las cinco aplicaciones; variantes blancas por CSS en fondos oscuros. Inventario en `docs/integracion-logo-divoc.md` y sincronización mediante `scripts/sync-brand-assets.mjs`.
- Compilación de los cinco frontends aprobada. Revisión en navegador a 1440 y 375 px: imágenes cargadas, sin desbordamiento en las vistas verificadas, navegación móvil corporativa, estados de Pasajeros y menú de Ops contraído a 68 px.
- El usuario solicitó publicar todos los cambios pendientes de las aplicaciones en Hetzner, incluida la portada actual y los PDFs de cotización/nota de servicio ya versionados.
- Intento de publicación: HTTPS de Ops responde 200, DNS apunta a `5.161.226.173`, pero dos conexiones SSH al puerto 22 agotaron el tiempo de espera. Aún no se transfirieron archivos ni se modificó producción; falta restablecer el acceso SSH.
- Actualización de publicación: el usuario habilitó la IP actual en UFW; se desplegó `release-20260917-ecosystem-branding` (`2868046fa17929cd4440a987f8baafbac6e71b53`) a las 19:24 UTC. Incluye logos/portada y los cambios pendientes de PDFs de cotización y nota de servicio. Respaldo previo `divoc_20260917_131903.sql.gz` verificado; siete imágenes construidas, migrador con salida 0 y ninguna migración pendiente, API/base sanas. Los cinco portales sirven los SVG exactos, con vistas de escritorio/móvil comprobadas y navegación de Ops verificada en sesión sintética aislada. Cero reinicios y cero errores/fatal del API desde la activación. Registro y reversión: `deliverables/release-20260917-ecosystem-branding.md`.

## Sesión 2026-09-18 — tarjetas de viajes de Drivers

- Rediseño autorizado por Daniel a partir de la referencia: fondo blanco en Hoy/Próximos, tarjetas azul oficial DIVOC #004D78, Arial/Arial Bold, hora y estado arriba, pasajero destacado, ruta conectada, acceso circular y metadatos al pie.
- Confirmación de viajes conservada debajo del resumen, incluidos carga, error y reintento; navegación con teclado y agrupación por estado conservadas.
- Build del frontend y typecheck de todo el workspace aprobados. El comando lint termina sin tareas porque los paquetes no definen scripts lint.
- Verificación en navegador a 320, 375, 390, 430 y 768 px: sin desbordamiento; textos largos, sin vehículo, listas vacías y errores; confirmación fallida/reintento, apertura con teclado y navegación a Próximos aprobados con API simulada.
- Publicación en Hetzner en preparación; solo cambia el frontend de Conductores.
- Publicado y verificado en Hetzner a las 17:49 UTC: `release-20260918-driver-cards`, commit `220fd00208071408b27778235f3f6b00ffa376db`. Backup previo validado, frontend recreado, assets exactos y pruebas de navegador sobre producción aprobadas. API/base sanas y cinco portales HTTP 200. Evidencia y reversión: `docs/RELEASE_20260918_DRIVER_CARDS.md`.


## Sesi?n 2026-09-25 ? ecuaci?n y descuentos de cotizaci?n

- Servicio calculado sobre base m?s adicionales; WT despu?s del servicio.
- Descuento manual ?nico en porcentaje o monto fijo despu?s de WT y antes de IVA, con motivo, auditor?a, vista previa y PDF versionado 2026.09.4.
- Cotizaciones aceptadas bloqueadas; cambios de descuento publicado se detectan antes de aceptar.
- Release aislada sobre 20284f3; conserva servicios extempor?neos y forma de pago efectiva. No requiere migraci?n.
- Validaci?n para publicaci?n en Hetzner en curso; registro en docs/RELEASE_20260925_QUOTE_DISCOUNTS.md.
