# 18 - Auditoría UI/UX - Resumen ejecutivo

Fecha: 2026-08-05.
Rama: `audit/divoc-production-readiness`.
Commit auditado: `786f436`.

**Este documento está escrito para leerse solo.** Contiene lo que hay que saber y lo que hay que decidir. El detalle vive en `19-backlog-remediacion-ui-ux.md` (las 239 filas), en `20-decisiones-pendientes-ui-ux.md` (las 15 decisiones) y en `ui-ux/` (los seis documentos de origen).

---

## 1. Qué se auditó y cómo

Los **cinco frontends** del ecosistema, en tres fases:

| Fase | Qué se hizo | Salida |
|---|---|---|
| 1 | Cinco agentes independientes, uno por app, cubriendo las mismas 9 dimensiones con la misma taxonomía de severidad y esfuerzo | `ui-ux/01-cdivoc-web.md` … `ui-ux/05-divoc-drivers.md` |
| 2 | Reconciliación cross-app: 29 conflictos resueltos con orden de precedencia explícito (24 autónomos, 5 escalados), 13 causas raíz sistémicas, 15 correcciones a los documentos normativos | `ui-ux/06-reconciliacion-sistema-diseno.md` |
| 3 | Este paquete de decisión: backlog priorizado, decisiones consolidadas y secuencia propuesta | `18` (este) + `19` + `20` |

**Método y sus límites, dichos con claridad.** Análisis estático: lectura de código, cálculo manual de contraste con la fórmula de luminancia relativa de WCAG 2.1 a partir de los tokens hexadecimales, y revisión del output de `vite build`. **No hay `axe-core`, `lighthouse`, `playwright` ni `pa11y` instalados en el repo** (verificado), así que nada de esto se validó en un navegador real. Eso tiene dos consecuencias honestas: los ratios de contraste y las clases que no compilan son verificables y firmes, pero **el ítem "LCP < 2.5s" del Hito 3 no se puede dar por cerrado con este método**, y es probable que una herramienta automatizada encuentre hallazgos que cinco lecturas atentas no encontraron — de hecho ya ocurrió: la reconciliación descubrió por compilación real una clase muerta (`bg-divoc-gold/8`) que ninguna de las cinco auditorías vio. Ver D-13.

La reconciliación **re-verificó** las afirmaciones cruzadas en vez de propagarlas: compilación real con Tailwind 3.4.19 sobre archivos sonda, recálculo de ratios, y lectura directa de los cinco `tailwind.config.ts`, los cinco `package.json` y los cinco `index.html`.

---

## 2. El número

| Severidad | cdivoc-web | divoc-ops | midivoc-client | divoc-passenger | divoc-drivers | **Total** | P |
|---|---|---|---|---|---|---|---|
| Critical | 3 | 1 | 1 | 3 | 5 | **13** | P1 |
| High | 15 | 15 | 13 | 9 | 13 | **65** | P1 |
| Medium | 21 | 27 | 28 | 26 | 18 | **120** | P2 |
| Low | 9 | 7 | 6 | 10 | 9 | **41** | P3 |
| **Total** | **48** | **50** | **48** | **48** | **45** | **239** | **78 P1 · 120 P2 · 41 P3** |

Por esfuerzo: **75 XS · 120 S · 38 M · 6 L**. Por escalación: **206 autónomos · 33 bloqueados** por alguna decisión.

*(El recuento fila por fila da 120 Medium / 41 Low; la tabla de la reconciliación dice 119 / 42. La diferencia de una fila está en `divoc-passenger`, cuya propia tabla de resumen no coincide con sus propias filas. El total, el reparto por app y los 78 P1 coinciden. Detalle en `19-backlog-remediacion-ui-ux.md`.)*

**239 es un número engañoso, y conviene entender por qué antes de reaccionar a él.** No son 239 problemas distintos. **215 de las 239 filas caen en 28 lotes de causa raíz compartida**; sólo 24 son hallazgos genuinamente individuales. La diferencia práctica: atacar el backlog fila por fila cuesta del orden de cuatro veces más y no compra ninguna garantía de que el defecto no reaparezca en la siguiente pantalla.

Y un dato que ordena la lectura: **los 13 Critical están libres de cualquier decisión pendiente.** Ninguno espera a Janeth, ni a la paleta, ni a una dependencia nueva.

