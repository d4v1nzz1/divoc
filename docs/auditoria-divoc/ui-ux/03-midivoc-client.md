# 03 - midivoc-client - Auditoria UI/UX

**App:** `apps/midivoc-client` — portal corporativo B2B (midivoc.com).
**Audiencia:** clientes corporativos de pago que se autoservicio: consultan saldo, historial de servicios y solicitan traslados.
**Fecha:** 2026-08-05.
**Rama:** `audit/divoc-production-readiness`.
**Commit auditado:** `df32c24` (`docs(audit): add backend/infra production-readiness audit`).
**Alcance:** `apps/midivoc-client/src/` — 8 rutas (Login, Dashboard, MisServicios, DetalleServicio, EstadoCuenta, SolicitarServicio, Pasajeros, MiEmpresa), `components/AppShell.tsx`, `components/ProtectedRoute.tsx`, `contexts/AuthContext.tsx`, `lib/api.ts`, `types.ts`, `tailwind.config.ts`, `index.html`, `vite.config.ts`. 2,312 lineas de TS/TSX.
**Metodo:** lectura de codigo, calculo manual de contraste desde los hex de los tokens, `npx vite build` para tamano de bundle. Sin axe-core / Lighthouse / Playwright (ver `00-metodologia.md` seccion 6).
**Rango de IDs:** UX-100 a UX-149. Usados: UX-100 a UX-147. Disponibles: UX-148, UX-149.

**Nota previa importante:** esta app **no tiene seccion en `divoc-adn/ui-context.md`**. La dimension 4 se evalua contra "sin cobertura documental" y no contra un estandar inexistente. Al final del documento se incluye una **propuesta de seccion** redactada a partir de lo que la app ya hace hoy.

---

## 1. Evaluacion heuristica

**Visibilidad del estado del sistema (H1).** Cubierta razonablemente: hay spinners y skeletons en las 5 vistas con datos asincronos, badges de estatus, y `EstadoCuenta` incluso refresca al volver la pestana a foco (`EstadoCuenta.tsx:130-134`). El punto ciego es la sesion: cuando el refresh token falla, `api.ts:29,33` lanza `UNAUTHORIZED` pero `AuthContext` solo valida la sesion al montar (`AuthContext.tsx:18-27`), asi que el usuario se queda con la shell renderizada y paginas que muestran la palabra "UNAUTHORIZED" como si fuera un mensaje de negocio.

**Correspondencia con el mundo real (H2).** `DetalleServicio.tsx:69` imprime `{segment.status}` sin traducir: el cliente corporativo ve literalmente `in_progress`, `no_show`, `assigned`. Es el unico lugar de la app donde se filtra vocabulario de base de datos, y esta en la vista de detalle de un servicio facturable.

**Control y libertad del usuario (H3).** El hallazgo mas serio de esta dimension esta en `SolicitarServicio`. Los tres pasos son render condicional (`SolicitarServicio.tsx:268`, `:329`, `:393`), y `ItineraryBuilder` no acepta segmentos iniciales — `useItineraryBuilder.ts:11-14` arranca siempre en `{}`. Consecuencia verificada: pulsar "Editar pasajeros" (`:360`), la pestana "Pasajeros" (`:246`) o "Volver a tramos" desde la revision (`:438`) desmonta el builder y **borra todo el itinerario construido**, mientras el estado `segments` del padre lo conserva y la pestana "Revisión" sigue habilitada. Un cliente que armo un itinerario de varios dias y varios tramos pierde el trabajo sin aviso ni confirmacion.

**Consistencia y estandares (H4).** Tres semanticas de navegacion conviven en el mismo stepper: "Pasajeros" navega libre, "Itinerario" valida antes de navegar (`goToItinerary`), "Revisión" se deshabilita. Ninguno lleva `aria-current`. En listados, `Pasajeros` tiene busqueda y filtro de estado (`Pasajeros.tsx:250-269`) y `MisServicios` no tiene ninguno (`MisServicios.tsx:25-31`), pese a ser la lista que mas crece con el tiempo.

**Prevencion de errores (H5).** La accion destructiva "Archivar" usa el `confirm()` nativo del navegador (`Pasajeros.tsx:238`), no estilizable y ajeno al lenguaje visual del resto de la app, que si tiene modales propios.

**Reconocimiento antes que recuerdo (H6) / claridad financiera.** `EstadoCuenta` es la vista critica de confianza y tiene dos huecos concretos:
- La tabla de facturas muestra `Importe` y `Pagado` pero **no `Saldo`** (`EstadoCuenta.tsx:214-219`). El cliente debe restar mentalmente factura por factura, o abrir el modal, para saber cuanto debe de cada una. `InvoiceDetail` si trae `balance` (`types.ts:40`) — solo la vista de lista no lo expone.
- El requisito de `project-overview.md` es que la **antiguedad de saldos sea prominente**. Hoy hay un total unico "Vencido" y un sufijo `+Nd` por fila, pero **no hay buckets de antiguedad** (corriente / 1-30 / 31-60 / 61-90 / +90), que es lo que un area de cuentas por pagar entiende por "aging". Con 30 facturas el cliente no puede distinguir 3 dias de mora de 120.

**Ayuda y documentacion (H10).** No existe ningun punto de contacto accionable dentro de la app. `Login.tsx:114` y `MiEmpresa.tsx:84` dicen "contacte a su ejecutivo DIVOC" sin telefono, correo ni enlace. Para un portal B2B donde la alternativa del usuario es llamar, esto obliga a salir del producto para resolver cualquier duda.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-100 | High | Volver a un paso anterior en "Solicitar servicio" borra el itinerario completo: `ItineraryBuilder` se desmonta y no recibe segmentos iniciales. La pestaña "Revisión" queda habilitada apuntando a datos que el builder ya no muestra | `apps/midivoc-client/src/pages/SolicitarServicio.tsx:329,360,438` · `packages/ui/src/itinerary/useItineraryBuilder.ts:11-14` | Añadir prop `initialSegments`/`initialRange` a `ItineraryBuilder` y sembrarla desde `segments`, o mantener el builder montado con `hidden` en vez de render condicional | M |
| UX-101 | High | Sesión expirada sin manejo global: tras fallar el refresh la shell sigue renderizada y las páginas muestran el literal "UNAUTHORIZED"; solo se valida la sesión al montar `AuthProvider` | `apps/midivoc-client/src/lib/api.ts:29,33` · `apps/midivoc-client/src/contexts/AuthContext.tsx:18-27` | Emitir un evento global (o exponer un callback en `api`) que limpie el usuario y redirija a `/login` con mensaje "Su sesión expiró" | M |
| UX-102 | High | El detalle de servicio muestra el estatus crudo de base de datos al cliente (`in_progress`, `no_show`, `assigned`) | `apps/midivoc-client/src/pages/DetalleServicio.tsx:69` | Mapear con un diccionario compartido de etiquetas en español (ver UX-130) | XS |
| UX-103 | Medium | La tabla de facturas no expone el saldo por factura; solo importe y pagado. El dato existe en `InvoiceDetail.balance` pero solo dentro del modal | `apps/midivoc-client/src/pages/EstadoCuenta.tsx:214-219,241-242` · `apps/midivoc-client/src/types.ts:40` | Añadir columna "Saldo" a la lista (requiere exponer `balance` también en el listado del endpoint `/client/me/statement`) | S |
| UX-104 | Medium | No hay antigüedad de saldos por tramos (corriente / 1-30 / 31-60 / 61-90 / +90), pese a que `project-overview.md` la pide prominente. Solo hay un total "Vencido" y un `+Nd` por fila | `apps/midivoc-client/src/pages/EstadoCuenta.tsx:162-175,232-239` | Añadir una fila de buckets de antigüedad sobre la tabla, con importe y conteo por bucket, y permitir filtrar la tabla al hacer clic | M |
| UX-105 | Medium | No hay punto de contacto accionable dentro de la app; "contacte a su ejecutivo DIVOC" aparece sin teléfono, correo ni enlace | `apps/midivoc-client/src/pages/Login.tsx:114` · `apps/midivoc-client/src/pages/MiEmpresa.tsx:84` | Añadir datos del ejecutivo asignado en "Mi empresa" (`tel:` / `mailto:`) y un enlace de ayuda persistente en el shell | S |
| UX-106 | Medium | La acción destructiva "Archivar pasajero" usa `confirm()` nativo, inconsistente con los modales propios de la app y no estilizable | `apps/midivoc-client/src/pages/Pasajeros.tsx:238` | Reemplazar por un modal de confirmación propio que nombre al pasajero y explique que se puede reactivar | S |
| UX-107 | Medium | "Mis servicios" no tiene búsqueda ni filtros (por folio, fecha o estado financiero), a diferencia de "Pasajeros" que sí los tiene | `apps/midivoc-client/src/pages/MisServicios.tsx:25-31` vs `apps/midivoc-client/src/pages/Pasajeros.tsx:250-269` | Añadir búsqueda por folio/pasajero y filtro por rango de fechas y estado de la nota | M |
| UX-108 | Medium | El stepper mezcla tres semánticas de navegación (libre / validada / deshabilitada) sin `aria-current`, y "Revisión" permanece habilitada aunque el builder haya quedado vacío | `apps/midivoc-client/src/pages/SolicitarServicio.tsx:245-258` | Unificar a un stepper con `aria-current="step"`, pasos futuros deshabilitados y pasos pasados libremente navegables | S |

---

## 2. Accesibilidad WCAG 2.1 AA

### 2.1 Contraste calculado

