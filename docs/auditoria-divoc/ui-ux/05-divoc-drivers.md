# 05 - divoc-drivers - Auditoría UI/UX

Fecha: 2026-08-05.
Rama: `audit/divoc-production-readiness`. Commit auditado: `df32c24` (`docs(audit): add backend/infra production-readiness audit`).
App: `apps/divoc-drivers` — estación de trabajo del chofer, dominio `drivoc.com`.
Alcance: 6 rutas (`Hoy`, `Próximos`, `Perfil`, `TripDetail`, `CobroDirecto`, `Login`), shell `AppLayout` + `BottomNav`, `src/lib/api.ts`, `src/lib/socket.ts`, `src/contexts/AuthContext.tsx`, `tailwind.config.ts`, `index.html`.
Rango de IDs asignado: **UX-200 a UX-249**. Usados: UX-200 a UX-244.

## Contexto de uso (marco de ponderación)

Esta app se usa **dentro de un vehículo, con una mano, con posible reflejo de sol sobre la pantalla, con cobertura celular variable y con prisa entre servicios**. Todos los hallazgos de esta auditoría se ponderan contra esa realidad: el tamaño de zona táctil, la precisión del tap, el contraste bajo luz directa y el comportamiento ante red caída **no son cosméticos aquí, son críticos**. Un hallazgo que en `divoc-ops` sería Medium (p. ej. texto de 12px) escala en esta app.

Verificaciones instrumentales realizadas en esta sesión:

- Compilación real de Tailwind (`tailwindcss -i src/index.css`) para confirmar qué clases **sí generan CSS** y cuáles no.
- `vite build` real para tamaños de bundle.
- Cálculo manual de contraste WCAG (composición alfa sobre el fondo real + fórmula de luminancia relativa) desde los tokens hex de `tailwind.config.ts`.
- `grep` de hex hardcodeados, de breakpoints y de tono formal/informal sobre `src/`.

---

## 1. Evaluación heurística

**H1 · Visibilidad del estado del sistema.** El punto más débil del app. `TripAssignedBanner` escucha `trip:cancelled` y `trip:unassigned` y en ambos casos **sólo limpia el banner y refresca la lista** (`TripAssignedBanner.tsx:27-35`): el viaje simplemente desaparece de `Hoy` sin ningún aviso. El backend además excluye `cancelled`/`no_show` del payload (`driver-portal.service.ts:86`), así que la desaparición es silenciosa por diseño de datos. `project-overview.md:142` exige explícitamente notificaciones en tiempo real de **cancelaciones**. Un chofer puede seguir manejando al punto de recogida de un viaje ya cancelado.

**H1 (cont.) · Notificación de asignación nueva.** `ui-context.md:167-168` la define como el elemento que "el driver no puede perderse", con vibración. La implementación es un `<div>` sin `role="alert"` ni `aria-live`, sin vibración (`grep navigator.vibrate` → 0 resultados), sin sonido, y con **auto-descarte a los 8 s** (`TripAssignedBanner.tsx:26`). Además usa `animate-in slide-in-from-top`, clases del plugin `tailwindcss-animate` que **no está instalado** (`tailwind.config.ts:22` → `plugins: []`), verificado en el CSS compilado: no se genera ninguna animación. Con el teléfono en el soporte y el chofer manejando, la notificación se pierde.

**H9 · Ayudar a reconocer y recuperarse de errores.** La acción principal del app —avanzar el estado operativo— **no tiene manejo de error**: `handleAction` (`TripDetail.tsx:158-168`) no tiene `catch`; si la petición falla, el spinner se apaga, el botón vuelve a su estado inicial y no aparece ningún mensaje. El chofer interpreta razonablemente que "no pasó nada" y vuelve a tocar. Lo mismo en `handleConfirm` (196-206) y `handleStop` (185-194).

**H3 · Control y libertad del usuario.** No existe corrección ni retroceso de estado. Si el chofer toca "Finalizar recorrido" por error, el evento queda escrito en la bitácora inmutable (`reservation_events`) y desde el app no hay forma de volver a `in_transit`. Ver la nota de escalación al final: esto interactúa con la decisión deliberada de no usar diálogos de confirmación.

**H10 · Ayuda y documentación.** `CobroDirecto.tsx:80` instruye "Contacte a Control antes de continuar", pero **la app no ofrece ningún medio para contactar a Control**: no hay teléfono de operaciones, ni enlace `tel:`, ni WhatsApp, en ninguna de las 6 pantallas. El único `tel:` existente es el del pasajero (`TripDetail.tsx:375`).

**Heurísticas con buen resultado.** H2 (correspondencia con el mundo real): la terminología es la operativa real de DIVOC y las etiquetas de estado vienen de `@divoc/shared-types` (`OPERATIONAL_STATUS_LABELS`), no duplicadas. H4/H8: la jerarquía "una pantalla, una tarea" se respeta — `TripDetail` muestra 1 o 2 acciones máximo en la barra fija (`TripDetail.tsx:425-476`), nunca más. H6 (reconocimiento antes que recuerdo): la tarjeta de viaje activo siempre está arriba en `Hoy` (`Hoy.tsx:83-90`), tal como pide `ui-context.md:161`.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-200 | Critical | Cancelación y desasignación de viaje no notifican nada al chofer: el handler sólo limpia el banner y refresca, y el viaje desaparece de la lista sin aviso. Incumple `project-overview.md:142` | `apps/divoc-drivers/src/components/TripAssignedBanner.tsx:27-35`; `apps/divoc-api/src/services/driver-portal.service.ts:86` | Reutilizar el banner para mostrar un aviso persistente rojo "Viaje CANCELADO · <folio>" que requiera descarte manual; no auto-descartar cancelaciones | S |
| UX-201 | High | Banner de asignación nueva sin `role="alert"`/`aria-live`, sin vibración (exigida en `ui-context.md:167-168`), y con auto-descarte a los 8 s; las clases de animación pertenecen a un plugin no instalado y no generan CSS | `apps/divoc-drivers/src/components/TripAssignedBanner.tsx:26,61`; `apps/divoc-drivers/tailwind.config.ts:22` | Añadir `role="alert"`, `navigator.vibrate?.([200,100,200])` y descarte manual (o cola de avisos); instalar `tailwindcss-animate` o sustituir por un keyframe propio | S |
| UX-202 | High | La acción principal del app (avanzar estado operativo) falla en silencio: `handleAction` no captura el error, el spinner se apaga y no hay mensaje ni reintento | `apps/divoc-drivers/src/pages/TripDetail.tsx:158-168` | Añadir `catch` con banner de error persistente + botón "Reintentar"; no limpiar `actionLoading` hasta resolver | S |
| UX-203 | Medium | No existe corrección de estado desde la app: un tap accidental en "Finalizar recorrido" es irreversible para el chofer y queda en la bitácora inmutable | `apps/divoc-drivers/src/pages/TripDetail.tsx:453-456,469-471` | Ver "Temas para escalación" #1 — decisión de Daniel entre undo temporizado, mayor separación visual, o statu quo | M |
| UX-204 | Medium | El copy instruye "Contacte a Control" pero la app no expone ningún medio de contacto con operaciones en ninguna pantalla | `apps/divoc-drivers/src/pages/CobroDirecto.tsx:80` | Añadir a `Perfil` (y al bloque de bloqueo de cobro) un botón `tel:`/WhatsApp a Control, con `min-h-14` | S |
| UX-205 | Low | Etiquetas de acción inconsistentes entre sí: "En Punto" con mayúscula intermedia frente a "En camino al punto"/"Pasajero a bordo"; "Iniciar parada / Waiting Time" mezcla dos nomenclaturas en un solo botón | `apps/divoc-drivers/src/pages/TripDetail.tsx:436,451` | Unificar capitalización tipo oración y elegir una sola nomenclatura para la espera | XS |

