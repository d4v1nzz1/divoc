# 02 - divoc-ops - Auditoria UI/UX

Fecha: 2026-08-05.
Rama: `audit/divoc-production-readiness`.
Commit auditado: `df32c24bda528e242ea4513bee8761729219c101`.
App: `apps/divoc-ops` (back-office interno, dominio `divochub.com`).

## Alcance

`apps/divoc-ops/src` son 12,550 lineas en 44 archivos: 15 rutas (14 protegidas + login), shell de layout, 10 componentes `ui/`, 2 de mapa, 1 wizard, 3 contextos y `lib/`.

Cobertura de esta auditoria:

| Nivel | Archivos |
|---|---|
| **Lectura completa** | `App.tsx`, `index.css`, `index.html`, `vite.config.ts`, `tailwind.config.ts`, `components/layout/*` (4), `components/ui/*` (7 de 10), `contexts/*` (2 de 3), `lib/format.ts`, `lib/operational.ts`, `lib/api.ts` (parcial), `pages/Dashboard.tsx`, `pages/CentroControl.tsx`, `pages/NuevaReservacion.tsx`, `pages/Facturacion.tsx`, `pages/Login.tsx`, `pages/Operaciones.tsx` |
| **Muestreo dirigido** | `pages/Reservaciones.tsx` (2,011 lineas — se leyeron el bloque de itinerario, el navegador de agenda, la validacion Zod y la agenda), `pages/Flotilla.tsx`, `pages/Clientes.tsx`, `pages/Contabilidad.tsx`, `pages/Patrimonial.tsx`, `pages/Pasajeros.tsx`, `pages/Choferes.tsx`, `pages/Reportes.tsx`, `pages/Auditoria.tsx`, `components/map/*`, `components/reservations/MergeWizard.tsx` |
| **Verificacion transversal (grep/build sobre `src/` completo)** | contraste de tokens, hex hardcodeados, `font-display`/`font-mono`, `htmlFor`, `aria-*`, breakpoints, `window.confirm`/`prompt`, duplicacion de paginacion y de clases de input, `vite build` real |

Se ejecuto `npx vite build` sobre el commit auditado para obtener tamanos reales de bundle. No hay axe-core/Lighthouse/pa11y en el repo (ver `00-metodologia.md` seccion 6): los ratios de contraste se calcularon manualmente con la formula WCAG 2.1 a partir de los hex de `tailwind.config.ts`, `index.css` y de la paleta Tailwind por defecto que usa el codigo.

**Nota de rango de IDs:** esta auditoria consume el rango completo asignado (`UX-050` a `UX-099`, 50 hallazgos). No quedan IDs libres para esta app en una ronda futura.

---

## 1. Evaluacion heuristica

La app tiene una base heuristica solida donde importa: navegacion persistente con estado activo, busqueda global con `Ctrl/Cmd+K` y navegacion por teclado (`GlobalSearch.tsx:57-68, 125-150`), bandeja de alertas compartida con ciclo tomar/liberar/resolver (`NotificationCenter.tsx`), indicador "En vivo" de socket en Dashboard y Operaciones, y timeline de eventos operativos con etiquetas en espanol (`Reservaciones.tsx:97-112`). El sidebar colapsable persiste la preferencia en `localStorage` (`Sidebar.tsx:11-19, 47-57`) — buen detalle de flexibilidad (H7).

Los problemas se concentran en tres heuristicas:

**H4 (consistencia y estandares).** El mismo estado de reservacion se pinta con colores distintos segun la pantalla. `StatusBadge.tsx` define `in_progress` en esmeralda y `pending` en ambar; `CentroControl.tsx` redefine su propio mapa donde `in_progress` es **ambar** y `pending` es **slate**. Para un equipo de 6 personas no tecnicas que lee el Centro de Control y las Reservaciones el mismo dia, "ambar" significa dos cosas opuestas. Ademas hay tres juegos de etiquetas de texto divergentes para los mismos estados.

**H5 (prevencion de errores).** La confirmacion previa a acciones irreversibles se aplica de forma desigual: Contabilidad y Reservaciones piden confirmacion explicita, pero "Marcar pagada", "Marcar vencida" y "Marcar como cobrado" —las tres acciones con mayor impacto contable de la app— se ejecutan al primer clic.

**H9 (recuperacion de errores).** El manejo de sesion expulsa al usuario sin aviso: `api.ts` borra las credenciales y hace `window.location.href = '/login'` ante cualquier 401 **o 403**, lo que descarta el estado de la app y cualquier formulario a medio capturar. `AuthContext` hace lo mismo en silencio cuando falla el refresh en segundo plano. Para un operador capturando una reservacion de 8 tramos, esto es perdida de trabajo sin explicacion.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-050 | High | El mismo estado se pinta con colores contradictorios entre pantallas: `pending` es ambar en Dashboard/Reservaciones/Facturacion y slate en Centro de Control; `in_progress` es esmeralda en el primero y ambar en el segundo | `apps/divoc-ops/src/components/ui/StatusBadge.tsx:2-9` vs `apps/divoc-ops/src/pages/CentroControl.tsx:28-33` | Eliminar `STATUS_CLASSES`/`STATUS_LABELS` locales de `CentroControl.tsx` y usar `<StatusBadge>` como fuente unica | S |
| UX-051 | High | Acciones financieras irreversibles sin confirmacion, mientras acciones de menor impacto si la piden | `apps/divoc-ops/src/pages/Facturacion.tsx:488,494`; `apps/divoc-ops/src/pages/CentroControl.tsx:436-441` vs `apps/divoc-ops/src/pages/Contabilidad.tsx:251,357` | Agregar dialogo de confirmacion (componente propio, no `window.confirm`) a "Marcar pagada", "Marcar vencida" y "Marcar como cobrado" | S |
| UX-052 | Medium | `window.prompt` nativo para capturar el motivo de cancelacion de una Nota y el correo destino de una cotizacion: sin validacion de formato, sin estilo, sin posibilidad de corregir tras confirmar | `apps/divoc-ops/src/pages/Reservaciones.tsx:189,220` | Sustituir por un modal con campo validado (el correo con schema Zod de `shared-types`) | S |
| UX-053 | High | Sesion expirada = redireccion dura con `window.location.href` que descarta todo el estado de la app y el formulario en curso, sin mensaje previo; el refresh fallido cierra sesion en silencio | `apps/divoc-ops/src/lib/api.ts:49-54`; `apps/divoc-ops/src/contexts/AuthContext.tsx:57-62` | Navegar con React Router conservando la ruta de retorno y mostrar aviso "Su sesion expiro, vuelva a iniciar sesion" en el login | M |
| UX-054 | Medium | Un 403 (rol insuficiente) recibe el mismo trato que un 401 y expulsa de la sesion, en vez de informar "no tiene permisos para esta accion" | `apps/divoc-ops/src/lib/api.ts:49-54` | Separar 401 (re-login) de 403 (mensaje in-place, sin cerrar sesion) | S |
| UX-055 | Medium | La ruta `/operaciones` no monta `TopBar`: sin titulo de pagina, sin busqueda global (`Ctrl+K`) y sin campana de notificaciones, a diferencia de las otras 13 rutas | `apps/divoc-ops/src/pages/Operaciones.tsx:64-134` vs `apps/divoc-ops/src/pages/Dashboard.tsx:108` | Montar `TopBar` en `Operaciones` o subirlo a `AppLayout.tsx` para garantizarlo en todas las rutas | S |
| UX-056 | Medium | No hay ruta 404: cualquier URL desconocida redirige en silencio al Dashboard, sin indicar que el enlace estaba roto | `apps/divoc-ops/src/App.tsx:52` | Renderizar una vista 404 con mensaje y enlace de retorno en lugar de `<Navigate to="/">` | XS |
| UX-057 | Low | La unica ayuda contextual son atributos `title` nativos del navegador (sidebar, botones de icono); no hay glosario, tooltips propios ni onboarding para un equipo no tecnico de 6 personas (H10) | `apps/divoc-ops/src/components/layout/Sidebar.tsx:66,102,132,146` | Definir con Daniel si el manual de usuario del Hito 3 cubre esto o si se requiere ayuda in-app | M |

