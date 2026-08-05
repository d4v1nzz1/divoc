# 06 - Reconciliación del sistema de diseño (Fase 2)

Fecha: 2026-08-05.
Rama: `audit/divoc-production-readiness`.
Commit de referencia: `76b8fc3` (`docs(audit): add UI/UX audit methodology and per-app findings`).
Metodología: `docs/auditoria-divoc/ui-ux/00-metodologia.md`.
Entradas: los cinco documentos `01-cdivoc-web.md` … `05-divoc-drivers.md`, más `divoc-adn/ui-context.md`, `divoc-adn/code-standards.md` y los cinco `apps/*/tailwind.config.ts`.

**Alcance de este documento.** No repite hallazgos por app. Reconcilia los cinco resultados, resuelve los conflictos entre ellos aplicando un orden de precedencia explícito, identifica las causas raíz únicas detrás de síntomas repetidos en varias apps, y deja una lista deduplicada de lo que sólo Daniel puede decidir.

**Qué no hace.** No modifica código de aplicación, ni `divoc-adn/ui-context.md`, ni `divoc-adn/code-standards.md`, ni los cinco documentos de auditoría. La sección 5 es una lista de correcciones **propuestas** a los documentos normativos, no aplicadas.

## Orden de precedencia aplicado

Cada conflicto se resolvió deteniéndose en la primera regla que lo resuelve:

1. **Guía escrita vigente en `ui-context.md`** gana, si cubre el caso.
2. **Requisito objetivo WCAG/accesibilidad** gana sobre preferencia subjetiva, **incluso sobre la regla 1**. Cuando la guía escrita es objetivamente inaccesible, gana la accesibilidad y lo que se corrige es el **documento**, no el código.
3. **Patrón mayoritario entre las demás apps**, para decisiones de pura consistencia sin guía documentada.
4. **Lo que quede sin resolver → "Decisión Necesaria"** para Daniel. Nunca adivinar.

## Nota de verificación

Las afirmaciones cruzadas de las cinco auditorías que sostienen alguna conclusión de este documento se re-verificaron en esta sesión, en vez de propagarse. Lo verificado directamente:

| Afirmación | Método | Resultado |
|---|---|---|
| `divoc-ink` = `#0F172A` en 3 apps y `#07111C` en `divoc-passenger` | lectura de los 5 `tailwind.config.ts` | **Confirmado** |
| Los colores de badge de `ui-context.md:74-84` dan 1.67:1–2.77:1 sobre blanco | fórmula WCAG 2.1 recalculada (`amber-400` = 1.67:1, `red-400` = 2.77:1) | **Confirmado** |
| `divoc-gold #C9A961` sobre blanco = 2.25:1 | fórmula WCAG 2.1 recalculada (2.28:1, diferencia de redondeo) | **Confirmado** |
| `react-hook-form`, `@hookform/resolvers`, `zod`, `@tanstack/react-query` ausentes en los 5 frontends | lectura de los 5 `package.json` | **Confirmado** (ninguno los declara) |
| `cdivoc-web` no declara `@divoc/ui` | `apps/cdivoc-web/package.json` | **Confirmado** (sólo `@divoc/shared-types`) |
| `border-white/8` no genera CSS en Tailwind 3 | compilación real con `tailwindcss` 3.4.19 sobre un archivo sonda | **Confirmado**: `/8` y `/12` no compilan; `/10` y `/15` sí |
| Cero code splitting en las 5 apps | `grep` de `React.lazy`/`lazy(` en `apps/*/src` | **Confirmado**: 0 coincidencias en todo el monorepo |
| Google Fonts en la ruta crítica | `grep` en los 5 `index.html` | **Confirmado**: 5 de 5 |
| `user-scalable=no` | `grep` en los 5 `index.html` | **Confirmado**: sólo `divoc-passenger` y `divoc-drivers` |

**Hallazgos nuevos surgidos de esa verificación** (ninguna auditoría individual podía verlos):

- **`divoc-navy-2` tiene una segunda colisión de nombre**, no reportada: vale `#13293D` en `cdivoc-web`, `divoc-ops` y `midivoc-client`, y `#0c0e14` en `divoc-drivers`. Es la misma trampa que `divoc-ink` y en el caso de drivers el valor sí es el correcto según `ui-context.md:144` — lo que está mal es el nombre.
- **`bg-divoc-gold/8` en `apps/cdivoc-web/src/sections/Hero.tsx:64` tampoco compila.** Es el mismo defecto de UX-220 (`divoc-drivers`), presente en una segunda app y no detectado por la auditoría 01. El resultado visible: la píldora del Hero se renderiza con borde dorado y **sin relleno**, porque `border-divoc-gold/30` sí compila y el fondo no.
- **`--text-muted #64748b`, que `ui-context.md:147` documenta para `drivoc.com`, rinde 3.70:1 sobre el `--bg-surface #151820` que el mismo documento fija.** Es decir: el token *documentado* para la app oscura incumple AA. Es el mismo tipo de defecto que la tabla de badges, en otro punto del documento.
- **La clave de `fontFamily` para Playfair diverge:** `display` en `cdivoc-web`, `divoc-ops` y `midivoc-client`; `serif` en `divoc-passenger`. Copiar `font-display` a passenger no rompe la compilación: simplemente no aplica la fuente.
- **Escala neutra:** `slate-*` es mayoría clara (816 usos en ops, 49 en cdivoc, 4 en passenger, 4 en drivers, 38 en midivoc) frente a `gray-*` (209 usos, **todos** en `midivoc-client`, más 2 residuales en ops). `midivoc-client` es la única app fuera del patrón.
- **Etiquetado de formularios, conteo agregado:** 155 elementos `<label>` en los cinco frontends contra 47 `htmlFor`. Aproximadamente **el 70% de las etiquetas del ecosistema no está asociado a su control**.
- **Regiones vivas, conteo agregado:** 2 apariciones de `aria-live` / `role="alert"` / `role="status"` en los cinco frontends completos (1 en `divoc-ops`, 1 en `divoc-passenger`).
- **Variables CSS:** ninguna de las variables que `ui-context.md` y `code-standards.md:78` describen como el contrato de tokens (`--bg-base`, `--text-primary`, `--accent-primary`, …) existe en ninguna app. Lo único declarado es `--surface-soft` y `--line` en `divoc-passenger`, que son tokens propios de esa app y no del sistema documentado.

---

## 1. Resumen ejecutivo

### 1.1 El número

| Severidad | cdivoc-web | divoc-ops | midivoc-client | divoc-passenger | divoc-drivers | **Total** | P1/P2/P3 |
|---|---|---|---|---|---|---|---|
| Critical | 3 | 1 | 1 | 3 | 5 | **13** | P1 |
| High | 15 | 15 | 13 | 9 | 13 | **65** | P1 |
| Medium | 21 | 27 | 28 | 25 | 18 | **119** | P2 |
| Low | 9 | 7 | 6 | 11 | 9 | **42** | P3 |
| **Total** | **48** | **50** | **48** | **48** | **45** | **239** | **78 P1 · 119 P2 · 42 P3** |

239 hallazgos, de los cuales 78 son P1. Ese número es engañoso en el sentido correcto: **la mayoría no son 239 problemas distintos.** La sección 3 identifica 13 causas raíz que explican, entre las cinco apps, alrededor de 90 de esos hallazgos. Resolver esas 13 cierra más del doble de tickets que atacarlos uno por uno, y —más importante— evita que vuelvan a aparecer en la siguiente app que se construya.

### 1.2 Lo que las cinco auditorías revelan en conjunto

**No hay un sistema de diseño. Hay cinco copias divergentes de una idea de sistema de diseño.** Los cinco `tailwind.config.ts` se escribieron por copia-pega desde `cdivoc-web`: comparten los mismos nombres de token, los mismos `boxShadow` (`lux`, `gold`) —varios de ellos jamás usados en la app que los declara— y la misma estructura, pero cada uno los editó por su cuenta. El resultado predecible es que dos nombres ya significan cosas distintas según la app (`divoc-ink`, `divoc-navy-2`), que un token de acento informativo existe en dos apps, se usa una vez, y en una tercera app se sustituyó por `blue-*` ad-hoc, y que la corrección de accesibilidad que hoy hay que aplicar hay que aplicarla cinco veces.

**El problema de accesibilidad dominante es de tokens, no de código.** Tres patrones explican la mayor parte de los 78 P1: (a) el color de texto secundario está sistemáticamente un escalón por debajo de AA en las tres apps claras —`slate-400`/`gray-400` a ~2.55:1 cuando el propio `ui-context.md` documenta `#64748b` a ~4.8:1—, y por opacidad en las dos oscuras; (b) el dorado de marca se usa como color de texto y como anillo de foco, roles en los que rinde 2.25:1 y 1.25–1.36:1; (c) las etiquetas de formulario no están asociadas a sus controles en aproximadamente el 70% de los casos del ecosistema. Ninguno de los tres es un descuido de un programador: los tres son consecuencia de que no existe una capa de tokens semánticos que haga imposible elegir mal.

**Los documentos normativos son parte del problema, no sólo la vara para medirlo.** Esta es la conclusión menos cómoda. `ui-context.md` prescribe una tabla de colores de estado que **no puede implementarse**: sobre el fondo blanco que el mismo documento exige, sus valores rinden entre 1.67:1 y 2.77:1 (verificado). Documenta para `drivoc.com` un `--text-muted` que rinde 3.70:1 sobre la superficie que el mismo documento fija (verificado, y no reportado por ninguna auditoría). Describe un contrato de variables CSS que ninguna app ha implementado nunca. Y `code-standards.md:80` afirma que `divochub.com` es dark-only mientras `ui-context.md:57` afirma que es light-only y el código implementa claro. Dos de las cinco apps —`midivoc-client` y `divoc-passenger`, el portal que factura y la única superficie que ve el pasajero final— **no tienen sección en absoluto**. En un proyecto con seis años de soporte comprometido, un documento de diseño que prescribe lo inaplicable es peor que no tener documento: legitima el "no lo seguimos porque no se puede" como práctica.

**La contradicción documentada más grande no es de diseño, es de arquitectura de frontend.** `code-standards.md:66-70` exige TanStack Query para server state, React Hook Form + Zod resolver para formularios, y una instancia Axios tipada. **Ninguna de las cuatro dependencias existe en ninguno de los cinco frontends** (verificado en los cinco `package.json`). No es una desviación parcial: es 0 de 5, y lleva ahí desde el inicio del proyecto. Su consecuencia no es teórica ni estética: es la familia de fallos de la sección 3, SIS-05, donde un error de red se le presenta al usuario como una afirmación positiva falsa —"$0.00 de saldo vencido · Sin vencimientos" a un cliente de cobranza, "Sin viajes por hoy · Disfruta tu día libre" a un chofer que sí tiene trabajo—.

**Lo que sí está bien, y conviene no romperlo al arreglar lo demás.** Las cinco apps son mobile-first o desktop-first de forma coherente con su uso, sin un solo breakpoint custom sin documentar en ninguna. Ninguna tiene deuda de imágenes: cero `<img>` en todo el ecosistema, toda la iconografía es SVG inline de Lucide correctamente tree-shakeado. Los bundles son sanos salvo `divoc-ops`. El acento dorado sobre navy (7.74:1) y el navy sobre blanco (17.4:1) son excelentes: **la paleta de marca no está mal elegida, está mal aplicada**. El split de tono usted/tú entre apps se respeta en lo esencial. `divoc-passenger` es, en estructura de código, disciplina de tono y respeto a `prefers-reduced-motion` y `:focus-visible`, la mejor app del ecosistema — y es una de las dos que no está documentada en ninguna parte.

### 1.3 Distribución de los hallazgos por dimensión, agregada