---

## 3. La historia sistémica: cinco causas explican la mayor parte

### SIS-05 · Un fallo de red se le presenta al usuario como una afirmación positiva falsa

**Es la primera de la lista porque es la única familia de defectos de toda la auditoría con consecuencia directa de negocio.** No es un problema de UX: es un problema de confianza y de servicio perdido.

| App | Lo que ve el usuario cuando falla la red |
|---|---|
| midivoc-client | "**$0.00** de saldo pendiente · **$0.00** vencido · **Sin vencimientos**", en verde, a un cliente corporativo de cobranza (UX-138) |
| divoc-drivers | "**Sin viajes por hoy · Disfruta tu día libre**" a un chofer que sí tiene servicios asignados (UX-234) |
| divoc-passenger | "Enlace no válido o expirado" ante cualquier 5xx, timeout o pérdida de señal (UX-150, **Critical**) |
| midivoc-client | "No se encontró perfil de empresa" — una afirmación falsa sobre sus propios datos (UX-139) |
| divoc-ops | Calendario de vencimientos y listas de operación vacíos, sin señal de que hubo error (UX-091) |
| divoc-drivers | Expulsión a `/` sin mensaje ante un fallo transitorio (UX-235) |
| midivoc-client | "Editar" no hace nada; "Archivar" falla y la fila sigue activa (UX-140) |

**La causa es una sola.** `code-standards.md:66-70` exige TanStack Query y prohíbe `fetch` directo. **Ninguna de las cinco apps lo cumple, y ninguna de las cuatro dependencias está instalada** (verificado en los cinco `package.json`: es 0 de 5, no una desviación parcial). Sin una capa de server state, cada vista implementa a mano `loading` y `data` y **omite `error`**, porque omitirlo no rompe nada visible en desarrollo. La ausencia de datos cae entonces en la plantilla del estado vacío, que está redactada en positivo.

La regla correctiva —"vacío" y "error" son estados distintos y ninguna vista puede colapsarlos— **se puede aplicar hoy, con disciplina y sin decidir nada**. Adoptar TanStack Query (D-03) la vuelve estructural en lugar de disciplinaria, y trae de regalo reintento, backoff y `refetchOnReconnect`.

### SIS-01 · No existe un token de "texto secundario" accesible, y por eso cada app inventó uno peor

El texto secundario está sistemáticamente un escalón por debajo de AA: `slate-400`/`gray-400` a ~2.55:1 en las tres apps claras, y por opacidad (`white/30`, `/40`) en las dos oscuras. Son **8 hallazgos y más de 380 ocurrencias**, incluidas las 266 de `divoc-ops` y **los labels del formulario de cobro de `divoc-drivers`**.

Lo incómodo del dato: **el valor correcto ya estaba escrito en `ui-context.md` desde el principio** (`--text-muted #64748b`, ≈4.8:1). El código no lo ignoró por rebeldía — lo ignoró porque el documento **no era ejecutable**: no había forma de importarlo. Ése es el argumento entero a favor del preset compartido.

### SIS-06 · Cinco `tailwind.config.ts` independientes producen colisiones de nombre silenciosas

No hay preset compartido. Los cinco configs son copias divergentes del de `cdivoc-web`, cada una editada por su cuenta. Como los tokens se consumen como clases, **un nombre que significa dos colores no produce ningún error de compilación**: `divoc-ink` vale `#0F172A` en tres apps y `#07111C` en `divoc-passenger`; `divoc-navy-2` vale `#13293D` en tres y `#0c0e14` en `divoc-drivers`. Copiar JSX entre apps cambia el color en silencio.

El costo hoy es bajo y **crece de forma no lineal**: tres colisiones en dos años de vida del proyecto, con **seis años más de soporte comprometido y una migración a homelab pendiente**. Y la deriva está activa ahora, no es histórica: `divoc-passenger` es la app más reciente del ecosistema y es una de las que colisiona.

### SIS-07 y SIS-08 · El 70% de las etiquetas no está asociado, y el ecosistema entero tiene dos regiones vivas

