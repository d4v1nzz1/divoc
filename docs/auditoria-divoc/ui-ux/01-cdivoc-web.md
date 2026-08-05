# 01 - cdivoc-web - Auditoría UI/UX

Fecha: 2026-08-05.
Rama: `audit/divoc-production-readiness`.
Commit de referencia: `df32c24`.
Metodología: `docs/auditoria-divoc/ui-ux/00-metodologia.md` (9 dimensiones, severidad Critical/High/Medium/Low, esfuerzo XS/S/M/L).
Rango de IDs asignado: `UX-001` – `UX-049`. Usados: `UX-001` – `UX-048`.

## Alcance

`apps/cdivoc-web/` completo: 1,279 líneas de TS/TSX en 12 archivos.

- `src/App.tsx`, `src/main.tsx`, `src/index.css`, `index.html`
- `src/components/`: `Navbar.tsx`, `Footer.tsx`, `ui/LocationAutocomplete.tsx`
- `src/sections/`: `Hero.tsx`, `AcercaDe.tsx`, `PorQueElegirnos.tsx`, `Flotilla.tsx`, `Reservar.tsx`, `Contacto.tsx`
- `tailwind.config.ts`, `vite.config.ts`, `tsconfig.json`, `package.json`, `public/`

Es una página única basada en secciones (sin router). Toda la navegación es por anclas `#id`. Hay dos formularios que envían al backend (`POST /api/public/reservations` y `POST /api/public/contact`) y un autocompletado que consulta `/api/public/geocoding/search`.

Referencias de diseño usadas: `divoc-adn/ui-context.md` (sección `cdivoc.com` — esta app **sí** tiene cobertura documentada), `divoc-adn/code-standards.md`, `divoc-adn/HITO_3_CHECKLIST.md`.

**Nota sobre la paleta:** `ui-context.md:15-17` marca la paleta de marca de esta app como ⚠️ PENDING (Janeth no ha entregado el brand kit definitivo). Los hallazgos de contraste que involucran el dorado se reportan con el ratio real medido y con recomendación **estructural** (dónde se debe o no usar el token), sin proponer valores hex sustitutos. La elección cromática final queda escalada a Daniel/cliente.

**Nota de tooling:** sin axe-core / Lighthouse / Playwright en el repo (ver `00-metodologia.md:108`). Los ratios de contraste de esta auditoría se calcularon manualmente con la fórmula WCAG 2.1 de luminancia relativa a partir de los hex reales de `tailwind.config.ts`, `index.css` y la paleta `slate`/`red` por defecto de Tailwind 3, aplicando composición alfa sobre el fondo real de cada elemento. El bundle se midió con `vite build` real (v5.4.21, 1588 módulos).

---

## 1. Evaluación heurística

**H1 · Visibilidad del estado del sistema.** El formulario de reserva cubre bien `loading` (spinner + "Enviando solicitud…", `Reservar.tsx:263-267`) y éxito (`:140-161`). El autocompletado de direcciones también informa carga, error y "sin resultados". El problema grave está en el camino de validación: cuando Zod rechaza el payload, **el usuario no ve absolutamente nada** (UX-001). El formulario de contacto tiene el mismo agujero por otra vía (UX-002). En ambos casos el usuario presiona el botón y la interfaz no responde — el peor modo de fallo posible en el único punto de conversión del sitio.

**H2 · Correspondencia con el mundo real.** Correcta. El vocabulario es el del negocio ("traslado", "flotilla", "punto de recogida", "cruce fronterizo", "número de vuelo"), y agrupar el formulario en 5 bloques temáticos ("Sus datos", "Origen y destino", …) refleja cómo el operador levanta el servicio.

**H3 · Control y libertad del usuario.** El carrusel del Hero se auto-avanza cada 4,800 ms sin ningún control de pausa (UX-004), y hacer clic en un indicador no reinicia el temporizador, así que la selección manual puede quedar sobrescrita casi de inmediato (UX-005). Del lado positivo, tanto Reservar como Contacto ofrecen "volver a empezar" desde el estado de éxito.

**H5 · Prevención de errores.** El campo de fecha no tiene `min`, y `publicBookingSchema` tampoco exige que `scheduledAt` sea futuro: es posible solicitar un traslado para ayer (UX-003). La conversión `new Date(\`${fecha}T${hora}:00\`)` usa la zona del navegador sin declararla en ningún lado.

**H6 · Reconocimiento antes que recuerdo.** La navegación no marca la sección activa (no hay scroll-spy ni `aria-current`); en una landing de scroll largo el usuario pierde referencia de dónde está. Es cosmético, se reporta narrativamente y no como hallazgo con ID.

**H8 · Diseño estético y minimalista.** Visualmente resuelto y coherente: sistema de "marcadores F1" (barra dorada + eyebrow en mayúsculas) repetido en las 5 secciones, jerarquía tipográfica clara, uso disciplinado de Lucide. La fricción está en el formulario de reserva: 11 campos en un lead form público, de los cuales 5 son opcionales y podrían plegarse.

**H9 · Recuperación de errores.** Los mensajes del servidor se muestran crudos: `err.message` de un `fetch` fallido rinde `"Failed to fetch"` (inglés, técnico) y el fallback es `` `Error ${res.status}` `` — un código HTTP mostrado a un cliente corporativo en un sitio en español formal (UX-006). Además, en un formulario de ~2,000 px de alto no hay scroll al primer error ni resumen de errores (UX-008).

**H10 · Ayuda y documentación.** El formulario afirma "Al enviar acepta nuestro aviso de privacidad" pero no existe enlace ni documento (UX-007). Además de UX, es exposición legal (LFPDPPP exige aviso accesible).

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-001 | Critical | Los errores de Zod se indexan con las claves del payload en inglés (`passengerName`, `passengerPhone`, `pickup`, `scheduledAt`, `luggage`) mientras el render los busca por el nombre del campo en español (`errors[field.name]` con `nombre`, `telefono`, `origen`, `fecha`, `maletas`). No hay una sola clave en común: cualquier fallo de `publicBookingSchema` (nombre de 1 carácter, email mal formado, teléfono < 7 dígitos, > 20 maletas) detiene el envío **sin mostrar ningún mensaje ni cambiar el estado**. El botón simplemente no hace nada. | `apps/cdivoc-web/src/sections/Reservar.tsx:110-119` (`fieldErrs[key] = issue.message`) vs `apps/cdivoc-web/src/sections/Reservar.tsx:200` (`const err = errors[field.name]`) | Definir un mapa explícito `pathZod → nombreCampo` y aplicarlo antes de `setErrors`; añadir un fallback que muestre cualquier error no mapeado en el bloque de `serverError` para que nunca haya un submit mudo | S |
| UX-002 | High | El formulario de contacto retorna en silencio con campos vacíos (`if (!name.trim() ... ) return`), sin mensaje ni foco al campo faltante. Los inputs sí llevan `required`, pero el `<form noValidate>` desactiva la validación nativa del navegador, así que tampoco aparece el globo del user agent. Resultado: botón muerto. | `apps/cdivoc-web/src/sections/Contacto.tsx:28` (return silencioso), `:112` (`noValidate`), `:122,129,136` (`required` anulado) | Implementar validación con mensajes por campo (idealmente vía el mismo schema Zod compartido, ver UX-036) o retirar `noValidate` si se decide delegar en el navegador | S |
| UX-003 | High | El input de fecha no tiene `min`, y `publicBookingSchema` valida `scheduledAt` sólo como ISO datetime sin restricción de futuro. Un visitante puede solicitar un traslado con fecha pasada y la solicitud entra a operación como reservación válida. | `apps/cdivoc-web/src/sections/Reservar.tsx:35` (definición del campo), `:85` (validación local, sólo comprueba presencia), `packages/shared-types/src/index.ts:169` | Añadir `min` = fecha de hoy en el input y reforzar con una regla de futuro en el schema compartido (aplica también al alta desde ops) | S |
| UX-004 | High | El carrusel del Hero rota automáticamente cada 4,800 ms sin control de pausa/detención, incumpliendo WCAG 2.1 SC 2.2.2 (Pause, Stop, Hide) para contenido en movimiento/auto-actualización > 5 s de duración total. No existe ningún manejo de `prefers-reduced-motion` en la app (grep sobre `src/`: 0 coincidencias de `prefers-reduced-motion`, `motion-safe`, `motion-reduce`) y conviven además `animate-pulse` y `animate-bounce` permanentes. | `apps/cdivoc-web/src/sections/Hero.tsx:29-38` (intervalo), `:65` (`animate-pulse`), `:116` (`animate-bounce`) | Añadir control de pausa (o pausar en `hover`/`focus`) y envolver la rotación y las animaciones decorativas en `motion-safe:` / consulta `prefers-reduced-motion` | S |
| UX-005 | Medium | `goTo()` cambia el slide pero no reinicia el `setInterval`: si el usuario selecciona un indicador cerca del final del ciclo, el carrusel avanza solo ~100 ms después y descarta su elección. El `setTimeout` interno de `goTo()` tampoco se limpia al desmontar. | `apps/cdivoc-web/src/sections/Hero.tsx:40-43` vs `:29-38` | Reiniciar el temporizador dentro de `goTo()` (o mover el intervalo a un `useEffect` dependiente de `current`) y limpiar el `setTimeout` en el cleanup | XS |
| UX-006 | Medium | Los errores de red/servidor se muestran crudos al cliente final: `err.message` de un `fetch` rechazado produce `"Failed to fetch"` en inglés, y el fallback es `` `Error ${res.status}` `` (código HTTP). Ocurre en los dos formularios del sitio público. | `apps/cdivoc-web/src/sections/Reservar.tsx:130,136`; `apps/cdivoc-web/src/sections/Contacto.tsx:38,43` | Mapear fallos de red y códigos HTTP a copy en español formal ("No pudimos enviar su solicitud. Verifique su conexión o llámenos al (656) 611 4296"), reservando el detalle técnico para consola/telemetría | XS |
| UX-007 | Medium | El pie del formulario afirma "Al enviar acepta nuestro aviso de privacidad" pero no hay enlace ni documento de aviso de privacidad en toda la app (grep de `privacidad` en `src/`: sólo esa línea). | `apps/cdivoc-web/src/sections/Reservar.tsx:276-278` | Enlazar el aviso de privacidad (página o PDF) desde ese texto y desde el footer. Requiere que exista el documento legal — ver escalación | S |
| UX-008 | Medium | En un formulario de 11 campos (~2,000 px de alto), al fallar la validación sólo se pintan mensajes junto a cada campo: no hay scroll al primer error, ni foco programático, ni resumen. Si el usuario envía desde el botón (al fondo) y el campo faltante es `nombre` (arriba), no percibe ningún cambio en su viewport. | `apps/cdivoc-web/src/sections/Reservar.tsx:89` (`setErrors(newErrors); return`) | Enfocar/desplazar al primer campo inválido tras `setErrors`, y añadir un resumen de errores con `role="alert"` sobre el botón de envío | S |