---

## 2. Accesibilidad WCAG 2.1 AA

### 2.1 Contraste — ratios calculados

Calculados componiendo el alfa sobre el fondo real (`--bg-base #0c0e14`, `--bg-surface #151820`) y aplicando la fórmula de luminancia relativa WCAG. Umbrales: **4.5:1** texto normal, **3:1** texto grande (≥18.66px bold o ≥24px) y componentes de UI.

| Combinación | Ratio | AA texto normal (4.5) | Uso real |
|---|---|---|---|
| `text-white` sobre surface | 17.75 | ✅ | Datos principales |
| `text-white/70` sobre surface | 9.11 | ✅ | Notas del viaje |
| `text-white/60` sobre surface | 7.00 | ✅ | Etiquetas de Login, logout |
| `text-white/50` sobre surface | 5.24 | ✅ | Iconos de `InfoRow` |
| `text-white/40` sobre surface | **3.82** | ❌ | 20 usos: fecha, etiquetas de dato, folio, "Recogida"/"Destino" |
| `text-white/30` sobre surface | **2.71** | ❌ | 14 usos: encabezados de sección, **labels del formulario de cobro** |
| `placeholder-white/25` sobre surface | **2.26** | ❌ | Placeholders de Login |
| `text-white/20` sobre surface | **1.89** | ❌ | 6 usos: "Completados hoy", iconos de navegación a mapa |
| `text-white` sobre `bg-green-500` | **2.28** | ❌ | **Botones primarios**: "Iniciar tránsito", "Finalizar recorrido", "Completar servicio", "Confirmar cobro" |
| `text-divoc-navy` sobre `bg-divoc-gold` | 7.74 | ✅ | Botón primario dorado, "Entrar" |
| `text-divoc-navy/70` sobre gold | **4.29** | ❌ (marginal) | Subtítulo del banner de asignación |
| `text-divoc-navy/50` sobre gold | **2.71** | ❌ | Folio en el banner de asignación |
| `text-divoc-gold` sobre surface | 7.89 | ✅ | Hora, montos |
| `text-white` sobre `bg-red-500` (badge) | **3.76** | ❌ | Contador de viajes sin confirmar, `text-[10px]` |
| Badges de estado (`violet/blue/red/slate-400` sobre su tinte /10) | 5.6 – 8.7 | ✅ | `TripCard` |
| `text-red-300/60` sobre `red-500/10` | **3.98** | ❌ | Fecha de licencia vencida en Perfil |
| `text-amber-300/60` sobre `amber-500/10` | **5.03** | ✅ (margen fino) | Licencia por vencer |
| `text-green-300/60` sobre `green-500/10` | 5.15 | ✅ (margen fino) | "Buen trabajo." |

**Nota de uso en exteriores.** Los ratios que pasan AA con margen fino (5.0–5.3) son suficientes en interior pero no bajo sol directo, donde el contraste efectivo de un panel OLED cae de forma significativa. Los valores por encima de 7:1 (nivel AAA) son los únicos que puedo considerar seguros para este contexto de uso; `text-white/50` (5.24) y toda la familia `/60` de estados apenas cumplen.

**Lo más grave:** los botones primarios verdes están en **2.28:1**. `font-semibold` a 16px no califica como texto grande (requiere 18.66px bold), así que el umbral aplicable es 4.5:1. Son las acciones más importantes del app y son las peor contrastadas.

### 2.2 Zonas táctiles

`ui-context.md:165` fija el estándar propio del app en `min-h-14` (**56px**), más estricto que el mínimo WCAG AA de 44×44px. Medición de todos los elementos interactivos:

| Elemento | Clase | Alto real | vs 44px | vs 56px |
|---|---|---|---|---|
| Toggle mostrar/ocultar contraseña (Login) | icono `w-5 h-5` sin padding | **20px** | ❌ | ❌ |
| Cerrar banner de asignación | `w-7 h-7` | **28px** | ❌ | ❌ |
| "Confirmar" dentro de `TripCard` | `px-2.5 py-1 text-xs` | **24px** | ❌ | ❌ |
| "Llegué a la parada" / "Completar parada" | `px-2.5 py-1 text-xs` | **24px** | ❌ | ❌ |
| Abrir mapa de parada | `p-1` + icono `h-4 w-4` | **24px** | ❌ | ❌ |
| Botón refrescar (Hoy) | `w-9 h-9` | **36px** | ❌ | ❌ |
| Botón volver (TripDetail / CobroDirecto) | `h-9 w-9` | **36px** | ❌ | ❌ |
| Input propina / select forma de pago / textarea (CobroDirecto) | `px-3 py-2` + `text-base` | **42px** | ❌ | ❌ |
| "Confirmar viaje" / "Registrar contacto" | `px-4 py-3 text-sm` | **44px** | ✅ (justo) | ❌ |
| Inputs de Login | `py-3.5` + `text-base` | 54px | ✅ | ❌ (marginal) |
| Tabs de `BottomNav` | `py-3` + icono 20 + `text-xs` | 64px | ✅ | ✅ |
| `ActionButton`, "Confirmar cobro", "Cerrar sesión", "Entrar" | `min-h-14` | 56px | ✅ | ✅ |

**Sólo 4 de 13 familias de controles cumplen el estándar propio del app.** Los controles operativos de itinerarios multi-parada (24px) y el formulario de cobro (42px) son los casos de mayor riesgo real: un chofer con guantes o en movimiento no acierta a 24px.

Agravante de arquitectura de tap: en `TripCard` el botón "Confirmar" de 24px está **anidado dentro del `<button>` de 100% de ancho que navega al detalle** (`TripCard.tsx:55` contiene `TripCard.tsx:66`). Además de ser HTML inválido (`<button>` dentro de `<button>`), significa que cualquier tap impreciso sobre "Confirmar" navega a otra pantalla en lugar de confirmar.

