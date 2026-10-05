# Centro de Aprendizaje

## Ampliación publicada — manuales 4, 5 y 6

El catálogo incorpora Servicios especiales y correcciones operativas, Flotilla y patrimonio, y Clientes, pasajeros y autoservicio. Siete guías publicadas en Hetzner y localhost: manual financiero y seis operativas. Release `112f845`. [Contenido, pruebas y estado de publicación](MANUALES_456.md).

## Ampliación anterior — manuales 1 a 3

El catálogo dispone de cuatro manuales: Flujo del dinero, Operación diaria y
despacho, Solicitudes/cotizaciones/reservaciones y Trabajo del conductor.
Los tres nuevos están publicados en Hetzner y localhost, con capturas y HTML
autónomos descargables. Release 48ffcfa; [evidencia y mantenimiento](MANUALES_OPERATIVOS.md).


Acceso en el menú lateral de OPS, encima del usuario. Abre una biblioteca en un
modal sin cambiar la ruta ni desmontar la pantalla de trabajo. Disponible para
los usuarios que ya pueden entrar a OPS; no concede permisos operativos nuevos.

## Entrega del 5 de octubre de 2026

- Búsqueda por título, descripción, categoría y temas, sin distinguir acentos.
- Manual **Flujo del dinero**: 12 flujos, 15 capturas ampliables y comprobación
  final. Copia íntegra del HTML ilustrado aprobado para esta integración.
- Lectura dentro del modal, regreso a la biblioteca conservando la búsqueda,
  apertura en otra pestaña y descarga HTML con las imágenes integradas.
- Carga del documento únicamente al abrirlo. Error de carga con reintento;
  detecta también la página SPA que el servidor devuelve si falta el archivo.
- El lector obtiene el HTML y lo monta como documento independiente mediante
  `srcDoc`, compatible con `X-Frame-Options: DENY` de producción. No se relajan
  cabeceras del servidor. La descarga conserva el archivo autónomo original.
- Escape cierra primero una captura ampliada; fuera de ella, cierra el Centro.
  El foco vuelve al acceso de origen. Tabulador permanece dentro del modal,
  incluyendo la transición entre la página y el documento incrustado.
- No cambia API, base de datos, cálculos, registros contables ni reglas fiscales.
  Los pendientes del plan financiero conservan su estado.

El HTML es un recurso estático descargable, sin datos privados ni contenido
obtenido de las cuentas del usuario. Sus ejemplos son ilustrativos. La biblioteca
no es un repositorio de archivos confidenciales ni un sistema de carga de archivos.

## Cómo incorporar otro manual

1. Documentar únicamente funciones disponibles y señalar las reglas pendientes.
2. Preparar HTML autónomo con capturas de datos ficticios, texto alternativo,
   navegación, vista móvil y controles utilizables con teclado.
3. Guardar una versión nueva en `apps/divoc-ops/public/manuales/`.
4. Agregar título, categoría, descripción, palabras clave, edición, contenido,
   ruta y título HTML exacto a `src/components/learning/manuals.ts` de OPS.
5. Revisar carga, búsqueda, imágenes, apertura, descarga y teclado en escritorio
   y móvil. Publicar el catálogo y su archivo juntos. No registrar enlaces a
   contenido de terceros ni archivos subidos por usuarios: el lector ejecuta el
   JavaScript de los documentos locales revisados, como el zoom y la impresión.

Cambiar de versión requiere un nombre de archivo nuevo; así se evita confundir
ediciones guardadas o almacenadas en caché. No se muestran guías propuestas como
si ya estuvieran disponibles.

## Manuales recomendados, por orden de preparación

