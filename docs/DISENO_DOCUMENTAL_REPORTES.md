# Sistema documental de reportes DIVOC

## Alcance

Solicitud de Daniel: aplicar el diseño documental DIVOC a los reportes conservando la lógica individual y publicar directamente en Hetzner. Plantilla `2026.10.1`.

El generador compartido cubre los 20 reportes PDF/Excel del catálogo: Viajes; Servicios e ingresos; Notas operativas; Choferes; Pasajeros; Clientes; Estados de cuenta; Unidades; Rentabilidad por unidad; Combustible; Gastos de flotilla; Patrimonial; Facturas; Pagos; Movimientos contables; Estado de resultados; Balance general; Flujo de efectivo; Tarifario; Auditoría. También cubre ambas bitácoras (tramo y servicio) y el formato Excel de notas de servicio.

Los PDF de cotizaciones y notas conservan sus plantillas documentales específicas, que sirven como referencia visual. Los CFDI/PDF externos cargados por el usuario y los CSV de datos no se redibujan. No se agregan nuevas reglas, reportes o modalidades de descarga.

## Diseño

- Logotipo oficial: vector en PDF; la misma fuente SVG convertida a PNG para Excel.
- Paleta documental de cotizaciones y notas: azul `#102A46`, texto `#17283D`, secundarios `#526477`, líneas `#DCE3EA`, superficies `#EDF2F6`.
- Encabezado con título, fecha de generación y zona horaria; secciones de filtros, resumen y detalle; tablas de alto contraste y filas alternadas; pie con versión y numeración.
- PDF: carta horizontal, texto de tablas de 8 puntos, títulos repetidos y altura variable. Los reportes anchos continúan en grupos de hasta seis columnas, con la primera columna y número de fila como referencia. Las celdas largas continúan en otras páginas, identificadas por la misma fila y `+`.
- Excel: logotipo y metadatos por hoja, encabezado en fila 6, panel congelado, autofiltro, texto ajustado, números conservados como números y fechas como fechas. Las fechas de celda mantienen su valor UTC original, indicado expresamente; la generación se muestra en hora de Ciudad Juárez. Área de impresión, títulos repetidos y pie de página configurados.

## Integridad de contenido

No cambian constructores de datasets, consultas, filtros efectivos, cálculos, totales, agrupaciones, orden de registros, permisos ni auditoría de exportación. El PDF anterior ocultaba las columnas posteriores a la novena y recortaba las celdas; la presentación nueva conserva todas las columnas, incluidas las que aparezcan sólo en filas posteriores. Excel protege como texto los valores que podrían interpretarse como fórmulas, incluidos metadatos.

Los nombres de hojas inválidos o repetidos se normalizan con sufijos para conservarlas todas. El límite de altura de Excel puede requerir consultar una celda muy extensa desde la barra de fórmulas; el valor completo permanece en el archivo. El PDF permite leer esas continuaciones.

## Verificación

- 32 pruebas: renderizado, integridad de valores, fórmulas como texto, permisos de exportación y regresión de cotizaciones y notas.
- Seis muestras sintéticas PDF/Excel: ingresos, estado financiero, 26 columnas, celda de 1,500 fragmentos, reporte vacío y 120 registros multipágina.
- Lectura independiente con PyMuPDF: contenido completo, coordenadas dentro de página, pies y numeración sin páginas adicionales. Inspección visual de primera y última página.
- Apertura y exportación correctas con Microsoft Excel de ingresos, estado financiero y reporte vacío.
- Typecheck y build Docker de producción aprobados. API local actualizada: 40 descargas HTTP 200 (20 reportes × PDF/Excel), seis muestras sintéticas y conservación de datasets comprobados.

Reproducción: `scripts/verify-report-documents.ts`, `scripts/inspect-report-documents.py`, `scripts/inspect-report-workbooks.ps1`. La inspección de API usa `scripts/verify-report-exports-runtime.cjs`: descarga los 20 reportes en ambos formatos y genera los 40 eventos normales de auditoría de exportación; no crea movimientos de negocio. Los ejemplos publicados como evidencia son ficticios.

## Estado

Publicado en Hetzner: release `a616408559e2c2d066062e6108467442d88a84f7`, tag `release-20261005-report-design`. Localhost:5198 actualizado. API de producción compilada y activada con respaldo y reversión preparados. Los 20 reportes en PDF/Excel aprobaron 40 descargas dentro del contenedor; dos descargas adicionales por HTTPS público comprobaron archivos y cabecera de descarga. Estas verificaciones generaron 42 eventos normales de auditoría de exportación y ningún registro de negocio. Cinco portales HTTP 200, API/base saludables y ocho contenedores ajenos a la API conservaron imagen y hora de inicio. No se ejecutaron migraciones.

Respaldo identificado en `/home/divoc/report-design-backup.sha256`. Reversión de API con `/home/divoc/report-design-rollback.yml`, imagen `divoc-rollback/divoc-api:pre-report-design-20261005`, usando `up -d --no-build --no-deps divoc-api`. Evidencia en `docs/evidencia/diseno-reportes/`. Checkout aislado: `C:/Users/dangu/AppData/Local/Temp/divoc-account-overview-20261003`, rama `feat/report-document-design-20261005`.

El manual Administración y permisos permanece pendiente; esta entrega completa su trabajo previo de diseño de reportes.