Conteos agregados verificados: **155 `<label>` contra 47 `htmlFor`** en los cinco frontends, y **2 apariciones** de `aria-live` / `role="alert"` / `role="status"` en los cinco frontends completos. Los 14 campos del sitio público son inputs anónimos para un lector de pantalla; el único `htmlFor` de esa app está en el honeypot oculto.

Ninguno de los dos es descuido de un programador. Son consecuencia de que **no existe una primitiva `Field` compartida que genere `id`/`htmlFor` automáticamente**, ni un `Spinner`/`Toast` que anuncie por defecto. Hay un patrón correcto ya implementado dentro del monorepo (`Patrimonial.tsx`, 16 labels / 16 `htmlFor`, y el componente `Field` de `Pasajeros.tsx:43-51`): no hay que diseñar nada, hay que extraerlo.

### SIS-04 · Clases de Tailwind que no generan CSS, sin ninguna red que las atrape

Tailwind 3 no resuelve modificadores de opacidad fuera de `theme.opacity` y **no falla ante utilidades desconocidas: simplemente no emite la regla**. `border-white/8` (24 usos en `divoc-drivers`, **Critical**) deja que el preflight ponga `border-color: #e5e7eb`, así que **todas** las tarjetas, la tab bar y los campos del formulario de cobro llevan un borde gris claro a 14.33:1 sobre fondo casi negro — ésa es la razón por la que la estética oscura documentada no se ve en producción. Lo mismo con `pb-safe` (la tab bar queda bajo el indicador de inicio en iPhone) y con `animate-in slide-in-from-top` de un plugin no instalado (la notificación de viaje nuevo no anima).

Este es el hallazgo que mejor justifica D-13: cinco agentes leyendo código a fondo detectaron una de las dos clases muertas; una compilación automatizada detecta ambas en segundos.

### Y lo que está bien, que conviene no romper al arreglar lo demás

Las cinco apps son mobile-first o desktop-first de forma coherente con su uso, **sin un solo breakpoint custom sin documentar**. Cero deuda de imágenes: no hay un solo `<img>` en todo el ecosistema y la iconografía es SVG inline de Lucide correctamente tree-shakeado. Los bundles son sanos salvo `divoc-ops`. El acento dorado sobre navy (7.74:1) y el navy sobre blanco (17.4:1) son excelentes: **la paleta de marca no está mal elegida, está mal aplicada.** Y `divoc-passenger` es, en estructura de código, disciplina de tono y respeto a `prefers-reduced-motion` y `:focus-visible`, la mejor app del ecosistema — y es una de las dos que no está documentada en ninguna parte.

### La conclusión menos cómoda

**Los documentos normativos son parte del problema, no sólo la vara para medirlo.** `ui-context.md:74-84` prescribe una tabla de colores de estado que **no puede implementarse**: sobre el fondo blanco que el mismo documento exige, sus valores rinden entre 1.67:1 y 2.77:1. Documenta para `drivoc.com` un `--text-muted` que rinde 3.70:1 sobre la superficie que el mismo documento fija. Describe un contrato de variables CSS que ninguna app ha implementado nunca. `code-standards.md:80` afirma que `divochub.com` es dark-only mientras `ui-context.md:57` afirma que es light-only y el código implementa claro. Y dos de las cinco apps —el portal que factura y la única superficie que ve el pasajero final— **no tienen sección en absoluto**.

En un proyecto con seis años de soporte comprometido, un documento de diseño que prescribe lo inaplicable es peor que no tener documento: legitima el *"no lo seguimos porque no se puede"* como práctica. Las 15 correcciones propuestas (N-01…N-15) están en la reconciliación y **no se han aplicado**.

---

## 4. Secuencia propuesta: seis olas

Ordenadas por **dependencia y riesgo**, no por severidad. El criterio que manda: la capa compartida debe existir antes que las correcciones por app, porque si no la misma corrección se aplica cinco veces y vuelve a aparecer en la sexta app.

