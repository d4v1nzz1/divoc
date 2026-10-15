# Tipografía y legibilidad de DIVOC Ops

Roboto es la nueva familia del sistema, por decisión de Daniel del 15 de octubre
de 2026. Las cinco aplicaciones importan `@divoc/ui-tokens/fonts.css`; las fuentes
variables normales e itálicas se distribuyen con el proyecto, incluidos caracteres
latinos extendidos y su licencia OFL. No se consulta Google Fonts al abrir las apps.

| Uso | Utilidad | Tamaño / interlineado | Peso |
| --- | --- | --- | --- |
| Página | `text-ops-page` | 30 / 36 px | 700 |
| Sección | `text-ops-section` | 22 / 30 px | 700 |
| Panel o modal | `text-ops-panel` | 18 / 24 px | 700 |
| Contenido | `text-ops-body`, `text-sm` | 16 / 24 px | 400 |
| Controles | `text-ops-control` | 14 / 20 px | 600 |
| Navegación | `text-ops-nav` | 15 / 22 px | 400 |
| Etiquetas | `text-ops-label` | 14 / 20 px | 600 |
| Auxiliar | `text-ops-caption`, `text-xs` | 14 / 20 px | 400 |
| Indicadores | `text-ops-metric` | 34 / 40 px | 700 |

Los tamaños se definen en rem. Medium y semibold usan los pesos reales de Roboto.
Los alias heredados `font-display`, `font-serif` y `font-mono` también resuelven
a Roboto; para códigos e importes se mantienen cifras tabulares.

En Ops, `content-secondary` usa #475569: el mismo gris fuerte disponible como
`content-secondary-on-tint`. Así el texto secundario conserva contraste sobre
blanco y sobre el degradado. El azul operativo #004D78 identifica selección y
acciones. El dorado permanece como acento de marca.

El dashboard presenta indicadores, próximas reservaciones y alertas, calendario
y gráficas, en ese orden. El calendario ofrece mes, semana y agenda. En móvil
inicia en agenda; el mes usa fechas y contadores, con detalle al seleccionar el
día. Los títulos completos, horarios, estados y montos se leen en las tarjetas de
agenda, sin depender de una etiqueta truncada ni de un color.

El degradado va de #C8DFE9 a blanco en el área de trabajo. Las tarjetas mantienen
una superficie blanca estable. La cabecera compartida y el acceso usan la misma
dirección de color. Los datos, permisos y reglas financieras existentes se
conservan. Esta revisión se prepara en local; Hetzner requiere el go del usuario.

Validación reproducible: `scripts/verify-dashboard-readability.cjs` sobre el
servidor local, con fixtures exclusivos de contextos de navegador aislados. Cubre
mes, semana, agenda, filtros, eventos de varios días, rangos, recuperación de
fallos, fuente local y legibilidad a 1440, 768, 390 y 320 px. La comprobación de
zoom simula el ancho disponible a 200%; no sustituye una auditoría completa.

La revisión local también cubre dashboard, Reservaciones, Flotilla, Facturación
y Clientes con API y base locales. Se adaptan el selector de fecha de
Reservaciones y las cuadrículas de Flotilla para conservar la información al
aumentar la letra. Las capturas y resultados se guardan en `tmp/roboto-review/`.