---

## 2. Accesibilidad WCAG 2.1 AA

Es la dimensión con más hallazgos y la de mayor riesgo para el Hito 3: el checklist marca "Accesibilidad básica (WCAG AA)" como pendiente de auditoría formal (`divoc-adn/HITO_3_CHECKLIST.md:116`). Esta sección es esa auditoría, en su versión estática.

### 2.1 Etiquetado y semántica de formularios

Ninguno de los dos formularios tiene una sola etiqueta asociada programáticamente. Los `<label>` son elementos hermanos sin `htmlFor` y los inputs no tienen `id` (excepto `origen`/`destino`, que sí reciben `id` a través de `LocationAutocomplete` pero cuya etiqueta tampoco lo referencia). El único `htmlFor` de toda la app está en el honeypot oculto (`Reservar.tsx:272`). Para un lector de pantalla, los 14 campos del sitio público son inputs anónimos.

Tampoco hay `aria-invalid`, `aria-describedby` ni `role="alert"`: los mensajes de error son párrafos visuales que nunca se anuncian.

### 2.2 Contraste de color — ratios calculados

Fondo de referencia: blanco `#FFFFFF`, `slate-50 #F8FAFC`, `slate-100 #F1F5F9`, `divoc-navy #0B1B2B`, `divoc-ink #0F172A`. Las opacidades Tailwind se resolvieron por composición alfa sobre el fondo real.

**Combinaciones que incumplen AA:**

| Combinación | Color efectivo | Ratio | Mínimo | Dónde |
|---|---|---|---|---|
| `text-divoc-gold` sobre blanco | `#C9A961` | **2.25:1** | 4.5:1 | eyebrows de sección, asterisco de campo obligatorio, modelos de flotilla, botón "Enviar otro mensaje" |
| `text-divoc-gold` sobre `slate-50` | `#C9A961` | **2.15:1** | 4.5:1 | eyebrows en secciones con fondo `slate-50` |
| `text-slate-400` sobre blanco | `#94A3B8` | **2.56:1** | 4.5:1 | labels de KPI, "Ideal: …", labels de contacto, aviso de privacidad |
| `text-slate-400` sobre `slate-100` | `#94A3B8` | **2.34:1** | 4.5:1 | "Foto próximamente" en flotilla |
| `placeholder-slate-300` sobre blanco | `#CBD5E1` | **1.48:1** | 4.5:1 | los 14 placeholders de ambos formularios |
| `border-slate-300` sobre blanco (componente UI) | `#CBD5E1` | **1.48:1** | 3:1 | borde por defecto de todos los inputs |
| `border-red-400` sobre blanco (componente UI) | `#F87171` | **2.77:1** | 3:1 | borde de campo inválido |
| `focus:ring-divoc-gold/30` sobre blanco | `#EFE5D0` | **1.25:1** | 3:1 | indicador de foco de todos los inputs |
| `focus:border-divoc-gold` sobre blanco | `#C9A961` | **2.25:1** | 3:1 | indicador de foco de todos los inputs |
| `text-red-500` en `text-xs` sobre blanco | `#EF4444` | **3.76:1** | 4.5:1 | mensajes de error de campo |
| `text-white/30` sobre `divoc-ink` | `#575D6A` | **2.70:1** | 4.5:1 | encabezados "Navegación"/"Contacto" del footer |
| `text-white/25` sobre `divoc-ink` | `#4B515F` | **2.25:1** | 4.5:1 | línea de copyright |
| `text-white/25` sobre `divoc-navy` | `#485460` | **2.25:1** | 4.5:1 | contador "1/3" del carrusel |
| `text-white/30` sobre `divoc-navy` | `#545F6B` | **2.68:1** | 4.5:1 | chevron de scroll del Hero |
| `bg-white/20` sobre `divoc-navy` (componente UI) | `#3C4955` | **1.89:1** | 3:1 | indicadores inactivos del carrusel |
| `text-divoc-gold/70` sobre `divoc-navy` | `#907E51` | **4.39:1** | 4.5:1 | tag del slide (marginal, `text-xs`) |

**Combinaciones que sí cumplen** (se documentan para no re-auditarlas): botón navy con texto blanco **17.41:1**; CTA dorado con texto navy **7.74:1** (y **6.17:1** en hover con `gold-2`); eyebrow dorado sobre navy **7.74:1**; texto del Hero `text-white/55` **5.97:1** sobre `#0B1B2B` y **4.75:1** en el extremo claro del degradado (`#1C3A52`) — pasa, pero con margen mínimo; `text-slate-500` **4.76:1** sobre blanco y **4.55:1** sobre `slate-50`; `text-slate-600` **7.58:1**; labels de formulario `text-slate-700` **10.35:1**; misión/visión `text-white/60` sobre navy **6.90:1**; footer `text-white/50` **5.23:1**; badges de flotilla (**6.92:1**, **5.75:1**, **7.74:1**).

Conclusión relevante: el navy y el dorado sobre navy funcionan bien; **el problema sistemático es el dorado y los grises claros sobre fondo blanco**, es decir, todo el sistema de eyebrows y micro-copy de las secciones claras.

### 2.3 Zonas táctiles

- Indicadores del carrusel: `h-[3px]` con anchos de `w-4` (16 px) y `w-10` (40 px) → **40×3 px máximo**, contra el mínimo de 44×44.
- Botón hamburguesa: `p-1` con icono `w-5 h-5` → **~28×28 px**.
- Enlaces del menú móvil: `px-3 py-2.5 text-sm` → **~40 px** de alto.
- Enlaces del footer: texto inline `text-sm`, ~20 px de alto efectivo.

### 2.4 Navegación por teclado y ARIA

`focus:outline-none` en `INPUT_BASE` elimina el indicador nativo y lo sustituye por un anillo dorado al 30% que mide **1.25:1** contra el blanco: en la práctica, navegar el formulario con teclado deja al usuario sin saber dónde está el foco.