Ratios calculados manualmente (fórmula WCAG 2.1 de luminancia relativa) desde los hex reales de `tailwind.config.ts` y de la paleta por defecto de Tailwind 3 que la app usa. Umbrales AA: **4.5:1** texto normal, **3:1** texto grande (≥18.66px bold o ≥24px) e indicadores no textuales.

| Combinación | Hex | Sobre | Ratio | AA normal | AA grande/UI |
|---|---|---|---|---|---|
| `divoc-navy` | `#0B1B2B` | `#FFFFFF` | **17.41:1** | ✅ | ✅ |
| `divoc-navy` | `#0B1B2B` | `gray-50` `#F9FAFB` | **16.66:1** | ✅ | ✅ |
| `divoc-ink` | `#0F172A` | `#FFFFFF` | **17.86:1** | ✅ | ✅ |
| `divoc-gold` texto | `#C9A961` | `#FFFFFF` | **2.25:1** | ❌ | ❌ |
| `divoc-gold` texto | `#C9A961` | `divoc-navy` | **7.74:1** | ✅ | ✅ |
| `divoc-navy` sobre `bg-divoc-gold` | — | `#C9A961` | **7.74:1** | ✅ | ✅ |
| `text-gray-400` | `#9CA3AF` | `#FFFFFF` | **2.54:1** | ❌ | ❌ |
| `text-gray-500` | `#6B7280` | `#FFFFFF` | **4.83:1** | ✅ | ✅ |
| `text-gray-500` | `#6B7280` | `gray-50` | **4.63:1** | ✅ | ✅ |
| `text-slate-400` | `#94A3B8` | `#FFFFFF` | **2.56:1** | ❌ | ❌ |
| `placeholder-slate-300` | `#CBD5E1` | `#FFFFFF` | **1.48:1** | ❌ | ❌ |
| `text-red-400` | `#F87171` | `#FFFFFF` | **2.77:1** | ❌ | ❌ |
| `text-red-500` | `#EF4444` | `#FFFFFF` | **3.76:1** | ❌ | ✅ |
| `text-red-600` | `#DC2626` | `#FFFFFF` | **4.83:1** | ✅ | ✅ |
| `text-green-600` | `#16A34A` | `#FFFFFF` | **3.30:1** | ❌ | ✅ |
| `text-amber-600` | `#D97706` | `#FFFFFF` | **3.19:1** | ❌ | ✅ |
| `text-blue-600` (ad-hoc) | `#2563EB` | `#FFFFFF` | **5.17:1** | ✅ | ✅ |
| `divoc-electric` (ausente aquí) | `#1565C0` | `#FFFFFF` | **5.75:1** | ✅ | ✅ |
| Anillo de foco `ring-divoc-gold/40` (mezcla efectiva `#E9DCC0`) | — | `#FFFFFF` | **1.36:1** | — | ❌ (SC 1.4.11) |
| `text-white/70` (Login) | mezcla `#B8BFC5` | `divoc-navy-2` `#13293D` | **8.00:1** | ✅ | ✅ |
| `text-white/40` (Login) | mezcla `#717F8B` | `divoc-navy-2` | **3.62:1** | ❌ | ✅ |
| `text-white/20` (Login) | mezcla `#42545F` | `divoc-navy-2` | **1.90:1** | ❌ | ❌ |

**Lectura de la tabla.** Los tokens de marca están bien elegidos *en su rol correcto*: navy sobre blanco es excelente (17.41:1) y gold sobre navy también (7.74:1). El problema no son los tokens sino **cómo se aplica el gold**: usarlo como color de texto/enlace sobre blanco lo lleva a 2.25:1, casi la mitad del mínimo. Y `text-gray-400` (2.54:1) es la clase de texto secundaria por defecto de la app: **65 ocurrencias en 9 archivos**, incluidas *todas* las etiquetas de las tarjetas KPI del estado de cuenta (20 usos solo en `EstadoCuenta.tsx`). Es decir, en la pantalla financiera el texto que dice *qué significa cada cifra* es el menos legible de la vista.

Especialmente grave por el objetivo del producto: los tres indicadores que comunican mora — `text-red-400` del `+Nd` y el icono de alerta (2.77:1), la píldora `text-red-500 bg-red-50` (3.76:1) y `text-amber-600 bg-amber-50` (3.19:1) — están **todos por debajo de 4.5:1 en tamaño `text-xs`**. La señal de riesgo financiero es la peor renderizada de la pantalla.

### 2.2 Zonas táctiles

Mínimo AA/AAA de referencia: 44×44 px.

- `Login.tsx:83-92` — botón mostrar/ocultar contraseña: icono `w-4 h-4` en posición absoluta, **sin padding → ~16×16 px**.
- `AppShell.tsx:94` — botón hamburguesa: `<Menu className="w-5 h-5"/>` sin padding → **20×20 px**. Mismo caso el cierre del drawer en `:78`.
- `Pasajeros.tsx:308-315` — botones Editar/Archivar: `w-8 h-8` → **32×32 px**.
- `MisServicios.tsx:88,90` — paginación "← Anterior" / "Siguiente →": solo texto, sin padding vertical → alto efectivo ~20 px.
- `EstadoCuenta.tsx:252` — "Ver detalle": `text-xs` sin padding.

Único caso correcto: el cierre del modal de factura, `p-2` + icono `h-5 w-5` = 36×36 (aún por debajo, pero cerca).

### 2.3 Semántica, ARIA y teclado

Positivo: `<html lang="es">` correcto (`index.html:2`); el shell usa `<aside>`, `<nav>`, `<header>`, `<main>` (`AppShell.tsx:48,53,93,98`); el modal de factura sí declara `role="dialog" aria-modal="true" aria-label` y cierra con Escape (`EstadoCuenta.tsx:27-35`); el toggle de contraseña tiene `aria-label` + `aria-pressed` (`Login.tsx:86-87`); `Pasajeros` usa un componente `Field` con `htmlFor`/`id` reales (`Pasajeros.tsx:43-51`).

Negativo:
- El **segundo modal** de la app (`PassengerModal`, `Pasajeros.tsx:111-206`) no tiene nada de eso: sin `role`, sin `aria-modal`, sin cierre con Escape, sin trampa de foco, sin devolución de foco al cerrar. Dos modales, dos niveles de accesibilidad.
- **Ningún** mensaje de error se anuncia: no hay `role="alert"` ni `aria-live` en `Login.tsx:96-101`, `SolicitarServicio.tsx:261-266`, `Pasajeros.tsx:188-193` ni `EstadoCuenta.tsx:141-146`. Un usuario de lector de pantalla que falla el login no recibe ninguna notificación.
- `focus:outline-none` aparece 6 veces y siempre se sustituye por `focus:ring-2 focus:ring-divoc-gold/40`, que da **1.36:1** — es decir, se elimina el indicador nativo y se reemplaza por uno invisible. No hay ni una sola aparición de `focus-visible` en toda la app.
- Las filas de facturas son controles improvisados: `<tr tabIndex={0} onClick onKeyDown>` sin `role="button"`, con `Space` sin `preventDefault()` (la página hace scroll al activar) y con un `<button>` anidado dentro de la fila clicable (`EstadoCuenta.tsx:227,251-253`).
- `index.html:7` fija un `<title>` único para las 8 rutas; no hay actualización por ruta ni enlace "saltar al contenido". La hamburguesa carece de `aria-label`, `aria-expanded` y `aria-controls`.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-109 | Critical | `divoc-gold` (`#C9A961`) usado como color de texto/enlace sobre blanco da **2.25:1** (mínimo 4.5:1). Afecta acciones primarias: "Ver detalle" de factura, descargas PDF/XML, "Ver todos", "Solicitar un servicio →" | `apps/midivoc-client/src/pages/EstadoCuenta.tsx:73,74,252` · `apps/midivoc-client/src/pages/Dashboard.tsx:97,109` | Definir un token `divoc-gold-ink` oscurecido (p. ej. `#7A6428`, ≈5.6:1) para texto sobre claro y reservar `divoc-gold` para fondos, iconografía decorativa y texto sobre navy | S |
| UX-110 | High | `text-gray-400` (**2.54:1**) es la clase secundaria por defecto: **65 usos en 9 archivos**, incluidas todas las etiquetas de las tarjetas KPI del estado de cuenta (20 usos en ese archivo) | `apps/midivoc-client/src/pages/EstadoCuenta.tsx:60,171,180,183,190,207,214-219` · `apps/midivoc-client/src/pages/MiEmpresa.tsx:11,52,61,67,77,83` (65 ocurrencias totales) | Sustituir por `text-gray-500` (4.83:1) en todo texto informativo; dejar `gray-400` solo para iconografía decorativa | M |
| UX-111 | High | Los indicadores de mora son el texto peor contrastado de la vista financiera: `text-red-400` **2.77:1** (icono + `+Nd`), píldora `text-red-500` **3.76:1**, píldora `text-amber-600` **3.19:1**, todos en `text-xs` | `apps/midivoc-client/src/pages/EstadoCuenta.tsx:234,238,246,247` | Subir a `red-600`/`amber-700` sobre los fondos `-50`, y no depender solo del color: mantener el icono + etiqueta textual explícita | S |
| UX-112 | High | Áreas táctiles por debajo de 44×44: toggle de contraseña ~16×16, hamburguesa y cierre del drawer 20×20, acciones de fila 32×32, paginación solo texto | `apps/midivoc-client/src/pages/Login.tsx:83-92` · `apps/midivoc-client/src/components/AppShell.tsx:78,94` · `apps/midivoc-client/src/pages/Pasajeros.tsx:308,312` · `apps/midivoc-client/src/pages/MisServicios.tsx:88,90` | Añadir `p-2.5`/`min-h-11 min-w-11` a todos los botones-icono y padding a los de paginación | S |
| UX-113 | High | `PassengerModal` no tiene `role="dialog"`, `aria-modal`, cierre con Escape, trampa de foco ni devolución de foco — a diferencia del modal de factura, que sí los tiene | `apps/midivoc-client/src/pages/Pasajeros.tsx:111-206` vs `apps/midivoc-client/src/pages/EstadoCuenta.tsx:27-35` | Extraer un `Modal` compartido a `@divoc/ui` con el comportamiento del modal de factura y usarlo en ambos (ver UX-131) | S |
| UX-114 | Medium | El indicador de foco es efectivamente invisible: `focus:outline-none` + `focus:ring-divoc-gold/40` = **1.36:1** sobre blanco (SC 1.4.11 exige 3:1). Cero apariciones de `focus-visible` en la app | `apps/midivoc-client/src/pages/Login.tsx:68,81` · `apps/midivoc-client/src/pages/Pasajeros.tsx:54,256,260` · `apps/midivoc-client/src/pages/SolicitarServicio.tsx:232` | Usar `focus-visible:ring-2 focus-visible:ring-divoc-navy focus-visible:ring-offset-2` (navy da 17.41:1) y aplicarlo también a botones y enlaces | S |
| UX-115 | Medium | Ningún contenedor de error tiene `role="alert"` ni `aria-live`; los fallos de login, de validación y de carga no se anuncian a lectores de pantalla | `apps/midivoc-client/src/pages/Login.tsx:96-101` · `apps/midivoc-client/src/pages/SolicitarServicio.tsx:261-266` · `apps/midivoc-client/src/pages/Pasajeros.tsx:188-193` · `apps/midivoc-client/src/pages/EstadoCuenta.tsx:141-146` | Añadir `role="alert"` (errores) y `aria-live="polite"` (estados de carga) | S |
| UX-116 | Medium | Filas de factura como controles improvisados: `<tr tabIndex={0}>` sin `role`, `Space` sin `preventDefault()` (la página hace scroll), y un `<button>` anidado dentro de la fila clicable | `apps/midivoc-client/src/pages/EstadoCuenta.tsx:227,251-253` | Dejar la fila no interactiva y que el único control accesible sea el botón "Ver detalle" (con área táctil adecuada), o convertir la primera celda en un `<button>` que abarque el folio | S |
| UX-117 | Medium | Texto por debajo del mínimo en superficies oscuras y placeholders: `text-white/40` **3.62:1** (tagline), `text-white/20` **1.90:1** (aviso de copyright), `placeholder-slate-300` **1.48:1** en el formulario de solicitud | `apps/midivoc-client/src/pages/Login.tsx:40,48` · `apps/midivoc-client/src/pages/SolicitarServicio.tsx:232` | Subir a `text-white/60` mínimo y `placeholder-slate-500` | XS |
| UX-118 | Medium | `<title>` único para las 8 rutas, sin enlace "saltar al contenido", y la hamburguesa sin `aria-label`/`aria-expanded`/`aria-controls` | `apps/midivoc-client/index.html:7` · `apps/midivoc-client/src/components/AppShell.tsx:78,94` | Actualizar `document.title` por ruta, añadir skip-link antes del `<aside>` y completar el ARIA del botón de menú | S |
| UX-119 | Low | Los campos de `SolicitarServicio` usan `<label><span>` con etiquetado implícito y sin `id`, distinto del patrón `Field` con `htmlFor` de `Pasajeros`; el asterisco de obligatorio es texto suelto sin `aria-required` | `apps/midivoc-client/src/pages/SolicitarServicio.tsx:273-294` vs `apps/midivoc-client/src/pages/Pasajeros.tsx:43-51` | Unificar al patrón `Field` con `htmlFor`/`id` explícitos y `aria-required` | XS |