| Ola | Qué es | Hallazgos | Esfuerzo | Bloqueada por |
|---|---|---|---|---|
| **0** | Quick wins: correcciones inmediatas que no dependen ni de una decisión ni de la capa compartida | 51 elegibles* | 1–2 d | **Nada** |
| **1** | **Fundación compartida (Fase 4a):** `packages/ui-tokens` con los primitivos y los tokens semánticos, renombrado de colisiones, `theme.opacity` + `spacing.safe`, `RESERVATION_STATUS_LABELS` en `shared-types`, autohospedaje de fuentes | 34 | 8–12 d | **Nada** técnico. D-06 la autoriza formalmente |
| **2** | Aplicación de tokens: contraste de texto y borde, dorado, foco, hex literales, zonas táctiles, piso tipográfico | 40 | 6–9 d | Ola 1 |
| **3** | Estados y confianza: SIS-05, skeletons, sesión expirada | 28 | 5–8 d | D-03 la vuelve estructural; sin ella se hace con disciplina |
| **4** | Primitivas, duplicación y peso: `Field`/`Modal`/`Toast`, `packages/ui`, formularios, code splitting, copy, responsive | 94 | 12–18 d | Olas 1 y 2. Parcialmente D-04, D-06, D-07 |
| **5** | Bloqueada por decisiones de marca, cliente o contrato: legal, contacto, tipografía de marca, tiles | 17 | 3–6 d de ingeniería, **más el tiempo de terceros** | D-02, D-09, D-10, D-11 (+ D-08, D-12, D-14) |

*\* La Ola 0 **no es una partición**: es una selección transversal de 51 hallazgos que ya pertenecen a otras olas y que se pueden adelantar sin esperar a nada. Las Olas 1 a 5 sí particionan el backlog: 34 + 40 + 28 + 94 + 17 = 215 hallazgos en lote, más los 24 individuales sin lote —que se reparten entre las Olas 3 y 4 según la vista que tocan— dan las 239 filas. Adelantar un hallazgo en la Ola 0 lo corrige; que además quede protegido contra la reincidencia depende de que después llegue su ola.*

### La ruta crítica, explícita

**Puede empezar hoy, con cero decisiones pendientes:** la **Ola 0** completa y la **Ola 1** completa. Entre las dos tocan 78 hallazgos distintos (51 quick wins y 34 de la fundación, con 7 en común) y ninguna espera a nadie. La Ola 1 es el paso 1–6 de la sección 4.6 de la reconciliación, y su propia conclusión lo dice: *"los pasos 1 a 6 no requieren ninguna decisión pendiente y cierran la mayor parte de los P1 de accesibilidad de las cinco apps a la vez"*.

**Depende de la Ola 1, no de una decisión:** la Ola 2 completa (40 hallazgos, incluidos 5 de los 13 Critical) y la mayor parte de la Ola 4.

**Espera a una decisión, y a cuál:**

| Espera | Decisión | Qué queda parado |
|---|---|---|
| Cierre **estructural** de los estados de error | **D-03** (TanStack Query) | L-01, 17 hallazgos. La regla se puede aplicar antes con disciplina |
| Migración de formularios | **D-04** (React Hook Form) | L-17, 23 hallazgos. UX-001 y el foco al primer error se corrigen igual |
| **Valores finales** de los tokens de marca | **D-01** (paleta) | 1 fila. **La regla de uso del dorado no espera a esto** |
| Retirar o conservar Playfair, y documentar dos apps | **D-02** + **D-05** | L-23, 4 hallazgos, y N-13. **El autohospedaje de fuentes no espera a esto** |
| Publicar un canal de contacto | **D-09** (Janeth) | L-22, 4 hallazgos |
| Aviso de privacidad, cifras y SLA | **D-10** (Janeth) | L-21, 4 hallazgos |

**Y una decisión que no bloquea filas pero gobierna casi todo:** **D-06**. Sólo tres filas la citan, pero **la corrección duradera de ~117 hallazgos pasa por la capa compartida que autoriza**. Decidirla tarde no hace daño el primer día; hace que las Olas 2 y 4 se ejecuten cinco veces en lugar de una. **Es la decisión que más trabajo aguas abajo condiciona.**

### Qué esperar a la resolución de marca, y qué no

Lo que **sí** conviene esperar: retirar o conservar Playfair (D-02), fijar los hexadecimales finales del preset (D-01), y las secciones faltantes de `ui-context.md` (N-13).

