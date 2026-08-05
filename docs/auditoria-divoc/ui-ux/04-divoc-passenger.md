# 04 - divoc-passenger - Auditoría UI/UX

Fecha: 2026-08-05.
Rama: `audit/divoc-production-readiness`.
Commit base: `df32c24` (`docs(audit): add backend/infra production-readiness audit`).
Rango de IDs asignado: **UX-150 a UX-199**. Usados: UX-150 a UX-197 (48 hallazgos). Sin desbordamiento de rango.

## Alcance

App auditada: `apps/divoc-passenger` — rastreo de viaje para el pasajero final, servida en `pasajero.cdivoc.com`, sin cuenta ni login. El acceso es un enlace tokenizado de 64 caracteres hex (`/viaje/<token>`) que expira 48 h después de la hora programada del servicio (`apps/divoc-api/src/services/reservations.service.ts:835-850`).

Superficie de código revisada (886 líneas totales en `src/`):

| Archivo | Líneas |
|---|---|
| `apps/divoc-passenger/src/App.tsx` | 163 |
| `apps/divoc-passenger/src/index.css` | 143 |
| `apps/divoc-passenger/src/components/RouteMap.tsx` | 155 |
| `apps/divoc-passenger/src/components/ChangeRequestForm.tsx` | 139 |
| `apps/divoc-passenger/src/components/TripStatus.tsx` | 109 |
| `apps/divoc-passenger/src/components/TripDetails.tsx` | 74 |
| `apps/divoc-passenger/src/components/DriverCard.tsx` | 49 |
| `apps/divoc-passenger/src/components/LoadingScreen.tsx` | 22 |
| `apps/divoc-passenger/src/lib/api.ts` | 22 |
| `apps/divoc-passenger/src/main.tsx` | 10 |

**Nota sobre estructura (corrige una premisa del encargo):** la app **sí** tiene carpeta `src/components/` con 6 componentes extraídos. `App.tsx` son 163 líneas y actúa solo como orquestador (máquina de estados de 3 vías + shell + badge de conexión). **No hay riesgo de mantenibilidad por tamaño de archivo aquí**; el único candidato razonable a extracción es `ConnectionBadge` (`App.tsx:145-163`, 19 líneas) a `src/components/ConnectionBadge.tsx`, y es cosmético, no urgente. Para el compromiso de soporte a 6 años, la estructura de esta app es la más limpia del ecosistema. Los riesgos de mantenimiento reales que sí encontré son de otro tipo: acoplamiento a decisiones no documentadas (paleta propia, tokens homónimos con valor distinto) y desviaciones de `code-standards.md` (fetch directo, formulario ad-hoc).

**Contexto de riesgo que pondera toda la auditoría:** el pasajero es un usuario externo, sin cuenta, sin historial, típicamente en celular, con datos móviles, posiblemente en la calle esperando o dentro de un vehículo en movimiento, y **sin ruta de soporte dentro de la app**. Llega desde un único enlace. Si el enlace falla, no tiene alternativa. Por eso los estados de error, la legibilidad móvil y el contraste se califican aquí como Critical/High donde en un back-office serían Medium.

---

## 1. Evaluación heurística

**H1 (visibilidad del estado del sistema).** Bien resuelto en lo visual: `TripStatus` da etiqueta + mensaje + punto de color por estado, y hay un badge de conexión en vivo. Dos fallas: el badge está **oculto en móvil** (`hidden ... sm:flex`, `App.tsx:152`), justo en el dispositivo dominante; y el socket solo actualiza `status`, nunca refetchea el viaje, así que datos que llegan después de la carga inicial (conductor, unidad, placa) no aparecen nunca sin recargar. El backend refuerza esto: `emitToPassenger` solo se dispara para `in_progress`, `completed` y `cancelled` (`apps/divoc-api/src/services/reservations.service.ts:1268-1274`, `apps/divoc-api/src/services/operational-flow.service.ts:200-210`) — la transición `assigned`, que es exactamente cuando el pasajero quiere saber quién lo recoge, **no se emite**.

**H2 (correspondencia con el mundo real).** El lenguaje es correcto y del dominio ("traslado", "folio", "unidad", "matrícula"). Pero hay una promesa implícita rota: un badge que dice "En vivo" junto a un mapa hace esperar seguimiento del vehículo. El mapa es estático (origen, destino y una polilínea punteada recta entre ambos, `RouteMap.tsx:95-110`); no existe evento de posición hacia el namespace `/passenger`. Además, la polilínea recta se lee como "ruta" cuando no lo es.

**H3 (control y libertad).** Superficie mínima e intencional. El único punto de control es `ChangeRequestForm`, correctamente enmarcado como solicitud no automática (`ChangeRequestForm.tsx:82`). Sin hallazgos.

**H4 (consistencia y estándares).** Interna: alta. Contra el resto del monorepo: divergente (ver dimensión 4).

**H5 (prevención de errores).** Débil en el formulario: no impone los límites del esquema compartido, ni `maxLength`, ni contador (ver dimensión 6).

**H6 (reconocimiento antes que recuerdo).** Correcto: todo el contexto del viaje está en pantalla, sin navegación.

**H7 (flexibilidad y eficiencia).** No aplica de forma significativa: una sola vista, sin usuarios expertos ni atajos. Sin hallazgos.

**H8 (diseño estético y minimalista).** Es el punto fuerte de la app. Jerarquía clara, un solo `h1`, una tarjeta por concepto, sin ruido. La crítica es la contraria: el minimalismo se llevó por delante la legibilidad, resolviendo la jerarquía con **opacidad** en lugar de tamaño/peso (ver dimensión 2).

**H9 (reconocer, diagnosticar y recuperarse de errores).** El fallo más grave de la app. `App.tsx:40` colapsa **cualquier** rechazo de la promesa —404, 500, timeout, DNS, pérdida de señal en un túnel— a un único estado `invalid` que le dice al pasajero que su enlace está muerto. Sin reintento, sin distinguir causa. Un pasajero en el estacionamiento del aeropuerto con mala señal recibe "Enlace no válido o expirado" y concluye, incorrectamente, que perdió el acceso a su servicio.