---

## 2. Accesibilidad WCAG 2.1 AA

Esta es la dimension con mas riesgo de la app, y es exactamente el item pendiente de `divoc-adn/HITO_3_CHECKLIST.md:116` ("Accesibilidad basica (WCAG AA) — pendiente auditoria formal").

**Contraste calculado** (formula WCAG 2.1, hex reales del codigo):

| Combinacion | Hex | Ratio | AA (4.5:1 texto normal) |
|---|---|---|---|
| `text-slate-400` sobre blanco | `#94a3b8` / `#ffffff` | **2.56:1** | Falla |
| `text-slate-400` sobre `bg-slate-50` (canvas de Centro de Control) | `#94a3b8` / `#f8fafc` | **2.45:1** | Falla |
| `text-slate-300` sobre blanco | `#cbd5e1` / `#ffffff` | **1.48:1** | Falla |
| `text-divoc-gold` sobre blanco | `#C9A961` / `#ffffff` | **2.25:1** | Falla |
| `text-divoc-gold-2` sobre blanco | `#B8954A` / `#ffffff` | **2.82:1** | Falla |
| `text-slate-500` sobre blanco | `#64748b` / `#ffffff` | 4.76:1 | Cumple |
| `text-divoc-ink` sobre blanco | `#0F172A` / `#ffffff` | 17.85:1 | Cumple |
| `text-divoc-navy` sobre boton dorado | `#0B1B2B` / `#C9A961` | 7.74:1 | Cumple |
| Anillo de foco `ring-divoc-gold/40` sobre blanco | `#e9ddc0` / `#ffffff` | **1.35:1** | Falla SC 1.4.11 (3:1) |
| `border-slate-200` de inputs sobre blanco | `#e2e8f0` / `#ffffff` | **1.23:1** | Falla SC 1.4.11 (3:1) |
| `border-black/10` de inputs sobre blanco | `#e5e5e5` / `#ffffff` | **1.25:1** | Falla SC 1.4.11 (3:1) |

Badges de `StatusBadge.tsx` (escala 100/800): `pending` 6.37:1, `confirmed` 7.15:1, `assigned` 8.06:1, `in_progress` 6.78:1, `completed` 6.92:1, `cancelled` 5.30:1, `no_show` 4.52:1 — **todos cumplen**. Las excepciones son los estados `inactive` (`slate-400` sobre `slate-100` = **2.34:1**).

Badges de `CentroControl.tsx` (escala 50/500-600, texto de 10px): `pending` 4.34:1, `in_progress` 3.07:1, `cancelled` 4.41:1 — **fallan**; `confirmed` 4.75:1, `assigned` 5.62:1, `completed` 5.21:1 cumplen por poco.

El problema dominante es de escala: `text-slate-400` aparece **266 veces** en `src/` y es el token con el que estan pintados practicamente todos los encabezados de tabla, labels de campo, subtitulos del TopBar y sublabels de KPI. `text-slate-300` (25 usos) cubre textos de estado vacio y los `placeholder`. En una UI densa de datos, eso significa que la mayor parte del texto de apoyo es ilegible bajo AA.