El menú móvil no expone `aria-expanded` ni `aria-controls`, su `aria-label="Menú"` no cambia entre abierto y cerrado, no atrapa el foco y no se cierra con `Escape`. El combobox del autocompletado declara `role="combobox"` y `aria-controls` pero no emite `aria-activedescendant` ni asigna `id` a los `<li role="option">`, así que el movimiento con flechas no se anuncia.

No hay skip link, no hay `aria-live` en ningún punto (grep: 0 coincidencias), los encabezados del footer son `<p>` con estilos de título, y las listas de enlaces del footer no están dentro de un `<nav>`. Del lado positivo: `<html lang="es">`, landmarks `header`/`main`/`footer` correctos, y un único `<h1>` con jerarquía `h1 → h2 → h3` bien ordenada.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-009 | Critical | Ninguna etiqueta de formulario está asociada a su control: los `<label>` no llevan `htmlFor` y los inputs no llevan `id`. Afecta los 11 campos de reserva y los 3 de contacto. El único `htmlFor` de la app está en el honeypot oculto. | `apps/cdivoc-web/src/sections/Reservar.tsx:203-206` (label) y `:225-234` (input); `apps/cdivoc-web/src/sections/Contacto.tsx:119-136`; contraste con `apps/cdivoc-web/src/sections/Reservar.tsx:272` | Generar `id` por campo y enlazar con `htmlFor` (o envolver el control dentro del `<label>`). Es prerequisito para UX-011 | S |
| UX-010 | Critical | El indicador de foco de todos los inputs se anula (`focus:outline-none`) y se sustituye por `ring-divoc-gold/30` = **1.25:1** y `border-divoc-gold` = **2.25:1** sobre blanco, ambos por debajo del mínimo 3:1 (WCAG 1.4.11 / 2.4.7). Un usuario de teclado no puede ubicar el foco dentro del formulario público. | `apps/cdivoc-web/src/sections/Reservar.tsx:56` (`INPUT_BASE`); `apps/cdivoc-web/src/sections/Contacto.tsx:15` | Usar un anillo de foco opaco de alto contraste (p. ej. sobre el token navy, que rinde 17:1) o conservar el `outline` nativo. No requiere decisión de paleta: el navy ya está definido | XS |
| UX-011 | High | Los mensajes de error no se exponen a tecnologías de asistencia: sin `aria-invalid` en el control, sin `aria-describedby` hacia el `<p>` de error, sin `role="alert"`. Aplica a los tres puntos donde se renderizan errores. | `apps/cdivoc-web/src/sections/Reservar.tsx:236-241` y `:249-254`; `apps/cdivoc-web/src/sections/Contacto.tsx:139-141`; `apps/cdivoc-web/src/components/ui/LocationAutocomplete.tsx:159` | Añadir `aria-invalid={!!err}`, `aria-describedby={\`${id}-error\`}` y `role="alert"` en el contenedor del mensaje | S |
| UX-012 | High | `text-divoc-gold` (`#C9A961`) sobre blanco rinde **2.25:1** (2.15:1 sobre `slate-50`), muy por debajo de 4.5:1. Es el color de todo el sistema de eyebrows de sección, del asterisco de campo obligatorio, de los modelos de vehículo y del botón "Enviar otro mensaje" (un control accionable a 2.25:1). | `apps/cdivoc-web/src/sections/AcercaDe.tsx:21`; `PorQueElegirnos.tsx:44`; `Flotilla.tsx:47,87`; `Reservar.tsx:170,190,205`; `Contacto.tsx:54,106,120,127,135` | Estructural: reservar el dorado para acentos no textuales (barras, iconos, bordes sobre navy) y usar navy/`slate-600`+ para texto pequeño sobre fondo claro. El valor cromático final del dorado depende del brand kit — ver escalación | M |
| UX-013 | High | `text-slate-400` (`#94A3B8`) sobre blanco rinde **2.56:1** y sobre `slate-100` **2.34:1**. Se usa en texto informativo real, no decorativo: labels de los KPI, la línea "Ideal: …", los labels de las tarjetas de contacto y el aviso de privacidad. | `apps/cdivoc-web/src/sections/AcercaDe.tsx:40`; `Flotilla.tsx:80,100`; `Contacto.tsx:78`; `Reservar.tsx:276` | Subir a `slate-500` (4.76:1 sobre blanco, ya verificado como conforme y usado en el resto del sitio) | XS |
| UX-014 | High | `placeholder-slate-300` (`#CBD5E1`) rinde **1.48:1** sobre blanco. Agravante: los placeholders llevan el formato esperado ("Ej. (656) 100 2030", "Ej. AA1234", "correo@empresa.com"), por lo que la guía de formato es efectivamente invisible. | `apps/cdivoc-web/src/sections/Reservar.tsx:56` y valores en `:20-52`; `Contacto.tsx:15` | Subir el placeholder a un gris conforme y, para los formatos críticos (teléfono, vuelo), moverlos a texto de ayuda persistente bajo el campo | XS |
| UX-015 | High | Los indicadores del carrusel son botones de `h-[3px]` × 16–40 px de ancho: muy por debajo de 44×44 px, y el estado inactivo (`bg-white/20`) rinde **1.89:1** sobre el navy, bajo el mínimo 3:1 para componentes de interfaz. | `apps/cdivoc-web/src/sections/Hero.tsx:100-108` | Mantener la barra de 3 px como elemento visual pero ampliar el área táctil del `<button>` (padding vertical + `before:` transparente) y subir la opacidad del estado inactivo | S |
| UX-016 | High | El botón de menú móvil mide ~28×28 px (`p-1` + icono `w-5 h-5`), por debajo de 44×44. Es el único control de navegación disponible bajo el breakpoint `lg`. | `apps/cdivoc-web/src/components/Navbar.tsx:65-71` | Cambiar a `p-2.5` con icono `w-6 h-6` (≈44 px) | XS |
| UX-017 | Medium | Contraste de componentes no textuales por debajo de 3:1 (WCAG 1.4.11): borde de input `slate-300` = **1.48:1** y borde de campo inválido `red-400` = **2.77:1** sobre blanco. El estado de error no es distinguible por contraste. | `apps/cdivoc-web/src/sections/Reservar.tsx:57-58`; `Contacto.tsx:15` | Subir el borde base a `slate-400`+ y el de error a `red-600` (`#DC2626`, que además es el token `--state-error` de `ui-context.md`); no depender sólo del color para señalar el error | XS |
| UX-018 | Medium | `text-red-500` sobre blanco rinde **3.76:1**, insuficiente para texto normal (4.5:1); además se usa en `text-xs`, que no califica como texto grande. | `apps/cdivoc-web/src/sections/Reservar.tsx:237,252`; `Contacto.tsx:140` | Usar `red-600` (`#DC2626`), consistente con el token de error de `ui-context.md:28` | XS |
| UX-019 | Medium | Texto con opacidades bajas por debajo de AA: footer `text-white/30` = **2.70:1** (encabezados de columna) y `text-white/25` = **2.25:1** (copyright); Hero `text-white/25` = **2.25:1** (contador de slides) y `text-white/30` = **2.68:1** (chevron de scroll). | `apps/cdivoc-web/src/components/Footer.tsx:37,51,75`; `Hero.tsx:109,116` | Subir a `/50` o superior (verificado: `/50` rinde 5.23:1 sobre `divoc-ink` y ya se usa en el mismo footer) | XS |
| UX-020 | Medium | ARIA incompleto en los dos widgets interactivos: el menú móvil no expone `aria-expanded`/`aria-controls`, mantiene `aria-label="Menú"` fijo en ambos estados, no atrapa el foco ni cierra con `Escape`; el combobox del autocompletado no emite `aria-activedescendant` y sus `<li role="option">` no tienen `id`, por lo que la navegación con flechas no se anuncia. | `apps/cdivoc-web/src/components/Navbar.tsx:65-71,75-95`; `apps/cdivoc-web/src/components/ui/LocationAutocomplete.tsx:146-149,167-184` | Añadir `aria-expanded`/`aria-controls` + cierre con `Escape` + retorno de foco en el navbar; añadir `id` por opción y `aria-activedescendant` en el input del combobox (corregir en `packages/ui` y propagar, ver UX-031) | S |
| UX-021 | Medium | Sin `autoComplete` ni `inputMode` en ningún campo de datos personales (grep: `autoComplete` sólo aparece como `"off"` en el honeypot y en el combobox; `inputMode`: 0 coincidencias), lo que anula el autorrelleno móvil en nombre, teléfono y correo. Adicionalmente: sin skip link, encabezados del footer como `<p>` con estilos de título, y las listas de enlaces del footer fuera de un `<nav>`. | `apps/cdivoc-web/src/sections/Reservar.tsx:225-234`; `Contacto.tsx:122,129`; `Footer.tsx:36-47,51` | Añadir `autoComplete="name" \| "tel" \| "email"` e `inputMode="tel" \| "numeric"`; envolver la navegación del footer en `<nav aria-label>`; usar `<h2>`/`<h3>` reales; añadir skip link al `<main>` | S |