**H10 (ayuda y documentación).** Inexistente. La pantalla de error remite a "su coordinador de servicios" (`App.tsx:81`) sin nombre, teléfono ni WhatsApp; un pasajero al que un cliente corporativo le reenvió el enlace probablemente no sabe quién es. Tampoco se comunica en ninguna parte que el enlace tiene vigencia de 48 h.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-150 | Critical | Cualquier fallo de red o error 5xx se presenta al pasajero como "Enlace no válido o expirado". `.catch(() => setState('invalid'))` no discrimina causa ni código HTTP | `apps/divoc-passenger/src/App.tsx:40`; `apps/divoc-passenger/src/lib/api.ts:5-8` | Separar el estado `invalid` (404/410) del estado `error` (red/5xx). Para error de red: mensaje "No pudimos conectar" + botón "Reintentar". El `status` ya viaja en el error de `api.ts:7`, solo falta usarlo | S |
| UX-151 | High | La pantalla de enlace inválido es un callejón sin salida: sin reintento, sin canal de contacto y con una referencia ("su coordinador de servicios") que un pasajero externo no puede resolver | `apps/divoc-passenger/src/App.tsx:79-82` | Agregar teléfono y WhatsApp de operación DIVOC como enlaces `tel:` / `wa.me` accionables, más un botón "Reintentar". Explicar la vigencia de 48 h | S |
| UX-152 | High | Los cambios de estado por socket no refrescan el viaje: si el conductor se asigna con la página abierta, la tarjeta de conductor/unidad nunca aparece. Además el backend no emite la transición `assigned` al pasajero | `apps/divoc-passenger/src/App.tsx:53-62`; `apps/divoc-api/src/services/reservations.service.ts:1268-1274` | En `trip:status_changed`, volver a llamar `fetchTrip(token)` en lugar de mutar solo `status`. Emitir también en `assigned` (cambio de 1 línea en el servicio) | S |
| UX-153 | Medium | El badge de conexión en vivo está oculto por debajo de 640px (`hidden ... sm:flex`): el indicador de estado del sistema desaparece en el dispositivo principal del pasajero | `apps/divoc-passenger/src/App.tsx:152` | Mostrarlo siempre; en móvil reducirlo a punto de color + `aria-label`, o moverlo bajo el folio | XS |
| UX-154 | Medium | "En vivo" + mapa sugieren seguimiento del vehículo, que no existe: el mapa solo dibuja origen, destino y una recta punteada; no hay evento de posición hacia `/passenger` | `apps/divoc-passenger/src/components/RouteMap.tsx:95-110`; `apps/divoc-api/src/realtime/socket.ts:109` | Corto plazo: rotular el badge como "Estado en vivo" y el mapa como "Trayecto programado (referencia)". Mediano plazo: decidir si se expone la posición del vehículo (ver escalaciones) | S |
| UX-155 | Medium | Las paradas intermedias llegan del API (`stops` con dirección, secuencia y hora) pero nunca se muestran: un itinerario multiparada se le presenta al pasajero como un simple A→B | `apps/divoc-api/src/services/passenger-portal.service.ts:22-26`; `packages/shared-types/src/index.ts:1404-1428` (sin `stops`); `apps/divoc-passenger/src/components/RouteMap.tsx:59` | Agregar `stops` a `passengerTripSchema` y renderizarlas como puntos numerados en el mapa y como lista en el resumen de trayecto | M |
| UX-156 | Medium | `redirectedFromFolio` (servicio fusionado en otro) se calcula en el backend pero el frontend no lo tipa ni lo muestra: el pasajero ve un folio distinto al que recibió, sin explicación | `apps/divoc-api/src/services/passenger-portal.service.ts:59`; `apps/divoc-passenger/src/App.tsx:103` | Exponer el campo en el esquema compartido y mostrar un aviso: "Su servicio <folio anterior> fue integrado al servicio <folio nuevo>" | S |
| UX-157 | Medium | Los mensajes de estado `no_show` ("Contáctenos para reprogramar") y `merged` ("Consulte los detalles actualizados") piden una acción sin ofrecer el medio para ejecutarla | `apps/divoc-passenger/src/components/TripStatus.tsx:14,66` | Acompañar esos dos estados con el bloque de contacto de UX-151 | XS |
| UX-158 | Low | No hay ninguna indicación de que el enlace caduca a las 48 h; el pasajero no puede anticipar la pérdida de acceso ni guardar la información antes | `apps/divoc-passenger/src/App.tsx:136-139` | Añadir al pie: "Este enlace estará disponible hasta 48 horas después de su servicio" | XS |

---

## 2. Accesibilidad WCAG 2.1 AA

### 2.1 Contraste — ratios calculados

Metodología: composición alfa real de los fondos antes de calcular. Los fondos no son tokens planos; `.glass-card` es un degradado semitransparente sobre `.cockpit-bg`, y `.soft-panel` es `rgba(255,255,255,0.045)` encima de la tarjeta. Composites resultantes:

| Superficie | Definición | Composite efectivo |
|---|---|---|
| `PAGE` | `#07111C` | `#07111C` |
| `CARD_TOP` | `rgba(26,42,58,.9)` sobre `#0c1a2a` (`index.css:62,45`) | `#192838` |
| `CARD_BOT` | `rgba(12,24,36,.84)` sobre `#07111C` | `#0B1723` |
| `SOFT_TOP` | white 4.5% sobre `CARD_TOP` (`index.css:69`) | `#233241` |
| `SOFT_BOT` | white 4.5% sobre `CARD_BOT` | `#16212D` |
| `HEADER` | `bg-divoc-ink/65` sobre `cockpit-bg` (`App.tsx:93`) | `#091421` |

La app construye **toda** su jerarquía tipográfica con `text-white/<alfa>`. Ratios reales de esa escala (peor caso = `SOFT_TOP`, que es la superficie más clara y por tanto la más hostil al texto blanco):

| Clase | Sobre `CARD_TOP` | Sobre `SOFT_TOP` | Sobre `HEADER` | AA 4.5:1 | Uso real |
|---|---|---|---|---|---|
| `text-white` | 14.92 | 13.08 | 18.51 | ✅ | títulos, `h1`, placa |
| `text-white/85` | 11.14 | 9.90 | 13.44 | ✅ | valores de `DataTile` |
| `text-white/80` | 10.03 | 8.96 | 11.97 | ✅ | direcciones |
| `text-white/55` | 5.54 | 5.12 | 6.16 | ✅ | mensaje de estado, notas |
| `text-white/50` | 4.84 | **4.51** | 5.28 | ⚠️ al límite | etiquetas del formulario (12px) |
| `text-white/45` | 4.20 | **3.95** | 4.50 | ❌ | **copia del enlace inválido**, folio |
| `text-white/40` | 3.63 | **3.44** | 3.81 | ❌ | subtítulo de conductor, ayuda del formulario |
| `text-white/35` | 3.11 | **2.99** | 3.20 | ❌ | eyebrows, chevrons, "Servicio ejecutivo" |
| `text-white/30` | 2.66 | **2.57** | 2.67 | ❌ | etiquetas de `DataTile` y direcciones (10px) |
| `text-white/25` | 2.25 | **2.21** | 2.22 | ❌ | pie de página (11px) |
| `text-white/20` | 1.91 | **1.89** | 1.85 | ❌ | placeholders de inputs |

Los acentos, en cambio, **están bien**: `divoc-blue #70A7FF` 5.39–6.70, `divoc-gold #C9A961` 5.81–7.22, `emerald-300` 8.58–10.66, `red-300` 6.89–8.56, `orange-300` 7.76–9.63, `slate-200` 10.61–13.17. El botón dorado (`text-divoc-ink` sobre `bg-divoc-gold`) da 8.44 y el anillo de foco `#c9a961` sobre página da 8.44. Es decir: el problema de contraste **no es la paleta, es el patrón de usar opacidad como jerarquía**.

Componentes no textuales (WCAG 1.4.11, umbral 3:1): `border-white/10` sobre tarjeta = **1.31–1.36**. Ese borde es el único límite visual de los campos del formulario, del input de texto y de los separadores; ninguno alcanza el umbral.

### 2.2 Zonas táctiles

Correcto, y conviene reconocerlo: el toggle de solicitud usa `min-h-16` (64px, `ChangeRequestForm.tsx:63`), el botón de envío `min-h-12` (48px, `:129`) y los inputs `min-h-11` (44px exactos, `:53`). Todos ≥ 44px. Las excepciones son controles de Leaflet: el botón de cierre del popup (~14px de hit area) y el enlace de atribución forzado a `font-size: 9px` (`index.css:123`).

### 2.3 Semántica, ARIA y teclado

Positivo: `header`/`main` presentes, un solo `h1` (`TripStatus.tsx:88`), todos los iconos decorativos con `aria-hidden` (18 ocurrencias), `aria-expanded` en el acordeón, `role="alert"` en el error del formulario, `:focus-visible` global con anillo dorado de 2px y offset 3px (`index.css:30-33`), y `prefers-reduced-motion` respetado (`index.css:134-143`). Es más de lo que suele verse.