**Estructura y teclado.** `Modal` y `Drawer` cierran con `Escape` (bien), pero no declaran `role="dialog"` ni `aria-modal`, no capturan el foco, no lo devuelven al cerrar y no bloquean el scroll del `body`. `focus-visible` no aparece ni una vez en `src/`; los 40 `focus:outline-none` estan siempre acompanados de `focus:ring` en el mismo elemento (bien), pero ese anillo tiene 1.35:1. En cuanto a `<label>`: 8 de los 13 archivos con formularios no asocian labels con `htmlFor`/`id`. Contraste positivo: `Reservaciones.tsx:1899` si usa `aria-live="polite"` para la agenda, y `GlobalSearch.tsx:167-171,215-216` implementa `combobox`/`listbox`/`option` correctamente.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-058 | Critical | `text-slate-400` (`#94a3b8`) sobre blanco = **2.56:1**, muy por debajo de 4.5:1, y es el token de texto secundario dominante de la app: 266 ocurrencias en encabezados de tabla, labels, subtitulos y sublabels de KPI | `apps/divoc-ops/src/components/ui/KPICard.tsx:20,30`; `apps/divoc-ops/src/components/layout/TopBar.tsx:16`; `apps/divoc-ops/src/pages/Facturacion.tsx:576`; 266 ocurrencias en `apps/divoc-ops/src/**/*.tsx` | Reemplazar globalmente por `text-slate-500` (`#64748b`, 4.76:1) como minimo para texto informativo; reservar `slate-400` para iconografia decorativa | M |
| UX-059 | High | `text-slate-300` (`#cbd5e1`) = **1.48:1** sobre blanco, usado en textos de estado vacio visibles ("Sin servicios", "Sin ingresos hoy") y en `placeholder-slate-300` de todos los formularios | `apps/divoc-ops/src/pages/CentroControl.tsx:59,342,357,371,387,416`; `apps/divoc-ops/src/pages/Dashboard.tsx:196`; `apps/divoc-ops/src/pages/NuevaReservacion.tsx:246` | Subir textos de vacio a `text-slate-500` y placeholders a `slate-400` como minimo (los placeholders tambien deben cumplir AA) | S |
| UX-060 | High | `text-divoc-gold` (`#C9A961`) = **2.25:1** sobre blanco, usado en 11 encabezados de seccion `text-xs uppercase` (texto pequeno, umbral 4.5:1) | `apps/divoc-ops/src/pages/Dashboard.tsx:23`; `apps/divoc-ops/src/pages/CentroControl.tsx:55,154,314,331,346,361,377,384,413` | Usar `divoc-gold` solo como color de acento no textual (barras, bordes, iconos >=24px) y escribir los encabezados en `divoc-navy`/`divoc-ink`; o definir un `divoc-gold-dark` accesible para texto | S |
| UX-061 | High | Indicador de foco `focus:ring-divoc-gold/40` = **1.35:1** contra blanco y bordes de input `border-slate-200`/`border-black/10` = 1.23–1.25:1: incumple SC 1.4.11 (3:1 para componentes de UI y sus estados). 82 usos del anillo, 40 de `focus:outline-none` | `apps/divoc-ops/src/pages/NuevaReservacion.tsx:246`; `apps/divoc-ops/src/pages/Login.tsx:76-78`; `apps/divoc-ops/src/components/layout/GlobalSearch.tsx:171` | Subir el anillo a `ring-divoc-gold` opaco con `ring-offset-2`, y los bordes de input a `border-slate-300` (`#cbd5e1`, 1.47:1 — insuficiente) o `slate-400`; migrar a `focus-visible:` | M |
| UX-062 | High | `<label>` sin `htmlFor` ni `id` asociado en 8 de 13 archivos con formularios; el lector de pantalla no anuncia el campo. Conteo labels/`htmlFor`: Reservaciones 25/0, Clientes 22/0, Choferes 10/0, NuevaReservacion 7/0, Reportes 7/0, MergeWizard 5/0, Auditoria 4/0, Login 2/0, Flotilla 1/0 | `apps/divoc-ops/src/pages/NuevaReservacion.tsx:259,290,294,323,356,362,375`; `apps/divoc-ops/src/pages/Login.tsx:67,83` | Aplicar el patron que ya usan Patrimonial (16/16), Pasajeros (13/15), Contabilidad y Facturacion: `htmlFor` + `id` en cada par | M |
| UX-063 | High | `Modal` y `Drawer` sin `role="dialog"`, sin `aria-modal="true"`, sin trampa de foco, sin foco inicial ni retorno de foco al cerrar, y sin bloqueo del scroll del `body`; el usuario de teclado sigue tabulando por la pagina de fondo | `apps/divoc-ops/src/components/ui/Modal.tsx:20-33`; `apps/divoc-ops/src/components/ui/Drawer.tsx:39-78` | Agregar `role="dialog" aria-modal="true" aria-labelledby`, foco inicial al titulo, ciclo de foco contenido y `overflow-hidden` en `body` mientras esta abierto | M |
| UX-064 | Medium | Badges de estado `inactive` con `text-slate-400 bg-slate-100` = **2.34:1** | `apps/divoc-ops/src/components/ui/StatusBadge.tsx:18,26` | Usar `text-slate-600 bg-slate-100` (6.92:1), coherente con `completed` | XS |
| UX-065 | Medium | Badges propios de Centro de Control en texto de 10px: `in_progress` (`amber-600`/`amber-50`) **3.07:1**, `cancelled` **4.41:1**, `pending` **4.34:1** — bajo el umbral de 4.5:1 | `apps/divoc-ops/src/pages/CentroControl.tsx:28-33,82` | Se resuelve junto con UX-050 al unificar en `StatusBadge`, cuyos pares ya cumplen AA | XS |
| UX-066 | Medium | El SVG decorativo de `EmptyState` no tiene `aria-hidden="true"` y el componente no admite accion, por lo que el estado vacio no ofrece siguiente paso operable (el spec pide "centered icon + message + action button") | `apps/divoc-ops/src/components/ui/EmptyState.tsx:12-17` | Agregar `aria-hidden="true"` al SVG y una prop opcional `action?: ReactNode` renderizada como boton | S |
| UX-067 | Low | `focus-visible` no se usa en ninguna parte (0 ocurrencias); el anillo de foco se dispara tambien con clic de raton, lo que genera ruido visual en una UI de uso intensivo con mouse | `apps/divoc-ops/src/**/*.tsx` (0 coincidencias de `focus-visible:`) | Migrar `focus:ring-*` a `focus-visible:ring-*` en el mismo cambio de UX-061 | S |

---

## 3. Consistencia responsive/layout

`tailwind.config.ts` **no define breakpoints custom**: se usan unicamente los defaults de Tailwind. Distribucion real de prefijos en `src/`: `md:` 49, `lg:` 31, `xl:` 12, `sm:` 11, `2xl:` 0. No hay breakpoints no documentados que reportar.

El enfoque es desktop-first (`grid-cols-2 xl:grid-cols-4`), lo cual es coherente con `code-standards.md:79` ("divochub.com tablet is minimum"). El problema es que el shell no tiene ninguna adaptacion por debajo de desktop: `AppLayout` monta el `Sidebar` de `w-64` sin variante responsive, y las tablas mas anchas dependen exclusivamente de `overflow-x-auto`.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-068 | Medium | El sidebar de 256px es fijo y sin variante responsive; a 768px (ancho minimo declarado en `code-standards.md:79`) consume el 33% del viewport. El colapso existe pero es 100% manual y no hay patron off-canvas ni hamburguesa | `apps/divoc-ops/src/components/layout/Sidebar.tsx:60`; `apps/divoc-ops/src/components/layout/AppLayout.tsx:11-17` | Auto-colapsar bajo `lg:` (`useMediaQuery` o clases `lg:w-64 w-[68px]`) manteniendo la preferencia manual por encima de ese breakpoint | S |
| UX-069 | Medium | Centro de Control es desktop-only de facto: KPIs en `xl:grid-cols-8` (8 tiles apretados) y tabla operativa de 11 columnas que en tablet obliga a scroll horizontal continuo sin columnas fijas | `apps/divoc-ops/src/pages/CentroControl.tsx:294,64-65` | Fijar la columna "Hora" con `sticky left-0` y reducir a `md:grid-cols-4 xl:grid-cols-8` los KPIs | M |
| UX-070 | Low | `NuevaReservacion` usa `grid-cols-2` fijo sin prefijo responsive; a ancho de tablet los campos Telefono y Correo quedan a ~180px | `apps/divoc-ops/src/pages/NuevaReservacion.tsx:257` | Cambiar a `grid-cols-1 md:grid-cols-2` | XS |

---

## 4. Consistencia visual contra `ui-context.md`

`ui-context.md` si tiene una seccion `divochub.com` detallada, asi que esta dimension es plenamente aplicable.

**Se cumple:** tema claro sobre blanco, sidebar `w-64` con item activo marcado por borde izquierdo dorado y fondo slate suave (`Sidebar.tsx:107`), Lucide React stroke-based con `h-4 w-4` inline y `h-5 w-5` en botones, cards `rounded-xl`, modales `rounded-2xl` con backdrop blur, Recharts sin colores por defecto, componentes propios sin libreria de terceros, e idioma espanol formal.