---

## 3. Consistencia responsive/layout

Breakpoints usados (conteo real sobre `apps/midivoc-client/src/`): **`sm:` 12 veces, `lg:` 11 veces, `md:` 2 veces**. Ningún breakpoint custom en `tailwind.config.ts` — la app usa los defaults de Tailwind, lo cual es correcto y no hay nada que documentar en ese frente.

El dato relevante es la distribución: **`md:` (768px) se usa exactamente dos veces**, ambas en `EstadoCuenta.tsx` (`:51` y `:162`). El resto del layout salta de `sm` (640px) a `lg` (1024px), lo que deja el rango de tablet (768–1023px) recibiendo layout de móvil: sidebar oculta y drawer hamburguesa, `SolicitarServicio` en columna única, `Dashboard` con KPIs ya en 3 columnas desde `sm`.

El salto peor calibrado es el grid de KPIs del estado de cuenta: `grid-cols-2 md:grid-cols-5` (`EstadoCuenta.tsx:162`). A 768px son cinco columnas de ~140px conteniendo importes en formato `$1,234,567.00` a `text-xl font-bold`; el valor se parte o se desborda de la tarjeta antes de llegar a `lg`. No hay escalón intermedio de 3 columnas.

Ambas tablas (7 columnas en facturas, 6 en pasajeros) se resuelven únicamente con `overflow-x-auto`, sin columna fija ni vista de tarjetas en móvil. En un teléfono, leer el estado de una factura exige desplazamiento horizontal perdiendo de vista el folio.

Positivo: el contenedor principal `max-w-5xl mx-auto` (`AppShell.tsx:98`) evita líneas de texto excesivamente largas en monitores anchos, y `min-w-0` + `truncate` están aplicados consistentemente donde hay direcciones largas (`MisServicios.tsx:58,69`, `SolicitarServicio.tsx:312,418`).

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-120 | Medium | Grid de KPIs del estado de cuenta salta de 2 a 5 columnas sin escalón intermedio; a 768px cinco importes en `text-xl font-bold` no caben en columnas de ~140px | `apps/midivoc-client/src/pages/EstadoCuenta.tsx:162` | `grid-cols-2 sm:grid-cols-3 xl:grid-cols-5` y reducir a `text-lg` en el rango intermedio | XS |
| UX-121 | Medium | El rango tablet (768–1023px) queda sin tratamiento: solo 2 usos de `md:` en toda la app y la sidebar aparece únicamente desde `lg` | `apps/midivoc-client/src/components/AppShell.tsx:48` · conteo `sm:`=12, `md:`=2, `lg:`=11 en `src/` | Definir explícitamente el comportamiento tablet: sidebar colapsada a iconos desde `md`, o documentar que el drawer es intencional hasta 1024px | S |
| UX-122 | Medium | Tablas de 7 y 6 columnas resueltas solo con `overflow-x-auto`, sin columna fija ni vista de tarjetas móvil; se pierde el folio al desplazarse | `apps/midivoc-client/src/pages/EstadoCuenta.tsx:210-258` · `apps/midivoc-client/src/pages/Pasajeros.tsx:272-321` | Vista de tarjetas apiladas bajo `md`, o `sticky left-0` en la columna de folio/nombre | M |
| UX-123 | Low | El drawer móvil usa `w-72` (288px); en viewports de 320px deja solo 32px de backdrop para cerrar tocando fuera | `apps/midivoc-client/src/components/AppShell.tsx:75` | `w-72 max-w-[85%]` | XS |

---

## 4. Consistencia visual contra `ui-context.md`

> **Estado: sin cobertura en `divoc-adn/ui-context.md`.** El archivo documenta únicamente tres frontends — `cdivoc.com`, `divochub.com` y `drivoc.com`. `midivoc.com` no tiene sección. No existe fuente de verdad de diseño contra la cual comparar esta app, por lo que **no se marcan "desviaciones" respecto a un estándar inexistente**; lo que sigue son inconsistencias *internas* y contra las otras apps del monorepo, con evidencia.

**Tokens.** Confirmado por lectura de los cinco `tailwind.config.ts`: `apps/midivoc-client/tailwind.config.ts:7-15` define 7 colores (`divoc-navy`, `-navy-2`, `-navy-3`, `-gold`, `-gold-2`, `-sand`, `-ink`) con exactamente los mismos hex que `cdivoc-web` y `divoc-ops`. La diferencia es una sola: **`divoc-electric: '#1565C0'` está presente en `cdivoc-web` y `divoc-ops` y ausente aquí**. Y la app sí usa azul, en 5 lugares, tomándolo de la escala por defecto de Tailwind: `bg-blue-50` + `text-blue-500` en la tarjeta de saldo (`Dashboard.tsx:59-60`), badge `confirmed` (`Dashboard.tsx:13`), KPI "Por facturar" (`EstadoCuenta.tsx:168`), badge de tramos y tono "cotización" (`MisServicios.tsx:53,61`). Es decir: el acento azul existe de facto pero como valor ad-hoc de Tailwind en vez de token de marca. Dato adicional para la decisión: `divoc-electric` (5.75:1) contrasta *mejor* que el `blue-600` (5.17:1) que se está usando en su lugar.

**Hardcoded hex.** `grep -rn "#[0-9a-fA-F]{3,6}"` sobre `apps/midivoc-client/src/`, `index.html` y `tailwind.config.ts` devuelve **7 coincidencias, todas dentro de `tailwind.config.ts:8-14`**, que es exactamente donde deben estar. **Cero hex hardcodeados en componentes** — la regla de `code-standards.md` ("No hardcoded hex values") se cumple. Es el punto más limpio de la app.