Fallas: las etiquetas del formulario no están asociadas a sus campos (son `<label>` hermanos sin `htmlFor`, y los campos no tienen `id`), lo que deja tres controles sin nombre accesible; la vista de enlace inválido no tiene `main` ni encabezado; el `MapContainer` no tiene nombre accesible ni alternativa textual y sus controles de zoom están ocultos por CSS; los cambios de estado en vivo no se anuncian; y el skeleton de carga no comunica nada a tecnología asistiva.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-159 | Critical | `maximum-scale=1.0, user-scalable=no` bloquea el zoom del navegador. Incumple WCAG 1.4.4 (Resize Text). En una app cuyo caso de uso es leer una placa y una dirección en la calle, impedir el zoom es excluyente | `apps/divoc-passenger/index.html:5` | Dejar `content="width=device-width, initial-scale=1.0"`. Leaflet gestiona su propio pinch-zoom, no necesita el bloqueo | XS |
| UX-160 | Critical | Los tres campos del formulario carecen de nombre accesible: los `<label>` no tienen `htmlFor` y los controles no tienen `id`. Un lector de pantalla anuncia "cuadro de edición" sin más. Incumple WCAG 1.3.1 y 4.1.2 | `apps/divoc-passenger/src/components/ChangeRequestForm.tsx:86-121` | Añadir `id` a textarea/inputs y `htmlFor` a cada label | XS |
| UX-161 | High | `text-white/45` = **4.20 / 3.95** (< 4.5) en el párrafo explicativo del enlace inválido — el mensaje más importante de la app es el que peor se lee | `apps/divoc-passenger/src/App.tsx:80` | Subir a `text-white/70` o superior (≥ 8:1) | XS |
| UX-162 | High | Escala sistemática de opacidades por debajo de AA: `/40` (3.44–3.81), `/35` (2.99–3.21), `/30` (2.57–2.70), `/25` (2.21–2.27), `/20` (1.84–1.91), usada en etiquetas de datos, ayuda contextual, eyebrows y pie | `TripDetails.tsx:70`; `RouteMap.tsx:150,71`; `DriverCard.tsx:26,37,43`; `ChangeRequestForm.tsx:71,81,100`; `App.tsx:98,102,136` | Definir tres niveles de texto (`primary` white, `secondary` white/75, `tertiary` white/60 ≈ 5.8:1 mínimo) y erradicar todo alfa < 0.60. Construir la jerarquía con tamaño y peso, no con opacidad | M |
| UX-163 | Medium | `border-white/10` = **1.31–1.36** (< 3:1, WCAG 1.4.11). Es el único límite visual de los campos del formulario | `apps/divoc-passenger/src/components/ChangeRequestForm.tsx:53` | Subir el borde de los controles interactivos a `border-white/30` o superior (≈ 2.6:1 sobre tarjeta) combinado con un fondo de campo más contrastado | XS |
| UX-164 | Medium | `placeholder:text-white/20` = **1.84**. Los placeholders llevan los únicos ejemplos de formato ("Ej.: Necesito que me recojan en la entrada principal") y son prácticamente invisibles | `apps/divoc-passenger/src/components/ChangeRequestForm.tsx:53` | `placeholder:text-white/45` como mínimo; mejor aún, mover el ejemplo a texto de ayuda persistente bajo el campo | XS |
| UX-165 | High | Los cambios de estado que llegan por socket se re-renderizan silenciosamente: sin `aria-live`, un usuario de lector de pantalla nunca se entera de que su servicio pasó a "en curso" o fue cancelado | `apps/divoc-passenger/src/App.tsx:53-62`; `apps/divoc-passenger/src/components/TripStatus.tsx:97` | `aria-live="polite"` (o `assertive` para `cancelled`) en el contenedor del estado, más un toast visual para quien no mira la pantalla en ese instante | S |
| UX-166 | Medium | El skeleton de carga no tiene `role="status"`, `aria-busy` ni texto sr-only: la espera es totalmente muda para tecnología asistiva | `apps/divoc-passenger/src/components/LoadingScreen.tsx:1-22` | `role="status" aria-live="polite"` en la raíz más un `<span class="sr-only">Cargando la información de su servicio…</span>` | XS |
| UX-167 | Medium | La vista de enlace inválido no tiene landmark `main` ni ningún encabezado; el texto de error es un `<p>` suelto. Sin estructura navegable | `apps/divoc-passenger/src/App.tsx:72-85` | Envolver en `<main>` y convertir "Enlace no válido o expirado" en `<h1>` | XS |
| UX-168 | Medium | El mapa carece de nombre accesible y de alternativa textual, y sus controles de zoom están ocultos por CSS (`display:none !important`), dejando el zoom solo por gesto | `apps/divoc-passenger/src/components/RouteMap.tsx:83-89`; `apps/divoc-passenger/src/index.css:111` | `aria-label="Mapa del trayecto: de <origen> a <destino>"` en `MapContainer`; restaurar los controles de zoom o proveer botones propios de ≥44px | S |
| UX-169 | Low | `<footer>` está anidado dentro de `<main>`, por lo que no genera landmark `contentinfo` | `apps/divoc-passenger/src/App.tsx:136` | Sacar el `footer` fuera del `main` | XS |
| UX-170 | Low | El mensaje de error del formulario no está vinculado al campo que lo origina (`aria-describedby`) ni se marca `aria-invalid` | `apps/divoc-passenger/src/components/ChangeRequestForm.tsx:89-95,124` | Añadir `aria-invalid` y `aria-describedby` apuntando al `id` del mensaje | XS |
| UX-171 | Low | La atribución de OpenStreetMap se fuerza a 9px con color `rgba(255,255,255,.45)`: ilegible, y además es un requisito de licencia de la fuente de tiles | `apps/divoc-passenger/src/index.css:120-124` | Mínimo 11px y opacidad ≥ 0.6 | XS |

---

## 3. Consistencia responsive/layout

Breakpoints Tailwind usados: `sm:` (640px, muy frecuente) y `lg:` (1024px, solo en paddings del shell). No hay `md:` ni `xl:` en toda la app, ni breakpoints custom en `tailwind.config.ts`. El layout principal, sin embargo, **no** se define con Tailwind: `.trip-workspace` es un CSS Grid con `grid-template-areas` escrito a mano en `index.css:73-108`, con su propio `@media (min-width: 1024px)`. El valor coincide con `lg`, así que no rompe visualmente, pero es un breakpoint fuera del sistema de tokens: si mañana se cambia `screens.lg` en la config, esta app se desincroniza en silencio.

El comportamiento móvil es correcto: apilado en un orden sensato (estado → mapa → conductor → detalles → solicitud), mapa `h-[22rem]` en móvil escalando a `32rem` en desktop, `min-h-dvh` en lugar de `min-h-screen` (bien: evita el salto de la barra de URL en iOS). `TripDetails` usa `grid-cols-2` a todo ancho, pero la única celda con contenido largo (fecha y hora en formato completo `es-MX`) lleva `col-span-2 sm:col-span-1`, así que no se rompe a 320px.

El punto flojo es tipográfico, no estructural: la app usa `text-xs` (12px) como tamaño de cuerpo secundario en todas partes y `text-[10px]`/`text-[11px]` para etiquetas. Contrastar contra la guía existente de `drivoc.com` en `ui-context.md:155` ("mínimo `text-base` (16px). Nunca `text-sm` en elementos táctiles") es revelador: la app de choferes, usada en interiores del vehículo, tiene un piso tipográfico más alto que la app del pasajero, que se usa en la calle. Combinado con las opacidades bajas de la dimensión 2, es el mayor riesgo de legibilidad en exteriores.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-172 | Medium | El layout principal usa un `@media (min-width: 1024px)` escrito a mano en CSS, fuera del sistema de breakpoints de Tailwind; el resto de la app sí usa `sm:`/`lg:` | `apps/divoc-passenger/src/index.css:90` | Migrar `.trip-workspace` a utilidades Tailwind (`lg:grid-cols-[5fr_7fr]` + `lg:[grid-template-areas:...]`) o, si se conserva el CSS, documentar la dependencia del valor 1024px | S |
| UX-173 | Medium | El skeleton usa una rejilla distinta de la real (`lg:grid-cols-12` 5/7 con alturas fijas `h-72`/`h-52`/`h-[32rem]`/`h-56`) frente a las áreas `5fr/7fr` con 5 zonas de `.trip-workspace`: al terminar la carga hay salto de layout. En la variante sin conductor la rejilla real deja además una celda vacía | `apps/divoc-passenger/src/components/LoadingScreen.tsx:9-18` vs. `apps/divoc-passenger/src/index.css:73-108` | Reutilizar las mismas clases `.trip-workspace`/`workspace-*` en el skeleton, con placeholders en lugar de contenido | S |
| UX-174 | Medium | Tipografía por debajo del piso de legibilidad móvil: `text-[10px]` y `text-[11px]` en etiquetas de datos, badge de conexión, folio y pie; `text-xs` (12px) como cuerpo secundario general. Más exigente que la guía de `drivoc.com` para un contexto de uso peor (exteriores, sol, movimiento) | `TripDetails.tsx:70`; `RouteMap.tsx:150`; `App.tsx:102,136,152`; `DriverCard.tsx:43` | Piso de 12px para etiquetas y 14px para cualquier texto informativo; `text-base` para el mensaje de estado y las direcciones | S |