---

## 3. Consistencia responsive/layout

`tailwind.config.ts` **no define breakpoints custom**: la app usa los defaults de Tailwind 3. Los breakpoints efectivamente usados en el código son `sm:` (640), `md:` (768) y `lg:` (1024); no se usan `xl:` ni `2xl:`. En ese sentido no hay deuda de breakpoints no documentados, que es el riesgo principal que apunta la metodología.

El enfoque es mobile-first correcto (clases base para móvil, escalones hacia arriba) y el checklist del Hito 3 ya marca "Responsive mobile-first" como cumplido — esta revisión lo confirma en lo general. Los problemas son puntuales:

- **Flotilla** salta de 1 a 3 columnas sin escalón intermedio, mientras **PorQueElegirnos**, en la misma página, sí lo tiene. Entre 768 y 1023 px las tres tarjetas de vehículo se apilan a ancho completo (~1000 px cada una), con la imagen placeholder de sólo 144 px de alto: proporción visualmente rota.
- El Hero usa `text-5xl` (48 px) sin escalón `sm:`. En un viewport de 375 px quedan 327 px útiles tras `px-6`; la palabra más larga del carrusel ("Satisfacción", 12 caracteres en Playfair Display bold) ocupa aproximadamente 317 px. No desborda, pero el margen es de ~10 px: cualquier cambio de copy o de fuente lo rompe. Se documenta como riesgo dentro de UX-023 y no como hallazgo independiente.
- El header es `fixed` con `h-16` y `html { scroll-behavior: smooth }` está activo, sin `scroll-mt` en ninguna sección (grep: 0 coincidencias). En la práctica el `py-24` de cada sección absorbe los 64 px del header y los encabezados no quedan ocultos, por lo que no se levanta hallazgo; conviene tenerlo presente si alguna vez se reduce el padding vertical.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-022 | Medium | La grilla de flotilla salta de 1 a 3 columnas sin escalón `md:`, dejando tarjetas de ancho completo en todo el rango de tablet; la sección hermana de la misma página sí define el escalón intermedio. | `apps/cdivoc-web/src/sections/Flotilla.tsx:59` (`grid-cols-1 lg:grid-cols-3`) vs `PorQueElegirnos.tsx:56` (`grid-cols-1 md:grid-cols-2 lg:grid-cols-3`) | Añadir `md:grid-cols-2` para alinear ambas grillas | XS |
| UX-023 | Low | Los KPI de "Acerca de nosotros" usan `grid-cols-2` fijo desde 320 px, con labels `text-xs uppercase tracking-widest` como "Operadores certificados" en celdas de ~155 px: el tracking amplio fuerza 3 líneas. Relacionado: el `text-5xl` del Hero deja ~10 px de holgura con el copy actual en viewports de 375 px. | `apps/cdivoc-web/src/sections/AcercaDe.tsx:35,40`; `Hero.tsx:76` | Usar `grid-cols-1 sm:grid-cols-2` en los KPI o reducir el `tracking` en móvil; añadir un escalón `text-4xl sm:text-5xl md:text-7xl` al `<h1>` | XS |
| UX-024 | Low | Todos los contenedores usan `max-w-7xl` (1280 px), mientras `ui-context.md:41` especifica un ancho máximo de 1200 px para las secciones de cdivoc.com. | `apps/cdivoc-web/src/components/Navbar.tsx:28`; `Hero.tsx:58`; `AcercaDe.tsx:13`; `PorQueElegirnos.tsx:39`; `Flotilla.tsx:42`; `Reservar.tsx:165`; `Contacto.tsx:49`; `Footer.tsx:15` | Decidir la fuente de verdad: alinear el código a 1200 px o actualizar `ui-context.md` a 1280 px. Como está, es una divergencia consistente en 8 archivos, no un error aislado | XS |

---

## 4. Consistencia visual contra `ui-context.md`

Esta app **sí tiene cobertura** en `divoc-adn/ui-context.md` (sección `cdivoc.com`, líneas 8-50), por lo que la comparación es exigible.

**Lo que sí se respeta:** tema claro con fondos blancos y acento de marca; navbar fijo con logo a la izquierda, links a la derecha y CTA "Reservar"; secciones con padding vertical generoso (`py-24`, dentro del rango `py-16`–`py-24`); tarjetas con `rounded-xl` y sombra; iconografía Lucide exclusivamente stroke-based; idioma español mexicano formal (con la excepción de UX-045); ausencia de librerías de componentes de terceros.

**Divergencias:**

1. **Tipografía.** `ui-context.md:33-35` especifica Inter para body **y** para display headings (peso 700). La app introduce **Playfair Display** como familia `display`, la carga desde Google Fonts y la aplica a todos los `<h1>`/`<h2>`/`<h3>` y al logotipo. Es la divergencia más grande y también la de mayor impacto en LCP (ver UX-042). No es necesariamente un error de implementación —puede ser una decisión de diseño posterior que nunca se documentó— pero hoy código y documento se contradicen.

2. **Tokens de color.** `tailwind.config.ts` define 8 colores que no coinciden con la tabla de `ui-context.md:19-29`:

| Rol en `ui-context.md` | Valor documentado | Valor en `tailwind.config.ts` |
|---|---|---|
| `--brand-primary` | `#1a2744` | `divoc-navy` `#0B1B2B` |
| `--brand-accent` | `#c9a84c` | `divoc-gold` `#C9A961` |
| `--text-primary` | `#0f172a` | `divoc-ink` `#0F172A` ✅ |
| `--bg-surface` | `#f8f9fa` | no existe (se usa `slate-50` `#F8FAFC`) |
| `--border-default` | `#e2e8f0` | no existe (se usa `slate-200`) |
| `--state-error` | `#dc2626` | no existe (se usa `red-500` `#EF4444`) |
| `--state-success` | `#16a34a` | no existe (se usa `emerald-500`) |
| — | — | `divoc-navy-2/3`, `divoc-gold-2`, `divoc-sand`, `divoc-electric` (sin equivalente documentado) |

   Nota: `#C9A961` es el valor del acento de **divochub.com** (`ui-context.md:68`), no el de cdivoc. La divergencia de contraste no cambia sustancialmente con el valor documentado: `#c9a84c` sobre blanco rinde **2.29:1**, prácticamente igual que los 2.25:1 medidos. El problema de UX-012 es estructural (dorado como color de texto sobre fondo claro), no de matiz.

3. **Formato de token.** `ui-context.md` y `code-standards.md:78` describen los tokens como variables CSS. La app no declara ninguna variable CSS: los tokens viven sólo como colores del tema de Tailwind, y `index.css` repite tres de esos hex en literal, más un cuarto (`#F0D080`) que no está definido en ningún lado.

4. **Patrones de layout.** `ui-context.md:40` describe el hero como "full-viewport con imagen de fondo (overlay), titular y CTA centrados"; la implementación usa un degradado navy sin imagen y alinea a la izquierda. `:38-39` describe el navbar como fondo blanco con CTA en el acento de marca; la implementación lo hace transparente hasta 60 px de scroll y pone el CTA en navy. `:43` pide el formulario de reserva en "layout de tarjeta centrada"; se renderiza sin tarjeta contenedora sobre el fondo blanco.

