# Tipografía de DIVOC Ops

Arial es la familia de la interfaz. Se utiliza la fuente instalada en el sistema,
con Helvetica y sans-serif como alternativas, sin descargas de Google Fonts.
Esta decisión es local a Ops, incluidos los componentes de `@divoc/ui` que renderiza.

La jerarquía combina tamaño e interlineado con los pesos nativos Arial Regular
(400) y Arial Bold (700). No requiere Arial Narrow ni Arial Black.

| Uso | Utilidad | Tamaño / interlineado | Peso |
| --- | --- | --- | --- |
| Título de página | `text-ops-page` | 24 / 32 px | Bold |
| Sección o cabecera compacta | `text-ops-section` | 20 / 28 px | Bold |
| Modal, panel lateral o confirmación | `text-ops-panel` | 18 / 24 px | Bold |
| Contenido y formularios | `text-ops-body` | 14 / 20 px | Regular |
| Acción principal | `text-ops-control` | 14 / 20 px | Bold |
| Navegación | `text-ops-nav` | 13 / 20 px | Regular; activo Bold |
| Etiqueta de indicador | `text-ops-label` | 12 / 16 px | Bold |
| Subtítulo y texto auxiliar | `text-ops-caption` | 12 / 16 px | Regular |
| Valor de indicador | `text-ops-metric` | 32 / 36 px | Bold |

Los tamaños están definidos en rem en `tailwind.config.ts`; la tabla representa
la escala con raíz de 16 px. El calendario conserva sus tamaños compactos de
10–12 px para fechas, contadores y eventos.

Los alias existentes `font-display`, `font-sans`, `font-serif` y `font-mono`
resuelven a Arial. `font-mono` mantiene cifras tabulares para folios y códigos,
pero no implica ancho fijo para las letras. Los importes usan `tabular-nums`.
Las utilidades heredadas `font-medium` y `font-semibold` se resuelven a 400 y 700,
respectivamente. Para componentes nuevos, preferir las utilidades semánticas
anteriores y evitar combinar varias utilidades de tamaño en un mismo elemento.