---

## 4. Consistencia visual contra `ui-context.md`

**Sin cobertura en `divoc-adn/ui-context.md`.** El archivo documenta tres frontends —`cdivoc.com` (claro), `divochub.com` (claro, denso) y `drivoc.com` (oscuro, móvil)— y ninguna sección corresponde a `pasajero.cdivoc.com`. No se fuerza comparación normativa; lo que sigue son divergencias objetivas contra el resto del monorepo, más una propuesta de sección al final de este documento.

### 4.1 La pregunta de la paleta

Comparación de tokens en los cinco `tailwind.config.ts`:

| Token | cdivoc-web | divoc-ops | midivoc-client | divoc-drivers | **divoc-passenger** |
|---|---|---|---|---|---|
| `divoc-navy` | `#0B1B2B` | `#0B1B2B` | `#0B1B2B` | `#0B1B2B` | `#0B1B2B` |
| `divoc-navy-2` | `#13293D` | `#13293D` | `#13293D` | `#0c0e14` | — |
| `divoc-navy-3` | `#1C3A52` | `#1C3A52` | `#1C3A52` | — | — |
| `divoc-ink` | `#0F172A` | `#0F172A` | `#0F172A` | — | **`#07111C`** |
| `divoc-panel` | — | — | — | — | **`#111D2A`** |
| `divoc-panel-2` | — | — | — | — | **`#172534`** |
| `divoc-blue` | — | — | — | — | **`#70A7FF`** |
| `divoc-gold` | `#C9A961` | `#C9A961` | `#C9A961` | `#C9A961` | `#C9A961` |
| `divoc-sand` | `#F5F1E8` | `#F5F1E8` | `#F5F1E8` | — | `#F5F1E8` |

**Veredicto: tema oscuro intencional y coherente, con un defecto puntual de nomenclatura. Confianza alta (~85%).**

Razonamiento, con evidencia:

1. La app **no reutiliza** los tokens claros del ecosistema: `divoc-navy-2`/`-3` (que existen en tres apps) simplemente no están, y en su lugar hay una escala de superficies oscura y ordenada (`ink` → `panel` → `panel-2`) que es exactamente la estructura que necesita un tema oscuro y que ninguna otra app tiene. Eso es diseño, no copia degradada.
2. Los sombreados están hechos a la medida del tema: `cockpit` (`0 24px 80px -32px rgba(0,0,0,.72)`) y `glow` (`0 0 36px rgba(112,167,255,.16)`, derivado precisamente de `divoc-blue`) — `tailwind.config.ts:24-25`. Nadie define un `boxShadow` en función de un color que llegó por accidente.
3. El CSS acompaña: `color-scheme: dark`, degradado radial de "cockpit", retícula sutil enmascarada, `.glass-card` con `backdrop-filter`, filtro de inversión sobre los tiles del mapa para que combinen con el tema (`index.css:8-59,117-119`). Es una dirección visual ejecutada de forma completa y consistente, no un tema por defecto.
4. Los acentos convergen con la marca donde importa: `divoc-gold #C9A961` es idéntico en las cinco apps, y coincide con `--accent-primary` de `ui-context.md`.

El defecto es de nomenclatura, no de intención: el mismo nombre `divoc-ink` designa `#0F172A` en tres apps y `#07111C` aquí. Como los tokens se escriben como clases (`bg-divoc-ink`, `text-divoc-ink`), copiar un fragmento de JSX entre apps produce un color distinto sin ningún aviso del compilador. En una base con seis años de mantenimiento comprometido, esa es una trampa que se dispara sola.

Nota adicional para la fase de reconciliación: esta paleta oscura **no** coincide con la de `drivoc.com` documentada en `ui-context.md:141-152` (`--bg-base #0c0e14`, `--bg-surface #151820`, `--border-default #1e2535`). Son dos temas oscuros distintos: el de choferes es neutro/carbón, el de pasajero es azul-marino. Ambos parecen deliberados; lo que falta es la decisión de si el ecosistema quiere **un** tema oscuro o dos con personalidad propia (ver escalaciones).

### 4.2 Otras divergencias

Colores de estado: `ui-context.md:74-84` fija una tabla de colores por estado de reservación (`confirmed` → `text-blue-400`, `assigned` → `text-violet-400`, `pending` → `text-amber-400`). `TripStatus.tsx` usa otra: `confirmed` → `divoc-blue`, `assigned` → `divoc-gold`, `pending` → `slate-200`. La divergencia es defendible (el pasajero no necesita el código cromático operativo de la mesa de control, y "asignado" en dorado transmite el momento premium del servicio), pero no está registrada en ninguna parte.

Hex hardcodeados: 11 ocurrencias, contra la regla explícita de `code-standards.md:78` ("Use CSS variable tokens... No hardcoded hex values"). `index.css` 7 (`:15,20,31,45,114,130,131`), `RouteMap.tsx` 3 (`:16,17,98`), `ChangeRequestForm.tsx` 1 (`:129`, `hover:bg-[#d6b86f]`). Los de `index.css` reproducen valores que ya existen como tokens (`#07111c` = `divoc-ink`, `#c9a961` = `divoc-gold`, `#172534` = `divoc-panel-2`), así que son duplicación pura; los de `RouteMap` son inevitables en la API imperativa de Leaflet pero deberían leerse de una constante única.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-175 | Medium | Colisión de nombre de token: `divoc-ink` vale `#07111C` aquí y `#0F172A` en `cdivoc-web`, `divoc-ops` y `midivoc-client`. Copiar JSX entre apps cambia el color en silencio | `apps/divoc-passenger/tailwind.config.ts:9` vs. `apps/divoc-ops/tailwind.config.ts:14` (y equivalentes) | Renombrar el token local a `divoc-ink-dark` (o mover la escala a `panel-0/1/2`) y reservar `divoc-ink` para el valor compartido. Decisión de nomenclatura, no de diseño | S |
| UX-176 | Medium | `divoc-blue #70A7FF` es acento informativo primario (iconos de datos, `LocateFixed`, estado `confirmed`) y no existe en ninguna otra app ni en `ui-context.md`; ningún documento lo autoriza ni lo describe | `apps/divoc-passenger/tailwind.config.ts:12`; usos en `TripDetails.tsx:69`, `RouteMap.tsx:124`, `DriverCard.tsx:32-33`, `TripStatus.tsx:30-31` | Documentarlo en `ui-context.md` (ver propuesta al final) como acento informativo del tema oscuro del pasajero, o sustituirlo por un derivado de la paleta existente. Requiere decisión de Daniel | S |
| UX-177 | Medium | La paleta de estados diverge de la tabla "Status colors" de `ui-context.md` (`assigned` dorado vs. violeta, `pending` slate vs. ámbar, `confirmed` `divoc-blue` vs. `blue-400`) sin quedar registrada como excepción deliberada | `apps/divoc-passenger/src/components/TripStatus.tsx:12-68` vs. `divoc-adn/ui-context.md:74-84` | Documentar en `ui-context.md` que el mapa de estados de cara al pasajero es intencionalmente distinto del operativo, con su tabla propia | XS |
| UX-178 | Medium | 11 valores hex hardcodeados en `src/`, contra `code-standards.md:78`. Siete de ellos duplican tokens ya definidos (`#07111c`=`divoc-ink`, `#c9a961`=`divoc-gold`, `#172534`=`divoc-panel-2`) | `index.css:15,20,31,45,114,130,131`; `RouteMap.tsx:16,17,98`; `ChangeRequestForm.tsx:129` | En CSS, exponer los tokens como variables (`--divoc-ink`, etc.) y consumirlas. En Leaflet, centralizar en un módulo `map-tokens.ts` importado por `RouteMap` | S |
| UX-179 | Low | Se cargan dos pesos de Playfair Display únicamente para renderizar la palabra "DIVOC" en dos lugares; `ui-context.md:157` prohíbe explícitamente fuentes display en herramientas operativas (`drivoc.com`), sin que exista criterio escrito para esta app | `apps/divoc-passenger/index.html:12`; `apps/divoc-passenger/src/App.tsx:75,96` | Decidir si el wordmark serif aplica al portal del pasajero. Si sí, servir solo el peso 700 y subsetear; si no, usar Inter y ahorrar una familia completa | S |