5. **Escala de iconografía.** `ui-context.md:46` fija `h-5 w-5` para inline y botones. En el código conviven `w-3 h-3`, `w-3.5 h-3.5`, `w-4 h-4`, `w-5 h-5`, `w-6 h-6`, `w-7 h-7`, `w-8 h-8` y `w-10 h-10`.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-025 | High | La app usa Playfair Display como tipografía de display en todos los encabezados y en el logotipo, mientras `ui-context.md:33-35` especifica Inter peso 700 para display. Código y fuente de diseño se contradicen, y la fuente extra pesa sobre el LCP (ver UX-042). | `apps/cdivoc-web/tailwind.config.ts:18`; `src/index.css:19`; `index.html:29-32`; uso en `Hero.tsx:76`, `AcercaDe.tsx:24`, `PorQueElegirnos.tsx:47`, `Flotilla.tsx:50`, `Reservar.tsx:173`, `Contacto.tsx:57` | Decisión de marca, no autónoma: o se adopta Playfair y se actualiza `ui-context.md`, o se vuelve a Inter 700. Ver escalación | M |
| UX-026 | Medium | Los tokens de `tailwind.config.ts` divergen de la tabla de `ui-context.md`: primary `#0B1B2B` vs `#1a2744`, accent `#C9A961` vs `#c9a84c`, y no existen tokens para surface, border, error ni success (se usan clases `slate-*`/`red-*`/`emerald-*` sueltas por todo el código). | `apps/cdivoc-web/tailwind.config.ts:7-16` vs `divoc-adn/ui-context.md:19-29` | Reconciliar en un solo paso cuando llegue el brand kit definitivo: declarar los 9 roles como tokens nombrados y sustituir los usos sueltos de `slate-*`/`red-*`. No definir valores finales ahora | S |
| UX-027 | Medium | Hex literales fuera de la capa de tokens, contra `code-standards.md:78` ("No hardcoded hex values"): `#0B1B2B` ×2, `#C9A961` ×2 y `#F0D080` (este último no existe como token en ninguna parte del monorepo). Además, dos `style={{...}}` inline contra `code-standards.md:77` ("No inline styles"). | `apps/cdivoc-web/src/index.css:11,14,15,21`; `src/sections/Hero.tsx:56`; `src/sections/Reservar.tsx:271` | Mover los hex de `index.css` a `theme()` / variables CSS, registrar `#F0D080` como token (`divoc-gold-light`) y sustituir los inline styles por utilidades Tailwind (`bg-[image:...]` y `sr-only` para el honeypot) | XS |
| UX-028 | Low | No existe ninguna declaración de variables CSS (`:root`) pese a que `ui-context.md` y `code-standards.md:78` describen los tokens en ese formato. Impacta la portabilidad de tema entre las apps del ecosistema. | `apps/cdivoc-web/src/index.css:1-26` | Declarar los tokens como variables CSS en `@layer base` y referenciarlas desde `tailwind.config.ts`; alinear con las otras 4 apps en la Fase 2 | S |
| UX-029 | Low | Divergencias de patrón de layout: hero sin imagen de fondo y titular alineado a la izquierda (doc: imagen con overlay, centrado); navbar transparente hasta scroll con CTA en navy (doc: fondo blanco, CTA en accent); formulario de reserva sin tarjeta contenedora (doc: "centered card layout"). | `apps/cdivoc-web/src/sections/Hero.tsx:48,59`; `Navbar.tsx:22-24,55-62`; `Reservar.tsx:182` | Confirmar cuál es la intención vigente. La implementación actual es defendible (y mejor para LCP que un hero con imagen); si se conserva, actualizar `ui-context.md` para que deje de describir algo que no existe | M |
| UX-030 | Low | Ocho tamaños distintos de icono conviven frente a los `h-5 w-5` que fija `ui-context.md:46`. | `apps/cdivoc-web/src/components/Footer.tsx:55,61,67` (`w-4 h-4`); `Flotilla.tsx:78,91,95` (`w-7 h-7`, `w-4 h-4`); `Reservar.tsx:238` (`w-3 h-3`); `LocationAutocomplete.tsx:154,181` (`w-3.5 h-3.5`); `Hero.tsx:117` (`w-6 h-6`) | Reducir a 2–3 tamaños canónicos y documentarlos; el `w-3 h-3` del icono de error queda por debajo de cualquier umbral de legibilidad | S |

---

## 5. Reutilización de componentes vs. duplicación

`packages/ui/src/index.ts` exporta hoy: `LocationAutocomplete`, `ItineraryBuilder` (+ hooks y tipos), `DueDateCalendar` y `ServiceFinancialBreakdown` (+ `ActionButton`, `PdfButton`). De todos ellos, el único aplicable a la landing pública es `LocationAutocomplete`.

**Hallazgo principal, verificado por diff.** `apps/cdivoc-web/src/components/ui/LocationAutocomplete.tsx` (189 líneas) es un fork del compartido `packages/ui/src/LocationAutocomplete.tsx` (195 líneas). El `diff` arroja **18 líneas de diferencia** (~91% idéntico), concentradas en 5 puntos:

| Diferencia | Compartido | Fork de cdivoc-web |
|---|---|---|
| Endpoint | prop `searchUrl?: string` con default `/api/geocoding/search` (`:34`) | constante `GEOCODING_SEARCH_URL = '/api/public/geocoding/search'` (`:19`) |
| Callback de selección | prop `onSelect?: (suggestion) => void`, invocada en `selectSuggestion` (`:19,106`) | **eliminada** |
| Guarda en `Enter` | `const active = suggestions[activeIndex]; if (activeIndex >= 0 && active)` (`:127-128`) | `if (activeIndex >= 0) selectSuggestion(suggestions[activeIndex])` (`:123`) |
| Color del error | `text-red-400`, `mt-1` (`:165`) | `text-red-500`, `mt-1.5` (`:159`) |
| Todo lo demás (debounce 300 ms, cierre por click-outside, navegación con flechas, ARIA, markup del listbox) | idéntico | idéntico |

La consecuencia funcional del fork no es sólo mantenimiento duplicado. Al eliminar `onSelect`, el formulario público **pierde las coordenadas geocodificadas**: la sugerencia trae `lat` y `lon`, `publicBookingSchema` acepta `pickupLat`/`pickupLng`/`dropoffLat`/`dropoffLng` (`packages/shared-types/src/index.ts:164-168`), y `Reservar.tsx:98-108` no las envía nunca. En cambio, la versión compartida sí las captura donde se usa correctamente (`packages/ui/src/itinerary/SegmentFormModal.tsx:171,185`). Es decir: toda reservación del canal web llega a operación sin coordenadas, aunque el usuario haya elegido una dirección del autocompletado.

**Causa raíz.** `apps/cdivoc-web/package.json` no declara `@divoc/ui` como dependencia (sí lo hace `apps/divoc-ops/package.json`), así que la app no tiene forma de importar el paquete compartido. El fork fue el atajo.

**Otras duplicaciones internas** (candidatos a extracción, ninguno existe hoy en `@divoc/ui`):