| Dimensión | Hallazgos aprox. | Lectura cruzada |
|---|---|---|
| 2. Accesibilidad WCAG AA | ~57 | El bloqueo real del ítem pendiente de `HITO_3_CHECKLIST.md:116`, en las 5 apps a la vez |
| 1. Heurística | ~38 | Concentrada en recuperación de errores y visibilidad de estado |
| 4. Consistencia visual | ~28 | Aquí es donde el documento normativo falla tanto como el código |
| 7. Estados carga/error/vacío | ~22 | Una sola causa raíz (SIS-05) explica casi todo |
| 6. Formularios | ~20 | Una sola causa raíz (SIS-05/SIS-07), contradicción con `code-standards.md` |
| 5. Reutilización | ~18 | Deuda de duplicación a 6 años de soporte |
| 8. Performance | ~19 | Dos causas raíz: fuentes externas y ausencia de code splitting |
| 3. Responsive/layout | ~15 | La dimensión más sana del ecosistema |
| 9. Copy/tono | ~13 | Correcciones triviales, pero en superficies de alta visibilidad |

---

## 2. Bitácora de Resolución

Cada conflicto o divergencia genuina entre apps, con la regla de precedencia que lo resolvió. Se incluyen también los casos que una regla resolvió limpiamente y donde Daniel no necesita intervenir, para que pueda auditar el razonamiento.

**Total: 29 conflictos. 24 resueltos de forma autónoma, 5 escalados.**