**Tipografía.** `tailwind.config.ts:16-19` define `font-display: Playfair Display` y `font-sans: Inter`. `index.html:10` carga desde Google Fonts **Playfair en 2 pesos + Inter en 5 pesos**. Pero `font-display` se usa **4 veces en toda la app**, todas para la palabra "DIVOC" del logo: `AppShell.tsx:50,77,95` y `Login.tsx:39`. Nada más usa la serif. Es notable que `ui-context.md` excluye Playfair explícitamente en `drivoc.com` con el argumento "este es un tool, no un sitio de marketing"; el portal corporativo está en la frontera de ese criterio y no hay decisión documentada.

**Paleta neutra dividida.** La app usa dos escalas de grises simultáneamente. Conteo por archivo: `SolicitarServicio.tsx` usa **37 clases `slate-*` y 16 `gray-*`**; los otros 8 archivos usan **exclusivamente `gray-*`** (`EstadoCuenta` 53, `Pasajeros` 42, `Dashboard` 26). Los bordes alternan `gray-100`, `gray-200` y `slate-200` sin regla aparente, y hasta dentro de `SolicitarServicio` conviven ambos (`slate-200` en `:270` y `gray-200` en `:400`). No se puede determinar desde el código si `SolicitarServicio` usa `slate` deliberadamente (por ser la vista más nueva y alinearse con `packages/ui`) o si es deriva; **requiere decisión, no corrección automática**.

**Iconografía.** Lucide React en todas las vistas, stroke-based, consistente con las tres secciones documentadas. Tamaños: `h-3 w-3` a `h-8 w-8`, con `h-4 w-4` como dominante inline y `h-5 w-5` en navegación — coherente con lo que `ui-context.md` prescribe para las otras apps.

**Radios y sombras.** `rounded-xl` para inputs/botones/píldoras, `rounded-2xl` para tarjetas y modales, `rounded-lg` para badges pequeños. Es un patrón consistente en las 8 vistas, pero **un escalón más redondeado** que `divochub.com`, donde `ui-context.md` prescribe `rounded-lg` botones / `rounded-xl` tarjetas / `rounded-2xl` modales. Las sombras `lux` y `gold` están definidas en el config pero **nunca se usan**; la app usa `shadow-sm` y `shadow-2xl` de Tailwind.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-124 | High | La app no tiene sección en `divoc-adn/ui-context.md`: no existe fuente de verdad de diseño para el portal B2B, lo que hace que toda inconsistencia sea indistinguible de una decisión deliberada | `divoc-adn/ui-context.md` (documenta solo cdivoc.com, divochub.com, drivoc.com) | Aprobar y añadir la sección propuesta al final de este documento, tras resolver los puntos marcados como decisión | M |
| UX-125 | Medium | Falta el token `divoc-electric` (`#1565C0`) que sí definen `cdivoc-web` y `divoc-ops`; la app usa la escala `blue-*` por defecto de Tailwind en 5 lugares como acento informativo ad-hoc | `apps/midivoc-client/tailwind.config.ts:7-15` vs `apps/cdivoc-web/tailwind.config.ts` y `apps/divoc-ops/tailwind.config.ts` · usos: `Dashboard.tsx:13,59,60`, `EstadoCuenta.tsx:168`, `MisServicios.tsx:53,61` | Añadir `divoc-electric: '#1565C0'` al config y sustituir los `blue-*` ad-hoc; además mejora el contraste (5.75:1 vs 5.17:1) | S |
| UX-126 | Medium | Se carga la familia Playfair Display completa (2 pesos) para 4 usos, todos el wordmark "DIVOC"; no hay criterio documentado sobre si el portal es "marketing" (usa serif) o "tool" (no la usa, como drivoc.com) | `apps/midivoc-client/index.html:10` · `apps/midivoc-client/tailwind.config.ts:17` · usos en `AppShell.tsx:50,77,95` y `Login.tsx:39` | Decisión de Daniel: mantener la serif como firma de marca del portal, o eliminarla y reducir la carga de fuentes | S |
| UX-127 | Medium | Paleta neutra dividida: `SolicitarServicio.tsx` usa 37 clases `slate-*` frente a 16 `gray-*`, mientras las otras 8 vistas usan `gray-*` exclusivamente; los bordes alternan `gray-100`/`gray-200`/`slate-200` sin regla | `apps/midivoc-client/src/pages/SolicitarServicio.tsx:232,235,245,270,305` vs `apps/midivoc-client/src/pages/Pasajeros.tsx:55,256,266` | Decidir una escala neutra única (probablemente `slate`, por alineación con `packages/ui`) y normalizar. No es corregible automáticamente sin saber cuál es la intención | M |
| UX-128 | Low | La app no define ninguna variable CSS: `index.css` solo aplica utilidades a `body`, mientras `ui-context.md` expresa el sistema de diseño en variables (`--bg-base`, `--text-primary`, etc.). Las sombras `lux` y `gold` del config nunca se usan | `apps/midivoc-client/src/index.css:1-9` · `apps/midivoc-client/tailwind.config.ts:20-23` | Al aprobar la sección de `ui-context.md`, decidir si el contrato es "tokens Tailwind" o "variables CSS" y alinear las 5 apps | S |

---

## 5. Reutilizacion de componentes vs. duplicacion

**Lo que está bien.** La app es un consumidor real de `@divoc/ui`, no un reimplementador. Usa `ItineraryBuilder` con configuración específica del portal (`SolicitarServicio.tsx:3,365-388`: `showEstimates={false}`, `showDaySubtotals={false}`, `segmentModalVariant="opsCompact"`, etiquetas propias) y `ServiceFinancialBreakdown` + `ActionButton` + `PdfButton` (`DetalleServicio.tsx:4,93-113`). No hay una versión local de ninguno de los dos. `LocationAutocomplete` llega indirectamente vía `SegmentFormModal.tsx:167,180`, lo cual es correcto. Contrasta favorablemente con `cdivoc-web`, que sí mantiene su propio `LocationAutocomplete` local (`apps/cdivoc-web/src/components/ui/LocationAutocomplete.tsx`).

**Lo que se duplica.**

*Formateadores.* La función `mxn()` está copiada **cinco veces** con implementación idéntica: `Dashboard.tsx:21-23`, `EstadoCuenta.tsx:7-9`, `MisServicios.tsx:7-8`, `DetalleServicio.tsx:8-9`, y en línea dentro de `MiEmpresa.tsx:71`. El formateador de fecha se repite en al menos tres variantes distintas (`Dashboard.tsx:18-20` con hora, `EstadoCuenta.tsx:13-15` sin hora, `MisServicios.tsx:68` con `toLocaleDateString` desnudo), lo que produce tres formatos de fecha visibles distintos en la misma app.

*Diccionarios de estatus.* `Dashboard.tsx:8-16` declara `STATUS_LABEL` y `STATUS_CLASS` localmente. `packages/shared-types` ya exporta `OPERATIONAL_STATUS_LABELS` (`index.ts:52`), `INVOICE_STATUS_LABELS` (`:1329`) y otros. **Ojo:** el mapa local usa el ciclo de vida de reservación (`pending`/`confirmed`/`assigned`/`in_progress`/`completed`/`cancelled`/`no_show`), que **no es el mismo enum** que `OperationalStatus`. No es un swap directo: falta un `RESERVATION_STATUS_LABELS` compartido en `shared-types`. Ese hueco es también la causa raíz de UX-102.

*Primitivas de UI.* Tres estilos de input distintos conviven: `Login.tsx:68` (`px-4 py-3`, `border-gray-200`), `Pasajeros.tsx:53-55` (`px-4 py-2.5`, `border-gray-200`, con variante de error), `SolicitarServicio.tsx:232` (`px-3 py-2`, `border-slate-200`, `placeholder-slate-300`). Dos implementaciones de modal con comportamientos distintos (`EstadoCuenta.tsx:17-112` accesible vs `Pasajeros.tsx:57-207` no accesible). Y el patrón "badge de estatus" se reescribe en `Dashboard.tsx:12-16`, `EstadoCuenta.tsx:67,244-249`, `MisServicios.tsx:51-55,61` y `Pasajeros.tsx:301-304`. `packages/ui/src/index.ts` no exporta hoy ningún `Button`, `Input`, `Modal`, `Badge` ni `Card`.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-129 | Medium | `mxn()` duplicada 5 veces y el formateo de fecha en 3 variantes distintas, produciendo formatos de fecha visiblemente diferentes entre vistas | `apps/midivoc-client/src/pages/Dashboard.tsx:18-23` · `EstadoCuenta.tsx:7-15` · `MisServicios.tsx:7-8,68` · `DetalleServicio.tsx:8-9` · `MiEmpresa.tsx:71` | Extraer `formatCurrency`/`formatDate` a `packages/shared-types` (o un `packages/ui/format`) y consumirlos en las 5 apps | S |
| UX-130 | Medium | Diccionarios de estatus de reservación redeclarados localmente. No existe `RESERVATION_STATUS_LABELS` en `shared-types` (solo `OPERATIONAL_STATUS_LABELS`, que es otro enum), lo que también causa el estatus crudo de UX-102 | `apps/midivoc-client/src/pages/Dashboard.tsx:8-16` · `packages/shared-types/src/index.ts:52` | Añadir `RESERVATION_STATUS_LABELS` + clases de badge a `shared-types` y consumirlo aquí, en `divoc-ops` y en `divoc-drivers` | M |
| UX-131 | Medium | Sin primitivas compartidas: 3 estilos de input distintos, 2 modales con accesibilidad desigual y 4 reimplementaciones del badge de estatus. `@divoc/ui` no exporta `Button`/`Input`/`Modal`/`Badge`/`Card` | `apps/midivoc-client/src/pages/Login.tsx:68` vs `Pasajeros.tsx:53-55` vs `SolicitarServicio.tsx:232` · `EstadoCuenta.tsx:17` vs `Pasajeros.tsx:57` · `packages/ui/src/index.ts:1-16` | Extraer `Modal`, `Input`+`Field`, `Button` y `Badge` a `@divoc/ui` (el `Modal` tomando el comportamiento accesible de `InvoiceDetailModal`) y migrar las 3 apps que comparten estética clara | L |
| UX-132 | Low | `SolicitarServicio` no pasa `geocodingSearchUrl` a `ItineraryBuilder`, por lo que `LocationAutocomplete` cae a su default `/api/geocoding/search`, documentado como "ops-authenticated endpoint". Funciona hoy porque la ruta no tiene `preHandler` de auth, pero es un acoplamiento tácito | `apps/midivoc-client/src/pages/SolicitarServicio.tsx:365-388` · `packages/ui/src/LocationAutocomplete.tsx:17,32` · `apps/divoc-api/src/routes/geocoding.ts:228` | Pasar el endpoint explícitamente desde cada app y corregir el comentario del default | XS |