- `INPUT_BASE`: dos copias que **ya divergieron** — `Reservar.tsx:56-58` separa base / OK / ERR, `Contacto.tsx:15` hornea el borde en la cadena base y por eso no tiene estado de error posible.
- Marcador de sección (barra dorada `w-[3px]` + eyebrow en mayúsculas): 7 ocurrencias en 5 archivos.
- Botón primario navy (`rounded-xl bg-divoc-navy text-white font-bold uppercase …`): 6 ocurrencias en 5 archivos, con paddings distintos (`py-2`, `py-3`, `py-3.5`, `py-4`).
- Panel de estado de éxito (círculo dorado + `CheckCircle2` + título + botón de reinicio): 2 copias casi idénticas.
- Datos de contacto de la empresa (teléfono, correo, dirección postal) duplicados literalmente entre `Footer.tsx:54-70` y `Contacto.tsx:4-13`.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-031 | High | `LocationAutocomplete` está forkeado: 18 líneas de diferencia sobre ~190, con el endpoint hardcodeado en lugar de la prop `searchUrl`. Al eliminar la prop `onSelect`, el formulario público descarta las coordenadas de la sugerencia elegida, y las reservaciones del canal web llegan sin `pickupLat`/`pickupLng`/`dropoffLat`/`dropoffLng` pese a que el schema compartido las soporta. | Fork: `apps/cdivoc-web/src/components/ui/LocationAutocomplete.tsx:19,27-33,101-107`; compartido: `packages/ui/src/LocationAutocomplete.tsx:17-20,34,104-111`; consumo correcto: `packages/ui/src/itinerary/SegmentFormModal.tsx:167-190`; campos del schema: `packages/shared-types/src/index.ts:164-168` | Eliminar el fork y consumir `@divoc/ui` pasando `searchUrl="/api/public/geocoding/search"` y `onSelect` para capturar coordenadas. Verificar en el mismo cambio que el backend público persista los campos lat/lng | S |
| UX-032 | Medium | `apps/cdivoc-web/package.json` no declara `@divoc/ui` como dependencia (a diferencia de `apps/divoc-ops`), por lo que la app no puede consumir el paquete compartido y cualquier componente común terminará forkeado igual que UX-031. | `apps/cdivoc-web/package.json:10-16` vs `apps/divoc-ops/package.json` (`"@divoc/ui": "workspace:*"`) | Añadir `"@divoc/ui": "workspace:*"` a las dependencias como prerequisito de UX-031 | S |
| UX-033 | Medium | El fork perdió correcciones que sí están en el compartido: la guarda `const active = suggestions[activeIndex]` antes de seleccionar con `Enter`, y el color del mensaje de error divergió (`text-red-500` vs `text-red-400`). Es la deriva típica de un fork de 3 meses. | `apps/cdivoc-web/src/components/ui/LocationAutocomplete.tsx:121-124,159` vs `packages/ui/src/LocationAutocomplete.tsx:125-130,165` | Se resuelve como efecto de UX-031. Aprovechar para unificar el color de error con el token `--state-error` (ver UX-018) | XS |
| UX-034 | Medium | Cinco patrones visuales duplicados sin componente que los respalde, dos de ellos ya divergentes: `INPUT_BASE` (2 copias, `Contacto` sin estado de error), marcador de sección (7 usos), botón primario navy (6 usos con 4 paddings distintos), panel de éxito (2 copias) y los datos de contacto de la empresa (2 copias literales). | `Reservar.tsx:56-58` y `Contacto.tsx:15`; marcador en `AcercaDe.tsx:19-22`, `PorQueElegirnos.tsx:42-46`, `Flotilla.tsx:45-49`, `Reservar.tsx:168-172,188-194`, `Contacto.tsx:52-56,113-116`; botón en `Navbar.tsx:55-62,87-93`, `Hero.tsx:85-90`, `Flotilla.tsx:111-117`, `Reservar.tsx:152-157,256-268`, `Contacto.tsx:143-154`; panel de éxito en `Reservar.tsx:140-161` y `Contacto.tsx:95-110`; datos de contacto en `Footer.tsx:54-70` y `Contacto.tsx:4-13` | Extraer `Button`, `Input`/`FormField` y `SectionEyebrow` a `packages/ui` (los tres son transversales a las 5 apps, decidir en Fase 2); centralizar los datos de contacto en una constante única de la app | M |

---

## 6. UX de validación de formularios

`code-standards.md:69` es explícito: *"Forms always use React Hook Form + Zod resolver. Never build ad-hoc form state."* Ninguno de los dos formularios lo cumple. `apps/cdivoc-web/package.json` no declara `react-hook-form` ni `@hookform/resolvers`, y tampoco `@tanstack/react-query` (aunque esto último es defendible: la app no tiene server state que cachear, sólo mutaciones de un solo disparo). Ambos formularios usan `useState` ad-hoc: `Reservar` con dos objetos `Record<string, string>` sin tipar por campo, `Contacto` con tres `useState<string>` sueltos.

El único punto donde sí se usa Zod es `Reservar`, importando `publicBookingSchema` de `@divoc/shared-types` — correcto en intención (mismo schema que el backend, como pide el checklist del Hito 3), pero con dos problemas: sus errores nunca se muestran (UX-001) y está precedido por seis reglas manuales redeclaradas con mensajes distintos (`Reservar.tsx:82-87`), de modo que hay dos fuentes de verdad para la misma validación. Ejemplo concreto de la inconsistencia: el schema exige `passengerName` de mínimo 2 caracteres; la regla manual sólo exige que no esté vacío. Con un nombre de 1 carácter, la regla manual pasa, Zod falla, y el usuario no ve nada.

**Lo que sí está bien resuelto:** los errores se limpian al escribir en el campo (`Reservar.tsx:71`), lo que evita el patrón molesto de error persistente; y la prevención de doble submit está cubierta en ambos formularios vía `disabled={status === 'loading'}` más el cambio de label del botón.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-035 | High | Los dos formularios usan estado ad-hoc con `useState` en vez de React Hook Form + resolver de Zod, contra `code-standards.md:69`. `react-hook-form` y `@hookform/resolvers` no figuran en las dependencias de la app. | `apps/cdivoc-web/package.json:10-16`; `Reservar.tsx:63-72`; `Contacto.tsx:20-24` | Migrar ambos formularios a RHF + `zodResolver`. Resuelve de paso UX-001 (el resolver mapea los paths del schema), UX-009 (`register` genera los `id`) y UX-039 | M |
| UX-036 | High | El formulario de contacto no valida contra ningún schema: envía `{name, email, message}` construido a mano, sin Zod y sin tipo compartido con el backend. No hay garantía de que el contrato del endpoint `/api/public/contact` coincida con lo que el frontend manda. | `apps/cdivoc-web/src/sections/Contacto.tsx:26-45` | Definir un `publicContactSchema` en `packages/shared-types` y consumirlo desde el frontend y desde la ruta Fastify, igual que ya se hace con `publicBookingSchema` | S |
| UX-037 | Medium | Doble fuente de verdad en la validación de reserva: seis reglas manuales se ejecutan antes de Zod, con mensajes propios y umbrales distintos a los del schema compartido (p. ej. `nombre` no vacío en local vs `min(2)` en el schema). | `apps/cdivoc-web/src/sections/Reservar.tsx:82-89` vs `packages/shared-types/src/index.ts:159-173` | Eliminar el bloque manual y dejar `publicBookingSchema` como única fuente de verdad, con mensajes en español definidos en el propio schema para que sirvan a las dos capas | S |
| UX-038 | Low | La obligatoriedad se comunica sólo con un asterisco dorado (2.25:1, ver UX-012): ningún input del formulario de reserva lleva `required` ni `aria-required`, y los `min`/`max` declarados quedan anulados por `noValidate`. | `apps/cdivoc-web/src/sections/Reservar.tsx:183` (`noValidate`), `:205` (asterisco), `:231-232` (`min`/`max`) | Añadir `required`/`aria-required` a los campos obligatorios y complementar el asterisco con texto ("obligatorio") en el `aria-label` o en la leyenda del grupo | XS |

---

## 7. Estados de carga/error/vacío

Aplicabilidad limitada por diseño: **la app no obtiene datos para renderizar** — las 6 secciones son contenido estático declarado en constantes (`SLIDES`, `STATS`, `FEATURES`, `CATEGORIES`, `CONTACT_ITEMS`, `NAV`). No hay listados asincrónicos, así que skeletons y empty states de datos no aplican y no se levantan hallazgos por su ausencia.

Los tres puntos asincrónicos reales son las dos mutaciones de formulario y el autocompletado de direcciones. El autocompletado es, de hecho, la pieza mejor resuelta de la app en esta dimensión: cubre los tres estados con mensajes específicos por código de estado (429 → "Demasiadas búsquedas", 502/503 → servicio no disponible, red caída → "No se pudo conectar") y distingue explícitamente el vacío ("Sin resultados para esta búsqueda") del error. Las mutaciones cubren `loading` (spinner + botón deshabilitado + cambio de label), `success` (panel dedicado con acción de reinicio) y `error` (banner), aunque con el copy crudo ya reportado en UX-006.

Lo que falta es la capa de anuncio: ninguno de esos cambios de estado se comunica a tecnologías de asistencia, y en `Reservar` la transición a éxito reemplaza toda la sección sin mover ni devolver el foco.

Caso aparte: las tres tarjetas de flotilla renderizan un *empty state permanente* ("Foto próximamente") en la superficie de marca pública. Es contenido placeholder en un entregable, contra `code-standards.md:111`.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-039 | Medium | Ningún cambio de estado asincrónico se anuncia: no hay `aria-live` ni `role="status"` en toda la app (grep: 0 coincidencias) para "Enviando solicitud…", para la confirmación de éxito ni para los resultados del autocompletado. En `Reservar`, el éxito reemplaza la sección completa sin mover ni devolver el foco, dejando al usuario de teclado en un contexto que ya no existe. | `apps/cdivoc-web/src/sections/Reservar.tsx:140-161` (reemplazo de sección) y `:263-267` (label de carga); `Contacto.tsx:95-110`; `LocationAutocomplete.tsx:152-159` | Añadir `role="status" aria-live="polite"` al indicador de envío y al panel de confirmación; enfocar programáticamente el encabezado del estado de éxito tras la transición | S |
| UX-040 | Low | El autocompletado puede apilar dos mensajes de error simultáneos bajo el mismo campo: el suyo propio y el del formulario contenedor, con estilos ligeramente distintos. | `apps/cdivoc-web/src/components/ui/LocationAutocomplete.tsx:159` + `apps/cdivoc-web/src/sections/Reservar.tsx:236-241` | Que el componente exponga su error hacia arriba en lugar de renderizarlo, y dejar un único punto de render por campo | XS |
| UX-041 | Medium | Las tres tarjetas de flotilla muestran "Foto próximamente" sobre un placeholder gris de 144 px en la superficie de marca pública — es la primera impresión visual del catálogo de servicio. Además de UX, contraviene `code-standards.md:111` (sin placeholders en entregables) y el texto está a 2.34:1 de contraste. | `apps/cdivoc-web/src/sections/Flotilla.tsx:74-82` | Obtener las fotos de las unidades (depende del cliente — ver escalación) o rediseñar la tarjeta sin espacio de imagen mientras tanto, en vez de anunciar una carencia | S |