| # | Conflicto | Apps involucradas | Regla aplicada | Resolución | Autónoma o Escalada |
|---|---|---|---|---|---|
| R-01 | `divoc-ink` designa `#0F172A` en tres apps y `#07111C` en una. Copiar JSX entre apps cambia el color sin aviso del compilador (UX-175) | passenger vs cdivoc-web, ops, midivoc | **R1** (`ui-context.md:23,66` fija `--text-primary #0f172a`) + **R3** (3 contra 1) | `divoc-ink = #0F172A` es canónico. `divoc-passenger` renombra su fondo de página a un nombre propio (`divoc-night`) y conserva el valor `#07111C`, que es correcto para su tema. Se cambia el nombre, no el color | **Autónoma** |
| R-02 | `divoc-navy-2` designa `#13293D` en tres apps y `#0c0e14` en `divoc-drivers`. **Colisión no reportada por ninguna auditoría** | drivers vs cdivoc-web, ops, midivoc | **R1** (`ui-context.md:144` documenta `--bg-base #0c0e14` para drivoc: el valor de drivers es el correcto) | `divoc-navy-2 = #13293D` es canónico. `divoc-drivers` renombra su base a `divoc-carbon` conservando `#0c0e14`. Igual que R-01: el defecto es de nomenclatura | **Autónoma** |
| R-03 | El dorado `#C9A961` como color de texto rinde 2.25:1 sobre blanco. Reportado de forma independiente por tres auditorías (UX-012, UX-060, UX-109) | cdivoc-web, ops, midivoc | **R2** (WCAG 1.4.3 sobre la preferencia estética) | Regla estructural del sistema: **el dorado nunca es color de texto sobre superficie clara.** Válido como fondo (con texto navy, 7.74:1), como texto sobre navy (7.74:1) y como acento no textual (barras, bordes, iconos ≥24px). Para texto dorado sobre claro se requiere una variante oscurecida — el **valor hexadecimal** queda escalado a D-01, la **regla de uso** no depende de él y se aplica ya | **Autónoma** (la regla) |
| R-04 | La tabla de "Status colors" de `ui-context.md:74-84` prescribe valores de tema oscuro sobre el fondo blanco que el mismo documento exige: 1.67:1 a 2.77:1 (re-verificado) | ops (implementación divergente), y por herencia las 5 | **R2 sobre R1** — la guía escrita es objetivamente inaccesible | Gana la accesibilidad y **se corrige el documento**. La escala `100/800` implementada en `StatusBadge.tsx` (4.52:1–8.06:1) es la correcta y pasa a ser el canon del tema claro. `ui-context.md:74-84` debe reescribirse (ver N-01) | **Autónoma** |
| R-05 | Dos escalas de badge distintas compiten para el mismo tema claro: `ops` implementa `100/800` (cumple AA); la propuesta de sección de `03-midivoc-client.md` documenta `-600` sobre `-50`, que en `text-xs` da 3.19:1–3.76:1 y **no cumple** — la propia auditoría lo reconoce | ops vs midivoc | **R2** | Gana la escala `100/800` de `ops` como canon del tema claro. **La propuesta de sección de `midivoc-client` no debe aprobarse con su tabla de badges tal como está**: consagraría una deuda de accesibilidad conocida en un documento normativo. Es un caso explícito de una recomendación que, adoptada, rompería el criterio de otra app | **Autónoma** |
| R-06 | La paleta de estados de `divoc-passenger` diverge de la operativa (`assigned` dorado vs violeta, `pending` slate vs ámbar) sin registro (UX-177) | passenger vs ops, midivoc, drivers | R1 no cubre passenger; R3 diría converger, pero la auditoría 04 da un argumento funcional sustantivo (el pasajero no necesita el código cromático de la mesa de control) | **Escalada.** No es una decisión de pura consistencia: hay una razón de diseño defendible detrás. Sí se resuelve la mitad estructural: el mapa `estado → token semántico` vive en un solo lugar; las **etiquetas** y la **elección cromática de cara al pasajero** son la parte escalada (D-05) | **Escalada** |
| R-07 | Existen dos temas oscuros distintos: `drivoc.com` carbón `#0c0e14` y `pasajero.cdivoc.com` azul-marino `#07111C`. Ambos parecen deliberados | drivers vs passenger | **R1** cubre a drivers (`ui-context.md:141-152`) pero no a passenger; **R3** no aplica: con sólo dos apps oscuras no hay mayoría | **Escalada (D-05).** Mi lectura, sin certeza: los dos temas parecen intencionales —la evidencia de la auditoría 04 (escala de superficies propia, `boxShadow` derivados de `divoc-blue`, `color-scheme: dark`, filtro de tiles) es sólida—, pero unificarlos o no es una decisión de marca que no puedo tomar. **Lo digo con franqueza: creo que son dos temas deliberados, no puedo estar seguro sin Daniel, y no voy a fabricar certeza.** Lo que sí resuelvo es que, se decida lo que se decida, los nombres de token no pueden colisionar (R-01, R-02) | **Escalada** |
| R-08 | `ui-context.md:57` dice "Light only" para divochub; `code-standards.md:80` dice "Dark mode (divochub.com) is the only theme". Afirmaciones opuestas sobre la misma app en dos documentos normativos; el código implementa claro | ops | **R1** (`ui-context.md` es el documento de diseño y coincide con el código) | Gana `ui-context.md`. `code-standards.md:80` es el que está mal y debe corregirse (N-02). Coincide con la recomendación de la auditoría 02 | **Autónoma** |
| R-09 | El texto secundario usa `slate-400`/`gray-400` (~2.55:1) en las tres apps claras, mientras `ui-context.md:26,67` documenta `--text-muted #64748b` (≈4.8:1, cumple) | cdivoc-web, ops, midivoc | **R1** — el documento ya tiene el valor correcto; el código derivó un escalón más claro | Gana el documento: `#64748b` (= `slate-500`) es el piso de texto informativo en superficie clara. `slate-400`/`gray-400` quedan reservados a iconografía decorativa. Cierra UX-013, UX-058, UX-059, UX-110 con una sola regla | **Autónoma** |
| R-10 | El mismo `--text-muted #64748b` documentado para `drivoc.com` rinde **3.70:1** sobre el `--bg-surface #151820` documentado — incumple AA. **No reportado por ninguna auditoría** | drivers (y por extensión el tema oscuro) | **R2 sobre R1** | Gana la accesibilidad: el token de texto secundario del tema oscuro debe definirse por ratio medido, no heredarse del tema claro. En superficie `#151820` el equivalente de `white/60` rinde 7.00:1 (medido en la auditoría 05) y es el candidato correcto. **`ui-context.md:147` debe corregirse** (N-06) | **Autónoma** |
| R-11 | El anillo de foco se construye con dorado a baja opacidad: 1.25:1 (cdivoc), 1.35:1 (ops), 1.36:1 (midivoc). `divoc-drivers` no tiene indicador propio; `divoc-passenger` sí lo tiene bien (dorado opaco, 8.44:1) | las 5 | **R2** (SC 1.4.11 / 2.4.7, mínimo 3:1) | Un solo token de foco por tema, opaco y con `ring-offset`: **navy** en superficies claras (17.4:1), **dorado opaco** en superficies oscuras (8.44:1). La implementación de `divoc-passenger` (`index.css:30-33`) es la referencia y se promueve al preset. Migrar además de `focus:` a `focus-visible:` (hoy usado en 1 de 5 apps) | **Autónoma** |
| R-12 | Escala neutra dividida: `midivoc-client` usa `gray-*` (209 usos) mientras las otras cuatro usan `slate-*`; y dentro de midivoc, `SolicitarServicio.tsx` usa `slate-*` (UX-127). La auditoría 03 lo escaló por no poder determinar la intención desde el código | midivoc vs las otras 4 | **R3** (patrón mayoritario, sin guía documentada) | `slate` es la escala neutra única del ecosistema (4 de 5 apps, y es la de `packages/ui`). `midivoc-client` normaliza a `slate`. **Esto resuelve la escalación #4 de la auditoría 03**: no hacía falta decisión de Daniel, la mayoría ya la había tomado | **Autónoma** |
| R-13 | `code-standards.md:66-70` exige TanStack Query, RHF + Zod resolver y Axios tipado; **0 de 5 apps** los usan y ninguna dependencia está instalada. Las cinco auditorías lo reportan, y **recomiendan direcciones distintas**: 02 prefiere generalizar `safeParse` y corregir el documento; 03 prefiere adoptar; 04 dice que TanStack cierra tres hallazgos de una vez; 05 dice que da el 60% del valor de la tolerancia offline | las 5 | Ninguna regla resuelve: R1 no aplica (`code-standards.md` no es `ui-context.md` y es precisamente lo que está en disputa), y `CLAUDE.md` prohíbe instalar dependencias sin autorización explícita | **Escalada (D-03 y D-04).** Y escalada **partida en dos**, que es donde discrepo de las cinco auditorías: trataron "RHF + Zod + TanStack" como un solo paquete y no lo es. La evidencia a favor de TanStack Query es mucho más fuerte que la de RHF | **Escalada** |
| R-14 | Playfair Display está activa en 4 de 5 apps (18 usos en cdivoc, 15 en ops, 4 en midivoc, 2 en passenger) pese a que `ui-context.md:33-35,86-91` prescribe Inter y `:157` la prohíbe explícitamente en herramientas operativas | 4 apps | R1 cubre cdivoc, ops y drivers, pero la dirección de la corrección es identidad de marca — y el manual de marca real nombra dos fuentes distintas de las que están en disputa | **Escalada (D-02).** La R1 establece que hoy hay contradicción y que algo tiene que cambiar; no establece en qué dirección. Deduplica cuatro escalaciones (01#2, 02-Playfair, 03#5, 04#4) | **Escalada** |
| R-15 | La clave de `fontFamily` para Playfair es `display` en tres apps y `serif` en `divoc-passenger`. Copiar `font-display` a passenger no falla: simplemente no aplica la fuente. **No reportado** | passenger vs las otras 3 | **R3** | Se unifica en `display`. Trivial, pero es la misma clase de trampa silenciosa que R-01/R-02 | **Autónoma** |
| R-16 | `ui-context.md:87-91` prescribe JetBrains Mono para folios/IDs en divochub; `font-mono` se usa 38 veces en ops pero la familia no está definida ni cargada (UX-072). La propuesta de sección de `03` documenta `font-mono` = **Inter** para el mismo rol | ops vs propuesta de midivoc | **R1** (`ui-context.md` cubre el caso) | Gana `ui-context.md`: JetBrains Mono, definido en el preset y autohospedado junto al resto (ver R-24). **La propuesta de sección de `midivoc-client` no debe aprobarse afirmando que `font-mono` es Inter**: dos documentos normativos dirían cosas distintas sobre el mismo rol | **Autónoma** |
| R-17 | `ui-context.md` y `code-standards.md:78` describen los tokens como variables CSS (`--bg-base`, `--text-primary`…). **Ninguna de esas variables existe en ninguna app** (verificado) | las 5 | **R1** literal ordenaría implementarlas; pero el conflicto real es que la regla nunca describió el código, y el objetivo de la regla ("no hex hardcodeados") sí se cumple parcialmente vía tokens de Tailwind | El contrato real y sostenible es **un preset de Tailwind compartido** (sección 4), que puede además emitir variables CSS donde hagan falta (temas oscuros, Leaflet, CSS imperativo). Se corrige la redacción de los documentos para que describan el mecanismo real (N-05). Esto **resuelve la decisión #4 de la propuesta de la auditoría 03** | **Autónoma** |
| R-18 | Ancho máximo de sección: `ui-context.md:41` fija 1200px; `cdivoc-web` usa `max-w-7xl` (1280px) de forma consistente en 8 archivos (UX-024) | cdivoc-web | **R1** | Gana el documento: 1200px. Es reversible y de bajo costo; si Daniel prefiere 1280, la corrección va al documento y no al código, pero la regla de precedencia dice documento | **Autónoma** |
| R-19 | Escala de radios divergente: `ops` implementa badges `rounded-full` (spec: `rounded-md`) y mezcla `lg`/`xl`/`2xl` en botones; `midivoc` usa una escala un escalón más redondeada; `cdivoc` usa `rounded-xl` en tarjetas | cdivoc, ops, midivoc | **R1** para ops (`ui-context.md:93-99` cubre divochub) + **R3** para las no cubiertas | La escala de `ui-context.md:93-99` (`rounded-md` badges / `rounded-lg` botones / `rounded-xl` tarjetas / `rounded-2xl` modales) es el canon del tema claro y se codifica en el preset. `midivoc-client` converge. Es una decisión cosmética de bajo riesgo y alto valor de coherencia | **Autónoma** |
| R-20 | `packages/ui/src/index.ts:1` se declara como componentes compartidos "for cdivoc-web, divoc-ops and midivoc-client", pero **`cdivoc-web` no declara `@divoc/ui`** (verificado) y por eso mantiene un fork de `LocationAutocomplete` que descarta las coordenadas geocodificadas (UX-031/UX-032). `divoc-passenger` no lo declara pero su `Dockerfile` lo copia (UX-181) | cdivoc-web, passenger, packages/ui | **R1** (`ui-context.md:114-118` ordena usar `packages/ui` para lo compartido) | Se corrige el hecho, no la declaración: `cdivoc-web` declara `@divoc/ui": "workspace:*"`, añade `packages/ui/src/**` a su `content` de Tailwind, elimina el fork y recupera lat/lng. `divoc-passenger` declara la dependencia si adopta `LocationAutocomplete` (UX-180) o se limpian las dos líneas del Dockerfile. El comentario de cabecera de `packages/ui` se actualiza al alcance real | **Autónoma** |
| R-21 | `divoc-electric #1565C0` existe en `cdivoc-web` y `ops` (1 uso real), no existe en `midivoc-client` —que usa `blue-*` ad-hoc en 5 lugares—, y `divoc-passenger` usa `divoc-blue #70A7FF` para el mismo rol semántico. La auditoría 03 propone añadir `divoc-electric`; la 02 (UX-078) propone podar tokens muertos | 4 apps | **R3** + **R2** como desempate (la 03 verificó que `#1565C0` da 5.75:1 contra 5.17:1 de `blue-600`) | Un solo **rol semántico** `info`, con dos valores según tema: `#1565C0` en claro, `#70A7FF` en oscuro. Se define en el preset, `midivoc-client` sustituye sus `blue-*` ad-hoc, y deja de ser "token muerto" en ops porque pasa a tener un rol. Resuelve la escalación #3 de la auditoría 03 y la tensión con UX-078 | **Autónoma** |
| R-22 | Clases de Tailwind que **no generan CSS**: `border-white/8` (24 usos, drivers, UX-220 Critical), `bg-divoc-gold/8` (1 uso, cdivoc-web, **no reportado**), `pb-safe` (drivers, UX-217), `animate-in slide-in-from-top` (drivers, plugin no instalado, UX-201) | drivers, cdivoc-web | **R2** (defecto objetivo, verificado por compilación real) | Es un defecto de clase, no cuatro defectos. El preset extiende `theme.opacity` con los valores no estándar en uso y define `spacing.safe = env(safe-area-inset-bottom)`, con lo que las cuatro dejan de estar rotas de raíz. Adicionalmente se propone una verificación en CI de utilidades desconocidas — es exactamente el tipo de defecto que una revisión humana no ve y una herramienta sí | **Autónoma** |
| R-23 | `user-scalable=no, maximum-scale=1.0` en `divoc-passenger` y `divoc-drivers` (UX-159, UX-206, ambos Critical); las otras tres apps no lo tienen | passenger, drivers | **R2** (WCAG 1.4.4) | Se elimina en ambas. Una línea por app. Que estén justo en las dos apps que se usan en la calle y dentro de un vehículo no es casualidad: es el mismo `index.html` copiado con la misma intención equivocada de "que se sienta app nativa" | **Autónoma** |
| R-24 | Las cinco apps cargan fuentes desde `fonts.googleapis.com` en la ruta crítica de render (verificado 5/5). Las cinco auditorías lo reportan por separado, contra el compromiso de portabilidad a homelab de `CLAUDE.md`. En `divoc-passenger` además filtra al tercero el `Referer` con el token de 64 caracteres del enlace | las 5 | **R3** (unanimidad de las 5) + agravante contractual y de confidencialidad | Autohospedar las fuentes con `@font-face` y subset latino, servidas desde el propio bundle. No requiere decisión de marca: aplica sea cual sea la familia que se decida en D-02. Es un cambio de 5 archivos y elimina dos orígenes de tercero de la ruta crítica | **Autónoma** |
| R-25 | Cero code splitting en las 5 apps (verificado). Pero la auditoría 01 concluye que **no** hace falta en `cdivoc-web` (73.7 kB gzip) mientras 02, 03, 04 y 05 lo piden | las 5 | Evidencia por app, no regla de precedencia | La auditoría 01 tiene razón y las demás también: no es un problema uniforme. Prioridad real: **`divoc-ops` (~1,227 kB, Leaflet y Recharts descargados por usuarios que nunca visitan esas rutas) es el único caso urgente**; `divoc-passenger` (45 kB gz de Leaflet cargados incluso cuando el enlace está roto) es el segundo por contexto de red; `midivoc-client` y `divoc-drivers` son oportunistas; `cdivoc-web` no requiere acción. Se registra explícitamente para que nadie "homogenice" a costa de complejidad inútil | **Autónoma** |
| R-26 | El diccionario `estado de reservación → etiqueta + color` está reimplementado al menos 6 veces con textos y colores divergentes (UX-050, UX-082, UX-099, UX-102, UX-130, UX-182, UX-226). En `midivoc-client` la consecuencia es que el cliente ve `in_progress` sin traducir | ops, midivoc, passenger, drivers | **R3** + la causa raíz verificada por la auditoría 03: `RESERVATION_STATUS_LABELS` **no existe** en `shared-types` (sólo `OPERATIONAL_STATUS_LABELS`, que es otro enum) | Se crea `RESERVATION_STATUS_LABELS` + el mapa `estado → token semántico` en `packages/shared-types`, junto a los diccionarios que ya viven ahí. **Las etiquetas visibles siguen siendo específicas por audiencia** (el pasajero no lee "asignado" igual que la mesa de control): lo que se comparte es el enum y la semántica de color, no la redacción | **Autónoma** |
| R-27 | El error de red se renderiza como estado positivo falso en 4 de 5 apps: `.finally()` sin `.catch()` (midivoc, drivers), `.catch(() => {})` silencioso (ops), y colapso de todo fallo a `invalid` (passenger) | ops, midivoc, passenger, drivers | **R2** (es corrección funcional objetiva, no preferencia) | Regla del sistema: **"vacío" y "error" son estados distintos y ninguna vista puede colapsarlos.** Toda vista con datos asincrónicos expone `loading | error | empty | data`, y el estado `error` siempre ofrece reintento. Aplicable hoy sin esperar D-03; adoptar TanStack Query lo haría estructural en vez de disciplinario | **Autónoma** (la regla) |
| R-28 | Desviaciones de tono dentro de cada app: `cdivoc-web` tutea en Hero y Acerca de (UX-045), `midivoc-client` tutea toda la vista de Solicitar servicio (UX-146), `ops` tiene 12 cadenas en tuteo (UX-097), `drivers` tiene una fuga de "usted" en la pantalla de cobro (UX-242) | 4 apps | **R1** (`ui-context.md:48-50,127-129,176-179` documenta el split de tono) | El split entre apps es correcto y no se toca; lo que se corrige son las fugas dentro de cada app. Las cuatro son XS. Nota cruzada: las fugas están sistemáticamente en pantallas escritas después del núcleo de cada app | **Autónoma** |
| R-29 | `divoc-passenger` no tiene tono documentado; la auditoría 04 verificó "usted" impecable con cero coincidencias de tuteo | passenger | **R3** (cdivoc-web y midivoc-client, sus dos apps hermanas de cara al cliente final, usan usted) | Se ratifica "usted" formal para `pasajero.cdivoc.com` y se documenta. El código ya lo hace bien; sólo falta que esté escrito | **Autónoma** |

---

## 3. Hallazgos sistémicos

Estos **no** son hallazgos por app. Son causas raíz únicas con N síntomas repartidos entre las cinco auditorías. Ninguna auditoría individual podía verlos porque cada una veía una sola app.

El criterio para incluir algo aquí: **arreglarlo una vez debe cerrar varios hallazgos y, sobre todo, impedir que el defecto reaparezca en la próxima app o la próxima pantalla.**

### SIS-01 · No existe un token de "texto secundario" accesible, y por eso cada app inventó uno peor

**Causa raíz.** Ningún archivo del monorepo define un token semántico para "texto secundario/silenciado". `ui-context.md` sí lo documenta (`--text-muted #64748b`, ≈4.8:1 sobre blanco) pero nunca se implementó. Cada app resolvió el rol con la clase de Tailwind que le pareció, y las cinco eligieron un escalón demasiado claro.

**Síntomas.** UX-013 (cdivoc, `slate-400` 2.56:1), UX-058 (ops, `slate-400` 2.56:1 — **266 ocurrencias**), UX-059 (ops, `slate-300` 1.48:1), UX-110 (midivoc, `gray-400` 2.54:1 — 65 usos, incluidas *todas* las etiquetas de KPI del estado de cuenta), UX-117 (midivoc, `white/40` y `/20`), UX-162 (passenger, escala completa de opacidades `/40` a `/20`), UX-208 y UX-209 (drivers, `white/30` y `/40`, ~34 usos, incluidos los labels del formulario de cobro).

**Por qué arreglarlo una vez es mejor.** Son ocho hallazgos y más de 380 ocurrencias que hoy hay que corregir archivo por archivo, en cinco repos de código distintos, con criterio manual sobre cuál es el reemplazo correcto en cada superficie. Con un token `text-muted` por tema en el preset, el reemplazo es mecánico y **la próxima pantalla nace bien**. Sin él, cada pantalla nueva vuelve a elegir mal, porque `slate-400` se ve razonable en el monitor del desarrollador.

**Dato adicional que descubre la reconciliación:** el valor correcto ya estaba escrito en `ui-context.md` desde el principio para el tema claro. El código no ignoró el documento por rebeldía: lo ignoró porque el documento no era ejecutable, no había forma de importarlo. Ese es el argumento entero a favor del preset.

### SIS-02 · Un solo valor de dorado cumple dos roles incompatibles

**Causa raíz.** `divoc-gold #C9A961` es simultáneamente el color de acento de marca (fondo, bordes, iconografía) y el color con el que se pinta texto y anillos de foco. En el primer rol es excelente (7.74:1 con navy encima). En el segundo rinde 2.25:1 sobre blanco. **No es un bug de tres apps: es un token con un solo valor haciendo dos trabajos que exigen valores distintos.**

**Síntomas.** UX-012 (cdivoc: eyebrows de sección, asterisco de obligatorio, modelos de flotilla, un botón accionable a 2.25:1), UX-060 (ops: 11 encabezados de sección), UX-109 (midivoc, **Critical**: es el color de "Ver detalle" de factura, de las descargas de PDF/XML y de "Solicitar un servicio", o sea de las acciones primarias del portal que factura), y en su variante de foco UX-010, UX-061, UX-114.

**Por qué arreglarlo una vez es mejor.** Tres auditorías llegaron por separado a la misma conclusión estructural —"reservar el dorado para acentos no textuales"— lo que confirma que es una regla del sistema y no una preferencia local. Definida una vez en el preset como dos tokens distintos (`accent` para superficies, `accent-text` oscurecido para texto sobre claro), deja de ser posible equivocarse.

**Interacción con la decisión de marca:** la regla de uso es independiente del valor final. Si el brand kit cambia el dorado, la regla sobrevive; si se adopta la paleta del manual real (sección 7), el problema puede desaparecer solo. No hay razón para esperar a esa decisión para aplicar la regla.

### SIS-03 · El indicador de foco de teclado es invisible en las tres apps claras

**Causa raíz.** El patrón `focus:outline-none` + `focus:ring-divoc-gold/30-40` se copió entre apps. Anula el indicador nativo del navegador y lo sustituye por uno que rinde 1.25–1.36:1, muy por debajo del mínimo 3:1. Además, `focus-visible` aparece en **1 de las 5 apps** (verificado): las otras cuatro disparan el anillo también con clic de ratón, lo que produce ruido y empuja a "quitarlo".

**Síntomas.** UX-010 (cdivoc, **Critical**), UX-061 (ops, 82 usos del anillo y 40 de `focus:outline-none`), UX-114 (midivoc), UX-067 (ops, `focus-visible` ausente), y por omisión en drivers.

**Por qué arreglarlo una vez es mejor.** Hay una implementación correcta en el monorepo: `apps/divoc-passenger/src/index.css:30-33` (`:focus-visible` global, anillo dorado opaco de 2px con offset 3px, 8.44:1). No hay que diseñar nada: hay que promoverla al preset y borrar las cuatro variantes rotas. En términos prácticos, hoy **el formulario público de reservación de `cdivoc.com` —el único punto de conversión del sitio— no es navegable con teclado**, y esa es la misma línea de CSS repetida cuatro veces.

### SIS-04 · Clases de Tailwind que no generan CSS, sin ninguna red que las atrape

**Causa raíz.** Tailwind 3 no resuelve modificadores de opacidad fuera de `theme.opacity` (verificado por compilación: `/8` y `/12` no compilan, `/10` y `/15` sí), y no falla ante utilidades desconocidas: simplemente no emite la regla. No hay lint ni verificación en CI que lo detecte, así que el defecto llega a producción con apariencia de código correcto.

**Síntomas.** UX-220 (drivers, **Critical**: `border-white/8` × 24 → el preflight deja `border-color: #e5e7eb` y **todas** las tarjetas, la tab bar y los campos del formulario de cobro llevan un borde gris claro a 14.33:1 sobre fondo casi negro — la razón por la que la estética oscura documentada no se ve en producción); UX-217 (drivers, `pb-safe` no existe → la tab bar queda bajo el indicador de inicio en iPhone); UX-201 (drivers, `animate-in slide-in-from-top` de un plugin no instalado → la notificación de viaje nuevo no anima); y **`bg-divoc-gold/8` en `apps/cdivoc-web/src/sections/Hero.tsx:64`, que ninguna auditoría reportó** → la píldora del Hero se renderiza con borde dorado y sin relleno.

**Por qué arreglarlo una vez es mejor.** Cuatro síntomas en dos apps, uno de ellos Critical y otro invisible para las cinco auditorías. Extender `theme.opacity` y definir `spacing.safe` en el preset los desactiva a todos de golpe; añadir una verificación en CI impide que vuelvan. Y hay un argumento colateral fuerte: **este es exactamente el tipo de defecto que justifica la herramienta automatizada que sigue pendiente desde `00-metodologia.md:114`.**

### SIS-05 · Un fallo de red se le presenta al usuario como una afirmación positiva falsa

**Causa raíz.** `code-standards.md:66-70` exige TanStack Query y prohíbe `fetch` directo; ninguna app lo cumple (verificado). Sin una capa de server state, cada vista implementa a mano `loading` y `data` y **omite `error`**, porque omitirlo no rompe nada visible en desarrollo. El resultado es siempre el mismo: la ausencia de datos se renderiza con la plantilla del estado vacío, que está redactada en positivo.

**Síntomas y su costo real:**

| App | Hallazgo | Lo que ve el usuario cuando falla la red |
|---|---|---|
| midivoc-client | UX-138 (**High**) | "**$0.00** de saldo pendiente · **$0.00** vencido · **Sin vencimientos**" en verde, a un cliente corporativo de cobranza |
| midivoc-client | UX-139 | "No se encontró perfil de empresa" — una afirmación falsa sobre sus propios datos |
| divoc-drivers | UX-234 (**High**) | "**Sin viajes por hoy · Disfruta tu día libre**" a un chofer que sí tiene servicios asignados |
| divoc-passenger | UX-150 (**Critical**) | "Enlace no válido o expirado" ante cualquier 5xx, timeout o pérdida de señal |
| divoc-ops | UX-091 | Calendario de vencimientos y listas de operación vacíos, sin señal de que hubo error |
| divoc-drivers | UX-235 | Expulsión a `/` sin mensaje ante un fallo transitorio |
| midivoc-client | UX-140 | "Editar" no hace nada; "Archivar" falla y la fila sigue activa |

**Por qué arreglarlo una vez es mejor.** Son siete hallazgos en cuatro apps con una sola causa. Más importante: **es la única familia de defectos de toda la auditoría con consecuencia de negocio directa.** Un portal de cobranza que le dice a un cliente que no debe nada, y una app de choferes que le dice a un operador que no tiene trabajo, no son problemas de UX: son problemas de confianza y de servicio perdido. La regla R-27 (nunca colapsar error en vacío) se puede aplicar hoy con disciplina; adoptar TanStack Query lo vuelve estructural, además de traer reintento, backoff y `refetchOnReconnect` — que es, según la auditoría 05, el 60% del valor percibido del requisito "offline-tolerant" de `project-overview.md:143`.

### SIS-06 · Cinco `tailwind.config.ts` independientes producen colisiones de nombre silenciosas

**Causa raíz.** No hay preset compartido. Los cinco configs son copias divergentes del de `cdivoc-web`, y cada app editó sus tokens localmente. Como los tokens se consumen como clases (`bg-divoc-ink`), un nombre que significa dos colores no produce ningún error de compilación.

**Síntomas.** UX-175 (`divoc-ink` = `#0F172A` en tres apps, `#07111C` en passenger); **`divoc-navy-2` = `#13293D` en tres apps, `#0c0e14` en drivers — no reportado**; **la clave `fontFamily` para Playfair es `display` en tres apps y `serif` en passenger — no reportado**; UX-125 (`divoc-electric` presente en dos apps, ausente en la tercera que lo necesita); UX-078 (tokens declarados y nunca usados: `divoc-navy-2` en ops, `divoc-sand` en cuatro apps, los `boxShadow` `lux`/`gold` copiados a apps que no los usan).

**Por qué arreglarlo una vez es mejor.** El costo hoy es bajo y crece de forma no lineal: son tres colisiones en cinco apps y dos años de vida del proyecto, con **seis años más de soporte comprometido y una migración a homelab pendiente**. La corrección importante no es renombrar los tres tokens —eso es un `sed`—, es la regla estructural: **el preset es el único lugar donde puede definirse un nombre `divoc-*`; los configs de app sólo pueden extender con nombres prefijados por la app**. Eso hace la colisión imposible en vez de improbable.

### SIS-07 · El 70% de las etiquetas de formulario del ecosistema no está asociado a su control

**Causa raíz.** No existe una primitiva `Field`/`Input` compartida que genere `id` y `htmlFor` automáticamente. Cada formulario se escribió a mano, y escribir `<label>` seguido de `<input>` *se ve* correcto.

**Síntomas.** UX-009 (cdivoc, **Critical**: los 14 campos del sitio público son inputs anónimos para un lector de pantalla; el único `htmlFor` de la app está en el honeypot oculto), UX-062 (ops: 8 de 13 archivos con formularios; Reservaciones 25 labels / 0 `htmlFor`), UX-119 y UX-136 (midivoc), UX-160 (passenger, **Critical**), UX-213 (drivers).

**Conteo agregado verificado:** 155 `<label>` contra 47 `htmlFor` en los cinco frontends.

**Por qué arreglarlo una vez es mejor.** Es literalmente el mismo defecto en las cinco apps. Y hay un patrón correcto ya implementado dentro del monorepo: `apps/divoc-ops/src/pages/Patrimonial.tsx` (16 labels / 16 `htmlFor`) y el componente `Field` de `apps/midivoc-client/src/pages/Pasajeros.tsx:43-51`. Extraer ese `Field` a `@divoc/ui` cierra seis hallazgos y **cierra también, gratis, la mitad de UX-011, UX-115, UX-136 y UX-170** (`aria-invalid` y `aria-describedby`), porque el componente los emite. Si además se adopta React Hook Form (D-04), el `register` genera los `id` por sí solo.

### SIS-08 · El ecosistema entero tiene dos regiones vivas

**Causa raíz.** Ninguna app tiene una convención para anunciar cambios asincrónicos a tecnología asistiva, y no hay componente compartido que lo haga por defecto.

**Síntoma medido:** 2 apariciones de `aria-live`, `role="alert"` o `role="status"` en los cinco frontends completos (1 en `divoc-ops`, la agenda de Reservaciones; 1 en `divoc-passenger`, el error del formulario de cambio).

**Hallazgos derivados.** UX-011 y UX-039 (cdivoc: ni el envío del formulario, ni la confirmación de éxito, ni el autocompletado se anuncian), UX-115 (midivoc: un fallo de login no notifica nada), UX-165 y UX-166 (passenger: los cambios de estado por socket y la pantalla de carga son mudos), UX-215 (drivers: el cronómetro de espera y los spinners), UX-201 (drivers: la notificación de viaje nuevo, que `ui-context.md:167-168` define como "el driver no puede perderse").

**Por qué arreglarlo una vez es mejor.** No hace falta auditar 40 pantallas: hacen falta tres primitivas compartidas —`Toast`/`Alert`, `Spinner` con `role="status"` y texto `sr-only`, y `FieldError` con `role="alert"`— y que las apps las usen. El defecto desaparece por construcción.

### SIS-09 · Los cinco frontends dependen de Google Fonts en la ruta crítica

**Causa raíz.** El mismo `index.html` se copió entre apps. Verificado: 5 de 5 cargan `fonts.googleapis.com` con una hoja de estilos bloqueante que encadena a `fonts.gstatic.com`.

**Síntomas.** UX-042 (cdivoc: 2 familias y 9 pesos bloqueando el `<h1>` que es el candidato a LCP, único riesgo real para el ítem "LCP < 2.5s" del Hito 3), UX-095 (ops), UX-145 (midivoc: 7 archivos de fuente), UX-192 (passenger), UX-239 (drivers: sin red, la tipografía cae a la genérica con salto de layout, en una app que debe ser tolerante a la falta de conexión).

**Por qué arreglarlo una vez es mejor, y por qué importa más de lo que parece.** Además de LCP, hay dos agravantes contractuales que ninguna auditoría podía ponderar sola porque cada una veía una app:

1. `CLAUDE.md` compromete migración a homelab propio del cliente en 12–36 meses y portabilidad total. **Cinco de cinco frontends no arrancan visualmente igual sin acceso a la CDN de Google.**
2. En `divoc-passenger`, cada carga envía a Google el `Referer` de una URL que **contiene el token de acceso de 64 caracteres del viaje**. Con una cláusula de confidencialidad de 5 años post-término, eso no es un detalle de performance.

Autohospedar es un cambio de cinco archivos y es independiente de qué familia tipográfica se decida en D-02.

### SIS-10 · Cero code splitting, pero el problema no es uniforme (corrección a la premisa)

**Verificado:** 0 apariciones de `React.lazy` o `Suspense` en las cinco apps. Sin embargo, la conclusión correcta **no** es "hay que dividir las cinco".

| App | JS total | Diagnóstico |
|---|---|---|
| divoc-ops | **~1,227 kB** crudo | **Único caso urgente.** Leaflet (151 kB, sólo `/operaciones`) y Recharts (dentro del chunk `vendor` de 471 kB, sólo 3 rutas) se descargan en la primera carga por todos los usuarios |
| divoc-passenger | 388 kB / **118 kB gz** | Segundo por contexto: los 45 kB gz de Leaflet se descargan incluso cuando el enlace está roto y no hay mapa, sobre datos móviles y con mala señal |
| midivoc-client | 363 kB / 102 kB gz | Oportunista: `ItineraryBuilder` completo se descarga en el login |
| divoc-drivers | 349 kB / 101 kB gz | Oportunista: `CobroDirecto` aplica a una fracción de los viajes |
| cdivoc-web | 258 kB / **74 kB gz** | **Sin acción.** La auditoría 01 concluyó correctamente que no lo justifica |

**Por qué se registra como sistémico.** Precisamente para impedir que "cero code splitting en las 5 apps" se convierta en cinco tickets iguales. La conclusión es una y con prioridad: `divoc-ops` primero, `divoc-passenger` después, el resto opcional. La auditoría 01 tenía razón contra la mayoría, y eso hay que dejarlo escrito.

### SIS-11 · El barril de `@divoc/shared-types` entra completo en los cinco bundles

**Causa raíz.** `packages/shared-types/src/index.ts` es un único export barrel de ~1,512 líneas con 125 `export const`, incluyendo todos los schemas Zod internos de operación y facturación. Cualquier app que importe un símbolo se lleva el módulo entero.

**Síntomas.** UX-043 (cdivoc: el chunk público contiene los literales `dispositionHours`, `budgetAmount`, `creditLimit`, `folio`, `no_show` — además del peso, **expone vocabulario del modelo de negocio interno en un artefacto público**), UX-238 (drivers: `zod` viaja en el chunk `vendor` de 82.67 kB sin que la app valide nada con Zod, sobre conexión celular).

**Por qué arreglarlo una vez es mejor.** Es un cambio en un paquete, no en cinco apps. Segmentar en export paths (`@divoc/shared-types/public`, `/labels`, `/schemas`) resuelve ambos hallazgos y baja el bundle de las dos apps más sensibles a red. Nota irónica que aporta la auditoría 05: **si se adopta RHF + Zod (D-04), el peso de `zod` en drivers deja de ser peso muerto y pasa a estar justificado.** Las dos decisiones interactúan.

### SIS-12 · El diccionario de estados de reservación está reimplementado seis veces

**Causa raíz verificada por la auditoría 03:** `packages/shared-types` exporta `OPERATIONAL_STATUS_LABELS`, `INVOICE_STATUS_LABELS`, `TRIP_CATEGORY_LABELS` y `PAYMENT_TYPE_LABELS`, pero **no** `RESERVATION_STATUS_LABELS`. El enum de ciclo de vida de reservación (`pending`/`confirmed`/`assigned`/`in_progress`/`completed`/`cancelled`/`no_show`/`merged`) no tiene diccionario compartido, así que cada app hizo el suyo.

**Síntomas.** UX-050 (**High**, ops: `in_progress` es esmeralda en Reservaciones y ámbar en Centro de Control; `pending` es ámbar en una pantalla y slate en otra — para el equipo de 6 personas que lee ambas el mismo día, "ámbar" significa dos cosas opuestas), UX-082 y UX-099 (ops: tres diccionarios con textos divergentes — "No se presentó"/"No presentó"/"No-show"), UX-102 (**High**, midivoc: el cliente corporativo ve `in_progress` sin traducir en la vista de detalle de un servicio facturable), UX-130 (midivoc), UX-182 (passenger), UX-226 (drivers).

**Por qué arreglarlo una vez es mejor.** Siete hallazgos en cuatro apps por un `export const` que falta. Y hay un matiz que sólo se ve desde la reconciliación: **lo que debe compartirse es el enum y el mapa `estado → token semántico`, no las etiquetas visibles.** El pasajero no debe leer la misma palabra que la mesa de control. Unificar las etiquetas de texto sería el error opuesto, y es exactamente lo que una lectura superficial de "no dupliquen" produciría.

### SIS-13 · El zoom está bloqueado exactamente en las dos apps que se usan en la calle

**Causa raíz.** `<meta name="viewport" content="…maximum-scale=1.0, user-scalable=no">` copiado con la intención de "que se sienta app nativa". Verificado: presente en `divoc-passenger` y `divoc-drivers`, ausente en las otras tres.

**Síntomas.** UX-159 (passenger, **Critical**) y UX-206 (drivers, **Critical**). Incumplen WCAG 1.4.4 (Resize Text, nivel AA).

**Por qué se registra como sistémico.** Porque la coincidencia no es casual y agrava sola: son las dos apps con el contexto de uso más hostil —el pasajero en la calle bajo el sol, el chofer dentro del vehículo— y son las dos con la tipografía más pequeña (`text-xs` como cuerpo secundario en passenger; 41 usos de `text-xs` en drivers). Es decir: **el usuario que más necesita ampliar el texto es al único al que se le impide.** La corrección es borrar dos parámetros en dos archivos y es de las intervenciones con mejor relación esfuerzo/impacto de toda la auditoría.

---

## 4. Estrategia de tokens compartidos

**Alcance de esta sección: diseño y forma, no implementación.** Describe qué debe existir, dónde debe vivir y qué reglas lo gobiernan. No contiene código a aplicar ni valores nuevos de marca.

### 4.1 Dónde debe vivir el preset

**Propuesta: un paquete nuevo, `packages/ui-tokens`, publicado en el workspace como `@divoc/ui-tokens`, que exporta un preset de Tailwind y nada más.**

Por qué un paquete propio y no dentro de `packages/ui`:

- `packages/ui` contiene componentes React con dependencia de `react`, `lucide-react` y lógica de back-office (`ItineraryBuilder`, `DueDateCalendar`, `ServiceFinancialBreakdown`), y está construido para superficies claras. `divoc-drivers` y `divoc-passenger` necesitan **los tokens** pero no deben verse forzados a arrastrar componentes de tema claro para obtenerlos.
- Un paquete de tokens sin dependencias de runtime lo pueden consumir las cinco apps **y `packages/ui` mismo**, que hoy define sus propios estilos con clases sueltas.
- Facilita la migración a homelab: los tokens son datos, no código de UI.

Consumo desde cada app, en una línea por `tailwind.config.ts`:

```
presets: [require('@divoc/ui-tokens/tailwind-preset')]
```

Y a partir de ahí, `theme.extend` de la app queda reservado **exclusivamente** para lo que es legítimamente propio de esa app, con nombres prefijados.

### 4.2 Qué va en el preset compartido

**a) Primitivos de marca** — idénticos hoy en las cinco apps, verificado:

| Rol | Nombre propuesto | Valor actual |
|---|---|---|
| Navy de marca | `divoc-navy` | `#0B1B2B` |
| Navy elevado | `divoc-navy-2` | `#13293D` |
| Navy suave | `divoc-navy-3` | `#1C3A52` |
| Dorado de marca | `divoc-gold` | `#C9A961` |
| Dorado hover | `divoc-gold-2` | `#B8954A` |
| Arena | `divoc-sand` | `#F5F1E8` |
| Tinta / texto principal claro | `divoc-ink` | `#0F172A` |

Todos estos valores son **placeholder heredado** mientras la decisión de marca (D-01) siga abierta. El preset no los congela: los centraliza, que es justamente lo que hace barato cambiarlos después.

**b) Tokens semánticos con dos valores por tema.** Este es el corazón de la propuesta y lo que resuelve SIS-01, SIS-02, SIS-03 y SIS-10:

| Rol semántico | Tema claro | Tema oscuro | Resuelve |
|---|---|---|---|
| `text-primary` | `divoc-ink` (17.9:1) | `white` (17.8:1) | — |
| `text-secondary` | `#64748b` = `slate-500` (≈4.8:1) | equivalente a `white/60` (7.0:1 sobre `#151820`) | SIS-01, R-09, R-10 |
| `text-muted` | sólo iconografía decorativa, **prohibido para texto** | idem | SIS-01 |
| `accent` (superficies) | `divoc-gold` | `divoc-gold` | — |
| `accent-text` | variante oscurecida del dorado, **valor pendiente de D-01** | `divoc-gold` (7.7–8.4:1, ya cumple) | SIS-02, R-03 |
| `focus-ring` | `divoc-navy` opaco + offset (17.4:1) | `divoc-gold` opaco + offset (8.4:1) | SIS-03, R-11 |
| `border-default` | `slate-300` mínimo (≥3:1 exigido) | `white/15` mínimo | UX-017, UX-061, UX-163, UX-223 |
| `info` | `#1565C0` (5.75:1) | `#70A7FF` (5.4–6.7:1) | R-21 |
| `success` / `warning` / `danger` | escala `100/800` (canon R-04) | escala `-300` sobre tinte `/10` | R-04, R-05 |