---

## 6. UX de validacion de formularios

**Hallazgo estructural, verificado.** `code-standards.md` es explícito: *"Forms always use React Hook Form + Zod resolver. Never build ad-hoc form state"* y *"Server state (API data) via TanStack Query. No `useEffect` for fetching"*. `apps/midivoc-client/package.json:12-19` **no incluye `react-hook-form`, `@hookform/resolvers`, `zod` ni `@tanstack/react-query`**. Búsqueda sobre todos los `package.json` del monorepo: `zod` solo está en `apps/divoc-api` y `packages/shared-types`; `react-hook-form` y `@tanstack/react-query` **no existen en ninguna parte del repositorio**. Los tres formularios de la app usan `useState` ad-hoc y todos los fetch son `useEffect` + `.then()`.

Consecuencia práctica, no teórica: `packages/shared-types` ya define los esquemas Zod que el backend usa para validar estos mismos payloads, y el frontend no los aprovecha — valida por su cuenta con reglas distintas y más laxas. El cliente descubre en el servidor errores que el navegador pudo haber prevenido.

**Calidad de la validación actual, por formulario.**

*Login (`Login.tsx`).* Solo `required` + `type="email"` nativos. Sin `autoComplete="email"` en el campo de correo (la contraseña sí lo tiene, `:76`). Doble submit prevenido (`:105`). Error mostrado en banner, pero sin `role="alert"` (UX-115).

*Pasajeros (`PassengerModal`).* Validación manual en `submit()` (`:74-79`): comprueba únicamente que `name`, `phone` y `email` no estén vacíos tras `trim()`. **No valida formato de correo ni de teléfono**, pese a que el campo de correo lleva `type="email"` — que no aplica porque **el contenedor no es un `<form>`** (`:112` es un `<div>` y el botón de guardar es un `onClick`, `:198`). Efectos: Enter no envía el formulario, y la validación nativa del navegador nunca se dispara. Los mensajes de error son la palabra `"Requerido"` (`:76-78`), sin decir qué se espera. Los errores se pintan bajo el campo (`Field`, `:49`) pero sin `aria-invalid`, sin `aria-describedby` y sin mover el foco al primer campo inválido.

*SolicitarServicio.* Todos los errores del asistente pasan por un único string `error` (`:55`) renderizado en la cabecera de la página (`:261-266`). En el paso de revisión, el mensaje "Revisa la asignación de pasajeros por tramo" (`:160`) aparece muy lejos del tramo problemático, que ni siquiera se resalta. El campo obligatorio "Nombre del pasajero *" (`:284`) no tiene validación visual: el botón simplemente queda deshabilitado por `canAddPassenger` (`:77`) sin explicar por qué.

**Lo que sí está bien:** los tres formularios previenen doble submit vía `disabled` (`Login.tsx:105`, `Pasajeros.tsx:198`, `SolicitarServicio.tsx:441`), los errores se limpian al escribir (`Pasajeros.tsx:71`, `SolicitarServicio.tsx:95`), y `SolicitarServicio` valida coherencia real del modelo antes de enviar (`:156-161`, que las claves de pasajero por tramo existan en el manifiesto).

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-133 | High | Incumplimiento directo de `code-standards.md`: no hay `react-hook-form`, `@hookform/resolvers`, `zod` ni `@tanstack/react-query` en la app (ni en ningún frontend del monorepo). Los 3 formularios usan `useState` ad-hoc y todo el fetching es `useEffect` + `.then()`, ignorando los esquemas Zod que ya existen en `packages/shared-types` | `apps/midivoc-client/package.json:12-19` · `divoc-adn/code-standards.md:66-69` · `Login.tsx:10-14`, `Pasajeros.tsx:65-79`, `SolicitarServicio.tsx:44-56` | Decisión de Daniel: es una desviación transversal a las 5 apps, no un defecto local. Si se adopta, empezar por `PassengerModal` (el formulario más grande) con RHF + esquema Zod importado de `shared-types` | L |
| UX-134 | High | `PassengerModal` valida solo presencia en nombre/teléfono/correo; sin validación de formato de correo ni teléfono, y los mensajes son literalmente "Requerido" | `apps/midivoc-client/src/pages/Pasajeros.tsx:76-78` | Validar formato con el esquema Zod del backend y usar mensajes que digan qué se espera ("Ingrese un correo válido, por ejemplo nombre@empresa.com") | S |
| UX-135 | Medium | `PassengerModal` no es un `<form>`: Enter no envía, y la validación nativa (`type="email"`, `type="tel"`) declarada en los inputs nunca se dispara | `apps/midivoc-client/src/pages/Pasajeros.tsx:112,123,126,129,198` | Envolver en `<form onSubmit={submit}>` y usar `<button type="submit">` | S |
| UX-136 | Medium | Errores de campo sin `aria-invalid` ni `aria-describedby`, y sin mover el foco al primer campo inválido tras un submit fallido | `apps/midivoc-client/src/pages/Pasajeros.tsx:43-51` | Enlazar cada error con `id` + `aria-describedby`, marcar `aria-invalid` y enfocar el primer inválido | S |
| UX-137 | Medium | En "Solicitar servicio" toda la validación se comunica con un único mensaje global en la cabecera; el tramo o campo problemático nunca se resalta | `apps/midivoc-client/src/pages/SolicitarServicio.tsx:55,159-161,261-266` | Errores por tramo/campo junto al control afectado, con desplazamiento automático al primero | S |

---

## 7. Estados de carga/error/vacio

Cobertura real por vista:

| Vista | Loading | Error | Empty |
|---|---|---|---|
| Dashboard | ✅ skeletons (`:51-54,101-104`) | ❌ **ninguno** | ✅ con CTA (`:105-110`) |
| MisServicios | ✅ skeletons (`:33`) | ❌ **ninguno** | ⚠️ sin CTA (`:35`) |
| DetalleServicio | ✅ (`:28`) | ✅ (`:29`) | n/a |
| EstadoCuenta | ✅ skeletons (`:136-140`) | ✅ con "Reintentar" (`:141-146`) | ✅ (`:182-183,204-208`) |
| SolicitarServicio | ✅ (`:442`) | ✅ (`:261-266`) | ✅ (`:309`) |
| Pasajeros | ✅ (`:283`) | ⚠️ parcial (`:284-285`) | ✅ (`:287`) |
| MiEmpresa | ✅ (`:24`) | ❌ **ninguno** | ⚠️ confunde error con vacío (`:26-31`) |

**El caso más grave es el Dashboard.** `Dashboard.tsx:31-42` encadena `Promise.all([...]).then(...).finally(...)` **sin `.catch()`**. Si `/client/me/statement` falla, la promesa se rechaza sin manejar, `summary` queda en `null`, y `:64` y `:76` renderizan `mxn(summary?.balance ?? 0)` → el cliente ve **"$0.00" de saldo pendiente y "$0.00" de saldo vencido, con la leyenda "Sin vencimientos" en verde**. En un portal de cobranza, un fallo de red se presenta como "usted no debe nada". Es un problema de confianza, no solo de UX.

`MisServicios.tsx:17-22` y `MiEmpresa.tsx:20-22` repiten el patrón (solo `.finally`). En `MiEmpresa` el fallo se degrada a "No se encontró perfil de empresa" — mensaje que afirma algo falso sobre los datos del cliente.

En `Pasajeros`, `openEdit` traga el error (`:230-235`, `catch { /* ignore */ }`): pulsar "Editar" simplemente no hace nada si la petición falla. Y `archive` (`:237-241`) no tiene `catch` en absoluto: si el PATCH falla, la fila sigue mostrándose activa sin aviso.

**Calidad del copy de error.** Los mensajes de `api.ts` se muestran tal cual: `EstadoCuenta.tsx:143` renderiza `"No se pudo cargar el estado de cuenta: " + e.message`, donde `e.message` puede ser `UNAUTHORIZED` (`api.ts:29,33`) o `HTTP 500` (`:45`). Un cliente corporativo ve cadenas técnicas en inglés.