---

## 5. Reutilización de componentes vs. duplicación

Exports actuales de `@divoc/ui` (`packages/ui/src/index.ts`): `LocationAutocomplete`, `ItineraryBuilder` (+ hook, tipos y `estimate`), `DueDateCalendar`, `ServiceFinancialBreakdown`, `ActionButton`, `PdfButton`.

**Veredicto sobre el cero-uso de `@divoc/ui`: mayoritariamente justificado, con una excepción concreta y accionable.**

El paquete se autodescribe como "Shared React components for cdivoc-web, divoc-ops and midivoc-client" (`packages/ui/src/index.ts:1`) y su contenido es back-office pesado: constructor de itinerarios, calendario de vencimientos, desglose financiero con generación de PDF, todo pensado para superficies claras y con dependencia de datos autenticados. Nada de eso tiene lugar en una vista de pasajero de una sola pantalla. Los componentes que la app construye localmente —`TripStatus`, `TripDetails`, `DriverCard`, `RouteMap`, `LoadingScreen`— **no** tienen equivalente en el paquete; no hay reimplementación de nada existente. La ausencia de importaciones no es negligencia.

La excepción sí importa: `ChangeRequestForm` pide "Nuevo punto de recogida" y "Nuevo destino" como **texto libre** (`ChangeRequestForm.tsx:102-121`), mientras el monorepo ya tiene `LocationAutocomplete` documentado explícitamente para formularios públicos —`/** Defaults to the ops-authenticated endpoint. Pass '/api/public/geocoding/search' for public forms. */`, `packages/ui/src/LocationAutocomplete.tsx:17`— y ese endpoint público existe y está montado (`apps/divoc-api/src/routes/geocoding.ts:229`). `cdivoc-web` ya lo consume así. El costo de no usarlo no es estético: la operación recibe direcciones sin normalizar ni geocodificar, escritas a mano por un pasajero desde el celular, que alguien tiene que interpretar y volver a capturar.

Nota de configuración: el `Dockerfile` copia `packages/ui/` a la imagen (líneas 14 y 18) pero la app no lo declara en `package.json` ni lo importa. Es una dependencia fantasma que engorda el contexto de build; si se adopta `LocationAutocomplete`, se resuelve declarándola como `workspace:*`.

Candidatos a compartir en sentido inverso (de esta app hacia el paquete): el patrón "mapa de estado de reservación → etiqueta + color + icono" está reimplementado al menos tres veces (`apps/divoc-passenger/src/components/TripStatus.tsx:4-69`, `apps/divoc-ops/src/pages/CentroControl.tsx:24-31`, `apps/divoc-ops/src/components/ui/StatusBadge.tsx`). Las **etiquetas** deben seguir siendo distintas por audiencia (el pasajero no lee "assigned"), pero la asociación estado → semántica de color debería vivir en un solo lugar.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-180 | High | La solicitud de cambio captura origen y destino como texto libre, existiendo `LocationAutocomplete` en `@divoc/ui` con soporte documentado para el endpoint público y ese endpoint ya montado. La operación recibe direcciones sin geocodificar | `apps/divoc-passenger/src/components/ChangeRequestForm.tsx:102-121`; `packages/ui/src/LocationAutocomplete.tsx:17`; `apps/divoc-api/src/routes/geocoding.ts:229` | Sustituir ambos inputs por `<LocationAutocomplete searchUrl="/api/public/geocoding/search" />` y enviar también lat/lng en el payload de la solicitud | M |
| UX-181 | Low | El `Dockerfile` copia `packages/ui/` al contexto de build, pero la app no declara ni importa `@divoc/ui` | `apps/divoc-passenger/Dockerfile:14,18`; `apps/divoc-passenger/package.json:12-20` | Al adoptar UX-180, declarar `"@divoc/ui": "workspace:*"`. Si se decide no adoptarlo, quitar las dos líneas del Dockerfile | XS |
| UX-182 | Medium | El mapa "estado de reservación → color/icono" está reimplementado en al menos tres lugares del monorepo, con divergencias cromáticas no intencionales entre ellos | `apps/divoc-passenger/src/components/TripStatus.tsx:4-69`; `apps/divoc-ops/src/pages/CentroControl.tsx:24-31`; `apps/divoc-ops/src/components/ui/StatusBadge.tsx` | Extraer a `packages/shared-types` (o `@divoc/ui`) el mapa estado → token semántico, dejando las etiquetas de texto locales a cada audiencia | M |

---

## 6. UX de validación de formularios

Hay un solo formulario en toda la app: `ChangeRequestForm`. Y no sigue el estándar del proyecto. `code-standards.md:69` es inequívoco —"Forms always use React Hook Form + Zod resolver. Never build ad-hoc form state"— y `:49` añade que los frontends deben importar los mismos esquemas Zod. Este componente usa cinco `useState` y una comprobación manual `message.trim().length < 10` (`:20`).

El costo es concreto. El esquema compartido `changeRequestSchema` (`packages/shared-types/src/index.ts:1432-1436`) define `message` `min(10).max(500)`, `newPickup` `max(300)` y `newDropoff` `max(300)`. El cliente valida el mínimo pero **ninguno de los máximos**, y los campos no llevan `maxLength`. Un pasajero que escribe 600 caracteres pulsa enviar, espera, y recibe del backend un 400 con `{ error: 'Datos inválidos', details: ... }` (`apps/divoc-api/src/routes/passenger-portal.ts:26`) del que el cliente solo muestra la cadena genérica "Datos inválidos" (`api.ts:7` toma `body.error` y descarta `details`). El usuario no sabe qué campo ni por qué, y su texto —que ya redactó una vez, en un celular— sigue ahí sin pista de cómo arreglarlo.

Hay un segundo caso equivalente: el endpoint tiene rate limit de 3 solicitudes por 5 minutos (`passenger-portal.ts:21`). El cuarto intento devuelve 429 y el usuario ve el mensaje crudo del error del plugin, sin explicación ni tiempo de espera.

Lo que sí está bien: el doble envío está prevenido (`disabled={isSending}` con spinner, `:128-133`), el campo obligatorio está marcado con asterisco, el error se limpia al escribir (`:94`), el mensaje de error tiene `role="alert"` y el estado de éxito es claro y bien redactado.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-183 | High | El formulario no usa React Hook Form + Zod resolver ni importa `changeRequestSchema`; usa estado ad-hoc con una validación manual de longitud mínima. Incumple `code-standards.md:69` y `:49` | `apps/divoc-passenger/src/components/ChangeRequestForm.tsx:11-37`; `divoc-adn/code-standards.md:69` | Migrar a `useForm({ resolver: zodResolver(changeRequestSchema) })` importando el esquema de `@divoc/shared-types`. Elimina de raíz la deriva cliente/servidor | S |
| UX-184 | High | Los límites máximos del esquema (500/300/300) no se aplican en cliente ni como `maxLength`; al excederlos el backend responde 400 y la UI muestra solo "Datos inválidos", descartando `details` y sin señalar el campo | `ChangeRequestForm.tsx:20-36`; `apps/divoc-passenger/src/lib/api.ts:6-7`; `apps/divoc-api/src/routes/passenger-portal.ts:26` | Aplicar `maxLength` y validación de longitud en cliente; en `api.ts`, propagar `details` y mapear los errores por campo | S |
| UX-185 | Medium | Validación solo al enviar, sin `aria-invalid`, sin estilo de campo inválido y sin contador de caracteres en un textarea con mínimo y máximo | `apps/divoc-passenger/src/components/ChangeRequestForm.tsx:89-95,124` | Validación `onBlur` + revalidación al escribir, borde rojo en el campo con error y contador "n/500" | S |
| UX-186 | Medium | El rate limit de 3 solicitudes / 5 minutos no se comunica: el 429 llega como texto crudo del plugin, sin explicar el límite ni el tiempo de espera | `apps/divoc-api/src/routes/passenger-portal.ts:21`; `apps/divoc-passenger/src/lib/api.ts:7` | Detectar `status === 429` y mostrar "Ya registramos varias solicitudes. Espere unos minutos o contáctenos por teléfono" con el enlace de contacto de UX-151 | XS |