| Prioridad | Manual | Público y recorrido |
| --- | --- | --- |
| 1 | Operación diaria y despacho | Operadores/coordinación: Dashboard, Centro de Control, agenda, asignación de unidad y conductor, seguimiento, esperas, incidencias y entrega al cierre. |
| 2 | Solicitudes, cotizaciones y reservaciones | Comercial/OPS: recibir solicitud, preparar y revisar itinerario, publicar, obtener aceptación, reservar y completar manifiesto. Referenciar el manual financiero para importes y anticipos. |
| 3 | Trabajo del conductor | Conductores: acceso, Hoy/Próximos, detalle del viaje, estados, evidencias, cobro directo y perfil. |
| 4 | Servicios especiales y correcciones operativas | OPS: consolidaciones, foráneos, cambios de itinerario, cancelaciones, captura extemporánea y regularización. Explicar límites y cuándo escalar cada caso. |
| 5 | Flotilla y patrimonio | Responsables de unidades: disponibilidad, documentación, mantenimiento, combustible, rendimiento y compromisos patrimoniales. |
| 6 | Clientes, pasajeros y autoservicio | Atención al cliente: expedientes, contactos, pasajeros y manifiestos; portal del cliente para solicitar, aceptar cotizaciones, consultar servicios y estado de cuenta. Separar guía del pasajero por su propio recorrido. |
| 7 | Administración, talento y permisos | Administradores: alta y mantenimiento de usuarios, conductores, roles, permisos, auditoría y responsabilidades. |
| 8 | Reportes y control administrativo | Administración/contabilidad: lectura de reportes, conciliación y revisión de comisiones. Referenciar Flujo del dinero; política de propinas y tratamiento fiscal sólo tras validación contable. |

Cada guía debe incluir: a quién va dirigida, requisitos, pasos con capturas,
un ejemplo completo, resultado esperado, errores frecuentes y lista de cierre.
Las primeras tres cubren la mayor parte del recorrido cotidiano entre venta,
coordinación y ejecución y ya cuentan con manuales ilustrados en HTML y fuentes
Markdown. Se incorporan al catálogo junto con Flujo del dinero. Las prioridades 4, 5 y 6 también cuentan con guías ilustradas incorporadas al catálogo. Las prioridades 7 y 8 siguen propuestas.

## Validación

- `pnpm --filter @divoc/ops typecheck` y build Docker de producción aprobados.
- 20 pruebas OPS existentes aprobadas.
- `scripts/verify-learning-center.cjs`: seis recorridos (ADMIN, OPS y Coordinación;
  1440 y 390 px). Búsqueda, carga diferida, 15 imágenes, descarga idéntica al
  original, Escape anidado, foco, regreso, ruta preservada y reintento ante archivo
  ausente. Sin errores JavaScript, desbordamiento ni escrituras de negocio.
- Evidencia: `docs/evidencia/centro-aprendizaje/`.

## Publicación verificada en Hetzner

Versión final `ad0cebf568daf61bb279d679e2e83ce50e5912e2`, tag
`release-20261005-learning-center-final`, publicada el 5 de octubre de 2026.
Disponible en https://ops.cdivoc.com e integrada también en localhost:5198.

La primera revisión productiva detectó que `X-Frame-Options: DENY` impedía
incrustar la URL del HTML. La versión final usa `fetch` + `srcDoc` y una base
`about:srcdoc` para conservar la navegación interna del índice. La protección
del servidor sigue activa. Se repitieron los seis recorridos con esa cabecera,
incluyendo el índice; dos recorridos reales de producción a 1440/390 px
verificaron lectura, imágenes, índice, descarga, Escape y retorno de foco.
Cero errores JavaScript y cero escrituras de negocio en la verificación final.

Sólo se recreó OPS. API, base de datos y los otros seis contenedores conservaron
imagen y hora de inicio. Cinco portales respondieron HTTP 200 y health de API
aprobó. Sin migraciones ni cambios de reglas financieras. El plan financiero
y su aceptación con operadores conservan los pendientes ya documentados.

HTML productivo SHA-256:
`b3dad3aa85f549632d61f48b0caf1b29460da5b158786a63e9b8103932a229c4`.
Git normaliza los saltos de línea del original; contenido e imágenes conservados.
Respaldo previo: `/home/divoc/learning-center-preactivation-20261005T160514Z.sql.gz`,
SHA-256 `3b3437939350cf024ff8d7ffb825bbbffe0ca104f4c2cec53352a0705d0024f6`.
Rollback de OPS a la imagen anterior al Centro mediante
`/home/divoc/learning-center-rollback.yml`, superpuesta al compose productivo,
con `up -d --no-build --no-deps divoc-ops`. No requiere revertir API o DB.