**Skeletons.** No corresponden al layout final: `EstadoCuenta.tsx:136-140` muestra 3 barras de `h-24` cuando la vista real tiene 5 tarjetas KPI + 2 paneles + tabla; `DetalleServicio.tsx:28` una sola barra `h-40` para una página de N tarjetas de tramo. Produce salto de layout al resolverse.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-138 | High | El Dashboard no maneja errores (`Promise.all(...).then().finally()` sin `catch`): un fallo de red renderiza "$0.00" de saldo y "$0.00" de vencido con la leyenda "Sin vencimientos", presentando un error como si el cliente no debiera nada | `apps/midivoc-client/src/pages/Dashboard.tsx:31-42,64,76,78` | Añadir estado de error explícito y **no renderizar cifras financieras cuando el dato no llegó**; mostrar "No se pudo cargar su saldo" + reintentar | S |
| UX-139 | High | "Mis servicios" y "Mi empresa" tampoco tienen rama de error; en `MiEmpresa` el fallo se muestra como "No se encontró perfil de empresa", afirmación falsa sobre los datos del cliente | `apps/midivoc-client/src/pages/MisServicios.tsx:17-22,35` · `apps/midivoc-client/src/pages/MiEmpresa.tsx:20-22,26-31` | Separar estado de error de estado vacío en ambas vistas, con acción de reintentar | S |
| UX-140 | Medium | Errores silenciados en Pasajeros: `openEdit` traga la excepción (el botón "Editar" no hace nada si falla) y `archive` no tiene `catch` (la fila sigue activa tras un PATCH fallido) | `apps/midivoc-client/src/pages/Pasajeros.tsx:230-235,237-241` | Mostrar toast/banner de error en ambos casos y revertir el estado optimista si lo hubiera | S |
| UX-141 | Medium | Se filtran cadenas técnicas al usuario final: `UNAUTHORIZED`, `HTTP 500` aparecen concatenadas en mensajes en español | `apps/midivoc-client/src/lib/api.ts:29,33,45` · `apps/midivoc-client/src/pages/EstadoCuenta.tsx:143` | Mapear códigos a mensajes en español formal en `api.ts` y no concatenar `e.message` crudo en la UI | S |
| UX-142 | Low | Los skeletons no corresponden al layout real (3 barras vs 5 KPIs + 2 paneles + tabla; una barra `h-40` vs N tarjetas de tramo), causando salto de layout | `apps/midivoc-client/src/pages/EstadoCuenta.tsx:136-140` · `apps/midivoc-client/src/pages/DetalleServicio.tsx:28` | Skeletons con la forma del contenido real, como prescribe `ui-context.md` para divochub.com | XS |
| UX-143 | Low | Estado vacío de "Mis servicios" sin siguiente paso ("No hay servicios registrados." a secas), a diferencia del Dashboard que sí ofrece CTA. En "Mi empresa", `Row` devuelve `null` cuando el valor es vacío, dejando encabezados de sección sin contenido | `apps/midivoc-client/src/pages/MisServicios.tsx:35` vs `Dashboard.tsx:105-110` · `apps/midivoc-client/src/pages/MiEmpresa.tsx:6-7,60-64` | Añadir CTA "Solicitar un servicio" al vacío de la lista y ocultar la sección completa si todas sus filas son nulas | XS |

---

## 8. Senales de performance

Medición real ejecutada en esta sesión (`npx vite build` en `apps/midivoc-client`, vite 5.4.21, 1608 módulos, 4.47s). El `dist/` generado se eliminó tras la medición:

| Artefacto | Crudo | Gzip |
|---|---|---|
| `index.html` | 1.08 kB | 0.49 kB |
| `assets/index-*.css` | 28.64 kB | 5.98 kB |
| `assets/router-*.js` | 4.62 kB | 2.11 kB |
| `assets/icons-*.js` | 14.01 kB | 3.07 kB |
| `assets/vendor-*.js` | 72.19 kB | 19.00 kB |
| `assets/index-*.js` | **130.28 kB** | **32.45 kB** |
| `assets/react-vendor-*.js` | 142.18 kB | 45.55 kB |
| **Total JS** | **≈363 kB** | **≈102 kB** |

**Es un bundle sano en tamaño absoluto** (~102 kB gzip de JS para un portal completo con builder de itinerarios). `vite.config.ts:13-21` ya define `manualChunks` sensatos, `lucide-react` se tree-shakea a 14 kB gracias a los imports nombrados, y **la app no tiene ni una sola imagen** — toda la iconografía es SVG inline de Lucide. No hay nada que optimizar en imágenes.

**Los dos puntos reales.** Primero: **no hay code splitting por ruta**. `App.tsx:5-12` importa las 8 páginas de forma estática, así que los 130.28 kB del chunk `index` — que incluyen `ItineraryBuilder`, `SegmentFormModal`, `DateRangePicker`, `TimeWheelPicker` y `ServiceFinancialBreakdown` — se descargan en el login, antes de que el usuario esté autenticado. Ningún `React.lazy` en la app.

Segundo: **las fuentes vienen del CDN de Google** (`index.html:8-10`), con un `<link rel="stylesheet">` bloqueante en `<head>`. Además de ser render-blocking, es una dependencia de red externa en un producto con **compromiso contractual de migración a homelab del cliente en 12–36 meses** (`CLAUDE.md`: "Todo debe ser portable"). Y se cargan 7 archivos de fuente (Playfair 500/700 + Inter 300/400/500/600/700) para una app que usa Playfair 4 veces (ver UX-126).

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-144 | Medium | Sin code splitting por ruta: las 8 páginas se importan estáticamente, así que `ItineraryBuilder` y todo el builder de segmentos (parte de los 130.28 kB del chunk `index`) se descargan en la pantalla de login | `apps/midivoc-client/src/App.tsx:5-12` · salida de `vite build`: `assets/index-*.js 130.28 kB` | `React.lazy` + `Suspense` por ruta; separar como mínimo `SolicitarServicio` (la más pesada) y `Login` | S |
| UX-145 | Medium | Fuentes servidas desde el CDN de Google con `<link rel="stylesheet">` bloqueante: 7 archivos (Playfair 2 pesos + Inter 5 pesos). Dependencia de red externa incompatible con el compromiso de migración a homelab del cliente | `apps/midivoc-client/index.html:8-10` | Autohospedar las fuentes (subset latino, `woff2`, `font-display: swap`) en `public/` y reducir los pesos de Inter a los realmente usados | S |

---

## 9. Consistencia de copy/tono

Tono que corresponde a esta app según `00-metodologia.md` §2.9 y `CLAUDE.md`: **español formal mexicano, "usted"**. La evaluación es de desviaciones respecto a ese tono, no de comparación con otras apps.

**Verificado con grep sistemático.** La app está partida limpiamente en dos:

*Usted (correcto)* — `Login.tsx:56` "Ingrese sus credenciales para continuar", `Login.tsx:114` "Contacte a su ejecutivo DIVOC", `Dashboard.tsx:48` "Resumen de su cuenta corporativa", `MiEmpresa.tsx:37,84`, `Pasajeros.tsx:247` "Administre el directorio de pasajeros de su empresa…", `Pasajeros.tsx:287` "Agregue un pasajero nuevo".

*Tú (desviación)* — **`SolicitarServicio.tsx` está escrita íntegramente en tuteo**: `:243` "Construye el itinerario por tramos y **envíalo** directamente a DIVOC", `:103` "**Agrega** al menos un pasajero antes de construir el itinerario", `:134` "**Agrega** al menos un pasajero para continuar", `:143` "**Agrega** al menos un tramo al itinerario", `:153` "**Completa** pasajeros e itinerario antes de enviar", `:159` "**Revisa** la asignación de pasajeros por tramo". Y en la capa de API, `api.ts:43` "Demasiados intentos. **Espera** un minuto e **intenta** de nuevo."

No es un "tú" suelto: es la vista completa de solicitud de servicio —la acción comercial principal del portal— redactada en un registro distinto al resto del producto. Un cliente corporativo que pasa de "Administre el directorio" a "Construye el itinerario" percibe dos productos.

**Otras desviaciones de registro.** `Pasajeros.tsx:146` usa `"Seleccioná…"`, **voseo rioplatense**, no español mexicano en ninguna de sus formas (mexicano formal sería "Seleccione", informal "Selecciona"). Es la única aparición y parece un error de tecleo o de copia externa.

**Ortografía.** `MisServicios.tsx:45,50` escribe `"Cotizacion"` sin tilde tres veces ("Cotizacion aceptada", "Cotizacion {folio}", "Cotizacion pendiente"), en etiquetas visibles junto a importes. El resto de la app acentúa correctamente. `packages/ui/src/LocationAutocomplete.tsx:22-24` tiene el mismo problema en sus mensajes de error ("busquedas", "busqueda", "esta disponible"), que se muestran dentro de esta app vía `SegmentFormModal` — se reporta aquí solo como contexto, corresponde a `packages/ui`.

**Terminología.** El uso de "Nota" (por Nota de servicio) con mayúscula en `MisServicios.tsx:29` y `EstadoCuenta.tsx:179,183` es consistente con el vocabulario de negocio del proyecto. "Tramo", "Folio", "Padrón del servicio" también. No hay anglicismos innecesarios salvo "WT" en `DetalleServicio.tsx:84`, abreviatura sin explicar de "Waiting Time" — `shared-types` sí la expande ("Parada / Waiting Time"); un cliente que ve solo "WT" junto a un cargo monetario no sabe qué está pagando.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-146 | High | La vista "Solicitar servicio" completa está redactada en tuteo mientras el resto del portal usa "usted"; también `api.ts`. Es la acción comercial principal del producto en un registro distinto al de toda la app | `apps/midivoc-client/src/pages/SolicitarServicio.tsx:103,134,143,153,159,243` · `apps/midivoc-client/src/lib/api.ts:43` | Reescribir a usted: "Construya el itinerario por tramos y envíelo a DIVOC", "Agregue al menos un pasajero…", "Espere un minuto e intente de nuevo" | XS |
| UX-147 | Medium | `"Seleccioná…"` es voseo rioplatense, ajeno al español mexicano; y `"Cotizacion"` aparece sin tilde 3 veces en etiquetas visibles junto a importes. Además "WT" se muestra como abreviatura sin explicar junto a un cargo monetario | `apps/midivoc-client/src/pages/Pasajeros.tsx:146` · `apps/midivoc-client/src/pages/MisServicios.tsx:45,50` · `apps/midivoc-client/src/pages/DetalleServicio.tsx:84` | "Seleccione…", "Cotización", y expandir "WT" a "Tiempo de espera" (`shared-types` ya usa "Parada / Waiting Time") | XS |