**Sobre la sospecha de Playfair Display: confirmada, pero no es config muerta.** `tailwind.config.ts:18` define `fontFamily.display = 'Playfair Display'`, `index.css:20` **duplica** esa misma utilidad como clase CSS manual, e `index.html:11` descarga la familia en tres pesos desde Google Fonts. Y se usa activamente en **15 lugares**, incluyendo el titulo de **todas** las paginas (`TopBar.tsx:15`), todos los titulos de modal (`Modal.tsx:25`) y de drawer (`Drawer.tsx:49`), el logotipo del sidebar y las cuatro cadenas del login. La tipografia prescrita para `divochub.com` es solo Inter + JetBrains Mono; `ui-context.md:158` incluso es explicito al respecto para drivoc ("Sin fuentes de display... este es un tool, no un sitio de marketing"), criterio que aplica igual a un back-office operativo.

**Lo inverso tambien pasa:** `font-mono` se usa 38 veces para folios, placas, RFC, UUID e IPs —exactamente el caso de uso que `ui-context.md` asigna a JetBrains Mono— pero `fontFamily.mono` no esta definido en el config y JetBrains Mono no se carga en `index.html`. Todo eso renderiza con el monoespaciado por defecto del sistema operativo.

**La tabla de status badges del spec no se cumple, y no puede cumplirse tal como esta escrita.** Los valores prescritos (`text-amber-400 bg-amber-400/10`, etc.) son colores derivados de un tema oscuro; sobre el fondo blanco que el propio spec exige dan entre **1.67:1 y 2.77:1**. La implementacion (escala 100/800) es la decision correcta, pero deja el documento de diseno desactualizado. Ver "Temas para escalacion".

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-071 | High | Playfair Display (fuente de display serif) esta **activa en 15 lugares**, incluyendo el titulo de toda pagina, modal y drawer, pese a que la tipografia de `divochub.com` solo prescribe Inter + JetBrains Mono. El token esta definido dos veces (Tailwind y CSS manual) y la fuente se descarga en 3 pesos | `apps/divoc-ops/tailwind.config.ts:18`; `apps/divoc-ops/src/index.css:20`; `apps/divoc-ops/index.html:11`; uso en `components/layout/TopBar.tsx:15`, `components/layout/Sidebar.tsx:74`, `components/ui/Modal.tsx:25`, `components/ui/Drawer.tsx:49`, `pages/Login.tsx:35,39,51,55`, `pages/CentroControl.tsx:45`, `pages/Flotilla.tsx:445`, `pages/Clientes.tsx:349`, `pages/Pasajeros.tsx:252,256`, `components/reservations/MergeWizard.tsx:305` | Decidir con Daniel (ver escalacion): o se retira Playfair de ops y se actualiza a Inter 700, o se documenta la excepcion en `ui-context.md`. En cualquier caso eliminar la definicion duplicada de `index.css:20` | S |
| UX-072 | High | `font-mono` se usa 38 veces para folios, placas, RFC, UUID e IPs, pero `fontFamily.mono` no esta definido en el config ni JetBrains Mono se carga: todo renderiza con el monoespaciado del SO, distinto en Windows/macOS/Linux | `apps/divoc-ops/tailwind.config.ts:17-20` (sin `mono`); `apps/divoc-ops/index.html:11` (sin JetBrains Mono); usos en `pages/Facturacion.tsx:354,589`, `pages/Auditoria.tsx:131,133`, `pages/Flotilla.tsx:1011`, `components/ui/KPICard.tsx` y 32 mas | Agregar `mono: ['"JetBrains Mono"', 'monospace']` al config y cargar la familia (idealmente self-hosted, ver UX-095) | S |
| UX-073 | Medium | La tabla de status badges de `ui-context.md` no se implementa: `assigned` es indigo (spec: violeta), `in_progress` esmeralda (spec: verde), y toda la escala usa 100/800 en lugar de `400`/`400-10`. El estado `merged` existe en codigo y no en el spec | `apps/divoc-ops/src/components/ui/StatusBadge.tsx:1-10` vs `divoc-adn/ui-context.md:74-84` | La implementacion es la correcta (la del spec da 1.67–2.77:1 sobre blanco); actualizar `ui-context.md` a la escala real. Escalacion documental, no cambio de codigo | S |
| UX-074 | Medium | Radios inconsistentes con el spec: los badges deben ser `rounded-md` y estan implementados como `rounded-full` (10 lugares); los botones deben ser `rounded-lg` y conviven `rounded-lg`, `rounded-xl` y `rounded-2xl` en la misma vista | `apps/divoc-ops/src/components/ui/StatusBadge.tsx:57`; `apps/divoc-ops/src/pages/CentroControl.tsx:82,90`; `apps/divoc-ops/src/pages/Facturacion.tsx:249,251,441,464` | Fijar la escala en un unico lugar (componentes compartidos) y alinearla con `ui-context.md:93-99` | S |
| UX-075 | Medium | El grid de KPIs no sigue el `2×4` del spec ni el indicador de tendencia: Dashboard monta 4 tarjetas en `grid-cols-2 xl:grid-cols-4` y Centro de Control monta 8 en `xl:grid-cols-8`; `KPICard` no implementa el trend ▲/▼ que el spec exige | `apps/divoc-ops/src/pages/Dashboard.tsx:118`; `apps/divoc-ops/src/pages/CentroControl.tsx:294`; `apps/divoc-ops/src/components/ui/KPICard.tsx:11-33` | Anadir prop `trend?: { value: string; direction: 'up' \| 'down' }` a `KPICard` y homologar el grid, o actualizar el spec al layout real | S |
| UX-076 | Medium | Hex hardcodeados en 30 lineas, contra `code-standards.md:78` ("No hardcoded hex values"); varios duplican tokens que ya existen (`#C9A961` = `divoc-gold`, `#1565C0` = `divoc-electric`, `#0F172A` = `divoc-ink`) | `apps/divoc-ops/src/index.css:9,10,15,16,22`; `apps/divoc-ops/src/components/map/OperationsMap.tsx:16-19,176,205,221`; `apps/divoc-ops/src/pages/Dashboard.tsx:16,142-154,170-172`; `apps/divoc-ops/src/pages/CentroControl.tsx:22,338-354` | Extraer una constante `chartColors` derivada de los tokens y consumirla desde Recharts/Leaflet en lugar de literales | S |
| UX-077 | Medium | El canvas de pagina cambia entre rutas: Dashboard `bg-white`, Centro de Control `bg-slate-50`, Facturacion/NuevaReservacion sin fondo declarado. El spec define `#f8fafc` como *elevated surface*, no como fondo de pagina | `apps/divoc-ops/src/pages/Dashboard.tsx:115` vs `apps/divoc-ops/src/pages/CentroControl.tsx:291` vs `apps/divoc-ops/src/pages/Facturacion.tsx:547` | Fijar el fondo una sola vez en `AppLayout.tsx:13` y eliminarlo de las paginas | XS |
| UX-078 | Low | Tokens definidos y nunca usados: `divoc-navy-2` (0 usos) y la utilidad `.gold-gradient-text` (0 usos); `divoc-electric` tiene 1 uso y `animate-fade-in-up` 1 uso | `apps/divoc-ops/tailwind.config.ts:9`; `apps/divoc-ops/src/index.css:21-26` | Eliminar tokens y utilidades muertas para que el config refleje la paleta real | XS |