---

## 7. Estados de carga/error/vacío

La máquina de estados de la app tiene exactamente tres valores: `'loading' | 'loaded' | 'invalid'` (`App.tsx:13`). **No existe un estado `error`.** Toda la clase de fallos recuperables —red caída, servidor 502, timeout, señal perdida en un estacionamiento subterráneo— cae en `invalid` y se le presenta al pasajero como pérdida definitiva de acceso. La app tampoco usa TanStack Query (`code-standards.md:66-67`), sino `useEffect` + `fetch` directo (`code-standards.md:70` prohíbe expresamente `fetch` directo), lo que significa: cero reintentos, cero revalidación al volver al foco, cero backoff. En una app de escritorio con red de oficina sería un detalle; aquí es el modo de falla dominante.

Cobertura del resto:

- **Carga:** skeleton bien hecho visualmente, con desajuste de layout (UX-173) y mudo para lectores de pantalla (UX-166).
- **Mapa sin coordenadas:** el único estado vacío realmente bien resuelto (`RouteMap.tsx:61-76`): explica, no culpa y redirige al dato que sí está disponible. Le falta una acción.
- **Sin conductor asignado:** no hay estado vacío; la tarjeta simplemente no se renderiza (`App.tsx:88,119`). Para el pasajero, la pregunta "¿quién me va a recoger?" queda sin ninguna respuesta en pantalla —ni siquiera "aún no asignado, se lo informaremos"—.
- **Token expirado con la página abierta:** el socket rechaza la conexión (`socket.ts:73-75`), el badge pasa a "Sin conexión" y los datos se congelan indefinidamente sin aviso.
- **Éxito de la solicitud:** reemplaza el formulario por una confirmación permanente; no muestra lo enviado ni permite una segunda solicitud en la sesión.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-187 | High | No existe estado `error` diferenciado ni política de reintento: la app usa `useEffect` + `fetch` sin TanStack Query, contra `code-standards.md:66-70`. Un fallo transitorio de red es irrecuperable sin recargar (ver UX-150) | `apps/divoc-passenger/src/App.tsx:13,30-41`; `divoc-adn/code-standards.md:66-70` | Adoptar TanStack Query con `retry: 3` y backoff exponencial, `refetchOnWindowFocus` y `refetchOnReconnect`. Resuelve UX-150, UX-152 y este hallazgo de una sola vez | M |
| UX-188 | Medium | Si el token expira con la página abierta, el socket falla y los datos quedan congelados sin ningún aviso: el pasajero puede seguir leyendo información obsoleta indefinidamente | `apps/divoc-passenger/src/App.tsx:52`; `apps/divoc-api/src/realtime/socket.ts:73-75` | Diferenciar el error de handshake por expiración y mostrar un aviso persistente: "Este enlace expiró. La información mostrada puede no estar actualizada" | S |
| UX-189 | Medium | No hay estado vacío para "conductor aún no asignado": la tarjeta simplemente no existe, dejando sin respuesta la pregunta principal del pasajero antes del servicio | `apps/divoc-passenger/src/App.tsx:88,119-123` | Renderizar un placeholder en estados `pending`/`confirmed`: "Aún no asignamos conductor. Le mostraremos aquí los datos de su conductor y unidad en cuanto estén listos" | S |
| UX-190 | Low | El estado "Mapa no disponible" informa pero no ofrece salida; las direcciones existen en texto y podrían abrirse en la app de mapas del teléfono | `apps/divoc-passenger/src/components/RouteMap.tsx:61-76` | Añadir "Abrir en Google Maps" con `https://maps.google.com/?q=<dirección>` (también útil cuando el mapa sí carga) | XS |
| UX-191 | Low | Tras enviar la solicitud, el formulario desaparece: el pasajero no puede releer lo que escribió ni enviar una segunda solicitud sin recargar | `apps/divoc-passenger/src/components/ChangeRequestForm.tsx:39-51` | Mostrar el mensaje enviado dentro de la confirmación y un enlace "Enviar otra solicitud" (respetando el rate limit) | S |

---

## 8. Señales de performance

`pnpm vite build` ejecutado sobre el commit auditado (`dist/` eliminado tras la medición; árbol de trabajo sin cambios):

| Artefacto | Crudo | Gzip |
|---|---|---|
| `maps` (leaflet + react-leaflet) | 154.84 kB | 45.22 kB |
| `react-vendor` | 141.96 kB | 45.49 kB |
| `realtime` (socket.io-client) | 31.33 kB | 9.75 kB |
| `index` (código de la app) | 20.87 kB | 6.33 kB |
| `icons` (lucide, tree-shaken) | 11.09 kB | 2.61 kB |
| `vendor` | 10.35 kB | 3.81 kB |
| CSS | 17.58 kB | 4.73 kB |
| **Total** | **388.0 kB** | **117.9 kB** |

El presupuesto es razonable y el `manualChunks` está bien pensado (`vite.config.ts:12-21`); el tree-shaking de `lucide-react` funciona (11 kB para ~20 iconos). Los problemas son de estrategia de carga, no de tamaño:

**Orígenes externos bloqueantes.** `index.html` carga CSS de Leaflet desde `unpkg.com` y las fuentes desde `fonts.googleapis.com`/`fonts.gstatic.com` (`:10-13`). Son dos orígenes de terceros en la ruta crítica de render, con handshake TLS propio, sobre datos móviles. `leaflet` ya está en `package.json` como dependencia: su CSS puede importarse localmente y quedar dentro del bundle, sin RTT adicional. Esto además choca con dos compromisos del proyecto: la portabilidad al homelab del cliente (`CLAUDE.md`) y la confidencialidad de datos —cada carga de la página filtra a Google y a Cloudflare/unpkg la IP del pasajero y el `Referer` con el token de 64 caracteres en la URL—.

**El chunk `maps` se carga siempre.** `RouteMap` se importa estáticamente (`App.tsx:9`), así que los 45 kB gzip de Leaflet se descargan incluso en los dos casos en que no se renderiza mapa: enlace inválido y viaje sin coordenadas resolubles (`RouteMap.tsx:61`, un caso realista dado que el fallback de geocodificación es una lista de 5 landmarks hardcodeados de Monterrey, `RouteMap.tsx:20-26`).

**Filtro CSS sobre los tiles.** `.leaflet-tile-pane { filter: invert(92%) hue-rotate(178deg) brightness(58%) contrast(118%) saturate(65%) }` (`index.css:117-119`) fuerza recomposición filtrada de cada tile en cada pan y zoom. Se ve bien, pero es de las operaciones más caras que se pueden pedir en un gama-baja, exactamente durante la interacción.