### 2.3 Zoom, semántica y teclado

`index.html:5` declara `maximum-scale=1.0, user-scalable=no`: **falla WCAG 1.4.4 (Resize Text, nivel AA)**. Combinado con 41 usos de `text-xs` (12px), el chofer que no alcanza a leer una dirección bajo el sol **no puede hacer zoom**. Es la combinación más dañina del app para su contexto de uso.

Semántica correcta: `<main>` en `AppLayout.tsx:12`, `<nav>` en `BottomNav.tsx:12`, `<h1>` presente en las 5 vistas con contenido, `aria-label` correcto en el toggle de contraseña (`Login.tsx:91`) y en el botón de mapa de parada (`TripDetail.tsx:340`).

Faltantes: los `<label>` no están asociados a sus inputs (no hay `htmlFor`/`id` en ningún formulario); no hay `aria-live`/`role="status"` en el cronómetro de tiempo de espera ni en el aviso "Nueva marca registrada"; los spinners no exponen `aria-busy` ni texto alternativo.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-206 | Critical | `user-scalable=no, maximum-scale=1.0` bloquea el zoom (falla WCAG 1.4.4 AA); combinado con 41 usos de `text-xs`, el chofer no puede ampliar una dirección ilegible bajo luz solar | `apps/divoc-drivers/index.html:5` | Quitar `maximum-scale` y `user-scalable`; dejar `width=device-width, initial-scale=1.0` | XS |
| UX-207 | Critical | 9 familias de controles por debajo de 44×44px, incluyendo controles operativos de 24px (confirmar viaje en tarjeta, avanzar parada, abrir mapa) y todo el formulario de cobro a 42px | `TripCard.tsx:69`; `TripDetail.tsx:333,341`; `TripAssignedBanner.tsx:75`; `Hoy.tsx:61`; `TripDetail.tsx:242`; `CobroDirecto.tsx:66,96,110,122` | Elevar todo control a `min-h-14` (estándar propio) o como mínimo `min-h-11`; para iconos usar `p-3` alrededor de `h-6 w-6` | M |
| UX-208 | Critical | `text-white/30` (2.71:1) y `text-white/20` (1.89:1) usados en 20 lugares, incluyendo los **labels del formulario de cobro** y encabezados de sección | `CobroDirecto.tsx:92,106,119`; `TripDetail.tsx:309,372,398,407`; `Hoy.tsx:94,105`; `Proximos.tsx:64`; `Perfil.tsx:106,113`; `BottomNav.tsx:21` | Sustituir por `text-white/60` (7.00:1) para labels y encabezados; nunca por debajo de `/50` en texto legible | S |
| UX-209 | High | `text-white/40` = 3.82:1, por debajo de AA, en 20 usos: fecha del día, etiquetas de todos los `InfoRow`, "Recogida"/"Destino", folio, datos de Perfil | `Hoy.tsx:55,79`; `TripDetail.tsx:59,246,323,354,362,380`; `CobroDirecto.tsx:70,86`; `Perfil.tsx:11,58,98`; `TripCard.tsx:106,111` | Elevar a `text-white/60`; definir un token `text-muted` único en `tailwind.config.ts` en lugar de opacidades sueltas | S |
| UX-210 | High | Los botones primarios verdes (`bg-green-500` + `text-white`) están en 2.28:1 — las acciones más importantes del app son las peor contrastadas | `apps/divoc-drivers/src/pages/TripDetail.tsx:78`; `apps/divoc-drivers/src/pages/CobroDirecto.tsx:138` | Usar `text-white` sobre `bg-green-700` (#15803d → 5.5:1) o mantener verde con texto oscuro `text-divoc-navy` | XS |
| UX-211 | High | El toggle mostrar/ocultar contraseña añadido recientemente tiene zona táctil de 20×20px, la más pequeña del app | `apps/divoc-drivers/src/pages/Login.tsx:88-97` (clases en :94) | Añadir `p-3 -m-3` o fijar `h-12 w-12 flex items-center justify-center` manteniendo el posicionamiento absoluto | XS |
| UX-212 | High | `<button>` anidado dentro de `<button>`: HTML inválido, comportamiento indefinido en lectores de pantalla, y un target de 24px dentro de un target de navegación de ancho completo | `apps/divoc-drivers/src/components/TripCard.tsx:55` y `:66` | Convertir la tarjeta en `<div role="link">`+`onClick` o sacar "Confirmar" fuera de la tarjeta como fila propia debajo | S |
| UX-213 | Medium | Ningún `<label>` está asociado a su input (sin `htmlFor`/`id`): tocar la etiqueta no enfoca el campo y el lector de pantalla no la anuncia | `Login.tsx:57,74`; `CobroDirecto.tsx:92,106,119` | Añadir `id` en el input y `htmlFor` en el label en los 5 casos | XS |
| UX-214 | Medium | Los iconos de navegación a mapa —controles interactivos— usan `text-white/20` (1.89:1), por debajo del 3:1 exigido por WCAG 1.4.11 para componentes de UI | `apps/divoc-drivers/src/pages/TripDetail.tsx:341,357,365` | Subir a `text-divoc-gold` (8.57:1) o `text-white/60`; es además el control de "abrir navegación", el más buscado | XS |
| UX-215 | Medium | Sin `aria-live`/`role="status"` en el cronómetro de tiempo de espera, en el aviso "Nueva marca registrada" ni en los spinners (sin `aria-busy` ni texto alternativo) | `TripDetail.tsx:296-304`; `TripDetail.tsx:90`; `ProtectedRoute.tsx:10` | Envolver el bloque de espera en `role="status" aria-live="polite"`; añadir `aria-busy` y `<span class="sr-only">` a los spinners | S |
| UX-216 | Low | Contrastes menores por debajo de AA: badge de conteo blanco sobre `bg-red-500` a 3.76:1 con `text-[10px]`; folio del banner `divoc-navy/50` sobre dorado a 2.71:1; fecha de licencia vencida `red-300/60` a 3.98:1 | `BottomNav.tsx:29`; `TripAssignedBanner.tsx:68,71`; `Perfil.tsx:75` | Usar `bg-red-600` en el badge y `text-xs`; subir las opacidades del banner a `/80` | XS |

---

## 3. Consistencia responsive/layout

`grep` de prefijos de breakpoint (`sm:`, `md:`, `lg:`, `xl:`, `2xl:`) sobre `src/` devuelve **cero resultados**, y `tailwind.config.ts` no define breakpoints custom. Esto es **correcto y deliberado**: `ui-context.md:160` define el app como mobile-first con `max-w-md` centrado en escritorio, y eso es exactamente lo implementado (`AppLayout.tsx:12`, `BottomNav.tsx:13`, `TripAssignedBanner.tsx:61`, `TripDetail.tsx:427`). Es la dimensión más limpia del app y no requiere trabajo estructural.

El único problema real es de **safe area en iOS**. `BottomNav.tsx:12` aplica `pb-safe`, una clase que **no existe en Tailwind por defecto** y que este proyecto no define (no hay plugin de safe-area, `plugins: []`). Verificado en el CSS compilado: `pb-safe` no genera ninguna regla. En un iPhone con indicador de inicio, las etiquetas "Hoy/Próximos/Perfil" quedan en la franja del indicador. La barra de acción fija de `TripDetail` usa `bottom-20` (80px) sin ninguna reserva de safe area tampoco.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-217 | Medium | `pb-safe` no genera CSS (clase inexistente, sin plugin de safe-area): en iPhone la tab bar queda parcialmente bajo el indicador de inicio | `apps/divoc-drivers/src/components/BottomNav.tsx:12`; `apps/divoc-drivers/tailwind.config.ts:22` | Definir en `tailwind.config.ts` `spacing: { safe: 'env(safe-area-inset-bottom)' }` y usar `pb-[env(safe-area-inset-bottom)]`, o instalar `tailwindcss-safe-area` (MIT) previa aprobación de dependencia | XS |
| UX-218 | Low | La barra de acción fija usa `bottom-20` fijo sin reservar safe-area, por lo que en iPhone el botón primario se acerca al borde físico y a la zona de gesto | `apps/divoc-drivers/src/pages/TripDetail.tsx:426` | Cambiar a `bottom-[calc(5rem+env(safe-area-inset-bottom))]` una vez definido el token de la fila anterior | XS |
| UX-219 | Low | En escritorio la `BottomNav` se extiende a todo el ancho de la ventana mientras el contenido está limitado a `max-w-md`, rompiendo la ilusión de app móvil | `apps/divoc-drivers/src/components/BottomNav.tsx:12-13` | Aplicar `max-w-md mx-auto` y borde lateral al `<nav>` mismo, no sólo a su contenido interno | XS |

---

## 4. Consistencia visual contra `ui-context.md`

Esta app **sí tiene cobertura documentada** en `ui-context.md:133-179` (sección `drivoc.com`), así que la comparación es exigible.

**Lo que sí coincide.** El fondo base `divoc-navy-2 #0c0e14` (`tailwind.config.ts:9`) coincide exactamente con `--bg-base` documentado; `divoc-surface #151820` coincide con `--bg-surface`; `divoc-gold #C9A961` coincide con `--accent-primary`. Tipografía Inter, sin fuente display (correcto: `ui-context.md:157` prohíbe Playfair aquí). Tema oscuro único, sin toggle. Navegación por bottom tab bar de 3 pestañas, sin sidebar ni hamburger, exactamente como se documenta. `grep` de hex hardcodeados en `src/` → **0 resultados**: cumple `code-standards.md:78`.

**El defecto más visible del app.** `border-white/8` se usa **24 veces** y **no genera ninguna regla CSS**. Verificado empíricamente: Tailwind 3 sólo resuelve modificadores de opacidad de la escala `theme.opacity` (múltiplos de 5); `border-white/8`, `/12` y `/7` no compilan, `/15` sí. Como el preflight de Tailwind fija `border-color: #e5e7eb` para todos los elementos (`out.css:127`), cada `border border-white/8` renderiza un **borde gris claro #e5e7eb de 1px sobre fondo casi negro — 14.33:1 de contraste**. Afecta a prácticamente todas las tarjetas, al borde superior de la tab bar, al botón de refrescar, al botón de cerrar sesión y a las tarjetas del formulario de cobro. Es la razón por la que la estética oscura documentada no se está viendo en producción.

**Efecto secundario a considerar al corregirlo.** El contraste real entre `divoc-navy-2` (#0c0e14) y `divoc-surface` (#151820) es de **1.09:1** — prácticamente indistinguible. Hoy las tarjetas se separan del fondo únicamente por el borde roto. Al corregir a `border-white/10` (1.33:1) las tarjetas quedarán casi invisibles bajo luz solar. La corrección debe acompañarse de un borde con más presencia (`white/15` → validado que sí compila) o de una superficie más clara.

**Tipografía.** `ui-context.md:155` es explícito: *"mínimo `text-base` (16px). Nunca `text-sm` en elementos táctiles."* El conteo real es **41 `text-xs` + 31 `text-sm` frente a 6 `text-base`**. Las etiquetas de la tab bar son `text-xs` (`BottomNav.tsx:20`), y los botones "Confirmar viaje", "Registrar contacto con pasajero" y los de parada son `text-sm`/`text-xs` — todos elementos táctiles.

**Iconografía.** `ui-context.md:174` fija `h-6 w-6` como mínimo en elementos táctiles. No hay un solo icono `h-6 w-6` en elementos táctiles del app: predominan `h-4 w-4` y `w-5 h-5`. Adicionalmente hay 3 emojis (🚗 `Hoy.tsx:76`, 📅 `Proximos.tsx:56`, ⭐ `Perfil.tsx:99`) donde el documento exige Lucide stroke-based.

**Tokens documentados no implementados.** `ui-context.md:141-152` define `--text-muted #64748b`, `--border-default #1e2535`, `--state-active #22c55e`, `--state-pending #f59e0b`, `--state-cancel #ef4444`. Ninguno existe en `tailwind.config.ts`; el código usa opacidades sueltas de `white` y colores crudos de la paleta Tailwind (`green-500`, `amber-400`, `red-500`). En sentido inverso, la config define `divoc-navy #0B1B2B` y `divoc-gold-2 #B8954A`, que no aparecen en el documento de diseño.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-220 | Critical | `border-white/8` (24 usos) no compila en Tailwind 3; el preflight deja `border-color: #e5e7eb`, así que todas las tarjetas, la tab bar y los campos del formulario de cobro llevan un borde gris claro de 14.33:1 sobre fondo oscuro | `TripCard.tsx:60`; `TripDetail.tsx:242,283,308,371,376,397,406`; `CobroDirecto.tsx:66,85,91,96,100,105,110,118,122`; `Perfil.tsx:10,50,86,104,112,124`; `Hoy.tsx:61`; `BottomNav.tsx:12` | Reemplazo global `border-white/8` → `border-white/10`; añadir una regla de lint o un token `border-subtle` en `tailwind.config.ts` para que no vuelva a ocurrir | S |
| UX-221 | High | Tipografía sistemáticamente por debajo del mínimo documentado: 41 `text-xs` + 31 `text-sm` frente a 6 `text-base`, incluyendo elementos táctiles (tab bar, "Confirmar viaje", botones de parada) | `BottomNav.tsx:20`; `TripDetail.tsx:265,276,333`; conteo global sobre `apps/divoc-drivers/src/` | Elevar a `text-base` todo elemento táctil y todo dato operativo; reservar `text-xs` para metadatos no accionables | M |
| UX-222 | Medium | Los tokens documentados (`--text-muted`, `--border-default`, `--state-active/pending/cancel`) no existen en la config; el código usa opacidades sueltas y colores crudos de Tailwind, y la config añade `divoc-navy`/`divoc-gold-2` no documentados | `apps/divoc-drivers/tailwind.config.ts:7-13` vs `divoc-adn/ui-context.md:141-152` | Declarar los 5 tokens faltantes en la config y sustituir los colores crudos; o actualizar `ui-context.md` si la paleta real cambió — pero que exista una sola fuente de verdad | M |
| UX-223 | Medium | La separación tarjeta/fondo es de 1.09:1 (`#151820` vs `#0c0e14`); hoy las tarjetas sólo se distinguen por el borde defectuoso, así que al corregir UX-220 quedarán casi invisibles bajo luz solar | `apps/divoc-drivers/tailwind.config.ts:9-10` | Aclarar `divoc-surface` a ~`#1c2130` (≈1.5:1) o usar `border-white/15` en tarjetas; validar con el chofer en exterior antes de cerrar | S |
| UX-224 | Medium | Ningún icono táctil alcanza el mínimo documentado `h-6 w-6` (predominan `h-4 w-4` y `w-5 h-5`); además hay 3 emojis donde `ui-context.md:174` exige Lucide stroke-based | `BottomNav.tsx:27`; `TripDetail.tsx:342,357,365`; emojis en `Hoy.tsx:76`, `Proximos.tsx:56`, `Perfil.tsx:99` | Subir iconos táctiles a `h-6 w-6`; sustituir 🚗/📅/⭐ por `Car`, `CalendarDays` y `Star` de Lucide | S |
| UX-225 | Low | No se implementa la vibración en asignación nueva que `ui-context.md:167-168` documenta como parte del requisito "el driver no puede perderse un viaje nuevo" | `apps/divoc-drivers/src/components/TripAssignedBanner.tsx:22-27` (sin `navigator.vibrate` en todo `src/`) | Cubierto por UX-201; si se descarta, actualizar `ui-context.md` para que no prometa algo no implementado | XS |

---

## 5. Reutilización de componentes vs. duplicación

**Veredicto: el uso cero de `@divoc/ui` está justificado hoy, pero deja un hueco documental.**

Evidencia. `packages/ui/src/index.ts:1-2` se declara a sí mismo como *"Shared React components for cdivoc-web, divoc-ops and midivoc-client"* — `divoc-drivers` está explícitamente fuera de su alcance. Los 6 exports actuales son:

| Export | Por qué no aplica a drivers |
|---|---|
| `LocationAutocomplete` | Entrada de direcciones; el chofer nunca captura direcciones, sólo las consume |
| `ItineraryBuilder` + `useItineraryBuilder` + `estimate` | Construcción de itinerarios multi-día; es trabajo de operaciones |
| `DueDateCalendar` | Vencimientos de cobranza; no existe en el dominio del chofer |
| `ServiceFinancialBreakdown` / `PdfButton` | Desglose financiero y PDF de back-office |
| `ActionButton` | Homónimo, pero incompatible: tema claro (`bg-cyan-700`, `border-slate-200`, `bg-white`), `px-4 py-2 text-sm` (≈36px) e icono `FileText` fijo — la mitad de la altura mínima del app de choferes y con la paleta equivocada |

Es decir, no hay ni un solo componente compartido que `divoc-drivers` esté reimplementando. El `ActionButton` local (`TripDetail.tsx:66-93`) no duplica al compartido: implementa `min-h-14`, tema oscuro y 3 variantes propias. Correcto.

Sí hay reutilización donde importa: las etiquetas de estado operativo vienen de `@divoc/shared-types` (`OPERATIONAL_STATUS_LABELS`, `computeSeverity`, `waitingTimeMarkThresholdMin`, `PAYMENT_METHODS`, `PAYMENT_METHOD_LABELS`), no duplicadas.

El hueco real es menor: los mapas `STATUS_LABEL`/`STATUS_CLASS` de estado de reserva sí están duplicados entre apps y frente a la tabla de `ui-context.md:75-84`.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-226 | Low | `STATUS_LABEL`/`STATUS_CLASS` de estados de reserva duplicados localmente, con las mismas etiquetas presentes en otra app y en `ui-context.md` | `apps/divoc-drivers/src/components/TripCard.tsx:8-28`; `apps/midivoc-client/src/pages/Dashboard.tsx:10`; `divoc-adn/ui-context.md:75-84` | Mover `RESERVATION_STATUS_LABELS` a `@divoc/shared-types` junto a `OPERATIONAL_STATUS_LABELS`, que ya vive ahí | S |
| UX-227 | Low | No existen primitivas oscuras compartidas; `divoc-drivers` construye localmente `ActionButton`, `InfoRow`, skeleton, empty-state y badge de estado. Aceptable mientras sea la única app oscura, pero sin decisión escrita | `TripDetail.tsx:48-93`; `Perfil.tsx:8-15`; `Hoy.tsx:68-80`; `packages/ui/src/index.ts:1` | Dejar constancia en `ui-context.md` de que `@divoc/ui` es tema claro y que drivers mantiene sus propias primitivas; revisar sólo si aparece una segunda app oscura | XS |

---

## 6. UX de validación de formularios

`code-standards.md:69` es explícito: *"Forms always use React Hook Form + Zod resolver. Never build ad-hoc form state."* **Ninguno de los dos formularios del app lo cumple**: `react-hook-form`, `@hookform/resolvers` y `zod` no figuran en `apps/divoc-drivers/package.json`, y ambos formularios usan `useState` suelto.

En `Login` esto es tolerable (2 campos, validación de 10 dígitos en `Login.tsx:26-30`, uso correcto de `<form onSubmit>`, `required`, `autoComplete`, `inputMode="numeric"` y bloqueo de doble submit vía `disabled={loading}`).

En **`CobroDirecto` no es tolerable, porque maneja dinero del pasajero**:

- **No hay `<form>`.** El submit es un `onClick` (`CobroDirecto.tsx:135-141`), por lo que el `min="0"` del input de propina (`:94`) es completamente inerte y la tecla Enter no envía.
- **Propina negativa aceptada por el cliente.** `parseFloat(tip) || 0` (`:42`) acepta `-50` sin objeción, lo suma al total mostrado (`:43`) y lo envía. El servidor sí lo rechaza — `driverCollectPaymentSchema` en `packages/shared-types/src/index.ts:400-404` declara `tip: z.number().min(0)` — pero el 400 llega al chofer como el texto crudo **"Invalid request"**, en inglés y sin decirle qué corregir. Un `parseFloat` de `"1O0"` da `NaN` y se convierte silenciosamente en 0, cobrando la propina de menos sin avisar.
- **El esquema Zod que falta ya existe y ya está al alcance.** El app ya importa de `@divoc/shared-types` (`CobroDirecto.tsx:3`), así que `driverCollectPaymentSchema` está disponible sin dependencias nuevas más allá de RHF + resolver.
- **Fallo de red a mitad del envío deja un estado indeterminado.** `submit` captura el error y muestra `(e as Error).message` (`:56`), que ante red caída es literalmente **"Failed to fetch"**. El chofer no sabe si el cobro quedó registrado en el servidor o no; si reintenta, no hay clave de idempotencia en la petición (`api.ts:130-135`), así que un reintento tras una respuesta perdida puede duplicar el registro financiero. Es el riesgo más serio del formulario, y es exactamente el escenario esperable en el contexto de uso del app.
- **Sin confirmación de éxito.** Tras el cobro, `navigate(-1)` (`:54`) devuelve a `TripDetail` sin ningún acuse. El único indicio de que el dinero se registró es que el botón de la pantalla anterior cambió de "Registrar Cobro" a "Completar servicio".
- Aciertos: `busy` bloquea el doble submit (`:138`), el caso "monto no autorizado" está bien resuelto con un bloqueo explícito (`:75-82`), y el total se recalcula en vivo (`:126-131`).

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-228 | High | El formulario de cobro no usa React Hook Form + Zod pese a que `driverCollectPaymentSchema` ya existe en `@divoc/shared-types` y el archivo ya importa de ese paquete; incumple `code-standards.md:69` en la pantalla que maneja dinero | `apps/divoc-drivers/src/pages/CobroDirecto.tsx:17-20,45-60`; `packages/shared-types/src/index.ts:400-404` | Migrar a `useForm({ resolver: zodResolver(driverCollectPaymentSchema) })` con `<form onSubmit={handleSubmit(...)}>` y errores por campo | S |
| UX-229 | High | Propina negativa y no numérica aceptadas por el cliente: `parseFloat(tip) \|\| 0` deja pasar `-50` (se resta del total) y convierte texto inválido en 0 en silencio; el `min="0"` del input es inerte al no haber `<form>` | `apps/divoc-drivers/src/pages/CobroDirecto.tsx:42,45-60,93-97` | Cubierto por UX-228; adicionalmente traducir el 400 del servidor a un mensaje accionable en español en vez de mostrar "Invalid request" | S |
| UX-230 | High | Fallo de red a mitad del envío del cobro deja un estado indeterminado: el chofer ve "Failed to fetch" y no sabe si el pago se registró; no hay clave de idempotencia, por lo que un reintento puede duplicar el registro financiero | `apps/divoc-drivers/src/pages/CobroDirecto.tsx:45-60`; `apps/divoc-drivers/src/lib/api.ts:130-135` | Enviar un `Idempotency-Key` (UUID generado al montar la pantalla) y, ante fallo, mostrar "No pudimos confirmar el cobro — vuelve a intentar, no se duplicará"; el backend debe honrar la clave | M |
| UX-231 | Medium | El formulario de cobro no usa `<form>`: la tecla Enter no envía y los atributos de validación nativa (`min`, `step`) no se aplican nunca | `apps/divoc-drivers/src/pages/CobroDirecto.tsx:83-142` | Envolver en `<form onSubmit>` (cubierto por UX-228) | XS |
| UX-232 | Medium | Los errores se muestran como el mensaje técnico crudo de la excepción ("Failed to fetch", "HTTP 500", "UNAUTHORIZED", "Invalid request"), en inglés y sin acción sugerida | `CobroDirecto.tsx:56,133`; `apps/divoc-drivers/src/lib/api.ts:44,49` | Mapear en `api.ts` los errores conocidos a mensajes en español informal y accionables; nunca renderizar `error.message` directo | S |
| UX-233 | Medium | Tras un cobro exitoso no hay ninguna confirmación: `navigate(-1)` regresa en silencio y el único indicio es que un botón cambió de texto en la pantalla anterior | `apps/divoc-drivers/src/pages/CobroDirecto.tsx:54` | Mostrar una pantalla o toast de acuse con el total cobrado y el método antes de regresar | S |

---

## 7. Estados de carga/error/vacío

Cobertura real por vista:

| Vista | Carga | Vacío | Error |
|---|---|---|---|
| `Hoy` | ✅ skeleton (`Hoy.tsx:67-72`) | ✅ (`:73-80`) | ❌ **ninguno** |
| `Proximos` | ✅ skeleton (`Proximos.tsx:49-52`) | ✅ (`:53-60`) | ❌ **ninguno** |
| `Perfil` | ✅ skeleton (`Perfil.tsx:83-84`) | ✅ (`:103-107`) | ❌ **ninguno** |
| `TripDetail` | ✅ spinner (`TripDetail.tsx:212-218`) | n/a | ⚠️ redirige a `/` sin mensaje (`:112`) |
| `CobroDirecto` | ✅ spinner (`CobroDirecto.tsx:31-37`) | ✅ bloqueo por monto no autorizado (`:75-82`) | ⚠️ redirige a `/` al cargar (`:27`); ✅ en el submit (`:133`) |
| `Login` | ✅ spinner en botón | n/a | ✅ (`Login.tsx:101-106`) |

**El patrón que más daño hace en este contexto:** `Hoy.tsx:22-32` y `Proximos.tsx:27-31` usan `.finally()` sin `.catch()`. Si la petición falla —lo esperable con cobertura celular intermitente— el estado `trips` queda en `[]` y la pantalla muestra **"Sin viajes por hoy · Disfruta tu día libre"**. Un fallo de red se presenta al chofer como la afirmación positiva de que no tiene trabajo. Es indistinguible de la verdad y puede costar un servicio. Lo mismo en `Perfil.tsx:28-32`, donde un fallo de red produce "No se encontró perfil de chofer".

**Tolerancia offline: no implementada.** `project-overview.md:143` la exige explícitamente (*"Mobile-first, offline-tolerant UI"*). Lo verificado en el código:

- No hay service worker ni `manifest.json` (no existe `apps/divoc-drivers/public/`).
- No hay TanStack Query — `code-standards.md:66` la exige y el app usa `useEffect` + `fetch` directo, perdiendo reintento automático, caché y `refetchOnReconnect` que resolverían buena parte del problema de fábrica.
- `api.ts` usa `fetch` nativo (`:17`), contra `code-standards.md:70` que exige instancia Axios tipada.
- No se usa `navigator.onLine` ni el evento `online`/`offline` en ninguna parte: no hay indicador de conexión.
- No hay cola de acciones diferidas, ni actualización optimista con rollback, ni reintentos.
- `index.html:10-12` carga Inter desde Google Fonts: sin red, la tipografía cae a la genérica del sistema con el desplazamiento de layout correspondiente.

En la práctica el app es **online-only**: sin señal, no se puede avanzar un estado, ni confirmar un viaje, ni registrar un cobro, y el chofer no recibe ninguna explicación de por qué.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-234 | High | `Hoy`, `Próximos` y `Perfil` no tienen estado de error: un fallo de red se renderiza como estado vacío legítimo ("Sin viajes por hoy · Disfruta tu día libre"), afirmando al chofer que no tiene trabajo | `Hoy.tsx:22-32,73-80`; `Proximos.tsx:27-31,53-60`; `Perfil.tsx:28-32,103-107` | Añadir `catch` con estado `error` diferenciado y botón "Reintentar"; nunca colapsar error en vacío | S |
| UX-235 | High | Un fallo transitorio al cargar el detalle del viaje o la pantalla de cobro expulsa al chofer a `/` sin ningún mensaje, indistinguible de un viaje inexistente o sin permiso | `TripDetail.tsx:112`; `CobroDirecto.tsx:27` | Distinguir 404/403 (redirigir con aviso) de error de red (mostrar pantalla de reintento en el sitio) | S |
| UX-236 | High | La tolerancia offline exigida en `project-overview.md:143` no está implementada: sin service worker, sin manifest, sin TanStack Query, sin indicador de conexión, sin cola de acciones ni reintentos | `apps/divoc-drivers/package.json` (sin `@tanstack/react-query`); `src/lib/api.ts:15-53`; sin `public/`; sin uso de `navigator.onLine` | Ver "Temas para escalación" #2. Mínimo viable inmediato: indicador de estado de conexión + reintento manual; solución completa requiere plan aparte | L |
| UX-237 | Medium | Confirmar viaje desde la tarjeta y actualizar el estado de una parada no manejan error: el spinner se apaga y el estado no cambia, sin explicación | `TripCard.tsx:42-52`; `TripDetail.tsx:185-194,196-206` | Añadir `catch` con mensaje inline en la tarjeta/parada afectada | S |

---

## 8. Señales de performance

`vite build` real ejecutado en esta sesión (`vite v5.4.21`, 1626 módulos):

| Artefacto | Crudo | Gzip |
|---|---|---|
| `react-vendor` | 142.18 kB | 45.55 kB |
| `vendor` | 82.67 kB | 22.47 kB |
| `index` (las 6 páginas) | 60.50 kB | 14.92 kB |
| `realtime` (socket.io) | 31.33 kB | 9.75 kB |
| `icons` (lucide, tree-shaken) | 10.44 kB | 2.52 kB |
| `router` | 4.62 kB | 2.10 kB |
| CSS | 17.32 kB | 4.18 kB |
| **Total** | **≈349 kB** | **≈101 kB** |

**El tamaño total es bueno** para una app móvil: ~101 kB gzip. `manualChunks` en `vite.config.ts:12-24` está bien planteado y el tree-shaking de `lucide-react` funciona (10 kB para ~20 iconos). No hay imágenes en el proyecto (`public/` no existe), así que no hay problema de formato ni de lazy loading de imagen.

Tres puntos concretos:

1. **`zod` viaja en el bundle sin usarse para validar.** Confirmado con `grep` sobre `dist/assets/vendor-*.js`. Entra por el barrel de `@divoc/shared-types`, del que el app sólo consume constantes y una función pura. Es la mayor parte del chunk `vendor` de 82.67 kB. La ironía es que **si se implementa UX-228 el costo queda justificado**; hoy es peso muerto sobre una conexión celular.
2. **Inter se carga desde Google Fonts** (`index.html:10-12`): stylesheet render-blocking desde un tercero, que además falla sin red y contradice el objetivo de soberanía de datos y la migración a homelab del proyecto.
3. **Sin code splitting por ruta:** las 6 páginas están en el chunk `index` de 60.5 kB. Con este tamaño no es urgente, pero `CobroDirecto` sólo la ve una fracción de los viajes.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-238 | Medium | `zod` se empaqueta en el chunk `vendor` (82.67 kB / 22.47 kB gzip) vía el barrel de `@divoc/shared-types`, aunque el app no valida nada con Zod | `apps/divoc-drivers/src/pages/CobroDirecto.tsx:3`; `TripDetail.tsx:3-8`; `dist/assets/vendor-*.js` | Preferido: implementar UX-228 y así usar lo que ya se paga. Alternativa: exponer subpaths sin Zod en `@divoc/shared-types` (constantes/labels puros) | M |
| UX-239 | Medium | Inter se carga desde Google Fonts: stylesheet render-blocking de un tercero, que falla sin red (fallback a genérica con salto de layout) y choca con el objetivo de soberanía de datos y migración a homelab | `apps/divoc-drivers/index.html:10-12` | Auto-hospedar Inter como woff2 con `font-display: swap` y `preload`; aplica igual al resto de frontends | S |
| UX-240 | Medium | Sin `manifest.json`, sin iconos y sin service worker, pese a declarar `apple-mobile-web-app-capable`: al añadir a pantalla de inicio el chofer obtiene un icono en blanco y una app sin ningún soporte offline | `apps/divoc-drivers/index.html:6`; no existe `apps/divoc-drivers/public/` | Añadir manifest + iconos como paso 1; el service worker se decide junto con UX-236 | S |
| UX-241 | Low | Sin code splitting por ruta: las 6 páginas viajan en el chunk `index` de 60.5 kB, incluida `CobroDirecto`, que aplica a una fracción de los viajes | `apps/divoc-drivers/src/App.tsx:5-10` | `React.lazy` + `Suspense` para `CobroDirecto`, `TripDetail` y `Perfil` | S |

---

## 9. Consistencia de copy/tono

`ui-context.md:176-179` define para esta app **español mexicano informal, "tú", nunca "usted"**. Es una decisión de diseño deliberada y no se marca como inconsistencia.

**El tono se respeta casi por completo.** El barrido de todas las cadenas visibles confirma el registro correcto: "Accede a tu plataforma de trabajo", "Ingresa tu número de teléfono a 10 dígitos", "Disfruta tu día libre", "Contacta al administrador", "Buen trabajo.", "Sin viajes por ahora" — coincide incluso con los ejemplos literales del documento de diseño (`ui-context.md:178`).

**Una sola desviación**, y está en la pantalla de dinero: `CobroDirecto.tsx:80` dice *"Contacte a Control antes de continuar"* — imperativo de usted, el único del app. Delata que esa pantalla se redactó con el registro de `divoc-ops`.

Dos observaciones menores adicionales:

- `TripDetail.tsx:451` usa el anglicismo "Waiting Time" junto a su traducción en el mismo botón ("Iniciar parada / Waiting Time"). Es jerga operativa interna de DIVOC, no un descuido, pero duplicar el concepto en un botón que debe leerse de un vistazo mientras se maneja va contra el principio "una pantalla, una tarea".
- `Perfil.tsx:112-118` muestra siempre "✅ Documentos registrados" sin comprobar nada: es un texto fijo dentro de `{profile && ...}`. Afirma al chofer un estado documental que el sistema no verificó, en la misma pantalla que sí calcula correctamente el vencimiento de licencia. Además es un placeholder en código entregable, contra `code-standards.md:111`.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-242 | Medium | Única fuga de "usted" en el app, y está en la pantalla de cobro: "Contacte a Control antes de continuar" | `apps/divoc-drivers/src/pages/CobroDirecto.tsx:80` | Cambiar a "Habla con Control antes de continuar" (y añadir el botón de contacto de UX-204) | XS |
| UX-243 | Medium | "Documentos registrados" con palomita verde es texto fijo sin verificación alguna: afirma al chofer un estado documental no comprobado por el sistema | `apps/divoc-drivers/src/pages/Perfil.tsx:112-118` | Mostrar el estado real por documento, o retirar el bloque hasta que exista el dato; no dejar el placeholder en producción | S |
| UX-244 | Low | "Iniciar parada / Waiting Time" duplica el mismo concepto en dos idiomas dentro de un botón que debe leerse de un vistazo mientras se maneja | `apps/divoc-drivers/src/pages/TripDetail.tsx:451` | Dejar sólo "Iniciar espera"; conservar "Waiting Time" en la nomenclatura interna y en `divoc-ops`, no en el botón del chofer | XS |

---

## Resumen

### Conteo de hallazgos por severidad

| Severidad | Cantidad | Equivalente P1/P2/P3 |
|---|---|---|
| **Critical** | 5 | P1 |
| **High** | 13 | P1 |
| **Medium** | 18 | P2 |
| **Low** | 9 | P3 |
| **Total** | **45** | 18 en P1 |

IDs usados: **UX-200 a UX-244**. Rango asignado (UX-200 a UX-249) no agotado; quedan 5 IDs libres.

Críticos: UX-200 (cancelaciones invisibles), UX-206 (zoom bloqueado), UX-207 (zonas táctiles), UX-208 (contraste `/30` y `/20`), UX-220 (`border-white/8` no compila).

### Lectura general

El app tiene una arquitectura de interacción **bien pensada** para su propósito: una tarea por pantalla, una o dos acciones máximo, tarjeta de viaje activo siempre arriba, `max-w-md` mobile-first sin un solo breakpoint desperdiciado, tono informal correcto, cero hex hardcodeados, bundle de 101 kB gzip y reutilización correcta de `@divoc/shared-types` para la máquina de estados. El diseño de interacción no es el problema.

El problema es de **ejecución en la capa física y de resiliencia**: tres cuartas partes de los controles no alcanzan el estándar táctil que el propio proyecto se fijó, el texto secundario incumple AA de forma sistemática, el zoom está bloqueado, el borde de todas las tarjetas se renderiza en gris claro por un modificador de opacidad que Tailwind no soporta, y el app se rompe en silencio ante red caída —presentando el fallo como "no tienes viajes hoy"— en una app cuyo requisito explícito es ser tolerante a la falta de conexión.

Buena parte del trabajo es barato: UX-206, UX-210, UX-211, UX-213, UX-214, UX-217, UX-242 y UX-244 son todos XS. UX-220 es un reemplazo global de una cadena. Con eso y el manejo de errores (UX-202, UX-234, UX-235, esfuerzo S) se resuelve la mayoría de los P1.

### Temas para escalación (requieren decisión de Daniel, no de un agente)

1. **Ausencia de diálogos de confirmación frente a taps accidentales irreversibles.** La decisión de no confirmar cambios de estado está documentada (`project-overview.md:200`) y la respeto: prioriza velocidad, que es lo correcto para un chofer en movimiento. Pero en `TripDetail.tsx:449-457`, el estado `in_transit` muestra dos botones `min-h-14` a **8px de separación** (`space-y-2`): "Iniciar parada / Waiting Time" arriba y "Finalizar recorrido" abajo. Un tap impreciso en un vehículo en movimiento termina el recorrido, el evento entra en la bitácora inmutable y el chofer no tiene forma de corregirlo desde la app. **Propuesta para tu decisión:** mantener cero diálogos, pero (a) añadir un "Deshacer" temporizado de 5 s únicamente en las transiciones irreversibles (`finishing`, `completed`), y/o (b) separar visualmente los dos botones (gap mayor, colores más distintos). Opción (a) preserva la velocidad y sólo actúa cuando el chofer se da cuenta del error. No lo implemento sin tu visto bueno porque toca una decisión de diseño ya tomada.

2. **Alcance real de "offline-tolerant" (UX-236).** El requisito está escrito en `project-overview.md:143` y hoy no existe nada de eso. Cumplirlo de verdad significa service worker + manifest + cola de acciones diferidas con reconciliación en el servidor: esfuerzo L, con implicaciones en la API (idempotencia, resolución de conflictos de estado). Necesito saber si esto está dentro de Fase 2 tal como se comprometió o si califica como Change Order. Nota relacionada: adoptar TanStack Query (ya exigida por `code-standards.md:66` y hoy ausente en esta app) resolvería gratis el reintento y el `refetchOnReconnect`, que es el 60% del valor percibido.

3. **Contradicción documento/implementación sobre quién cobra.** `project-overview.md:54-55` dice que el chofer *"completes the service without entering payment data"* y que operaciones registra después tarifa, propina y método. La implementación tiene al chofer registrando propina y forma de pago en `CobroDirecto`. Como esto toca dinero y la conciliación de Jonathan, hay que decidir cuál es la fuente de verdad y actualizar la otra. Si el flujo de cobro directo es correcto, conviene confirmarlo con Janeth por escrito antes de Hito 3.

4. **`at_point` no existe en la máquina de estados documentada.** El código implementa `assigned → en_route_pickup → at_point → passenger_on_board → in_transit ↔ waiting → finishing → completed`, mientras `project-overview.md:72` documenta la secuencia sin `at_point`. No es un defecto de UX pero deja `divoc-adn/` desactualizado; conviene alinearlo en la misma pasada.

5. **Inter desde Google Fonts (UX-239) frente a la soberanía de datos.** Auto-hospedar la fuente es trivial técnicamente, pero afecta a los 5 frontends por igual y encaja mejor como decisión transversal en la Fase 2 de reconciliación que como cambio unilateral en esta app.

6. **Plataforma real de la flota (iOS vs Android).** Determina la prioridad de UX-217/UX-218 (safe area). Si los choferes usan iPhone, sube a High; si es Android mayoritario, se queda en Low. Dato que tú tienes y yo no.

7. **Herramienta de accesibilidad automatizada.** Ya está abierta en `00-metodologia.md` §6 y sigue pendiente. Todos los ratios de contraste de este documento se calcularon a mano desde los tokens; conviene automatizarlo antes de una ronda 2, sobre todo porque UX-220 (una clase de Tailwind que no compila) es exactamente el tipo de defecto que una herramienta automatizada detecta y una revisión de código no.