---

## 8. Señales de performance

`vite build` real (v5.4.21, 1,588 módulos, 6.16 s):

| Artefacto | Crudo | Gzip |
|---|---|---|
| `index.html` | 2.18 kB | 0.77 kB |
| `assets/index-*.css` | 22.23 kB | 5.00 kB |
| `assets/icons-*.js` (lucide-react) | 8.19 kB | 2.05 kB |
| `assets/vendor-*.js` (zod) | 53.68 kB | 12.29 kB |
| `assets/index-*.js` (app + schemas) | 54.40 kB | 13.97 kB |
| `assets/react-vendor-*.js` | 141.67 kB | 45.38 kB |
| **Total JS** | **257.94 kB** | **73.69 kB** |

El peso total es razonable para una landing y no justifica code splitting por sección: 73.7 kB de JS gzip está dentro de lo esperable para React 18 + Tailwind. Tampoco hay deuda de imágenes: **la app no contiene un solo `<img>`** (todo el aspecto visual son degradados CSS e iconos SVG inline de Lucide), lo cual es excelente para LCP —aunque contradiga el hero con imagen de fondo que describe `ui-context.md`, ver UX-029—.

El riesgo real para el objetivo "LCP < 2.5 s" (`HITO_3_CHECKLIST.md:114`) está en las fuentes. El elemento LCP casi con certeza es el `<h1>` del hero, que se renderiza en Playfair Display: una fuente que llega por una hoja de estilos **bloqueante y de tercer origen** (`fonts.googleapis.com`), que a su vez encadena descargas desde `fonts.gstatic.com`. La petición solicita 2 familias con 9 pesos combinados (Playfair 400/500/600/700 + Inter 300/400/500/600/700), de los cuales el código sólo usa una fracción. Hay `preconnect` correctamente declarado y `&display=swap` (que evita el texto invisible), pero el encadenamiento sigue siendo el peor patrón posible para el LCP de un hero tipográfico. Como agravante contractual: `CLAUDE.md` compromete migración a homelab del cliente en 12–36 meses y portabilidad total; una dependencia dura de la CDN de Google en el arranque del sitio va contra eso.

Segundo hallazgo: el barril completo de `@divoc/shared-types` entra al bundle público. `Reservar.tsx:2` importa un único símbolo (`publicBookingSchema`) de un módulo de 1,512 líneas con 125 `export const`. Inspeccionando el chunk `index-*.js` (54.40 kB) se confirman literales que sólo existen en schemas internos de operación y facturación: `dispositionHours`, `budgetAmount`, `passengerKeys`, `creditLimit`, `no_show`, `in_progress`, `folio`. Además del peso, expone vocabulario del modelo de negocio interno en un artefacto público.

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-042 | High | Las fuentes llegan por hoja de estilos bloqueante de tercer origen con 2 familias y 9 pesos, encadenando `fonts.googleapis.com` → `fonts.gstatic.com` antes de poder pintar el `<h1>` del hero, que es el candidato a elemento LCP. Es el riesgo principal para el ítem "LCP < 2.5s" del checklist, y crea una dependencia externa contra el compromiso de portabilidad a homelab. | `apps/cdivoc-web/index.html:26-32`; elemento LCP en `src/sections/Hero.tsx:76`; ítem pendiente en `divoc-adn/HITO_3_CHECKLIST.md:114` | Autohospedar las fuentes con `@font-face` (subset latino) desde `public/`, reducir a los pesos realmente usados y precargar sólo el del `<h1>`. Si se resuelve UX-025 volviendo a Inter, se elimina una familia entera | S |
| UX-043 | Medium | El barril completo de `@divoc/shared-types` (1,512 líneas, 125 `export const`) se incluye en el bundle público pese a que sólo se consume `publicBookingSchema`. Verificado por inspección del chunk: contiene los literales `dispositionHours`, `budgetAmount`, `passengerKeys`, `creditLimit`, `folio`, `no_show`, `in_progress`. | `apps/cdivoc-web/src/sections/Reservar.tsx:2`; `packages/shared-types/src/index.ts` (1,512 líneas); chunk `dist/assets/index-*.js` (54.40 kB) | Segmentar `shared-types` en submódulos con export paths (p. ej. `@divoc/shared-types/public`) para que la landing sólo arrastre los schemas públicos. Afecta a las 5 apps: coordinar en Fase 2 | M |
| UX-044 | Medium | Assets de marca faltantes: `og:image` y `twitter:image` apuntan a `/og-image.jpg`, pero `public/` sólo contiene `robots.txt` y `sitemap.xml` (confirmado también en `dist/` tras el build) → la vista previa al compartir el sitio queda rota. Tampoco hay `<link rel="icon">` ni archivo de favicon, así que la pestaña del navegador muestra el icono genérico. Adicional: `manualChunks` referencia `react-router-dom`, `socket.io-client` y `leaflet`, que no son dependencias de esta app (configuración copiada de divoc-ops). | `apps/cdivoc-web/index.html:15,21` (referencias), `apps/cdivoc-web/public/` (contenido real), `apps/cdivoc-web/vite.config.ts:13-22` | Generar y publicar `og-image.jpg` y el set de favicons; limpiar las reglas muertas de `manualChunks`. La imagen OG depende del brand kit — ver escalación | XS |

---

## 9. Consistencia de copy/tono

Según `ui-context.md:48-50`, a esta app le corresponde **español formal mexicano con "usted"**, con el ejemplo explícito *"Reserve su traslado ejecutivo" — not "Book your ride."*

La mayor parte del sitio lo cumple, y bien: "Nunca lo dejaremos esperando", "su socio de movilidad profesional", "Reserve su servicio", "nuestro equipo le confirmará", "Estamos para servirle", "¿En qué podemos ayudarle?", "Le responderemos a la brevedad". Pero **el Hero y Acerca de nosotros tutean**, y son precisamente las dos primeras secciones que lee el visitante:

| Ubicación | Copy actual |
|---|---|
| `Hero.tsx:7` | "Contrata a **tu** nuevo" |
| `Hero.tsx:9` | "altamente capacitados a **tu** disposición" |
| `Hero.tsx:21` | "**Tu** experiencia de viaje es nuestra prioridad" |
| `AcercaDe.tsx:25` | "Somos **tu** transporte ejecutivo" |
| `AcercaDe.tsx:31` | "listos para **atenderte**" |

No es el split intencional que describe la metodología (ese es entre apps: "usted" en cdivoc/ops/client, "tú" en drivers); es una inconsistencia **dentro** de la misma app, y en la posición de mayor visibilidad.

Segundo tema: los mensajes de error del autocompletado están sin acentos ("busquedas", "busqueda", "no esta disponible", "direccion") y son visibles al cliente final en un sitio que por lo demás cuida la ortografía. El defecto viene heredado del componente compartido.