**Tiles directos de OSM.** `RouteMap.tsx:92` apunta a `https://{s}.tile.openstreetmap.org/`, cuyo Tile Usage Policy prohíbe el uso en aplicaciones de producción. El riesgo no es teórico: si se aplica bloqueo, el mapa deja de cargar tiles y Leaflet no muestra ningún error — el pasajero ve un rectángulo gris azulado sin explicación.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-192 | Medium | Dos orígenes externos bloqueantes en la ruta crítica (unpkg para CSS de Leaflet, Google Fonts para dos familias). Suma latencia en celular, contradice la portabilidad a homelab y expone al tercero la IP del pasajero y el `Referer` con el token | `apps/divoc-passenger/index.html:10-13` | `import 'leaflet/dist/leaflet.css'` desde el paquete ya instalado; autohospedar Inter (y Playfair si sobrevive a UX-179) con `@fontsource` o woff2 en `public/` | S |
| UX-193 | Medium | El chunk `maps` (154.84 kB / 45.22 kB gz) se descarga siempre, incluso en enlace inválido o cuando no hay coordenadas resolubles y el mapa no se renderiza | `apps/divoc-passenger/src/App.tsx:9`; `apps/divoc-passenger/src/components/RouteMap.tsx:61` | `React.lazy` sobre `RouteMap` con `<Suspense>` mostrando el placeholder existente. Ahorra ~45 kB gz en la peor situación del usuario (enlace roto, mala red) | S |
| UX-194 | Medium | Filtro CSS de inversión/rotación de tono sobre todos los tiles del mapa: recomposición por tile en cada pan/zoom, costosa en gama baja justo durante la interacción | `apps/divoc-passenger/src/index.css:117-119` | Usar un estilo de tiles oscuro nativo (CARTO Dark Matter u otro proveedor con licencia compatible) en lugar de filtrar tiles claros en el cliente. Se resuelve junto con UX-195 | M |
| UX-195 | Medium | Los tiles se piden directamente a `tile.openstreetmap.org`, cuyo Tile Usage Policy excluye aplicaciones en producción. Si se bloquea, Leaflet muestra un lienzo vacío sin ningún mensaje de error | `apps/divoc-passenger/src/components/RouteMap.tsx:92` | Contratar/configurar un proveedor de tiles apto para producción y añadir manejo del evento `tileerror` con mensaje visible al pasajero | M |
| UX-196 | Low | `manualChunks` contiene una regla para `react-router-dom`, que no es dependencia de esta app: configuración muerta que sugiere copia desde otra app | `apps/divoc-passenger/vite.config.ts:15` | Eliminar la línea | XS |

---

## 9. Consistencia de copy/tono

`ui-context.md` no documenta el tono de esta app, así que se evalúa consistencia interna, como indica la metodología (`00-metodologia.md:68`).

**Resultado: el tono es consistente y correcto.** Búsqueda de tuteo (`\btu\b`, `\btus\b`, `\bti\b`, `puedes`, `tienes`) sobre todo `src/`: **cero coincidencias**. El "usted" formal se sostiene en toda la superficie: "Contacte a su coordinador", "Consulte los detalles", "Su traslado está reservado", "Esperamos atenderle nuevamente", "Por favor describa el cambio", "Intente nuevamente", "se comunicará con usted". Es el tono correcto —el pasajero es cliente final, no parte del equipo— y coincide con el que `ui-context.md` prescribe para `cdivoc.com` y `midivoc-client`. El registro es además apropiadamente cálido sin caer en informalidad ("Hola, {nombre}" como encabezado, "Gracias por viajar con DIVOC"). Sin anglicismos. Uso correcto de puntos suspensivos tipográficos ("Enviando…").

Dos detalles menores: "Bienvenido a su servicio" (`TripStatus.tsx:89`) es el fallback cuando falta el nombre y asume género masculino; y el mismo concepto recibe dos nombres según la pantalla — el mapa dice "Origen"/"Destino" y el formulario dice "Nuevo punto de recogida"/"Nuevo destino".

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-197 | Low | El saludo por defecto asume género masculino ("Bienvenido a su servicio") y la terminología del punto de origen es inconsistente entre vistas ("Origen" en el mapa, "punto de recogida" en el formulario) | `apps/divoc-passenger/src/components/TripStatus.tsx:89`; `apps/divoc-passenger/src/components/ChangeRequestForm.tsx:100` vs. `RouteMap.tsx:128` | Cambiar el fallback a "Le damos la bienvenida a su servicio" y unificar en "Origen" / "Nuevo origen" | XS |

---

## Propuesta de sección para `ui-context.md`

> **Estado: PROPUESTA — no incorporada a `divoc-adn/ui-context.md`.** Requiere aprobación de Daniel.
>
> Este borrador **documenta lo que la app ya hace**, derivado de `apps/divoc-passenger/tailwind.config.ts`, `src/index.css` y los componentes en `src/`. No introduce dirección de diseño nueva. Los puntos donde el estado actual es internamente inconsistente o carece de criterio escrito están marcados con ⚠️ y requieren decisión antes de publicar la sección.

```markdown
## pasajero.cdivoc.com — Portal del pasajero (extensión Fase 2)

### Principio de diseño
**Un enlace, una pantalla, cero fricción.** El pasajero llega desde un enlace temporal de 48 h,
sin cuenta y sin ruta de soporte dentro de la app. Todo lo que necesita saber -estado, hora,
origen y destino, conductor y unidad- cabe en una sola vista sin navegación. Se usa en la calle,
en celular, con datos móviles: legibilidad y tolerancia a fallos por encima de densidad.

### Theme
Oscuro. Sin modo claro. Azul-marino profundo con acabado "cockpit": degradados radiales sutiles,
retícula tenue enmascarada y superficies de vidrio (`backdrop-filter`). Más atmosférico que
`drivoc.com`, que es carbón neutro y utilitario.
⚠️ Decisión pendiente: si el ecosistema adopta un único tema oscuro compartido, esta paleta
se reconcilia con la de `drivoc.com`. Hoy son dos temas oscuros distintos y deliberados.

### Colors
| Role | Token Tailwind | Value |
|------|---------------|-------|
| Page background | `divoc-ink` ⚠️ | `#07111C` |
| Panel / superficie | `divoc-panel` | `#111D2A` |
| Panel elevado | `divoc-panel-2` | `#172534` |
| Primary text | `text-white` | `#FFFFFF` |
| Secondary text | `text-white/75` | — |
| Tertiary text | `text-white/60` | — |
| Brand accent | `divoc-gold` | `#C9A961` (igual en las 5 apps) |
| Accento informativo | `divoc-blue` ⚠️ | `#70A7FF` |
| Border | `border-white/10` ⚠️ | `rgba(255,255,255,0.10)` |

⚠️ `divoc-ink` colisiona con el token del mismo nombre en `cdivoc-web`, `divoc-ops` y
`midivoc-client`, donde vale `#0F172A`. Requiere renombrado antes de publicar (ver UX-175).
⚠️ `divoc-blue` no existe en ninguna otra app ni fue autorizado en ningún documento previo
(ver UX-176). Se documenta como estado actual, no como aprobación.
⚠️ `border-white/10` da 1.31:1 de contraste, por debajo del mínimo 3:1 de WCAG para
componentes de interfaz. El valor mínimo aceptable en superficies interactivas es
`border-white/30` (ver UX-163).

### Superficies compuestas
| Clase | Definición | Composite efectivo |
|-------|-----------|-------------------|
| `.cockpit-bg` | degradados radiales azul/dorado sobre `linear-gradient(145deg,#0c1a2a,#07111c,#091522)` | — |
| `.glass-card` | `linear-gradient(145deg, rgba(26,42,58,.9), rgba(12,24,36,.84))` + borde + blur 18px | `#192838` → `#0B1723` |
| `.soft-panel` | `rgba(255,255,255,0.045)` + borde | `#233241` sobre tarjeta |

Regla de contraste: **la jerarquía se construye con tamaño y peso, no con opacidad.** Ningún
texto por debajo de `text-white/60` (≈ 5.8:1 sobre `.soft-panel`).

### Status colors (visión del pasajero)
Intencionalmente distintos de la tabla operativa de `divochub.com`: el pasajero no necesita el
código cromático de la mesa de control, sino un semáforo emocional del avance de su servicio.

| Estado | Etiqueta visible | Color |
|--------|-----------------|-------|
| `pending` | Pendiente de confirmación | `text-slate-200` |
| `confirmed` | Servicio confirmado | `text-divoc-blue` |
| `assigned` | Conductor asignado | `text-divoc-gold` |
| `in_progress` | Servicio en curso | `text-emerald-300` + punto pulsante |
| `completed` | Servicio completado | `text-emerald-300` |
| `cancelled` | Servicio cancelado | `text-red-300` |
| `no_show` | Servicio no realizado | `text-orange-300` |
| `merged` | Servicio fusionado | `text-slate-200` |

### Typography
| Role | Font | Uso |
|------|------|-----|
| UI / body | Inter | mínimo `text-sm` (14px); `text-base` para direcciones y mensaje de estado |
| Etiquetas de dato | Inter 600 uppercase, `tracking-[0.14em]` | mínimo 12px |
| Folio y matrícula | Inter mono (`font-mono`) | `tracking-[0.12em]` |
| Wordmark "DIVOC" | Playfair Display 600/700 ⚠️ | solo el logotipo del header |