Lo que **no** hay que esperar, y es donde se pierde tiempo si se confunde: el **autohospedaje de fuentes** es independiente de qué familia se elija; la **regla estructural del dorado** (nunca color de texto sobre superficie clara) sobrevive a cualquier paleta; y **el preset mismo debe construirse antes de decidir la marca, no después** — hoy un cambio de paleta toca cinco `tailwind.config.ts` más los hex dispersos por cinco `index.css`; con el preset toca un archivo. Nota que puede cambiar el marco entero de D-01: **si eventualmente se adopta la paleta del manual de marca real, el problema del dorado que incumple AA desaparece por sustitución**, porque esa paleta no tiene dorado.

---

## 5. Alcance honesto

**Estimación agregada de las Olas 0–4: ≈ 32–49 días-persona.** Es un rango grueso, derivado de la escala XS/S/M/L de `00-metodologia.md:85-90` aplicada por lote y no por fila.

Por qué se estima por lote: **la suma ingenua fila por fila da del orden de 130 días-persona** (75 XS + 120 S + 38 M + 6 L). Esa cifra es la que costaría el backlog si se atacara como 239 tickets independientes. La diferencia entre 130 y ~40 **es exactamente el valor de la capa compartida**, y es el argumento económico de D-06.

La Ola 5 no es estimable hasta que se cierren las decisiones: el trabajo de ingeniería una vez desbloqueada es de 3–6 días, pero el tiempo de calendario lo fija el tercero (documento legal, definición de Janeth, contratación de proveedor de tiles).

### Qué es realista antes del Hito 3 y qué no

**Realista antes del Hito 3 (≈ 17–26 días-persona):** Olas 0, 1 y 2 completas, más los siete hallazgos de SIS-05 de la Ola 3. **Eso cierra los 13 Critical**: once de ellos son quick wins de la Ola 0 (todos XS o S y sin decisión bloqueándolos) y los otros dos —UX-058, el `slate-400` con 266 ocurrencias en `divoc-ops`, y UX-207, las nueve familias de controles por debajo de 44×44 px en `divoc-drivers`— son de esfuerzo M y caen en la Ola 2. Cierra además la mayor parte de los 65 High de accesibilidad, que son el bloqueo real del ítem pendiente de `HITO_3_CHECKLIST.md:116`.

**No realista antes del Hito 3:** la Ola 4 completa (94 hallazgos, incluida la migración de ~15 formularios y la reclasificación de `packages/ui`), y toda la Ola 5, que no depende del ritmo de desarrollo sino de terceros.

**Advertencia de alcance, dicha sin rodeos.** Nada de este trabajo estaba presupuestado en el Hito 3. Si consume 17–26 días-persona, hay que decidir conscientemente de dónde salen: o se descuenta de otro alcance, o se conversa con Janeth. Lo que no es defendible es entregar el Hito 3 con el ítem de accesibilidad marcado como cerrado — hoy está incumplido en las cinco apps a la vez, y esta auditoría lo deja documentado.

---

## 6. Relación con el scorecard de 62% NO-GO

**Respuesta directa: esta auditoría no sube el 62%, y tampoco lo baja mecánicamente. Lo que cambia es la confianza en él.**

El scorecard de `15-scorecard-readiness.md` tiene ocho categorías y **ninguna es de UI/UX o accesibilidad**. Todas miden backend, datos, infraestructura y proceso. Es decir: **la mitad frontend del producto nunca fue puntuada**, y ahora sabemos que tiene 13 Critical y 65 High. El 62% no era optimista por error de cálculo; era optimista por omisión de alcance.

Tres filas del scorecard sí se ven afectadas por evidencia nueva:

| Fila del scorecard | Puntaje actual | Qué añade esta auditoría |
|---|---|---|
| Flujos end-to-end | 11/20 | **UX-031: toda reservación del canal web llega a operación sin `pickupLat`/`pickupLng`/`dropoffLat`/`dropoffLng`**, porque `cdivoc-web` mantiene un fork de `LocationAutocomplete` que descartó la prop `onSelect`. Y **UX-001: el formulario público puede fallar el envío sin mostrar ningún mensaje**, en el único punto de conversión del sitio. Son defectos de flujo, no cosméticos: son evidencia **en contra** del 11, no a favor |
| Pruebas y calidad | 6/10 | Confirmado: cero pruebas de frontend y **cero tooling de accesibilidad o performance** en el repo (ver D-13) |
| Documentación, UAT y entrega | 6/10 | El ítem pendiente de accesibilidad de `HITO_3_CHECKLIST.md:116` está incumplido **en las cinco apps a la vez** (~57 hallazgos de la dimensión WCAG AA), y el ítem "LCP < 2.5s" **no se puede verificar con el método actual** |