---

## 5. Reutilizacion de componentes vs. duplicacion

`@divoc/ui` exporta hoy 5 componentes (`packages/ui/src/index.ts`): `LocationAutocomplete`, `ItineraryBuilder`, `DueDateCalendar`, `ServiceFinancialBreakdown` (+ `ActionButton`, `PdfButton`). `divoc-ops` consume 4 de ellos correctamente (`NuevaReservacion.tsx:4`, `CentroControl.tsx:9`, `Reservaciones.tsx:11`) — la parte compartida esta bien usada.

El problema esta en la capa local: con 14 paginas construidas de forma independiente, los mismos patrones se reescribieron pagina por pagina. Los casos concretos y verificados:

- **Paginacion**: 8 copias literales del mismo bloque (Anterior / "Pagina X de Y" / Siguiente) con 3 variantes de estilo entre ellas.
- **Clases de input/label**: la misma cadena Tailwind redefinida como `const input` / `const label` en **13 puntos** de 11 archivos, con 5 variantes divergentes (`rounded-xl` vs `rounded-lg`, con y sin `placeholder-slate-300`, `text-sm` vs `text-xs`).
- **Etiquetas de estado**: 3 diccionarios distintos con textos que no coinciden.
- **Tablas**: 17 `<thead>` construidos a mano en 10 paginas, cada uno repitiendo su propio `px-5 py-3.5 text-xs font-semibold uppercase tracking-wide text-slate-400`.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-079 | High | Bloque de paginacion duplicado literalmente en 8 paginas con 3 variantes de estilo (`rounded-xl border-black/10` vs `rounded-lg border-slate-200`) y dos formas de leer la pagina actual (`page` vs `result.meta.page`) | `apps/divoc-ops/src/pages/Auditoria.tsx:142-149`; `Choferes.tsx:292-299`; `Clientes.tsx:641-648`; `Contabilidad.tsx:320-325`; `Facturacion.tsx:607-615`; `Pasajeros.tsx:405-412`; `Patrimonial.tsx:706-714`; `Reservaciones.tsx:1995-2002` | Extraer `<Pagination page total onChange>` a `src/components/ui/` (candidato posterior a `@divoc/ui`, ya que `midivoc-client` tiene el mismo patron) | S |
| UX-080 | High | Las cadenas Tailwind de `input`/`label` estan redefinidas en 13 puntos con 5 variantes divergentes; cualquier arreglo de accesibilidad (UX-061) hay que aplicarlo 13 veces | `apps/divoc-ops/src/pages/Auditoria.tsx:65`; `Choferes.tsx:94-95`; `Clientes.tsx:158-159`; `Contabilidad.tsx:50-51`; `Facturacion.tsx:156-157,340`; `Flotilla.tsx:228-229,870`; `NuevaReservacion.tsx:246-247`; `Pasajeros.tsx:128-129`; `Patrimonial.tsx:199-200,375-376`; `Reportes.tsx:147`; `Reservaciones.tsx:811-812` | Extraer `<Field>` / `<TextInput>` / `<SelectInput>` a `src/components/ui/`, con `id`+`htmlFor` automaticos (resuelve UX-062 en el mismo cambio) | M |
| UX-081 | Medium | 8 componentes locales de `src/components/ui/` son candidatos claros a promover a `@divoc/ui`, dado que `midivoc-client` y `cdivoc-web` reimplementan patrones equivalentes | `apps/divoc-ops/src/components/ui/` (`Modal`, `Drawer`, `StatusBadge`, `EmptyState`, `SkeletonRow`, `Spinner`, `KPICard`); `packages/ui/src/index.ts:1-16` | Decision de Fase 2 cross-app: promover primero `Modal`, `StatusBadge` y `Spinner`, que son los de contrato mas estable | L |
| UX-082 | Medium | Etiquetas del mismo estado reimplementadas en 3 diccionarios con textos divergentes: "No se presentó"/"No presentó"/"No-show", "Fusionado"/"Fusionada", "Asignada"/"Asignado", "Completada"/"Finalizado", "En curso"/"En servicio" | `apps/divoc-ops/src/components/ui/StatusBadge.tsx:1-10`; `apps/divoc-ops/src/pages/Reservaciones.tsx:85-89`; `apps/divoc-ops/src/pages/CentroControl.tsx:24-27` | Mover el diccionario de etiquetas a `@divoc/shared-types` junto a los enums de estado (donde ya viven `TRIP_CATEGORY_LABELS`, `PAYMENT_TYPE_LABELS`, `INVOICE_STATUS_LABELS`) | S |
| UX-083 | Medium | 17 `<thead>` construidos a mano en 10 paginas, cada uno repitiendo su propio estilo de celda de encabezado; sin ordenamiento por columna pese a que el spec lo pide ("Sortable columns") | `apps/divoc-ops/src/pages/Reservaciones.tsx` (3), `CentroControl.tsx` (3), `Clientes.tsx` (2), `Contabilidad.tsx` (2), `Patrimonial.tsx` (2), `Auditoria.tsx`, `Choferes.tsx`, `Dashboard.tsx`, `Facturacion.tsx`, `Pasajeros.tsx` (1 c/u) | Extraer `<DataTable columns rows>` con encabezado, skeleton, vacio y ordenamiento integrados; absorbe UX-066 y UX-089 | L |

---

## 6. UX de validacion de formularios

`code-standards.md:69` es explicito: *"Forms always use React Hook Form + Zod resolver. Never build ad-hoc form state."*

**Ningun formulario de `divoc-ops` cumple esa regla.** `react-hook-form`, `@hookform/resolvers` y `zod` **no aparecen en `apps/divoc-ops/package.json`**; `useForm` y `zodResolver` tienen 0 ocurrencias en todo `src/`. Todos los formularios (login, alta de reservacion, alta de factura, alta de cliente, chofer, pasajero, vehiculo, movimiento contable, intervencion patrimonial) se construyeron con `useState` sueltos.

La unica validacion con Zod es `Reservaciones.tsx:781`, donde el editor de reservacion hace `updateReservationSchema.safeParse(payload)` y mapea los issues a un `Record<string,string>` de errores por campo — y es, con diferencia, **el mejor formulario de la app**: valida antes de enviar, muestra error por campo, y complementa con reglas de negocio propias (multidia, horas de disposicion). Ese patron deberia ser el modelo del resto.