⚠️ Playfair Display se carga hoy (2 pesos) exclusivamente para el wordmark. `drivoc.com` prohíbe
fuentes display en herramientas operativas; falta criterio escrito para el portal del pasajero
(ver UX-179).

### Border Radius
| Contexto | Clase |
|----------|-------|
| Tarjetas / paneles principales | `rounded-3xl` |
| Sub-paneles (`.soft-panel`) | `rounded-2xl` |
| Inputs y botones | `rounded-xl` |
| Badges e insignias | `rounded-full` |

### Layout Patterns
- **Shell:** header fijo translúcido (`bg-divoc-ink/65` + `backdrop-blur-xl`, `h-16`) con wordmark
  a la izquierda y badge de conexión + folio a la derecha. Contenido en `max-w-7xl`.
- **Workspace de viaje:** CSS Grid con `grid-template-areas`. Una columna en móvil en orden
  estado → mapa → conductor → detalles → solicitud; dos columnas (`5fr / 7fr`) desde 1024px.
- **Tarjeta de estado:** siempre primera. Encabezado `h1` con saludo personalizado, icono de
  estado en panel suave, y bloque de estado con punto de color (pulsante si el viaje está activo).
- **Mapa:** resumen de trayecto arriba (origen/destino en `.soft-panel`), mapa Leaflet abajo,
  `h-[22rem]` móvil → `h-[32rem]` desktop. Controles de zoom visibles y ≥44px.
- **Estados vacíos:** icono + qué pasó + dónde está la información alternativa + una acción.
- **Estado de carga:** skeleton con la misma rejilla que el contenido real, con `role="status"`.
- **Zonas táctiles:** mínimo 44×44px. Acordeón `min-h-16`, botón primario `min-h-12`,
  inputs `min-h-11`.

### Realtime
Socket.io namespace `/passenger`, autenticado por token del enlace (sin JWT). Badge de conexión
siempre visible -también en móvil- con tres estados: Conectando · En vivo · Sin conexión.
Todo cambio de estado se anuncia por `aria-live` además de visualmente.
⚠️ Hoy "En vivo" se refiere solo a cambios de estado, no a posición del vehículo. Si se agrega
seguimiento GPS del vehículo, actualizar esta sección (ver UX-154).

### Icons
Lucide React. Stroke-based. `h-4 w-4` en línea, `h-5 w-5` en encabezados de tarjeta,
`h-6 w-6` en elementos táctiles. Siempre `aria-hidden="true"` cuando son decorativos.

### Motion
`animate-fade-in-up` en la entrada del workspace, `animate-status-in` en el cambio de estado,
`animate-pulse-slow` en el indicador en vivo. `prefers-reduced-motion` respetado globalmente.

### UI Language
Español formal mexicano, **"usted"**. Igual que `cdivoc.com` y `midivoc.com`: el pasajero es
cliente final, no parte del equipo. Registro cálido pero formal.
Ejemplos: "Su traslado está reservado y listo para la fecha programada" · "Contacte a su
coordinador de servicios" · "Gracias por viajar con DIVOC".
Nunca "tú" (eso es exclusivo de `drivoc.com`). Sin anglicismos. Sin género asumido en saludos
por defecto.
```

---

## Resumen

### Hallazgos por severidad

| Severidad | Cantidad | P1/P2/P3 |
|---|---|---|
| Critical | 3 | P1 |
| High | 9 | P1 |
| Medium | 25 | P2 |
| Low | 11 | P3 |
| **Total** | **48** | — |

Distribución por dimensión: 1) heurística 9 · 2) accesibilidad 13 · 3) responsive 3 · 4) consistencia visual 5 · 5) reutilización 3 · 6) formularios 4 · 7) estados 5 · 8) performance 5 · 9) copy 1.

Los tres Critical son UX-150 (todo fallo de red se reporta como enlace muerto), UX-159 (`user-scalable=no` bloquea el zoom) y UX-160 (campos de formulario sin nombre accesible). Los tres son de esfuerzo XS o S; UX-159 es literalmente borrar dos parámetros de una meta etiqueta.

**Lectura general.** Esta es la app mejor construida del ecosistema en cuanto a estructura de código, dirección visual y disciplina de tono: componentes bien separados, `App.tsx` de 163 líneas actuando solo como orquestador, `prefers-reduced-motion` respetado, `:focus-visible` global, iconografía correctamente marcada como decorativa, zonas táctiles por encima del mínimo, "usted" impecable en toda la superficie. Los problemas se concentran en dos ejes y son sistemáticos, no dispersos: **(a)** la jerarquía tipográfica se resolvió con opacidad, lo que produce siete niveles de texto por debajo de AA con una paleta de acentos que sí cumple holgadamente; y **(b)** la app asume una red que funciona —sin estado de error, sin reintentos, sin `fetch` con política de recuperación— cuando su usuario está precisamente en el peor entorno de red del ecosistema, y sin ninguna ruta de soporte alternativa.

Adoptar TanStack Query (UX-187) cierra por sí solo UX-150, UX-152 y UX-187. Definir tres niveles de texto (UX-162) cierra UX-161, UX-162, UX-164 y buena parte de UX-174. Con esas dos decisiones más los tres Critical, la app queda en buen estado de producción con esfuerzo acumulado bajo.

### Temas para escalación

Requieren decisión de Daniel, no de un agente:

1. **Nomenclatura de la paleta oscura (UX-175).** El token `divoc-ink` significa dos colores distintos según la app. Renombrar el local (`divoc-ink-dark`) es la opción de menor riesgo, pero cualquier decisión afecta a la Fase 2 de reconciliación cross-app y debe tomarse antes de que otro agente proponga unificar valores.
2. **`divoc-blue #70A7FF` (UX-176).** Es un acento de marca que no existe en ninguna otra app ni en `ui-context.md`, y hoy carga el rol de "color informativo" en todo el portal del pasajero. O se ratifica y documenta, o se sustituye. No es una decisión de implementación.
3. **¿Uno o dos temas oscuros? (dimensión 4.1).** `drivoc.com` (`#0c0e14` carbón) y `pasajero.cdivoc.com` (`#07111C` azul-marino) son temas oscuros distintos y ambos parecen deliberados. Definir si el ecosistema quiere convergencia o dos personalidades. Es criterio de marca.
4. **Playfair Display en apps operativas (UX-179).** `ui-context.md` lo prohíbe explícitamente en `drivoc.com` pero el portal del pasajero lo usa para el wordmark. Falta la regla general: ¿el logotipo serif acompaña a la marca en todas las superficies o solo en las de marketing?
5. **Seguimiento GPS del vehículo para el pasajero (UX-154).** El badge "En vivo" y el mapa insinúan una capacidad que no existe. Hay dos salidas: bajar la promesa del copy (XS) o exponer la posición del vehículo al namespace `/passenger` (L, con implicaciones de privacidad del conductor y probablemente de Change Order, dado que `project-overview.md:112-115` marca esta extensión como fuera de los criterios de aceptación del Hito 3).
6. **Proveedor de tiles del mapa (UX-194, UX-195).** Salir de `tile.openstreetmap.org` implica elegir proveedor —con licencia permisiva y, si es de pago, con costo recurrente y credenciales— y decidir si se resuelve también el tema oscuro nativo. Toca contrato y presupuesto, no solo código.
7. **Canal de contacto visible para el pasajero (UX-151, UX-157, UX-186).** Varias recomendaciones dependen de publicar un teléfono/WhatsApp de operación en una página pública. Es una decisión de Janeth sobre qué número se expone y quién lo atiende, no un cambio de UI.
8. **Deuda de `code-standards.md` en esta app.** Tres desviaciones documentadas: `fetch` directo en vez de instancia Axios tipada (`:70`), sin TanStack Query (`:66`), formulario sin React Hook Form + Zod (`:69`). Dos son defendibles por el contexto público sin autenticación (Axios con interceptor JWT no aporta aquí); la tercera no lo es. Conviene registrar la excepción por escrito en vez de dejarla como incumplimiento tácito, dado el compromiso de soporte a 2032.