**La recomendación NO-GO se mantiene, y ahora tiene una segunda razón independiente.** Antes era por P1 de seguridad y operación sin cerrar, restore no comprobado y UAT no ejecutado. Ahora se le suma que las cinco superficies que el cliente y el usuario final realmente tocan tienen 78 defectos P1, incluidos dos que afectan al flujo de negocio y una familia entera que le miente al usuario cuando falla la red.

**Propuesta concreta, no aplicada:** registrar en `13-registro-defectos.md` los seis hallazgos de clase P1 con consecuencia funcional —UX-001, UX-031, UX-150, UX-138, UX-234 y UX-220— como entradas `DEF-011` en adelante, para que las dos auditorías compartan un único registro de defectos; y añadir al scorecard una categoría de UI/UX y accesibilidad con su propio límite, en lugar de dejarla fuera del cálculo. **Ninguna de las dos cosas se hizo:** modificar esos documentos excede el alcance de este paquete y es decisión de Daniel.

---

## 7. Quick wins: 51 hallazgos que conviene hacer pase lo que pase

Criterio: **Critical o High**, esfuerzo **XS o S**, y **cero decisiones bloqueándolos**. Ninguno depende de la paleta, de Janeth, de una dependencia nueva ni del preset. Los 51 se pueden filtrar en `19-backlog-remediacion-ui-ux.csv`; éstos son los de mejor relación esfuerzo/impacto:

| ID | App | Sev. | Esf. | Qué es |
|---|---|---|---|---|
| UX-159 · UX-206 | passenger · drivers | Critical | XS | **`user-scalable=no` bloquea el zoom** (WCAG 1.4.4). Justo en las dos apps que se usan en la calle y dentro del vehículo, y las dos con la tipografía más pequeña: al usuario que más necesita ampliar el texto es al único al que se le impide. Es borrar dos parámetros en dos archivos |
| UX-220 | drivers | Critical | S | **`border-white/8` no compila** (24 usos): el preflight deja un borde gris claro a 14.33:1 sobre fondo casi negro en todas las tarjetas, la tab bar y el formulario de cobro. Es la razón por la que la estética oscura documentada no se ve en producción |
| UX-001 | cdivoc-web | Critical | S | **Las claves de error de Zod no coinciden con las del render**: cualquier fallo de validación detiene el envío **sin mostrar ningún mensaje**. El botón simplemente no hace nada, en el único punto de conversión del sitio público |
| UX-010 | cdivoc-web | Critical | XS | Anillo de foco a **1.25:1**: el formulario público de reservación no es navegable con teclado. El navy ya definido rinde 17:1 |
| UX-160 · UX-009 | passenger · cdivoc-web | Critical | XS · S | Campos de formulario **sin nombre accesible**; los 14 del sitio público son inputs anónimos para un lector de pantalla |
| UX-150 | passenger | Critical | S | Cualquier 5xx, timeout o pérdida de señal se le presenta al pasajero como **"Enlace no válido o expirado"**, sin reintento y sin ninguna ruta de soporte |
| UX-109 | midivoc-client | Critical | S | El dorado a **2.25:1** es el color de "Ver detalle" de factura, de las descargas PDF/XML y de "Solicitar un servicio": las acciones primarias del portal que factura |
| UX-208 | drivers | Critical | S | `text-white/30` (2.71:1) y `/20` (1.89:1) en **los labels del formulario de cobro** |
| UX-138 · UX-234 | midivoc · drivers | High | S | "**$0.00 vencido · Sin vencimientos**" a un cliente de cobranza y "**Sin viajes por hoy**" a un chofer con trabajo, cuando lo que falló fue la red |
| UX-031 | cdivoc-web | High | S | El fork de `LocationAutocomplete` **descarta las coordenadas geocodificadas**: toda reservación del canal web llega a operación sin lat/lng |
| UX-013 · UX-014 · UX-161 · UX-210 | 4 apps | High | XS | Cuatro correcciones de contraste de una línea cada una, incluidos los botones primarios verdes de drivers a **2.28:1** — las acciones más importantes de esa app son las peor contrastadas |
| UX-102 | midivoc-client | High | XS | El cliente corporativo ve `in_progress` **sin traducir** en el detalle de un servicio facturable |
| UX-042 | cdivoc-web | High | S | Google Fonts bloqueando el `<h1>` candidato a LCP: es el riesgo principal para el ítem "LCP < 2.5s" del Hito 3 |
| UX-016 · UX-211 | cdivoc-web · drivers | High | XS | Zonas táctiles de 28×28 y **20×20 px** en el menú móvil y en el toggle de contraseña |