El contraste con `NuevaReservacion` —el formulario mas complejo y el de mayor volumen de uso diario— es fuerte: 12 `useState` independientes, validacion unicamente en el submit, y un solo string `error` global para todo el formulario. Peor aun, ese error se renderiza **dentro de `ItineraryBuilder`** (via prop `errorMessage`, linea 387), es decir al final de la pagina, mientras que las validaciones que lo producen se disparan desde los campos de pasajero que estan al principio (lineas 83, 87). El operador pulsa "Agregar pasajero al servicio", no ve nada, y el mensaje aparece a varias pantallas de scroll.

Lo que si funciona bien: el autocompletado de pasajero y de cliente tiene navegacion completa por teclado (flechas, Enter, Escape) con `role="combobox"` y `aria-expanded` (`NuevaReservacion.tsx:104-129, 167-192, 267-269`), debounce de 300 ms, y feedback de vinculacion ("Pasajero vinculado", "Con tarifario"). La prevencion de doble submit via `busy` esta aplicada de forma consistente en las mutaciones principales.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-084 | High | Ningun formulario usa React Hook Form + Zod resolver: las tres dependencias no estan instaladas y `useForm`/`zodResolver` tienen 0 ocurrencias en `src/`. Incumple `code-standards.md:69` en las 14 rutas | `apps/divoc-ops/package.json:12-22`; 0 coincidencias de `useForm\|zodResolver` en `apps/divoc-ops/src/**` | Escalar a Daniel: o se adoptan RHF+Zod (dependencias nuevas, ver escalacion) o se generaliza el patron `safeParse` de `Reservaciones.tsx:781` y se corrige `code-standards.md`. No decidirlo deja la regla incumplida sin registro | L |
| UX-085 | High | En `NuevaReservacion` el mensaje de error se renderiza dentro de `ItineraryBuilder` (final de la pagina), pero lo disparan validaciones de los campos de pasajero (inicio de la pagina): el operador no ve el error que acaba de provocar | `apps/divoc-ops/src/pages/NuevaReservacion.tsx:83,87,196,203` (origen) vs `:387` (render) | Renderizar el error junto al bloque que lo origina y hacer `scrollIntoView` + foco al primer campo invalido | S |
| UX-086 | Medium | El select "Canal" muestra identificadores en ingles sin traducir (`web`, `whatsapp`, `phone`, `email`, `in_person`) en una UI en espanol formal | `apps/divoc-ops/src/pages/NuevaReservacion.tsx:13,357-359` | Usar un diccionario de etiquetas como el resto de la app (`PAYMENT_TYPE_LABELS`, `TRIP_CATEGORY_LABELS` de `@divoc/shared-types`) | XS |
| UX-087 | Medium | `NuevaReservacion` valida solo al submit y con un unico `error` global; no hay marcado visual de campo invalido ni `aria-invalid`/`aria-describedby`, a diferencia del editor de `Reservaciones.tsx` que si tiene errores por campo | `apps/divoc-ops/src/pages/NuevaReservacion.tsx:54,246` vs `apps/divoc-ops/src/pages/Reservaciones.tsx:781-796` | Portar el patron de `fieldErrors` de Reservaciones a NuevaReservacion, con borde rojo + `aria-invalid` + mensaje bajo el campo | M |
| UX-088 | Low | Campos sin ayudas de captura: telefono sin `type="tel"`/`inputMode="tel"`, correo de pasajero sin `autoComplete`, correo de login sin `autoComplete="username"` (la contrasena si lo tiene) | `apps/divoc-ops/src/pages/NuevaReservacion.tsx:291,295`; `apps/divoc-ops/src/pages/Login.tsx:70-79` | Agregar `type`/`inputMode`/`autoComplete` apropiados | XS |

---

## 7. Estados de carga/error/vacio

Es la dimension mejor resuelta de la app. Existen componentes dedicados (`SkeletonRow`, `EmptyState`, `Spinner`) y las 8 vistas de tabla los aplican con el patron `loading ? Skeleton : error ? mensaje : vacio ? EmptyState : datos`. `Reservaciones.tsx:1899-1918` va mas alla: envuelve la agenda en `aria-live="polite"`, usa skeletons con la forma real de las tarjetas y ofrece un estado vacio con siguiente paso explicito. Los estados vacios llevan subtitulo accionable ("Las facturas creadas a partir de servicios completados apareceran aqui").

Las brechas son de consistencia y de recuperabilidad, no de cobertura:

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-089 | Medium | Dashboard y Centro de Control usan un spinner de pagina completa en lugar de skeletons con la forma del contenido, contra `ui-context.md:112` ("skeleton placeholders matching the shape of real content"); ambas son las vistas con mas contenido y mas latencia | `apps/divoc-ops/src/pages/Dashboard.tsx:76-81`; `apps/divoc-ops/src/pages/CentroControl.tsx:262-267` | Montar skeletons de la tira de KPIs y de los paneles de grafica, reutilizando el patron de `Reservaciones.tsx:1901-1909` | S |
| UX-090 | Medium | Los estados de error no ofrecen recuperacion: se imprime el mensaje crudo sin boton "Reintentar", obligando a recargar la pagina completa | `apps/divoc-ops/src/pages/Dashboard.tsx:86`; `apps/divoc-ops/src/pages/CentroControl.tsx:271`; `apps/divoc-ops/src/pages/Facturacion.tsx:583` | Agregar boton "Reintentar" que reinvoque el `load()` correspondiente (ya esta en `useCallback` en las tres) | S |
| UX-091 | Medium | Fallos silenciosos con `.catch(() => {})`: el calendario de vencimientos, los autocompletados y la lista de operaciones activas quedan vacios sin indicar que hubo un error de red — el usuario concluye "no hay datos" cuando en realidad fallo la peticion | `apps/divoc-ops/src/pages/CentroControl.tsx:234`; `apps/divoc-ops/src/pages/NuevaReservacion.tsx:65,141`; `apps/divoc-ops/src/pages/Operaciones.tsx:31` | Distinguir "vacio" de "fallo": guardar el error y mostrar un aviso discreto en lugar de descartarlo | S |
| UX-092 | Low | `EmptyState` no admite accion; los subtitulos compensan remitiendo por texto al "boton superior", que en pantallas con scroll puede no estar visible | `apps/divoc-ops/src/components/ui/EmptyState.tsx:6-25`; `apps/divoc-ops/src/pages/Choferes.tsx:249`; `apps/divoc-ops/src/pages/Clientes.tsx:611` | Se resuelve con la prop `action` de UX-066 | XS |

---

## 8. Senales de performance

Se ejecuto `npx vite build` sobre el commit auditado. Resultado real en `dist/assets/`:

| Chunk | Tamano (sin comprimir) |
|---|---|
| `vendor-D7kXxwZI.js` (incluye Recharts) | 471.5 KB |
| `index-CckWsRO8.js` (las 15 paginas + codigo de app) | 399.5 KB |
| `maps-CdowP6vp.js` (Leaflet) | 151.2 KB |
| `react-vendor-Bh9SVn8b.js` | 139.0 KB |
| `realtime-Cs3OnMFt.js` (Socket.io) | 30.6 KB |
| `icons-B9vwGWFG.js` (Lucide) | 29.7 KB |
| `router-GPfMoQGx.js` | 5.1 KB |
| `index-CB6pnO2T.css` + `maps-Dgihpmma.css` | 59.0 KB |
| **Total JS** | **~1,227 KB** |

**Evidencia directa sobre lazy loading: no existe.** `App.tsx:4-18` importa las 15 paginas de forma estatica; `React.lazy` y `Suspense` tienen **0 ocurrencias** en `src/`. `vite.config.ts:11-22` si define `manualChunks`, pero eso solo separa vendors por archivo — al no haber una frontera `lazy()` por ruta, **todos** los chunks quedan en el grafo de importacion inicial y el navegador los descarga en la primera carga. Concretamente: un usuario que solo entra al Dashboard descarga igualmente Leaflet (151 KB, usado unicamente en `/operaciones`), y un usuario que solo captura reservaciones descarga Recharts (dentro del chunk `vendor` de 471 KB, usado en Dashboard/CentroControl/Reportes).

Esto confirma con datos el pendiente ya registrado en `divoc-adn/progress-tracker.md:180` ("Performance: lazy loading de modulos en divoc-ops").

No hay imagenes en la app (los graficos son SVG de Recharts y los iconos son componentes Lucide tree-shakeados a 29.7 KB), asi que no hay hallazgos de formato/lazy loading de imagen.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-093 | High | Cero code-splitting por ruta: las 15 paginas se importan estaticamente y `React.lazy`/`Suspense` no aparecen en `src/`. La carga inicial arrastra ~1,227 KB de JS, incluyendo Leaflet (151 KB, solo `/operaciones`) y Recharts (dentro de `vendor`, solo 3 rutas) | `apps/divoc-ops/src/App.tsx:4-18`; 0 coincidencias de `React.lazy\|Suspense` en `apps/divoc-ops/src/**`; salida de `vite build` | Envolver las 14 rutas protegidas en `React.lazy` + `<Suspense fallback={<Spinner/>}>`; priorizar `Operaciones` (Leaflet), `Reportes`/`CentroControl`/`Dashboard` (Recharts) y `Reservaciones` (2,011 lineas) | M |
| UX-094 | Medium | El chunk `vendor` de 471.5 KB supera el umbral de advertencia por defecto de Rollup (500 KB tras minificar quedaria justo al limite) y agrupa librerias con perfiles de uso muy distintos; `manualChunks` separa por libreria pero sin frontera de ruta no reduce la carga inicial | `apps/divoc-ops/vite.config.ts:11-22` | Anadir una regla `if (id.includes('recharts')) return 'charts'` y combinarlo con el lazy de UX-093 para que `charts` solo se descargue en las 3 rutas que lo usan | S |
| UX-095 | Medium | Playfair Display se descarga desde Google Fonts en 3 pesos (400/600/700) para uso puramente decorativo; ademas es una dependencia de red externa que contradice el objetivo de portabilidad a homelab del cliente | `apps/divoc-ops/index.html:9-14` | Si se conserva Playfair (UX-071), reducir a un solo peso y auto-hospedar las fuentes junto al resto del bundle; si se retira, eliminar la peticion completa | S |
| UX-096 | Medium | Polling redundante conviviendo con Socket.io: Centro de Control recarga el resumen completo del dia cada 60 s y Operaciones cada 15 s, ademas de los eventos de socket ya suscritos | `apps/divoc-ops/src/pages/CentroControl.tsx:257-260`; `apps/divoc-ops/src/pages/Operaciones.tsx:34-38` | Usar el polling solo como fallback cuando `socket.connected === false` (el estado `live` ya se calcula en `Operaciones.tsx:17,43-44`) | S |

---

## 9. Consistencia de copy/tono

`divoc-ops` debe usar **"usted"** formal (`ui-context.md:127-129`, y confirmado por la metodologia). La mayoria del copy cumple y esta bien redactado: "Ingrese sus credenciales para continuar", "Capture el nombre del pasajero antes de agregarlo al servicio", "Agregue los pasajeros antes de construir los tramos", "Seleccione el resultado…", "Despues de emitirla solo podra cancelarse y reemitirse", "dar seguimiento de cobranza". El tono es profesional y sin jerga.

Las desviaciones son sistematicas en un lugar concreto: **los estados vacios y los mensajes de validacion de las paginas de catalogo** se escribieron en tuteo, mientras que los flujos principales usan usted. Es inconsistencia interna, no un cambio de criterio.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-097 | Medium | 12 cadenas en tuteo ("Agrega", "Selecciona", "Escribe", "Registra", "ajusta", "presiona") en una app cuyo tono documentado es "usted"; conviven con imperativos formales correctos en los mismos archivos | `apps/divoc-ops/src/pages/Choferes.tsx:249`; `Clientes.tsx:611`; `Pasajeros.tsx:368`; `Flotilla.tsx:509`; `Facturacion.tsx:131`; `NuevaReservacion.tsx:270,334`; `Patrimonial.tsx:225,668`; `Reportes.tsx:117,120,414`; `Reservaciones.tsx:1917` | Reescribir a "Agregue", "Seleccione", "Escriba", "Registre", "ajuste", "presione" | XS |
| UX-098 | Medium | Tecnicismos en ingles visibles al usuario final, cuando el spec limita el ingles a identificadores de codigo: "Offline", "Polling", "No-show", "merge" | `apps/divoc-ops/src/pages/Dashboard.tsx:111`; `apps/divoc-ops/src/pages/Operaciones.tsx:125`; `apps/divoc-ops/src/pages/CentroControl.tsx:26`; `apps/divoc-ops/src/pages/Reservaciones.tsx:304` | "Sin conexion", "Actualizacion periodica", "No se presento", "fusion" | XS |
| UX-099 | Low | El mismo estado se nombra distinto segun la pantalla: "En curso"/"En servicio", "Completada"/"Finalizado", "Asignada"/"Asignado", "No se presento"/"No presento"/"No-show" | `apps/divoc-ops/src/components/ui/StatusBadge.tsx:2-9`; `apps/divoc-ops/src/pages/Reservaciones.tsx:85-89`; `apps/divoc-ops/src/pages/CentroControl.tsx:24-27` | Se resuelve con el diccionario unico de UX-082 | XS |

---

## Resumen

### Hallazgos por severidad