Tercero, dos temas de contenido más que de forma: el formulario promete confirmación "en menos de 30 minutos" —un compromiso de servicio publicado— y la sección de estadísticas afirma cifras concretas ("10+ años", "11 operadores certificados", "14 unidades en flotilla", "98% clientes satisfechos") hardcodeadas en el componente. Ambos requieren validación del cliente y las cifras además envejecerán mal (la flotilla crece).

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-045 | High | Las dos primeras secciones del sitio tutean ("Contrata a tu nuevo", "a tu disposición", "Tu experiencia de viaje", "Somos tu transporte", "atenderte") mientras el resto usa "usted" formal, contra `ui-context.md:48-50`. Es una inconsistencia interna en la posición de mayor visibilidad de la marca. | `apps/cdivoc-web/src/sections/Hero.tsx:7,9,21`; `apps/cdivoc-web/src/sections/AcercaDe.tsx:25,31` | Reescribir a "usted": "Contrate a su nuevo chofer personal", "a su disposición", "Su experiencia de viaje…", "Somos su transporte ejecutivo", "listos para atenderle" | S |
| UX-046 | Medium | Mensajes de error del autocompletado sin acentos, visibles al usuario final: "Demasiadas **busquedas**", "servicio de **busqueda**", "no **esta** disponible", "**direccion**". Heredado del componente compartido, así que hoy el defecto está duplicado. | `apps/cdivoc-web/src/components/ui/LocationAutocomplete.tsx:22-24,89,92`; origen en `packages/ui/src/LocationAutocomplete.tsx:23-25,92,95` | Corregir la ortografía en `packages/ui` y eliminar el fork (UX-031) para que la corrección propague | XS |
| UX-047 | Low | Capitalización y nomenclatura inconsistentes: "Reservar Servicio" / "Conocer Más" / "Solicitar Reservación" (Title Case, anglosajón) conviven con "Reservar este servicio" / "Enviar mensaje" (sentence case, correcto en español). Además "Atención 24 / 7" vs "Servicio 24 horas" para el mismo concepto, y el enlace de navegación dice "Acerca de nosotros" mientras la sección se titula "Quiénes somos". | `apps/cdivoc-web/src/components/Navbar.tsx:61,90`; `Hero.tsx:89,95`; `Flotilla.tsx:116`; `Reservar.tsx:266`; `Contacto.tsx:153`; `PorQueElegirnos.tsx:26`; `Contacto.tsx:12`; `Navbar.tsx:6` vs `AcercaDe.tsx:21` | Adoptar sentence case en español para todos los CTA, unificar la expresión de disponibilidad y alinear el label de navegación con el título de la sección | XS |
| UX-048 | Low | Contenido de negocio hardcodeado y sin fuente verificable: la promesa de servicio "le confirmará su reservación en menos de 30 minutos" y las cifras "10+ años", "11 operadores certificados", "14 unidades en flotilla", "98% clientes satisfechos". Las cifras de flota y personal quedarán desfasadas conforme crezca la operación. | `apps/cdivoc-web/src/sections/Reservar.tsx:178`; `AcercaDe.tsx:3-8`; `Flotilla.tsx:55` ("14 unidades certificadas", repetido) | Confirmar las cifras y el SLA con el cliente antes de producción; centralizar los números en una constante única (hoy "14 unidades" está escrito en dos lugares) o alimentarlos desde el backend | S |

---

## Resumen

### Hallazgos por severidad

| Severidad | Cantidad | Equivalente P1/P2/P3 |
|---|---|---|
| Critical | 3 | P1 |
| High | 15 | P1 |
| Medium | 21 | P2 |
| Low | 9 | P3 |
| **Total** | **48** | 18 × P1 · 21 × P2 · 9 × P3 |

### Distribución por dimensión

| # | Dimensión | Critical | High | Medium | Low | Total |
|---|---|---|---|---|---|---|
| 1 | Evaluación heurística | 1 | 3 | 4 | 0 | 8 |
| 2 | Accesibilidad WCAG 2.1 AA | 2 | 6 | 5 | 0 | 13 |
| 3 | Consistencia responsive/layout | 0 | 0 | 1 | 2 | 3 |
| 4 | Consistencia visual vs `ui-context.md` | 0 | 1 | 2 | 3 | 6 |
| 5 | Reutilización vs. duplicación | 0 | 1 | 3 | 0 | 4 |
| 6 | UX de validación de formularios | 0 | 2 | 1 | 1 | 4 |
| 7 | Estados de carga/error/vacío | 0 | 0 | 2 | 1 | 3 |
| 8 | Señales de performance | 0 | 1 | 2 | 0 | 3 |
| 9 | Consistencia de copy/tono | 0 | 1 | 1 | 2 | 4 |

### Lectura general

La app está visualmente bien resuelta y su arquitectura es sana (mobile-first real, sin breakpoints custom sin documentar, sin deuda de imágenes, bundle de 73.7 kB gzip, uso correcto del schema Zod compartido con el backend). Los problemas se concentran en tres frentes bien delimitados:

1. **El formulario de reserva puede fallar en silencio** (UX-001, UX-002). Es el único punto de conversión del sitio y hoy tiene dos caminos por los que el usuario presiona enviar y no ocurre nada visible. Es el hallazgo con mayor impacto de negocio de toda la auditoría.
2. **La capa de accesibilidad no existe todavía** (13 hallazgos, 2 Critical). El sitio no es operable con teclado de forma razonable (foco a 1.25:1) ni con lector de pantalla (cero etiquetas asociadas). El ítem del checklist del Hito 3 está correctamente marcado como pendiente.
3. **El fork de `LocationAutocomplete` tiene consecuencia funcional, no sólo de mantenimiento** (UX-031): las reservaciones del canal web llegan a operación sin coordenadas geocodificadas.

La mayoría de los hallazgos Medium/Low son de una sola línea o de un solo archivo (esfuerzo XS/S) y podrían cerrarse en un par de sesiones. Los que requieren decisión previa están abajo.

### Temas para escalación

Estos puntos requieren decisión de Daniel (o del cliente vía Daniel), no de un agente:

| # | Tema | Hallazgos bloqueados | Por qué no es autónomo |
|---|---|---|---|
| 1 | **Paleta de marca definitiva.** `ui-context.md:15-17` marca la paleta de cdivoc como PENDING a la espera del brand kit de Janeth. El dorado, sea `#C9A961` (código) o `#c9a84c` (documento), rinde ~2.25:1 sobre blanco y no puede usarse como color de texto en fondo claro sin incumplir AA. | UX-012, UX-026 | Elegir valores cromáticos de marca es decisión del cliente. La recomendación estructural (reservar el dorado para acentos no textuales) sí es implementable sin esperar el brand kit; el valor hex final, no. |
| 2 | **Playfair Display vs. Inter 700.** El código usa una tipografía de display que `ui-context.md` no contempla, y esa fuente está en la ruta crítica del LCP. | UX-025, UX-042 | Es una decisión de identidad de marca. Hay que definir cuál es la fuente de verdad y actualizar el documento o el código, no elegir por cuenta propia. |
| 3 | **Aviso de privacidad.** El formulario afirma que el usuario acepta un aviso que no existe ni está enlazado. Es exposición LFPDPPP en un formulario que recaba nombre, teléfono, correo, empresa y ubicaciones. | UX-007 | Requiere el documento legal, que no se puede redactar desde ingeniería. |
| 4 | **Fotos de flotilla y assets de marca.** Las tres tarjetas de vehículo muestran "Foto próximamente"; falta `og-image.jpg` y el favicon. Es la superficie pública de la marca. | UX-041, UX-044 | Depende de entrega de material por parte del cliente. |
| 5 | **Cifras y promesa de servicio publicadas.** "Confirmación en menos de 30 minutos", "11 operadores certificados", "14 unidades", "98% clientes satisfechos". | UX-048 | Son compromisos y afirmaciones comerciales que debe confirmar Janeth antes de producción. |
| 6 | **Migración a React Hook Form + Zod resolver y adopción de `@divoc/ui`.** Ambos son cambios de alcance que tocan dependencias y estructura, no fixes puntuales. | UX-031, UX-032, UX-035 | Añadir dependencias requiere aprobación explícita según `CLAUDE.md`; extraer `Button`/`Input`/`SectionEyebrow` a `packages/ui` afecta a las 5 apps y corresponde reconciliarlo en la Fase 2. |
| 7 | **Segmentación de `@divoc/shared-types`.** Partir el barril en export paths para que la landing no arrastre 125 schemas internos. | UX-043 | Cambia la API de importación de un paquete consumido por las 5 apps y por la API. Decisión transversal. |
| 8 | **Ancho máximo de sección: 1200 px vs 1280 px.** Divergencia consistente en 8 archivos frente al documento de diseño. | UX-024 | Trivial de implementar en cualquiera de las dos direcciones, pero define un estándar del design system. |

Queda además vigente la *Decision Needed* ya abierta en `00-metodologia.md:114` sobre instalar herramienta automatizada de accesibilidad/performance. Para esta app en particular sería especialmente útil: el ítem "LCP < 2.5s" del Hito 3 no se puede cerrar con análisis estático, requiere medición real en producción.