Además, cuatro hallazgos que la reconciliación descubrió y que **no tienen fila en el backlog** porque no tienen ID asignable: la clase muerta `bg-divoc-gold/8` en `apps/cdivoc-web/src/sections/Hero.tsx:64` (la píldora del Hero se renderiza con borde dorado y sin relleno), la segunda colisión de nombre `divoc-navy-2`, la divergencia de clave `display`/`serif`, y el `--text-muted` que el propio `ui-context.md` documenta para el tema oscuro incumpliendo AA. Los cuatro están registrados en `19-backlog-remediacion-ui-ux.md`.

---

## 8. Lo que sigue

Este documento cierra la Fase 3. **Lo que hay sobre la mesa, en una línea:** el ecosistema DIVOC no tiene un problema de 239 defectos de interfaz — tiene un problema de **ausencia de una capa compartida**, y los 239 defectos son su síntoma.

Para avanzar hace falta, en este orden:

1. **Leer y resolver `20-decisiones-pendientes-ui-ux.md`.** Las ocho de Daniel se pueden resolver en una sesión. Las siete que involucran a Janeth conviene agruparlas en una sola conversación, y de ésas las tres con riesgo real son el aviso de privacidad, las cifras y el SLA publicados, y quién registra el cobro.
2. **Aprobar o rechazar la secuencia de olas** de la sección 4.
3. Si se aprueba: **empezar por la Fase 4a**, que es la Ola 1 — la fundación compartida (`packages/ui-tokens`, renombrado de colisiones, `theme.opacity` y `spacing.safe`, `RESERVATION_STATUS_LABELS`, autohospedaje de fuentes). No requiere ninguna decisión pendiente y es lo que hace baratas las olas siguientes.

---

> ## ⛔ Esto es una propuesta. No hay nada autorizado.
>
> **Ninguna línea de este documento, de `19-backlog-remediacion-ui-ux.md` ni de `20-decisiones-pendientes-ui-ux.md` autoriza implementación.** Las 239 filas del backlog están en estado `Abierto`. Las 15 decisiones están **sin tomar**. Las 15 correcciones a los documentos normativos (N-01…N-15) están **propuestas y no aplicadas**.
>
> En esta fase **no se modificó ningún archivo de aplicación**, ni `divoc-adn/ui-context.md`, ni `divoc-adn/code-standards.md`, ni `divoc-adn/HITO_3_CHECKLIST.md`, ni ninguno de los seis documentos de auditoría UI/UX. Lo único que se escribió son los documentos 18, 19 y 20, la entrada en el índice de `README.md`, y las preguntas abiertas añadidas al final de `divoc-adn/progress-tracker.md`.
>
> **Si Daniel aprueba, el siguiente paso es la Fase 4a: la fundación compartida (Ola 1).** No la Ola 0, aunque sea más rápida: los quick wins se pueden intercalar en cualquier momento, pero la fundación es la que determina si las 200 correcciones restantes se hacen una vez o cinco.
>
> **Si Daniel no aprueba, no se ejecuta nada.**

---

*Documento generado el 2026-08-05 sobre el commit `786f436`, rama `audit/divoc-production-readiness`. Fase 3 de la auditoría UI/UX. Fuentes: `docs/auditoria-divoc/ui-ux/00-metodologia.md` … `06-reconciliacion-sistema-diseno.md`. Se conecta con la auditoría de producción backend/infraestructura de `docs/auditoria-divoc/` (`13-registro-defectos.md`, `15-scorecard-readiness.md`), cuyas conclusiones no se modificaron.*