| Severidad | Cantidad | Equivalente P1/P2/P3 | IDs |
|---|---|---|---|
| **Critical** | 1 | P1 | UX-058 |
| **High** | 15 | P1 | UX-050, UX-051, UX-053, UX-059, UX-060, UX-061, UX-062, UX-063, UX-071, UX-072, UX-079, UX-080, UX-084, UX-085, UX-093 |
| **Medium** | 27 | P2 | UX-052, UX-054, UX-055, UX-056, UX-064, UX-065, UX-066, UX-068, UX-069, UX-073, UX-074, UX-075, UX-076, UX-077, UX-081, UX-082, UX-083, UX-086, UX-087, UX-089, UX-090, UX-091, UX-094, UX-095, UX-096, UX-097, UX-098 |
| **Low** | 7 | P3 | UX-057, UX-067, UX-070, UX-078, UX-088, UX-092, UX-099 |
| **Total** | **50** | | UX-050 a UX-099 (rango agotado) |

Mapeo a la escala de `13-registro-defectos.md`: **P1 = 16** (1 Critical + 15 High), **P2 = 27**, **P3 = 7**.

### Distribucion por dimension

| Dimension | Hallazgos | Peso |
|---|---|---|
| 1. Heuristica | 8 | Alto (consistencia de estado, prevencion de errores, manejo de sesion) |
| 2. Accesibilidad WCAG AA | 10 | **Critico** — bloquea `HITO_3_CHECKLIST.md:116` |
| 3. Responsive/layout | 3 | Bajo (sin breakpoints custom, desktop-first coherente con el spec) |
| 4. Consistencia visual | 8 | Alto (tipografia divergente del spec en ambos sentidos) |
| 5. Reutilizacion | 5 | Alto (deuda de duplicacion a 6 anos de soporte) |
| 6. Formularios | 5 | Alto (regla de `code-standards.md` incumplida al 100%) |
| 7. Estados carga/error/vacio | 4 | Bajo — es la dimension mejor resuelta |
| 8. Performance | 4 | Medio-alto (evidencia dura de bundle) |
| 9. Copy/tono | 3 | Bajo (correcciones triviales) |

### Los 3 hallazgos de mayor impacto

1. **UX-058** — `text-slate-400` (2.56:1) es el token de texto secundario de toda la app con 266 usos. Junto con UX-059, UX-060 y UX-061, la accesibilidad AA de `divoc-ops` no se puede certificar hoy; es el bloqueo directo del item pendiente del Hito 3.
2. **UX-084** — Ningun formulario usa RHF+Zod pese a que `code-standards.md:69` lo exige; las dependencias ni siquiera estan instaladas. Es la unica violacion de estandar propio que atraviesa las 14 rutas.
3. **UX-093** — Cero code-splitting: ~1,227 KB de JS en la carga inicial, con Leaflet y Recharts descargados por usuarios que nunca visitan esas rutas. Confirmado con `vite build` real.

---

## Temas para escalacion

Los siguientes puntos requieren una decision de Daniel (o de Daniel con Janeth) y no deben resolverse de forma autonoma por un agente.

| Tema | Por que no es autonomo | Opciones | Recomendacion |
|---|---|---|---|
| **Playfair Display en `divoc-ops`** (UX-071) | Es una decision de identidad visual, no un bug. La fuente esta activa en el titulo de toda pagina, modal y drawer — retirarla cambia el aspecto de la app completa. Ademas `ui-context.md:15-18` marca la paleta y el kit de marca como **pendientes de entrega por Janeth**, asi que la fuente de verdad tipografica podria cambiar de todas formas | (a) Retirar Playfair de ops y usar Inter 700, alineado al spec y al criterio ya escrito para drivoc; (b) conservarla y documentar la excepcion en `ui-context.md`; (c) esperar el kit de marca definitivo antes de tocar nada | (a) para consistencia con el spec vigente, salvo que el kit de marca de Janeth introduzca una serif oficial. En cualquier escenario, eliminar la definicion duplicada de `index.css:20` es seguro |
| **Adopcion de React Hook Form + Zod resolver** (UX-084) | Instalar `react-hook-form` y `@hookform/resolvers` son dependencias nuevas, y `CLAUDE.md` exige autorizacion explicita antes de instalar nada. Ademas afectaria a los 5 frontends por coherencia, no solo a ops | (a) Instalar RHF+resolvers (ambas MIT) y migrar formularios por prioridad; (b) generalizar el patron `safeParse` manual que ya funciona en `Reservaciones.tsx:781` y corregir `code-standards.md:69` para reflejar la practica real; (c) dejarlo como esta y registrar la desviacion | (b) es la de menor riesgo y ya tiene una implementacion de referencia funcionando en la app; (a) es la correcta si se prioriza el estandar escrito. Lo que no es aceptable es (c) sin registro |
| **Tabla de status badges de `ui-context.md` desactualizada** (UX-073) | El documento de diseno prescribe colores derivados de un tema oscuro (`text-amber-400 bg-amber-400/10`) que sobre el fondo blanco que el mismo documento exige dan **1.67:1 a 2.77:1** — inaplicables. Corregir el documento de contexto compartido afecta a los 5 agentes de auditoria y a las otras apps | (a) Actualizar `ui-context.md:74-84` a la escala 100/800 real y verificada; (b) mantener el spec y marcarlo como aspiracional | (a). La implementacion actual es correcta; el documento es el que esta mal |
| **Contradiccion entre `ui-context.md` y `code-standards.md` sobre el tema de `divochub.com`** | `ui-context.md:57` dice **"Light only"** y `code-standards.md:80` dice **"Dark mode (divochub.com) is the only theme — no toggle, no light variant to maintain"**. Son afirmaciones opuestas sobre la misma app en dos documentos normativos. El codigo implementa tema claro | (a) Corregir `code-standards.md:80` para que diga light; (b) corregir `ui-context.md` | (a). El codigo y `ui-context.md` coinciden en claro; `code-standards.md:80` parece un residuo de una decision anterior |
| **Promocion de componentes locales a `@divoc/ui`** (UX-081, UX-079) | Cambiar el contrato de `packages/ui` afecta a `cdivoc-web` y `midivoc-client` simultaneamente; corresponde a la Fase 2 de reconciliacion cross-app, no a esta auditoria por app | Definir en Fase 2 el orden de promocion tras cruzar los 5 documentos | Sin recomendacion forzada aqui; queda para la reconciliacion |
| **Rango de IDs agotado** | Esta auditoria consume `UX-050` a `UX-099` completo (50 hallazgos). Una ronda 2 sobre `divoc-ops` no tiene IDs disponibles bajo la convencion de `00-metodologia.md:96-104` | (a) Ampliar el bloque de `divoc-ops` con un rango secundario; (b) usar sufijos (`UX-058a`); (c) renumerar en Fase 2 | (a), asignando un bloque secundario explicito en la metodologia antes de una ronda 2 |