La regla que gobierna esta tabla: **ningún token de texto entra al preset sin su ratio medido documentado al lado.** Es la única defensa real contra que vuelva a ocurrir lo de la tabla de badges de `ui-context.md`.

**c) Tipografía.** `sans: Inter` autohospedada (R-24) y `mono: JetBrains Mono` autohospedada (R-16, resuelve UX-072). La clave `display` se reserva y **queda vacía hasta D-02**: hoy es la fuente del conflicto de Playfair y no tiene sentido congelarla antes de la decisión de marca.

**d) Infraestructura que hoy falta y causa defectos** (SIS-04):

- `theme.opacity` extendido con los valores no estándar realmente en uso (`8`, `12`), o —preferible— tokens semánticos `border-subtle`/`border-strong` que hagan innecesario el modificador. Desactiva `border-white/8` (drivers, 24 usos) y `bg-divoc-gold/8` (cdivoc-web) de raíz.
- `spacing.safe = env(safe-area-inset-bottom)`. Desactiva `pb-safe` sin instalar ningún plugin (UX-217, UX-218).
- `screens`: los defaults de Tailwind, declarados explícitamente. Las cinco apps ya los usan sin customizar, y declararlos da un ancla documentada al `@media (min-width: 1024px)` escrito a mano de `divoc-passenger` (UX-172).
- `keyframes`/`animation` compartidos (`fade-in-up`, `pulse-slow`), hoy duplicados entre ops y passenger.

**e) Emisión opcional de variables CSS.** El preset puede emitir los tokens semánticos también como custom properties en `@layer base`, para los tres consumidores que las necesitan de verdad: CSS imperativo (`index.css`), la API imperativa de Leaflet (`RouteMap.tsx`, `OperationsMap.tsx` — hoy con hex literales) y Recharts. Esto reconcilia el mecanismo real con lo que `ui-context.md` y `code-standards.md:78` prometen, sin obligar a reescribir todo en variables CSS (R-17, N-05).

### 4.3 Qué es legítimamente específico de cada app y NO va al preset

Esta lista importa tanto como la anterior. Meter esto al preset sería el error opuesto y borraría diferencias intencionales:

- **`divoc-passenger`**: la escala de superficies del tema oscuro navy (`divoc-panel`, `divoc-panel-2`), `divoc-blue` como acento informativo del tema, los `boxShadow` `cockpit` y `glow` (este último derivado del propio `divoc-blue`), las superficies compuestas `.glass-card`/`.soft-panel` con `backdrop-filter`, y el filtro de tiles del mapa. La auditoría 04 argumenta con evidencia —y coincido— que esto es una dirección visual ejecutada completa, no un tema por defecto.
- **`divoc-drivers`**: la superficie carbón (`divoc-surface #151820`) y su base, más las primitivas oscuras locales (`ActionButton` con `min-h-14`, `InfoRow`). La auditoría 05 concluye correctamente que el `ActionButton` de `@divoc/ui` es incompatible: tema claro, ~36px de alto contra el mínimo de 56px de esta app.
- **`divoc-ops`**: densidad de datos, `DataTable`, la escala tipográfica compacta.
- **`cdivoc-web`**: el sistema de "marcadores F1" (barra dorada + eyebrow), que es lenguaje de marketing y no tiene por qué existir en un back-office.
- **Los dos temas oscuros**, si D-05 los ratifica como dos. En ese caso el preset los expresa como **dos temas nombrados** (`dark.driver.*`, `dark.passenger.*`), lo que da algo que hoy no existe: los dos pueden ser distintos sin que sus nombres colisionen.

### 4.4 Cómo se resuelve la colisión `divoc-ink` (y la de `divoc-navy-2`)

Tres pasos, en este orden:

1. **Canonizar en el preset.** `divoc-ink = #0F172A` (R-01: mayoría 3-a-1 y coincide con `--text-primary` de `ui-context.md:23,66`). `divoc-navy-2 = #13293D` (R-02).
2. **Renombrar los valores locales, conservándolos.** `divoc-passenger` pasa su `#07111C` a un nombre propio del tema oscuro navy —propongo `divoc-night`, pero el nombre exacto es indiferente mientras no sea `divoc-ink`—. `divoc-drivers` pasa su `#0c0e14` a `divoc-carbon`. **En ninguno de los dos casos cambia un solo color en pantalla**: es un renombrado mecánico de clases más los literales hex de `index.css`. Esto es importante para el argumento ante Daniel: la corrección de la colisión tiene **cero riesgo visual**.
3. **Impedir la reincidencia con una regla estructural.** El preset es el único lugar donde puede definirse un nombre `divoc-*`. Los `theme.extend` de app sólo pueden declarar nombres prefijados por la app (`passenger-panel`, `driver-surface`). Sin esta regla, el paso 2 se deshace solo en la siguiente app que se construya — y `divoc-passenger` es la app más reciente del ecosistema, o sea que la deriva está activa ahora mismo, no es histórica.

El mismo criterio aplica a la clave `fontFamily.serif` de passenger frente a `display` en las otras tres (R-15).

### 4.5 El problema de `packages/ui`: alcance declarado contra alcance real

`packages/ui/src/index.ts:1` afirma servir a *"cdivoc-web, divoc-ops and midivoc-client"*. Verificado contra los `package.json`:

| App | ¿Declara `@divoc/ui`? | Realidad |
|---|---|---|
| divoc-ops | Sí | Consume 4 de los 6 exports correctamente |
| midivoc-client | Sí | Consumidor real, sin forks (`ItineraryBuilder`, `ServiceFinancialBreakdown`) |
| **cdivoc-web** | **No** | Mantiene un **fork** de `LocationAutocomplete` (UX-031) |
| divoc-passenger | No | Pero su `Dockerfile` copia `packages/ui` al contexto de build (UX-181) |
| divoc-drivers | No | Correctamente fuera de alcance |

**La consecuencia del caso de `cdivoc-web` no es de mantenimiento, es funcional.** El fork eliminó la prop `onSelect`, y por eso el formulario público descarta las coordenadas de la sugerencia elegida: **toda reservación del canal web llega a operación sin `pickupLat`/`pickupLng`/`dropoffLat`/`dropoffLng`**, aunque el schema compartido las soporta y el usuario haya elegido una dirección real del autocompletado. La causa raíz es administrativa —la app no puede importar el paquete porque no lo declara— y el fork fue el atajo.

Propuesta:

1. **Corregir el hecho antes que la declaración.** `cdivoc-web` declara `"@divoc/ui": "workspace:*"` y añade `../../packages/ui/src/**` a su `content` de Tailwind (ops y midivoc ya lo hacen; cdivoc y passenger no). Se elimina el fork, se recuperan las coordenadas y de paso propagan las correcciones que el fork perdió (guarda en `Enter`, ortografía de los mensajes de error).
2. **Reclasificar los exports en dos capas**, que es la condición para que drivers y passenger puedan consumir algo:
   - **`@divoc/ui/primitives`** — agnósticas de tema, estilizadas por tokens semánticos del preset: `Button`, `Field`/`Input`, `Modal`, `Badge`, `Spinner`, `EmptyState`, `Pagination`, `Toast`. Estas son las que cierran SIS-07, SIS-08, UX-079, UX-080, UX-131 y UX-113, y las que hoy están reimplementadas 3, 8 y 13 veces.
   - **`@divoc/ui/back-office`** — lo actual: `ItineraryBuilder`, `DueDateCalendar`, `ServiceFinancialBreakdown`, tema claro y datos autenticados.
   - `LocationAutocomplete` pertenece a primitives: lo necesitan cdivoc-web (público), ops, midivoc y —según UX-180— también `divoc-passenger`, cuyo formulario de cambio hoy captura direcciones como texto libre que alguien en operaciones tiene que reinterpretar y recapturar.
3. **Actualizar el comentario de cabecera** al alcance real, en lugar de dejar una declaración que describe algo que no ocurre.
4. **`divoc-passenger`**: si adopta `LocationAutocomplete` (UX-180), declara la dependencia; si no, se quitan las dos líneas del `Dockerfile`. Lo que no puede quedarse es la dependencia fantasma.

### 4.6 Orden de ejecución sugerido

No es un plan de implementación, es la secuencia de dependencias entre piezas:

1. `packages/ui-tokens` con los primitivos actuales y los tokens semánticos de accesibilidad (SIS-01, SIS-02, SIS-03) — no requiere ninguna decisión pendiente.
2. Renombrado de colisiones (R-01, R-02, R-15) — cero riesgo visual.
3. Extender `opacity` y `spacing.safe` (SIS-04) — desactiva un Critical y tres hallazgos más.
4. Primitivas `Field`, `Modal`, `Spinner`, `Toast`, `Pagination` en `@divoc/ui/primitives` (SIS-07, SIS-08).
5. `RESERVATION_STATUS_LABELS` + mapa semántico en `shared-types` (SIS-12).
6. Autohospedaje de fuentes (SIS-09) — independiente de D-02.
7. Todo lo que dependa de D-01/D-02/D-03/D-04, después de esas decisiones.

Los pasos 1 a 6 no requieren ninguna decisión pendiente de Daniel y cierran, entre todos, la mayor parte de los P1 de accesibilidad.

---

## 5. Correcciones necesarias a los documentos normativos

`divoc-adn/ui-context.md` y `divoc-adn/code-standards.md` **no se han modificado**. Esta es la lista de correcciones propuestas, para que Daniel decida y aplique.

El encuadre importa: en varios de estos puntos el código no incumplió el documento por descuido — lo incumplió porque **el documento prescribe algo inaplicable, contradictorio o inexistente**. Mantener esa situación en un proyecto con seis años de soporte comprometido normaliza el "el documento se ignora", que es un costo mucho mayor que cualquiera de los hallazgos individuales.

| # | Documento y línea | Qué está mal | Corrección propuesta | Regla |
|---|---|---|---|---|
| **N-01** | `ui-context.md:74-84` (tabla "Status colors") | Prescribe valores de tema oscuro (`text-amber-400 bg-amber-400/10`, etc.) sobre el fondo blanco que el mismo documento exige en `:63-65`. Re-verificado: **1.67:1 a 2.77:1**. La tabla no puede implementarse sin incumplir AA | Sustituir por la escala `100/800` que `apps/divoc-ops/src/components/ui/StatusBadge.tsx` ya implementa (4.52:1–8.06:1, verificada), documentar el ratio medido de cada par, y añadir el estado `merged` que existe en código y no en el documento | R2 sobre R1 (R-04) |
| **N-02** | `code-standards.md:80` | *"Dark mode (divochub.com) is the only theme — no toggle, no light variant to maintain"* contradice frontalmente `ui-context.md:57` (*"Light only"*). El código implementa claro | Corregir `code-standards.md:80` a tema claro. Parece un residuo de una decisión anterior | R1 (R-08) |
| **N-03** | `code-standards.md:66-70` | Exige TanStack Query, RHF + Zod resolver y Axios tipado. **Ninguna de las cuatro dependencias existe en ninguno de los 5 frontends** (verificado). Es 0 de 5, no una desviación parcial | Depende de D-03/D-04. Lo que **no** puede quedarse es la contradicción sin registro: o el documento describe lo que se va a hacer con fecha, o describe lo que el proyecto realmente hace y la desviación queda escrita | Escalada |
| **N-04** | `ui-context.md:33-35` y `:86-91` | Prescriben Inter (cdivoc) e Inter + JetBrains Mono (divochub) para display. Playfair Display está activa en 4 de 5 apps, con 18 y 15 usos en las dos apps cubiertas por esas líneas | Depende de D-02. Sea cual sea la dirección, hoy código y documento se contradicen en las dos apps que el documento sí cubre | Escalada (R-14) |
| **N-05** | `ui-context.md` (tablas de tokens) y `code-standards.md:78` | Describen los tokens como variables CSS (`--bg-base`, `--text-primary`, `--accent-primary`…). **Ninguna de esas variables existe en ninguna app** (verificado). Es una regla que nunca describió el código | Redactar el contrato real: tokens del preset compartido de Tailwind (sección 4), con emisión opcional de variables CSS donde haga falta CSS imperativo. Conservar intacta la parte que sí es correcta y sí se debe exigir: **"No hardcoded hex values"** | R1 → R-17 |
| **N-06** | `ui-context.md:147` | `--text-muted #64748b` documentado para `drivoc.com` rinde **3.70:1** sobre el `--bg-surface #151820` que el mismo documento fija en `:145`. **Incumple AA, y no lo detectó ninguna auditoría** | Definir el texto secundario del tema oscuro por ratio medido (el equivalente a `white/60` da 7.00:1 sobre esa superficie). Mismo defecto de fondo que N-01: tokens heredados entre temas sin recalcular contraste | R2 sobre R1 (R-10) |
| **N-07** | `ui-context.md:141-152` (tokens de drivoc) | `--text-muted`, `--border-default`, `--state-active`, `--state-pending` y `--state-cancel` no existen en `apps/divoc-drivers/tailwind.config.ts`; el código usa opacidades sueltas de `white` y colores crudos de Tailwind. En sentido inverso, la config declara `divoc-navy` y `divoc-gold-2`, no documentados | Reconciliar en una sola pasada al construir el preset: que exista **una** fuente de verdad, sea el documento o la config | R1 (UX-222) |
| **N-08** | `ui-context.md:167-168` | Documenta la vibración en la notificación de asignación nueva como parte del requisito "el driver no puede perderse un viaje nuevo". Verificado: **0 apariciones de `navigator.vibrate` en todo `divoc-drivers`** | O se implementa (UX-201, esfuerzo S) o se retira del documento. Un documento normativo que promete una capacidad inexistente es peor que uno silencioso | R1 |
| **N-09** | `ui-context.md:87-91` vs propuesta de `03-midivoc-client.md` | El documento prescribe JetBrains Mono para folios/IDs; `font-mono` se usa 38 veces en ops sin que la familia esté definida ni cargada; y la propuesta de sección de midivoc documenta `font-mono` = **Inter** para el mismo rol | Definir y autohospedar JetBrains Mono en el preset. **La propuesta de midivoc no debe aprobarse afirmando que `font-mono` es Inter** | R1 (R-16) |
| **N-10** | `ui-context.md:41` | Fija ancho máximo de sección en 1200px; `cdivoc-web` usa 1280px de forma consistente en 8 archivos | Alinear el código a 1200px, o —si Daniel prefiere el ancho actual— corregir el documento a 1280px. Lo que no puede quedarse es la divergencia sin decidir | R1 (R-18) |
| **N-11** | `ui-context.md:15-17` | Marca la paleta de marca como ⚠️ PENDING a la espera del brand kit de Janeth. **Ese manual ya existe** (sección 7), aunque Daniel lo haya marcado como referencia y no como norma | Actualizar la nota de estado para reflejar que el manual llegó y cuál es su estatus (referencia, no vinculante), aunque no se adopte la paleta. Hoy el documento describe una espera que ya terminó | R1 |
| **N-12** | `ui-context.md:3` (introducción) | *"DIVOC has two distinct frontend personalities that share a component package"*. Hoy hay **cinco apps y al menos cuatro personalidades**: claro-marketing, claro-denso, oscuro-carbón y oscuro-navy. Y el "component package" no lo comparten todas | Reescribir la introducción al ecosistema real | R1 |
| **N-13** | `ui-context.md` (estructura) | **Falta sección para `midivoc.com` y para `pasajero.cdivoc.com`.** Dos de las cinco apps —el portal que factura y la única superficie que ve el pasajero final— no tienen fuente de verdad de diseño, lo que hace que toda inconsistencia sea indistinguible de una decisión deliberada (UX-124) | Incorporar las secciones propuestas al final de `03` y `04`, **con las correcciones de R-05 (tabla de badges), R-12 (escala neutra `slate`), R-16 (`font-mono`) y R-01 (`divoc-ink`) ya aplicadas**, y tras resolver D-02 y D-05 | R1 |
| **N-14** | `ui-context.md:114-118` | *"Use the packages/ui package for any component shared between cdivoc-web and divoc-ops"*. `cdivoc-web` **no declara la dependencia** (verificado), por lo que la instrucción describe algo estructuralmente imposible hoy — y es la causa del fork de UX-031 | Corregir el hecho (R-20) y actualizar el texto al alcance real de `packages/ui`, incluyendo la separación primitives/back-office de la sección 4.5 | R1 (R-20) |
| **N-15** | `code-standards.md:79` | *"cdivoc.com is production mobile; divochub.com tablet is minimum"*: no menciona las tres apps posteriores, dos de ellas mobile-only y críticas en móvil | Ampliar la regla responsive a las cinco apps, incluyendo el piso tipográfico de las dos apps de exterior (SIS-13) | R1 |