---

## Propuesta de sección para `ui-context.md`

> **Estado: PROPUESTA. No incorporada a `divoc-adn/ui-context.md`.**
>
> Esta sección **documenta lo que la app ya hace hoy**, derivado de `apps/midivoc-client/tailwind.config.ts`, `index.html`, `index.css` y las 8 vistas en el commit `df32c24`. **No introduce dirección de diseño nueva.** Donde el estado actual es internamente inconsistente y no se puede determinar desde el código si es intención o deriva, se marca con **⚠️ DECISIÓN** en vez de elegir por Daniel. Requiere su aprobación antes de moverse a `divoc-adn/ui-context.md`; las decisiones abiertas deberían resolverse en la Fase 2 de reconciliación cross-app.

---

### midivoc.com — Portal corporativo B2B (cliente)

#### Theme
Claro. Mismo ADN visual que `divochub.com` (navy + gold sobre superficies blancas) pero **menos denso**: el usuario no es un operador entrenado sino un administrador corporativo que entra pocas veces al mes. Tarjetas con más aire, tablas más cortas, y jerarquía puesta al servicio de la confianza financiera —el cliente viene a ver cuánto debe y cuándo vence— antes que de la densidad de datos.

#### Colors
Los tokens vienen de `apps/midivoc-client/tailwind.config.ts` (clases Tailwind, no variables CSS — ⚠️ ver decisiones).

| Role | Clase Tailwind | Valor | Uso real en la app |
|------|---------------|-------|--------------------|
| Brand primary | `divoc-navy` | `#0B1B2B` | Títulos `h1`/`h2`, botones primarios, ítem de nav activo, cabecera de "Mi empresa" |
| Brand primary hover | `divoc-navy-2` | `#13293D` | `hover:` de botones primarios, panel izquierdo del login |
| Brand primary alt | `divoc-navy-3` | `#1C3A52` | Definido, sin uso en esta app |
| Brand accent | `divoc-gold` | `#C9A961` | Iconografía de marca, fondo de "Continuar al itinerario", anillo de foco, marcador `*` de obligatorio |
| Brand accent hover | `divoc-gold-2` | `#B8954A` | Definido, sin uso en esta app |
| Sand | `divoc-sand` | `#F5F1E8` | Definido, sin uso en esta app |
| Ink | `divoc-ink` | `#0F172A` | Texto de datos en `SolicitarServicio` |
| Page background | `bg-gray-50` | `#F9FAFB` | Fondo del shell (`index.css`) |
| Surface | `bg-white` | `#FFFFFF` | Tarjetas, tablas, modales |
| Primary text | `text-gray-900` | `#111827` | Texto de dato en tablas y listas |
| Muted text | `text-gray-500` | `#6B7280` | Subtítulos y texto secundario (4.83:1 ✅) |
| Border | `border-gray-100` / `border-gray-200` | `#F3F4F6` / `#E5E7EB` | Tarjetas y controles respectivamente |
| Success / pagado | `green-600` | `#16A34A` | Importes pagados, badge "Pagado", estado "Activo" |
| Warning / por pagar | `amber-600` | `#D97706` | Saldo por vencer, badge "Por pagar", estado `pending` |
| Error / vencido | `red-600` | `#DC2626` | Saldo vencido, badge "Vencido", errores de formulario |
| Info / presupuesto | ⚠️ **DECISIÓN** | `blue-*` ad-hoc hoy | Ver decisión 1 |

**Regla de contraste (derivada del uso real, no aspiracional):**
- `divoc-gold` **nunca** como color de texto sobre superficies claras (2.25:1). Válido sobre `divoc-navy` (7.74:1) y como fondo con texto `divoc-navy` encima (7.74:1).
- `text-gray-400` (`#9CA3AF`, 2.54:1) **no** para texto informativo; solo iconografía decorativa. Mínimo `text-gray-500`.
- Indicadores de estado financiero: usar el escalón `-600` sobre fondo `-50`, nunca `-400`/`-500`.
- Foco visible: `focus-visible:ring-2 focus-visible:ring-divoc-navy focus-visible:ring-offset-2`.

#### Status colors (badges de reservación y factura)

Tal como están hoy en el código (todos sobre fondo blanco, píldora `rounded-lg`, `text-xs font-medium`):

| Estado | Clase actual |
|--------|-------------|
| `pending` | `text-amber-600 bg-amber-50` |
| `confirmed` | `text-blue-600 bg-blue-50` |
| `assigned` | `text-violet-600 bg-violet-50` |
| `in_progress` | `text-green-600 bg-green-50` |
| `completed` | `text-gray-500 bg-gray-100` |
| `cancelled` | `text-red-500 bg-red-50` |
| Factura pagada | `text-green-600 bg-green-50` |
| Factura vencida | `text-red-500 bg-red-50` |
| Factura por pagar | `text-amber-600 bg-amber-50` |

Nota: son los mismos hues que `divochub.com` pero en escalón `-600` sobre fondos `-50` (la app de ops usa `-400` sobre `/10` por ser tema oscuro). Es una traducción coherente del mismo sistema a fondo claro. **Aun así, los tres escalones `-500`/`-600` sobre `-50` en `text-xs` quedan por debajo de 4.5:1** — si esta tabla se aprueba tal cual, se aprueba con una deuda de accesibilidad conocida (UX-111).

#### Typography

| Role | Fuente | Clase |
|------|--------|-------|
| UI / body | Inter | `font-sans` |
| Wordmark "DIVOC" | Playfair Display 700 | `font-display` |
| Folios, UUID, RFC, referencias de pago | Inter | `font-mono` (⚠️ ver decisión 2) |

Escala real en uso: `text-2xl font-bold` títulos de página · `text-lg font-bold` títulos de sección en modales · `text-sm font-semibold` cabeceras de tarjeta · `text-sm` cuerpo · `text-xs` metadatos y badges · `text-[11px]` etiquetas de KPI en el modal de factura.

**Regla de importes:** todo importe monetario se formatea con `Intl.NumberFormat('es-MX', { style:'currency', currency:'MXN' })` y se renderiza en `font-semibold` o `font-bold`. Los totales de una tabla se alinean a la derecha.

#### Border Radius

| Contexto | Clase |
|----------|-------|
| Badges y píldoras de estatus | `rounded-lg` |
| Inputs, selects, botones | `rounded-xl` |
| Tarjetas, paneles, tablas, modales | `rounded-2xl` |
| Indicador circular de estado | `rounded-full` |

Nota: es **un escalón más redondeado** que `divochub.com` (`rounded-lg` botones / `rounded-xl` tarjetas / `rounded-2xl` modales). ⚠️ Ver decisión 3.

#### Layout Patterns
- **App shell:** `min-h-screen` con sidebar fija `w-64` a la izquierda desde `lg` (1024px); por debajo, drawer `w-72` con overlay `bg-black/40` y topbar con hamburguesa. Contenido principal `max-w-5xl mx-auto p-6`.
- **Sidebar:** superficie blanca, wordmark + "Portal Corporativo" arriba, ítems `icono + label` con `rounded-xl`; el activo se rellena con `bg-divoc-navy text-white` (a diferencia de divochub.com, que usa borde izquierdo dorado). Bloque de usuario + "Cerrar sesión" fijo al pie.
- **Cabecera de página:** `h1` `text-2xl font-bold text-divoc-navy` + subtítulo `text-sm text-gray-500`. Acciones secundarias alineadas a la derecha en la misma fila.
- **Tarjetas KPI:** grid responsivo, `bg-white rounded-2xl border border-gray-100 p-4/p-5 shadow-sm`. Etiqueta arriba en pequeño, cifra grande en `font-bold` debajo, contexto opcional en `text-xs`. **Las tarjetas de riesgo financiero cambian de fondo, no solo de color de texto** (`bg-red-50 border-red-100` cuando hay saldo vencido) — este patrón ya existe en `Dashboard.tsx:68` y es el que debe generalizarse.
- **Listas de servicios:** filas apiladas con `divide-y divide-gray-50`, cada fila es un enlace completo con chevron a la derecha. Sin tabla.
- **Tablas financieras:** solo para facturas y pasajeros. Cabecera `text-xs uppercase tracking-wide`, importes alineados a la derecha, fila con tinte `bg-red-50/30` cuando está vencida.
- **Modales:** overlay `bg-slate-950/45` o `bg-black/40`, panel `bg-white rounded-2xl shadow-2xl`, `max-w-2xl`/`max-w-3xl`, cabecera pegajosa, cierre con Escape y `role="dialog" aria-modal="true"`.
- **Asistentes multipaso:** stepper horizontal de botones arriba a la derecha; el paso activo se rellena en navy. El estado del asistente vive en el componente padre.
- **Estados de carga:** skeletons `animate-pulse` con la forma del contenido real.
- **Estados vacíos:** icono Lucide `w-8 h-8 text-gray-200` centrado + mensaje + enlace de siguiente paso.

#### Icons
Lucide React. Stroke-based. `h-3 w-3`/`h-3.5 w-3.5` metadatos, `h-4 w-4` inline y navegación, `h-5 w-5` botones-icono, `h-6 w-6`/`h-8 w-8` estados vacíos y confirmaciones. Los botones-icono deben tener padding suficiente para alcanzar **44×44 px** de área táctil.