---

## 6. Decisiones necesarias (escalación a Daniel)

Formato exacto de `00-metodologia.md:167`.

Las cinco auditorías levantaron aproximadamente 36 temas de escalación (8+6+7+8+7). Aquí están **deduplicados y priorizados en 13**. Cinco de las escalaciones originales se resolvieron de forma autónoma en la Bitácora y **ya no requieren tu tiempo**: la escala neutra `gray`/`slate` (03#4 → R-12), el token `divoc-electric` (03#3 → R-21), la tabla de status badges (02 → R-04), la contradicción light/dark de divochub (02 → R-08) y el contrato tokens-vs-variables-CSS (03#4-bis → R-17). Cada una está justificada arriba por si quieres revisar el razonamiento.

### Prioridad 1 — bloquean trabajo o tienen consecuencia de negocio

| Tema | Apps involucradas | Por qué no es autónomo | Opciones | Recomendación (si aplica) |
|---|---|---|---|---|
| **D-03 · Adopción de TanStack Query para server state** | Las 5 | Instalar una dependencia nueva requiere autorización explícita (`CLAUDE.md`), y afecta la arquitectura de fetching de las 5 apps. `code-standards.md:66` ya la exige, así que la opción (c) equivale a derogar el estándar propio | (a) Adoptar `@tanstack/react-query` (MIT) y migrar por prioridad: passenger y drivers primero (peor entorno de red), luego midivoc y ops; (b) mantener `useEffect` + `fetch` y aplicar la regla R-27 sólo con disciplina; (c) mantener el statu quo y corregir `code-standards.md:66` para que refleje la práctica real | **(a), y es mi recomendación más firme de todo el documento.** Cierra estructuralmente SIS-05 —los siete hallazgos donde un fallo de red se presenta como afirmación positiva falsa, incluidos "$0.00 vencido" a un cliente de cobranza y "Sin viajes hoy" a un chofer con trabajo—, cierra UX-150/152/187 de una vez según la auditoría 04, y aporta reintento + `refetchOnReconnect`, que según la auditoría 05 es el 60% del valor percibido del requisito "offline-tolerant" ya comprometido en `project-overview.md:143`. Es una dependencia MIT, sin lock-in de estilos, y ya está en tu propio estándar escrito. La opción (b) es defendible pero **la disciplina no escala a 6 años de soporte** |
| **D-04 · React Hook Form + Zod resolver, o corregir el estándar** | Las 5 | Dos dependencias nuevas (`react-hook-form`, `@hookform/resolvers`, ambas MIT) más una migración de ~15 formularios. **Las cinco auditorías recomiendan direcciones distintas**, lo que confirma que no hay una respuesta obvia | (a) Adoptar RHF + `zodResolver` y migrar por prioridad; (b) generalizar el patrón `safeParse` que **ya funciona bien** en `apps/divoc-ops/src/pages/Reservaciones.tsx:781` y corregir `code-standards.md:69` para que describa esa práctica; (c) statu quo sin registro | **Separar esta decisión de D-03 — las cinco auditorías las trataron como un paquete y no lo son.** La evidencia a favor de TanStack es mucho más fuerte que la de RHF. Recomiendo un camino escalonado: adoptar RHF **sólo** en los tres formularios donde el costo del defecto es alto y el esquema Zod ya existe —`CobroDirecto` de drivers (maneja dinero, `driverCollectPaymentSchema` ya disponible, hoy acepta propina negativa), `Reservar` de cdivoc-web (UX-001: el envío falla en silencio en el único punto de conversión del sitio) y `ChangeRequestForm` de passenger—, y adoptar (b) para el resto. Cualquiera que sea la elección, **N-03 exige que el documento deje de decir algo que el 100% del código no hace** |
| **D-01 · Paleta de marca definitiva y variante accesible del dorado** | cdivoc-web, ops, midivoc (y las 5 vía preset) | Elegir valores cromáticos de marca es decisión del cliente. `ui-context.md:15-17` lo marca PENDING desde el inicio, y el manual real que compartiste (sección 7) propone una paleta distinta | (a) Ratificar el placeholder navy/dorado y definir además un `accent-text` oscurecido para texto sobre claro (la auditoría 03 propone `#7A6428`, ≈5.7:1 verificado); (b) adoptar la paleta del manual de marca (Gris `#616060`, Azul 1 `#0084A3`, Azul 2 `#004D78`) y rehacer los tokens; (c) esperar a la definición con Janeth y no tocar valores | **Sin recomendación cromática — es tuya y de Janeth.** Lo que sí recomiendo con firmeza: **desacoplar la regla del valor.** La regla estructural "el dorado nunca es color de texto sobre superficie clara" (R-03) se aplica hoy sin esperar nada, y cierra los tres hallazgos de mayor severidad de esa familia. Nota relevante para tu decisión: si eventualmente se adopta la paleta del manual, **el problema del dorado-que-falla-AA desaparece por sí solo**, porque esa paleta no tiene dorado |

### Prioridad 2 — afectan al sistema de diseño, no bloquean

| Tema | Apps involucradas | Por qué no es autónomo | Opciones | Recomendación (si aplica) |
|---|---|---|---|---|
| **D-02 · Tipografía: Playfair Display, Inter, o las familias del manual de marca** | cdivoc-web, ops, midivoc, passenger (4 de 5) | Es identidad de marca, no un bug. Playfair está activa en el título de **toda** página, modal y drawer de ops (15 usos) y en todos los encabezados de cdivoc (18 usos): retirarla cambia el aspecto de dos apps completas. Y el manual real nombra dos familias distintas de las que están en disputa | (a) Retirar Playfair y usar Inter 700, alineado con `ui-context.md:33-35,86-91` y con el criterio ya escrito para drivoc (*"este es un tool, no un sitio de marketing"*); (b) conservarla y documentar la excepción por app; (c) evaluar `Adam.CG Pro` + `Nova Regular` del manual de marca; (d) esperar la definición de marca | Deduplica **cuatro** escalaciones (01#2, 02, 03#5, 04#4). Mi lectura: (b) es la opción más débil, porque hoy Playfair se carga completa en `midivoc-client` para **4 usos** y en `divoc-passenger` para **2**, todos el wordmark "DIVOC" — eso no justifica dos pesos de fuente. Un criterio limpio y defendible sería: **serif sólo en superficies de marketing (cdivoc.com), Inter en las cuatro herramientas**. Pero es una decisión de identidad y no la tomo. **Independientemente de qué decidas, el autohospedaje (R-24/SIS-09) se puede hacer ya**, y es un cambio de 5 archivos |
| **D-05 · ¿Un tema oscuro o dos? Y ratificación de `divoc-blue` y de la paleta de estados del pasajero** | passenger, drivers | `ui-context.md` documenta el tema de drivoc (carbón `#0c0e14`) y **no documenta el del pasajero** (azul-marino `#07111C`). Con sólo dos apps oscuras no hay mayoría que aplicar. `divoc-blue #70A7FF` no existe en ninguna otra app ni fue autorizado en ningún documento. La paleta de estados de cara al pasajero diverge de la operativa sin registro | (a) Ratificar **dos** temas oscuros con personalidad propia y documentar el del pasajero tal como está; (b) converger a un solo tema oscuro compartido; (c) converger sólo las superficies y conservar acentos propios | Merge de las escalaciones 04#1, 04#2, 04#3 y R-06. **Mi lectura honesta: los dos temas parecen deliberados** —la auditoría 04 aporta evidencia sólida (escala de superficies propia, `boxShadow` derivado de `divoc-blue`, `color-scheme: dark`, filtro de tiles) y `divoc-passenger` es, en ejecución, la mejor app del ecosistema— **pero no puedo estar seguro sin ti, y prefiero decirlo así a fabricar certeza.** Si eliges (a), la única condición técnica es que los nombres de token no colisionen, y eso ya está resuelto en R-01/R-02 sin cambiar un solo color en pantalla. Sobre la paleta de estados del pasajero: recomiendo conservarla (el pasajero no necesita el código cromático de la mesa de control) y **documentarla como excepción intencional**, que es lo único que falta |
| **D-06 · Alcance y autorización del preset compartido y de `@divoc/ui/primitives`** | Las 5 + `packages/ui` | Crear `packages/ui-tokens`, partir `packages/ui` en dos capas y migrar 5 apps es esfuerzo L y cambia el contrato de un paquete consumido por 3 apps. No es un fix, es una inversión estructural | (a) Aprobar la sección 4 completa y ejecutar en el orden 4.6; (b) aprobar sólo los pasos 1-3 (tokens y colisiones) y aplazar las primitivas; (c) no hacerlo y corregir app por app | Deduplica 01#6, 02#5, 03#3-parcial, 04-reutilización. **Recomiendo (a), o como mínimo (b).** Argumento de negocio, no de elegancia: los pasos 1-6 de la sección 4.6 **no requieren ninguna decisión pendiente tuya** y cierran la mayor parte de los P1 de accesibilidad de las cinco apps a la vez. La alternativa (c) significa aplicar la misma corrección de contraste, de foco y de etiquetado cinco veces, y volver a aplicarla en la sexta app |
| **D-09 · Canal de contacto visible para pasajeros, choferes y clientes** | passenger, drivers, midivoc, cdivoc-web | Requiere que Janeth defina **qué número se publica y quién lo atiende**. No es un cambio de UI: es una decisión de operación con implicación de carga de trabajo | (a) Un número/WhatsApp de operación único, publicado en las cuatro superficies; (b) canales distintos por audiencia (pasajero, chofer, cliente corporativo); (c) sólo en las superficies autenticadas | Deduplica 04#7, 03-UX-105, 05-UX-204 y cdivoc-UX-006. Hoy hay tres pantallas que **instruyen a contactar a alguien sin ofrecer ningún medio para hacerlo**: "Contacte a su coordinador de servicios" a un pasajero externo con el enlace roto y sin alternativa; "Contacte a Control antes de continuar" a un chofer en la pantalla de cobro; "contacte a su ejecutivo DIVOC" a un cliente corporativo. Recomiendo **(a)** por simplicidad operativa, y señalo que el caso del pasajero es el más urgente: es la única app sin ninguna ruta de soporte |
| **D-13 · Herramienta de accesibilidad/performance automatizada** | Las 5 | Ya abierta en `00-metodologia.md:114` y sigue pendiente. Instalar una dependencia requiere tu autorización | (a) Mantener análisis manual; (b) `@axe-core/cli` (MIT) como devDependency de raíz; (c) `pa11y` (MIT) | **Recomiendo (b), y con un argumento nuevo que esta reconciliación produjo:** `border-white/8` (UX-220, Critical) y `bg-divoc-gold/8` (no reportado por ninguna auditoría) son **clases que no generan CSS**. Cinco agentes leyendo código a fondo detectaron una de las dos; una compilación automatizada detecta ambas en segundos. Además, el ítem "LCP < 2.5s" del Hito 3 **no se puede cerrar con análisis estático** |

### Prioridad 3 — alcance contractual o dependen de terceros

| Tema | Apps involucradas | Por qué no es autónomo | Opciones | Recomendación (si aplica) |
|---|---|---|---|---|
| **D-08 · Alcance real de "offline-tolerant" en drivers** | drivers | `project-overview.md:143` lo exige y hoy no existe nada: sin service worker, sin manifest, sin cola de acciones, sin indicador de conexión. Cumplirlo de verdad implica idempotencia y resolución de conflictos en la API. Es esfuerzo L con implicación contractual | (a) Dentro de Fase 2 tal como se comprometió; (b) Change Order; (c) alcance reducido: indicador de conexión + reintento manual + `Idempotency-Key` en el cobro | Escalación 05#2. Nota de interacción: **si apruebas D-03, el reintento automático y `refetchOnReconnect` llegan gratis**, que es el 60% del valor percibido. Recomiendo decidir D-03 primero y luego evaluar cuánto queda realmente pendiente — probablemente menos de lo que parece hoy |
| **D-07 · Segmentación de `@divoc/shared-types`** | Las 5 + la API | Cambia la API de importación de un paquete consumido por las 5 apps y por el backend | (a) Export paths (`/public`, `/labels`, `/schemas`); (b) dejarlo como está | Deduplica 01#7 y 05-UX-238. Recomiendo (a) con prioridad media: además del peso, hoy el bundle **público** de `cdivoc.com` contiene literales del modelo de negocio interno (`creditLimit`, `budgetAmount`, `dispositionHours`). Si apruebas D-04, el peso de `zod` en drivers deja de ser peso muerto y la urgencia baja |
| **D-11 · Proveedor de tiles del mapa** | passenger, ops | Salir de `tile.openstreetmap.org` —cuyo Tile Usage Policy excluye producción— implica elegir proveedor con licencia compatible y, si es de pago, costo recurrente y credenciales. Toca contrato y presupuesto | (a) Proveedor de pago con estilo oscuro nativo (resuelve también el filtro CSS costoso de UX-194); (b) proveedor gratuito con licencia apta; (c) statu quo asumiendo el riesgo | Escalación 04#6. El riesgo no es teórico: si se aplica bloqueo, Leaflet no muestra ningún error y el pasajero ve un rectángulo gris sin explicación |
| **D-12 · Antigüedad de saldos por buckets** | midivoc | `project-overview.md` pide el aging "prominente" pero no define los tramos; los buckets estándar son convención contable que debe confirmar Janeth, y probablemente requiere cambio en `/client/me/statement` | (a) Buckets estándar (corriente/1-30/31-60/61-90/+90); (b) definición propia con Janeth; (c) fuera de alcance del Hito 3 | Escalación 03#6. Posible alcance de Change Order. Se relaciona con el diagnóstico de integración contable ya abierto |
| **D-10 · Contenido legal y afirmaciones comerciales publicadas** | cdivoc-web | Aviso de privacidad inexistente pese a que el formulario afirma que el usuario lo acepta (exposición LFPDPPP en un formulario que recaba nombre, teléfono, correo, empresa y ubicaciones); cifras y SLA publicados sin fuente verificable ("confirmación en menos de 30 minutos", "11 operadores", "14 unidades", "98% clientes satisfechos"); fotos de flotilla, `og-image.jpg` y favicon ausentes | Requiere documento legal y confirmación de Janeth; no se redacta desde ingeniería | Deduplica 01#3, 01#4 y 01#5. **El aviso de privacidad es el de mayor riesgo real** de los tres y no depende del brand kit |
| **D-14 · Deshacer temporizado en transiciones irreversibles de drivers** | drivers | Toca una decisión de diseño ya tomada y documentada (`project-overview.md:200`: sin diálogos de confirmación, priorizando velocidad) | (a) Statu quo; (b) "Deshacer" de 5 s sólo en transiciones irreversibles; (c) mayor separación visual entre los dos botones `min-h-14` que hoy están a 8px | Escalación 05#1. La auditoría 05 respeta la decisión original y propone (b) porque preserva la velocidad y sólo actúa cuando el chofer nota el error. Comparto ese criterio, pero no es autónomo |
| **D-15 · Cuestiones de proceso** | — | (i) `divoc-ops` **agotó su rango de IDs** (UX-050–UX-099, 50 hallazgos): una ronda 2 no tiene IDs disponibles bajo `00-metodologia.md:96-104`. (ii) Plataforma real de la flota (iOS vs Android) determina si la safe-area de drivers es High o Low. (iii) Quedan abiertas de la auditoría 05 dos contradicciones de dominio, fuera del alcance del sistema de diseño pero que dejan `divoc-adn/` desactualizado: quién registra el cobro (`project-overview.md:54-55` vs `CobroDirecto`) y el estado `at_point`, que existe en código y no en la máquina de estados documentada | Asignar un bloque secundario de IDs; confirmar plataforma; alinear `divoc-adn/` | Recomiendo asignar el bloque secundario **antes** de una ronda 2, y tratar (iii) en la misma pasada de actualización de `divoc-adn/` que las correcciones de la sección 5 |

---

## 7. Nota sobre el manual de marca real

Daniel compartió el manual de marca de DIVOC (`MANUAL DE USO - DIVOC (1).pdf`) **explícitamente como referencia, no como regla de diseño vinculante**. Esta sección lo registra como insumo de la decisión de marca pendiente (D-01 y D-02) y **no propone rebranding ni valores hexadecimales finales**. La decisión es de Daniel y Janeth.

### Lo que dice el manual, contrastado con lo que hay en el código

| Elemento | Manual de marca | Implementación actual | Observación |
|---|---|---|---|
| Tipografía | `Adam.CG Pro` + `Nova Regular` | Inter (cuerpo) + Playfair Display (display, 4 de 5 apps) | Ninguna de las dos familias del manual está en el código ni en `ui-context.md`. La disputa Playfair-vs-Inter de D-02 se está dando entre **dos opciones que el manual no contempla** |
| Color | Gris `#616060`, Azul 1 `#0084A3`, Azul 2 `#004D78` | Navy `#0B1B2B` + Dorado `#C9A961` (placeholder heredado en las 5 apps) | Familias cromáticas distintas. El manual marca la variante **azul como la oficial** y el negro + gris como **incorrecta** |
| Dorado | No aparece en el manual | Es el acento primario de las 5 apps y el origen de 6 hallazgos de contraste | — |

### Cómo se relaciona con los hallazgos de esta auditoría

Tres puntos, sin recomendar una dirección:

1. **El problema del dorado puede volverse discutible.** SIS-02 y los hallazgos UX-012, UX-060 y UX-109 existen porque `#C9A961` se usa como color de texto y rinde 2.25:1 sobre blanco. **En la paleta del manual no hay dorado.** Si eventualmente se adopta, esa familia entera de defectos desaparece por sustitución, no por corrección. Dicho lo cual: la **regla estructural** de R-03 —un token de acento no puede ser también el token de texto sobre claro sin un valor propio y verificado— sobrevive a cualquier paleta, y por eso la apliqué de forma autónoma en vez de esperar a esta decisión.

2. **Los azules del manual son cromáticamente cercanos a acentos que el ecosistema ya usa.** `divoc-electric #1565C0` (cdivoc-web, ops) y `divoc-blue #70A7FF` (passenger) ocupan hoy el rol de "acento informativo" que R-21 acaba de formalizar. No afirmo que sean equivalentes ni propongo sustituirlos —eso es exactamente la decisión que no me toca—, pero es un dato relevante: **el rol semántico "azul informativo" ya existe en el sistema**, lo que abarataría una eventual adopción de la variante azul del manual.

3. **El diseño del preset (sección 4) es deliberadamente agnóstico a esta decisión.** Los primitivos de marca están declarados como valores heredados centralizados, no como verdades. Si D-01 cambia la paleta, el cambio ocurre en un archivo del preset en vez de en cinco `tailwind.config.ts` más los hex literales dispersos por `index.css`. **Ese es, de hecho, el argumento más fuerte para construir el preset antes de decidir la marca y no después.**

### Lo que este documento no hace

No propone rebranding. No elige valores hexadecimales. No modifica `ui-context.md:15-17`, que sigue marcando la paleta como PENDING —aunque N-11 sí propone actualizar esa nota para que refleje que el manual ya llegó y cuál es su estatus—. La adopción o no de la paleta y la tipografía del manual es una conversación entre Daniel y Janeth, con implicaciones de identidad y probablemente de Change Order que exceden el alcance de una auditoría de UI/UX.

---

## 8. Cierre

**Lo que esta reconciliación produjo que las cinco auditorías no podían producir:**

- **29 conflictos cross-app resueltos o escalados** con regla explícita: 24 de forma autónoma, 5 escalados.
- **13 hallazgos sistémicos** que explican alrededor de 90 de los 239 hallazgos individuales, y que se cierran una vez en lugar de N veces.
- **Cinco hallazgos nuevos** que ninguna auditoría individual detectó, todos verificados en esta sesión: la segunda colisión de nombre (`divoc-navy-2`), la clase muerta `bg-divoc-gold/8` en `cdivoc-web`, la divergencia de clave `display`/`serif`, el `--text-muted` inaccesible que el propio `ui-context.md` documenta para el tema oscuro, y los conteos agregados de etiquetado (70% sin asociar) y de regiones vivas (2 en todo el ecosistema).
- **Cinco escalaciones de las auditorías originales cerradas** sin necesidad de tu tiempo, con el razonamiento auditable en la Bitácora.
- **15 correcciones propuestas a los documentos normativos**, incluyendo dos donde el propio documento de diseño prescribe combinaciones que incumplen WCAG.

**Lo más importante que dice este documento, en una línea:** el ecosistema DIVOC no tiene un problema de 239 defectos de interfaz — tiene un problema de **ausencia de una capa compartida**, y los 239 defectos son su síntoma. Los pasos 1 a 6 de la sección 4.6 no requieren ninguna decisión pendiente y cierran la mayor parte de los P1 de accesibilidad de las cinco apps a la vez.

---

*Documento generado el 2026-08-05 sobre el commit `76b8fc3`, rama `audit/divoc-production-readiness`. Reconciliación de los cinco documentos `01`–`05` según `00-metodologia.md`. Las afirmaciones cruzadas que sostienen alguna conclusión se re-verificaron en esta sesión (ver "Nota de verificación"): compilación real de Tailwind 3.4.19 sobre archivos sonda, recálculo de ratios con la fórmula de luminancia relativa WCAG 2.1, y lectura directa de los cinco `tailwind.config.ts`, los cinco `package.json` y los cinco `index.html`. Los artefactos temporales de verificación se generaron fuera del repositorio. **No se modificó ningún archivo de aplicación, ni `divoc-adn/ui-context.md`, ni `divoc-adn/code-standards.md`, ni ninguno de los cinco documentos de auditoría.***