#### UI Language
Español formal mexicano, **"usted"**, sin excepciones en toda la app. El cliente es una empresa que paga: el tono es de proveedor de servicios profesional, nunca casual.

- ✅ "Ingrese sus credenciales para continuar" · "Administre el directorio de pasajeros de su empresa" · "Para modificar estos datos, contacte a su ejecutivo DIVOC"
- ❌ "Construye el itinerario" · "Agrega al menos un pasajero" · "Seleccioná…"

Sin anglicismos en texto visible. Los estatus de base de datos (`in_progress`, `no_show`) **nunca** se muestran sin traducir. Las abreviaturas internas (WT, CXC) se expanden. El inglés queda para identificadores de código y logs.

---

#### ⚠️ Decisiones abiertas dentro de esta propuesta

| # | Tema | Estado actual verificado | Por qué no es autónomo | Opciones |
|---|---|---|---|---|
| 1 | Token de acento azul | La app usa `blue-50/500/600/700` de Tailwind en 5 lugares; `cdivoc-web` y `divoc-ops` definen `divoc-electric: #1565C0` y esta app no | Añadir un token de marca cambia el color en pantalla de 5 componentes visibles y afecta la coherencia cross-app | (a) Añadir `divoc-electric` y migrar los `blue-*` (mejora contraste: 5.75:1 vs 5.17:1); (b) declarar que el portal no usa acento azul y sustituir por `divoc-gold`/neutros; (c) dejarlo como está y documentar `blue-*` como paleta informativa aceptada |
| 2 | Escala neutra: `gray` vs `slate` | `SolicitarServicio.tsx` usa 37 clases `slate-*` vs 16 `gray-*`; las otras 8 vistas usan `gray-*` exclusivamente | Desde el código no se puede saber si `slate` en la vista más nueva es alineación deliberada con `packages/ui` o deriva de copia-pega | (a) Estandarizar en `slate` (alinea con `@divoc/ui`); (b) estandarizar en `gray` (menos archivos a tocar); (c) documentar `slate` para vistas que embeben componentes de `@divoc/ui` y `gray` para el resto |
| 3 | Fuente display y radios | Playfair Display se carga completa para 4 usos (el wordmark); los radios son un escalón mayores que los de `divochub.com` | `ui-context.md` excluye Playfair en `drivoc.com` con el criterio "es un tool, no marketing". El portal B2B está en la frontera de ese criterio y nadie ha decidido de qué lado cae | (a) El portal es "cara al cliente": conserva Playfair y los radios suaves, y se documenta como diferencia intencional con ops; (b) el portal es herramienta: se elimina Playfair (ahorra 2 archivos de fuente) y se alinean los radios con `divochub.com` |
| 4 | Contrato de tokens: clases Tailwind vs variables CSS | Esta app no define ninguna variable CSS; `ui-context.md` expresa los sistemas de `cdivoc.com`, `divochub.com` y `drivoc.com` en variables (`--bg-base`, `--text-primary`…) que tampoco existen en el código | Es una decisión de arquitectura de diseño que afecta a las 5 apps y a `packages/ui`, no solo a esta | (a) Documentar clases Tailwind como el contrato real y actualizar las secciones existentes de `ui-context.md` para que reflejen el código; (b) introducir variables CSS de verdad en `packages/ui` y consumirlas desde los `tailwind.config.ts` de las 5 apps |
| 5 | Contraste de los badges de estatus | Los escalones `-500`/`-600` sobre fondos `-50` en `text-xs` quedan entre 3.19:1 y 3.76:1 | Subirlos a `-700` cambia la apariencia de badges en las 5 apps y puede chocar con la tabla ya documentada de `divochub.com` | (a) Subir a `-700` en fondo claro y aceptar badges más saturados; (b) mantener el color y subir el tamaño a `text-sm` (queda a 1 punto de "texto grande", no resuelve); (c) mantener color y añadir icono + borde para no depender solo del color |

---

## Resumen

### Hallazgos por severidad

| Severidad | Cantidad | P1/P2/P3 | IDs |
|---|---|---|---|
| **Critical** | 1 | P1 | UX-109 |
| **High** | 13 | P1 | UX-100, UX-101, UX-102, UX-110, UX-111, UX-112, UX-113, UX-124, UX-133, UX-134, UX-138, UX-139, UX-146 |
| **Medium** | 28 | P2 | UX-103, UX-104, UX-105, UX-106, UX-107, UX-108, UX-114, UX-115, UX-116, UX-117, UX-118, UX-120, UX-121, UX-122, UX-125, UX-126, UX-127, UX-129, UX-130, UX-131, UX-135, UX-136, UX-137, UX-140, UX-141, UX-144, UX-145, UX-147 |
| **Low** | 6 | P3 | UX-119, UX-123, UX-128, UX-132, UX-142, UX-143 |
| **Total** | **48** | | UX-100 a UX-147 (rango UX-100–UX-149; libres: UX-148, UX-149) |

### Los 5 más importantes

1. **UX-109 (Critical)** — `divoc-gold` como texto sobre blanco da 2.25:1 y es el color de las acciones principales del portal ("Ver detalle" de factura, descarga de PDF/XML, "Solicitar un servicio"). Corregible con un token `divoc-gold-ink` sin tocar la identidad de marca.
2. **UX-138 (High)** — el Dashboard no maneja errores: un fallo de red muestra "$0.00 de saldo vencido · Sin vencimientos" en verde. Un portal de cobranza que presenta un error como "usted no debe nada" es un riesgo de confianza, no solo de UX.
3. **UX-100 (High)** — volver a un paso anterior en "Solicitar servicio" borra el itinerario completo, sin aviso, mientras la pestaña "Revisión" sigue habilitada apuntando a datos que ya no se ven.
4. **UX-133 (High)** — cero adherencia a RHF + Zod + TanStack Query. No es un descuido local: esas dependencias **no existen en ningún frontend del monorepo**, y `packages/shared-types` ya tiene los esquemas Zod que el frontend no usa. Es una desviación transversal que requiere decisión de Daniel.
5. **UX-146 (High)** — la vista de solicitud de servicio, la acción comercial principal del portal, está íntegramente en tuteo mientras el resto usa "usted".

### Lo que está bien (para no perderlo de vista)

- **Cero hex hardcodeados en componentes.** Los 7 hex del proyecto están todos en `tailwind.config.ts`, donde corresponde.
- **Consumo real de `@divoc/ui`:** `ItineraryBuilder` y `ServiceFinancialBreakdown` se usan tal cual, sin fork local (a diferencia de `cdivoc-web` con `LocationAutocomplete`).
- **Bundle sano:** ~102 kB gzip de JS para un portal completo, con `manualChunks` ya configurados y sin una sola imagen que optimizar.
- **Cobertura de estados razonable:** 6 de 7 vistas tienen skeleton, 5 de 7 tienen estado vacío con mensaje.
- **Prevención de doble submit en los tres formularios.**

### Temas para escalación (requieren decisión de Daniel, no de un agente)

| # | Tema | Por qué no es autónomo |
|---|---|---|
| 1 | **Adopción de RHF + Zod + TanStack Query (UX-133)** | Implica instalar 4 dependencias nuevas y refactorizar formularios y fetching en **las 5 apps frontend**, no solo esta. `CLAUDE.md` exige autorización explícita para dependencias nuevas. Alternativa legítima: actualizar `code-standards.md` para que refleje lo que el proyecto realmente hace. Lo que no puede quedarse es la contradicción documentada. |
| 2 | **Aprobación de la sección propuesta de `ui-context.md` (UX-124)** | El documento de diseño no cubre esta app. La propuesta de arriba describe el estado actual, pero contiene 5 decisiones abiertas que ningún agente debe cerrar por su cuenta. |
| 3 | **Token `divoc-electric` en midivoc-client (UX-125)** | Añadirlo cambia el color visible de 5 componentes y toca la coherencia con `cdivoc-web` y `divoc-ops`. Candidato natural a resolverse en la Fase 2 de reconciliación cross-app. |
| 4 | **Escala neutra `gray` vs `slate` (UX-127)** | No se puede determinar desde el código si el `slate` de `SolicitarServicio` es intención (alineación con `@divoc/ui`) o deriva. |
| 5 | **Playfair Display y el escalón de radios (UX-126)** | Depende de si el portal B2B se considera superficie "cara al cliente" (como cdivoc.com) o herramienta (como drivoc.com). `ui-context.md` no lo define y la respuesta afecta carga de fuentes y lenguaje visual. |
| 6 | **Antigüedad de saldos por buckets (UX-104)** | `project-overview.md` dice "invoice aging must be prominent" pero no define los tramos. Los buckets estándar (corriente/1-30/31-60/61-90/+90) son una convención contable que debe confirmarse con Janeth, y probablemente requiere cambio en el endpoint `/client/me/statement`. Posible alcance de Change Order. |
| 7 | **Contraste de los badges de estatus (UX-111, decisión 5 de la propuesta)** | Subir los escalones de color afecta a las 5 apps y chocaría con la tabla ya documentada de `divochub.com` en `ui-context.md`. |

---

*Documento generado el 2026-08-05 sobre el commit `df32c24`. Análisis manual/estático: sin axe-core, Lighthouse ni Playwright instalados en el repo (ver `00-metodologia.md` §6). Los ratios de contraste se calcularon con la fórmula de luminancia relativa de WCAG 2.1 a partir de los hex reales de los tokens; el tamaño de bundle proviene de una ejecución real de `vite build` cuyo `dist/` fue eliminado tras la medición. No se modificó ningún archivo de la aplicación.*
