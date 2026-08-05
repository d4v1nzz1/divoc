# 20 - Decisiones pendientes UI/UX

Fecha: 2026-08-05.
Rama: `audit/divoc-production-readiness`.
Commit de referencia: `786f436`.
Origen: sección 6 de `docs/auditoria-divoc/ui-ux/06-reconciliacion-sistema-diseno.md`, que dedujo estas decisiones de las ~36 escalaciones levantadas por los cinco documentos por app.
Formato de tabla: `docs/auditoria-divoc/ui-ux/00-metodologia.md:167`.

**Ninguna decisión de este documento está tomada. Ninguna autoriza implementación.** Este documento existe para que Daniel pueda resolverlas en una sola sesión de lectura, con las consecuencias de cada opción a la vista.

---

## Cómo está ordenado, y por qué no coincide con el orden de la reconciliación

`06-reconciliacion-sistema-diseno.md` las agrupó en tres prioridades según **consecuencia**. Este documento las ordena según **cuánto trabajo bloquean**, que no es lo mismo y a veces es lo contrario. El ejemplo que justifica el cambio: D-06 (autorizar el preset compartido) figura como Prioridad 2 en la reconciliación y como **la primera de esta lista**, porque sólo tres filas del backlog están formalmente bloqueadas por ella y sin embargo **unos 117 de los 239 hallazgos tienen su corrección duradera pasando por ahí**. Decidir D-06 tarde no hace daño visible el primer día; hace que la misma corrección de contraste, de foco y de etiquetado se aplique cinco veces y se vuelva a aplicar en la sexta app.

Las etiquetas de prioridad originales (P1/P2/P3 de la reconciliación) se conservan en cada ficha para que se pueda auditar el cambio de orden.

### Cuadro de mando

| # | Decisión | Quién decide | Trabajo bloqueado | Prioridad en la reconciliación |
|---|---|---|---|---|
| **D-06** | Alcance y autorización del preset compartido y de `@divoc/ui/primitives` | **Daniel** (técnica) | Olas 1, 2 y 4 completas. La corrección **duradera** de ~117 hallazgos | P2 |
| **D-03** | Adopción de TanStack Query para server state | **Daniel** (técnica, con dependencia nueva) | Cierre estructural de L-01 (17 hallazgos), y acelera L-26 y L-27 | P1 |
| **D-04** | React Hook Form + Zod resolver, o corregir el estándar | **Daniel** (técnica, con dependencias nuevas) | L-17 (23 hallazgos) y la redacción de N-03 | P1 |
| **D-01** | Paleta de marca definitiva y variante accesible del dorado | **Daniel + Janeth** | Valores finales del preset. **No bloquea la regla de uso del dorado** | P1 |
| **D-02** | Tipografía: Playfair, Inter, o las familias del manual de marca | **Daniel + Janeth** | L-23 (4 hallazgos), N-04, y la redacción de las secciones faltantes de `ui-context.md` | P2 |
| **D-05** | ¿Un tema oscuro o dos? Y ratificación de `divoc-blue` y la paleta de estados del pasajero | **Daniel** (criterio de marca, sin costo externo) | 3 filas y la documentación de dos de las cinco apps (N-13) | P2 |
| **D-13** | Herramienta de accesibilidad/performance automatizada | **Daniel** (técnica, con dependencia nueva) | Verificación del ítem "LCP < 2.5s" del Hito 3, que **no se puede cerrar con análisis estático** | P2 |
| **D-09** | Canal de contacto visible para pasajeros, choferes y clientes | **Janeth** (operación) | L-22 (4 hallazgos) | P2 |
| **D-10** | Contenido legal y afirmaciones comerciales publicadas | **Janeth** (legal y comercial) | L-21 (4 hallazgos). El aviso de privacidad es exposición LFPDPPP hoy | P3 |
| **D-07** | Segmentación de `@divoc/shared-types` | **Daniel** (técnica) | L-12 (2 hallazgos) y el vocabulario de negocio expuesto en el bundle público | P3 |
| **D-11** | Proveedor de tiles del mapa | **Daniel + Janeth** (presupuesto) | Parte de L-24 (2 de 5 hallazgos) | P3 |
| **D-08** | Alcance real de "offline-tolerant" en drivers | **Daniel + Janeth** (contractual) | 2 hallazgos, uno de esfuerzo L. Posible Change Order | P3 |
| **D-12** | Antigüedad de saldos por buckets | **Janeth** (convención contable) | 1 hallazgo. Posible Change Order | P3 |
| **D-14** | Deshacer temporizado en transiciones irreversibles de drivers | **Daniel** (revisa decisión de diseño ya tomada) | 1 hallazgo | P3 |
| **D-15** | Cuestiones de proceso y contradicciones de dominio | **Daniel** (i, ii) · **Janeth** (iii) | Una ronda 2 de auditoría, y la vigencia de `divoc-adn/` | P3 |

**Nota de conteo.** La reconciliación afirma en su sección 6 haber deduplicado las escalaciones "en 13", pero enumera **15** fichas (D-01 a D-15). Este documento recoge las 15. No se detectó ninguna duplicada: el número 13 del texto parece anterior a la incorporación de D-14 y D-15.

### Quién tiene que estar en la conversación

| Requieren a Janeth o al cliente | Son decisión técnica de Daniel, sin nadie más |
|---|---|
| **D-01** paleta de marca · **D-02** tipografía de marca · **D-09** qué número se publica y quién lo atiende · **D-10** aviso de privacidad y las cifras/SLA publicados · **D-11** presupuesto de tiles · **D-12** tramos de antigüedad · **D-08** alcance contractual de offline · **D-15 (iii)** quién registra el cobro | **D-06** preset y primitivas · **D-03** TanStack Query · **D-04** React Hook Form · **D-05** uno o dos temas oscuros · **D-07** segmentación de `shared-types` · **D-13** tooling de auditoría · **D-14** deshacer en drivers · **D-15 (i, ii)** rango de IDs y plataforma de flota |

Las tres que la reconciliación señala como conversación **inevitable** con Janeth, por orden de riesgo real: el **aviso de privacidad** (D-10), las **cifras y el SLA publicados** (D-10), y **quién registra el cobro** (D-15 iii), que es una contradicción entre `project-overview.md:54-55` y lo que `CobroDirecto` hace hoy en la app del chofer.

---

# Fichas de decisión

## D-06 · Alcance y autorización del preset compartido y de `@divoc/ui/primitives`

| Tema | Apps involucradas | Por qué no es autónomo | Opciones | Recomendación (si aplica) |
|---|---|---|---|---|
| Crear `packages/ui-tokens` (`@divoc/ui-tokens`) como preset de Tailwind compartido, y partir `packages/ui` en `primitives` y `back-office` | Las 5 + `packages/ui` | Es esfuerzo L, crea un paquete nuevo en el workspace y **cambia el contrato de un paquete que ya consumen tres apps**. No es un fix: es una inversión estructural, y como tal no la puede iniciar un agente | (a) Aprobar la sección 4 completa de la reconciliación y ejecutar en el orden de su 4.6; (b) aprobar sólo los pasos 1–3 (tokens, colisiones, `opacity`/`spacing.safe`) y aplazar las primitivas; (c) no hacerlo y corregir app por app | **(a), o como mínimo (b).** El argumento no es de elegancia sino de aritmética: los pasos 1–6 de la sección 4.6 **no requieren ninguna otra decisión pendiente** y cierran la mayor parte de los P1 de accesibilidad de las cinco apps a la vez. La opción (c) significa aplicar la misma corrección de contraste, de foco y de etiquetado cinco veces, y volver a aplicarla en la sexta app — con seis años de soporte comprometido y una migración a homelab por delante |

**Trabajo bloqueado.** Las Olas 1, 2 y 4 completas del backlog. Formalmente sólo 3 filas la citan (UX-081, UX-131, UX-227), pero la corrección **duradera** de los lotes L-02 (21), L-06 (16), L-16 (14), L-13 (10), L-25 (11), L-08 (8), L-09 (8), L-15 (7), L-07 (5), L-18 (5), L-04 (4), L-03 (3), L-05 (3) y L-19 (2) —**117 hallazgos**— pasa por esta capa. Sin ella todos son ejecutables igual, pero uno por uno, en cinco repos, y sin ninguna garantía de que el defecto no vuelva.

**Qué se puede hacer mientras tanto.** Todos los quick wins de la Ola 0. Ninguno depende de esta decisión; simplemente no quedan protegidos contra la reincidencia.

---

## D-03 · Adopción de TanStack Query para server state

| Tema | Apps involucradas | Por qué no es autónomo | Opciones | Recomendación (si aplica) |
|---|---|---|---|---|
| Instalar `@tanstack/react-query` (MIT) y migrar el fetching de las cinco apps | Las 5 | Instalar una dependencia nueva requiere autorización explícita (`CLAUDE.md`, regla de dependencias/licencias) y afecta la arquitectura de fetching de las cinco apps. Agravante: `code-standards.md:66` **ya la exige**, así que la opción (c) equivale a derogar el estándar propio del proyecto | (a) Adoptar y migrar por prioridad: `divoc-passenger` y `divoc-drivers` primero (peor entorno de red), luego `midivoc-client` y `divoc-ops`; (b) mantener `useEffect` + `fetch` y aplicar la regla R-27 sólo con disciplina; (c) statu quo y corregir `code-standards.md:66` para que refleje la práctica real | **(a). Es la recomendación más firme de toda la auditoría, y la reconciliación la sostiene con evidencia, no con preferencia.** Cierra estructuralmente SIS-05 —los siete hallazgos donde un fallo de red se le presenta al usuario como una afirmación positiva falsa, incluidos "$0.00 vencido · Sin vencimientos" a un cliente corporativo de cobranza y "Sin viajes por hoy · Disfruta tu día libre" a un chofer que sí tiene servicios asignados—. Cierra UX-150, UX-152 y UX-187 de una vez según la auditoría 04. Y aporta reintento, backoff y `refetchOnReconnect`, que según la auditoría 05 es **el 60% del valor percibido** del requisito "offline-tolerant" ya comprometido en `project-overview.md:143`. Es MIT, sin lock-in de estilos, y ya está en el estándar escrito del propio proyecto. La opción (b) es defendible, pero **la disciplina no escala a seis años de soporte**: SIS-05 existe precisamente porque omitir el estado `error` no rompe nada visible en desarrollo |

**Trabajo bloqueado.** El cierre **estructural** de L-01 (17 hallazgos, 1 Critical y 8 High). La regla R-27 —"vacío" y "error" son estados distintos y ninguna vista puede colapsarlos— se puede aplicar hoy sin esta decisión; lo que queda bloqueado es que deje de depender de que nadie se olvide. También acelera L-26 (7) y L-27 (4), y reduce el alcance real de D-08.

**Consecuencia de negocio si se aplaza.** Es la única familia de defectos de toda la auditoría con consecuencia directa de negocio: un portal de cobranza que le dice a un cliente que no debe nada, y una app de choferes que le dice a un operador que no tiene trabajo.

---

## D-04 · React Hook Form + Zod resolver, o corregir el estándar

| Tema | Apps involucradas | Por qué no es autónomo | Opciones | Recomendación (si aplica) |
|---|---|---|---|---|
| Instalar `react-hook-form` y `@hookform/resolvers` (ambas MIT) y migrar ~15 formularios, o corregir `code-standards.md:69` | Las 5 | Dos dependencias nuevas más una migración amplia. Y un dato que pesa: **las cinco auditorías recomendaron direcciones distintas**, lo que confirma que no hay respuesta obvia | (a) Adoptar RHF + `zodResolver` y migrar por prioridad; (b) generalizar el patrón `safeParse` que **ya funciona bien** en `apps/divoc-ops/src/pages/Reservaciones.tsx:781` y corregir `code-standards.md:69` para que describa esa práctica; (c) statu quo sin registro | **Lo primero: separar esta decisión de D-03.** Las cinco auditorías trataron "RHF + Zod + TanStack" como un paquete y no lo es; la evidencia a favor de TanStack es mucho más fuerte que la de RHF. Recomendación concreta: **camino escalonado.** Adoptar RHF **sólo** en los tres formularios donde el costo del defecto es alto y el esquema Zod ya existe —`CobroDirecto` de drivers (maneja dinero, `driverCollectPaymentSchema` ya disponible, y hoy acepta propina negativa), `Reservar` de `cdivoc-web` (UX-001: el envío falla en silencio en el único punto de conversión del sitio) y `ChangeRequestForm` de passenger— y adoptar (b) para el resto. La opción (c) no es aceptable en ningún escenario: **N-03 exige que el documento deje de afirmar algo que el 100% del código no hace** |

**Trabajo bloqueado.** L-17 (23 hallazgos, 1 Critical y 11 High) en su forma completa. Dos piezas de ese lote **no** están bloqueadas y conviene hacerlas ya: el mapeo de claves Zod de UX-001 (hoy cualquier fallo de validación del formulario público detiene el envío sin mostrar ningún mensaje) y el foco/scroll al primer campo inválido.

**Interacción.** Si se adopta (a), el peso de `zod` en el bundle de `divoc-drivers` (UX-238, 82.67 kB) deja de ser peso muerto y la urgencia de D-07 baja.

---

## D-01 · Paleta de marca definitiva y variante accesible del dorado

| Tema | Apps involucradas | Por qué no es autónomo | Opciones | Recomendación (si aplica) |
|---|---|---|---|---|
| Fijar los valores cromáticos de marca y definir un `accent-text` accesible para texto dorado sobre superficie clara | cdivoc-web, ops, midivoc (y las 5 vía preset) | Elegir valores cromáticos de marca es decisión del cliente. `ui-context.md:15-17` lo marca ⚠️ PENDING desde el inicio del proyecto, y el manual de marca real que Daniel compartió propone una paleta distinta de la implementada | (a) Ratificar el placeholder navy/dorado y definir además un `accent-text` oscurecido para texto sobre claro (la auditoría 03 propone `#7A6428`, ≈5.7:1 verificado); (b) adoptar la paleta del manual de marca (Gris `#616060`, Azul 1 `#0084A3`, Azul 2 `#004D78`) y rehacer los tokens; (c) esperar la definición con Janeth y no tocar valores | **Sin recomendación cromática: es de Daniel y de Janeth.** Lo que sí se recomienda con firmeza es **desacoplar la regla del valor.** La regla estructural de R-03 —el dorado nunca es color de texto sobre superficie clara— se aplica hoy sin esperar nada, usando navy o `slate-600`+ para ese texto, y cierra los tres hallazgos de mayor severidad de esa familia (UX-012, UX-060 y UX-109, este último Critical). Dato relevante para la decisión: **si eventualmente se adopta la paleta del manual, el problema del dorado que incumple AA desaparece por sustitución**, porque esa paleta no tiene dorado |

**Trabajo bloqueado.** Sólo **1 fila** del backlog (UX-026). Lo que realmente queda pendiente son los **valores finales** de los primitivos de marca del preset — y ése es justamente el argumento para construir el preset **antes** de decidir la marca y no después: hoy un cambio de paleta toca cinco `tailwind.config.ts` más los hex literales dispersos por cinco `index.css`; con el preset toca un archivo.

---

## D-02 · Tipografía: Playfair Display, Inter, o las familias del manual de marca

| Tema | Apps involucradas | Por qué no es autónomo | Opciones | Recomendación (si aplica) |
|---|---|---|---|---|
| Decidir la familia de display del ecosistema | cdivoc-web, ops, midivoc, passenger (4 de 5) | Es identidad de marca, no un bug. Playfair está en el título de **toda** página, modal y drawer de `divoc-ops` (15 usos) y en todos los encabezados de `cdivoc-web` (18 usos): retirarla cambia el aspecto de dos apps completas. Y el manual de marca real nombra dos familias que **no son ninguna de las dos en disputa** | (a) Retirar Playfair y usar Inter 700, alineado con `ui-context.md:33-35,86-91` y con el criterio ya escrito para drivoc (*"este es un tool, no un sitio de marketing"*); (b) conservarla y documentar la excepción por app; (c) evaluar `Adam.CG Pro` + `Nova Regular` del manual de marca; (d) esperar la definición de marca | Deduplica **cuatro** escalaciones (01#2, 02-Playfair, 03#5, 04#4). Lectura de la reconciliación: **(b) es la opción más débil**, porque hoy Playfair se carga completa en `midivoc-client` para 4 usos y en `divoc-passenger` para 2, todos el wordmark "DIVOC" — eso no justifica dos pesos de fuente en la ruta crítica. Un criterio limpio y defendible sería **serif sólo en superficies de marketing (`cdivoc.com`), Inter en las cuatro herramientas**. Pero es una decisión de identidad y la reconciliación explícitamente no la toma |

**Trabajo bloqueado.** L-23 (4 hallazgos), la corrección N-04 a `ui-context.md`, y —junto con D-05— la redacción de las secciones faltantes de `ui-context.md` para `midivoc.com` y `pasajero.cdivoc.com` (N-13, UX-124).

**Qué NO bloquea.** El autohospedaje de fuentes (L-10, 5 hallazgos) es independiente de qué familia se decida y se puede hacer ya. Es un cambio de cinco archivos que además cierra la dependencia de la CDN de Google contra el compromiso de portabilidad a homelab, y deja de filtrar a un tercero el `Referer` con el token de acceso de 64 caracteres del viaje del pasajero.

---

## D-05 · ¿Un tema oscuro o dos? Y ratificación de `divoc-blue` y de la paleta de estados del pasajero

| Tema | Apps involucradas | Por qué no es autónomo | Opciones | Recomendación (si aplica) |
|---|---|---|---|---|
| Ratificar o converger los dos temas oscuros existentes, y decidir el estatus de `divoc-blue #70A7FF` y de la paleta de estados de cara al pasajero | passenger, drivers | `ui-context.md` documenta el tema de drivoc (carbón `#0c0e14`) y **no documenta el del pasajero** (azul-marino `#07111C`). Con sólo dos apps oscuras no hay patrón mayoritario que aplicar. `divoc-blue` no existe en ninguna otra app ni fue autorizado en ningún documento | (a) Ratificar **dos** temas oscuros con personalidad propia y documentar el del pasajero tal como está; (b) converger a un solo tema oscuro compartido; (c) converger sólo las superficies y conservar acentos propios | Merge de las escalaciones 04#1, 04#2, 04#3 y del conflicto R-06. Lectura honesta de la reconciliación: **los dos temas parecen deliberados** —la auditoría 04 aporta evidencia sólida (escala de superficies propia, `boxShadow` derivado de `divoc-blue`, `color-scheme: dark`, filtro de tiles) y `divoc-passenger` es, en ejecución, la mejor app del ecosistema— **pero no hay certeza sin Daniel, y la reconciliación prefirió decirlo así antes que fabricarla.** Si se elige (a), la única condición técnica es que los nombres de token no colisionen, y eso ya está resuelto en R-01/R-02 **sin cambiar un solo color en pantalla**. Sobre la paleta de estados del pasajero: se recomienda conservarla —el pasajero no necesita el código cromático de la mesa de control— y **documentarla como excepción intencional**, que es lo único que falta |

**Trabajo bloqueado.** 3 filas (UX-124, UX-176, UX-177) y la documentación de dos de las cinco apps (N-13). El resto de L-06 y de L-13 avanza sin esta decisión.

---

## D-13 · Herramienta de accesibilidad/performance automatizada

| Tema | Apps involucradas | Por qué no es autónomo | Opciones | Recomendación (si aplica) |
|---|---|---|---|---|
| Instalar una herramienta de verificación automatizada de accesibilidad y performance | Las 5 | Ya abierta en `00-metodologia.md:114` y sigue pendiente. Instalar una dependencia requiere autorización explícita de Daniel | (a) Mantener el análisis manual/estático; (b) `@axe-core/cli` (MIT) como devDependency de raíz; (c) `pa11y` (MIT) como alternativa más simple | **(b), y con un argumento que produjo la propia reconciliación:** `border-white/8` (UX-220, Critical) y `bg-divoc-gold/8` (que **ninguna de las cinco auditorías reportó**) son clases que **no generan CSS**. Cinco agentes leyendo código a fondo detectaron una de las dos; una compilación automatizada detecta ambas en segundos. Segundo argumento, más duro: el ítem **"LCP < 2.5s" del Hito 3 no se puede cerrar con análisis estático** — hoy no existe forma de dar por verificado ese punto del checklist |

**Trabajo bloqueado.** La verificación —no la corrección— del ítem de performance del Hito 3, y la red de seguridad contra la reincidencia de SIS-04. También condiciona si tiene sentido una ronda 2 de auditoría.

---

## D-09 · Canal de contacto visible para pasajeros, choferes y clientes

| Tema | Apps involucradas | Por qué no es autónomo | Opciones | Recomendación (si aplica) |
|---|---|---|---|---|
| Publicar un medio de contacto real en las superficies que hoy instruyen contactar a alguien | passenger, drivers, midivoc, cdivoc-web | Requiere que **Janeth defina qué número se publica y quién lo atiende**. No es un cambio de UI: es una decisión de operación con implicación directa de carga de trabajo sobre el equipo | (a) Un número/WhatsApp de operación único, publicado en las cuatro superficies; (b) canales distintos por audiencia (pasajero, chofer, cliente corporativo); (c) sólo en las superficies autenticadas | Deduplica 04#7, UX-105, UX-204 y UX-006. Hoy hay cuatro pantallas que **instruyen contactar a alguien sin ofrecer ningún medio para hacerlo**: "Contacte a su coordinador de servicios" a un pasajero externo con el enlace roto y sin alternativa; "Contacte a Control antes de continuar" a un chofer en la pantalla de cobro; "contacte a su ejecutivo DIVOC" a un cliente corporativo. Se recomienda **(a)** por simplicidad operativa. El caso del pasajero es el más urgente: **es la única app del ecosistema sin ninguna ruta de soporte** |

**Trabajo bloqueado.** L-22 (4 hallazgos). Todos de esfuerzo XS/S una vez exista el dato.

---

## D-10 · Contenido legal y afirmaciones comerciales publicadas

| Tema | Apps involucradas | Por qué no es autónomo | Opciones | Recomendación (si aplica) |
|---|---|---|---|---|
| Aviso de privacidad, cifras y SLA publicados, y assets de marca faltantes | cdivoc-web | Requiere un documento legal y la confirmación de Janeth sobre cifras y compromisos de servicio. No se redacta desde ingeniería | Aviso de privacidad: redactarlo y publicarlo. Cifras y SLA: confirmar o retirar. Assets: producir `og-image.jpg`, favicon y fotos de flotilla, o rediseñar sin espacio de imagen | Deduplica 01#3, 01#4 y 01#5. **El aviso de privacidad es el de mayor riesgo real de los tres y no depende del brand kit:** el formulario público recaba nombre, teléfono, correo, empresa y ubicaciones, y su pie afirma *"Al enviar acepta nuestro aviso de privacidad"* — un documento que **no existe en ninguna parte de la app** (exposición LFPDPPP). Las cifras publicadas sin fuente verificable son *"confirmación en menos de 30 minutos"*, *"11 operadores"*, *"14 unidades"* y *"98% clientes satisfechos"*; las de flota y personal quedarán desfasadas conforme crezca la operación, así que además conviene centralizarlas o alimentarlas del backend |

**Trabajo bloqueado.** L-21 (4 hallazgos). Una parte es autónoma y conviene separarla: la limpieza de las reglas muertas de `manualChunks` de UX-044 no depende de nadie.

---

## D-07 · Segmentación de `@divoc/shared-types`

| Tema | Apps involucradas | Por qué no es autónomo | Opciones | Recomendación (si aplica) |
|---|---|---|---|---|
| Partir el barril único de ~1,512 líneas en export paths | Las 5 + la API | Cambia la API de importación de un paquete consumido por las cinco apps **y por el backend** | (a) Export paths (`@divoc/shared-types/public`, `/labels`, `/schemas`); (b) dejarlo como está | Deduplica 01#7 y UX-238. Se recomienda **(a)** con prioridad media. Además del peso, hoy el bundle **público** de `cdivoc.com` contiene literales del modelo de negocio interno (`creditLimit`, `budgetAmount`, `dispositionHours`, `folio`, `no_show`): es peso y además superficie de información. Si se aprueba D-04, el peso de `zod` en `divoc-drivers` deja de ser peso muerto y la urgencia baja |

**Trabajo bloqueado.** L-12 (2 hallazgos, ambos de esfuerzo M).

---

## D-11 · Proveedor de tiles del mapa

| Tema | Apps involucradas | Por qué no es autónomo | Opciones | Recomendación (si aplica) |
|---|---|---|---|---|
| Salir de `tile.openstreetmap.org`, cuyo Tile Usage Policy excluye aplicaciones en producción | passenger, ops | Implica elegir proveedor con licencia compatible y, si es de pago, costo recurrente y credenciales. Toca contrato y presupuesto, no sólo código | (a) Proveedor de pago con estilo oscuro nativo (resuelve además el filtro CSS costoso de UX-194); (b) proveedor gratuito con licencia apta; (c) statu quo asumiendo el riesgo | Escalación 04#6. El riesgo no es teórico: **si se aplica bloqueo, Leaflet no muestra ningún error** y el pasajero ve un rectángulo gris sin explicación, en la única app donde el mapa es la mitad de la pantalla |

**Trabajo bloqueado.** 2 de los 5 hallazgos de L-24. Los otros tres —nombre accesible del mapa, atribución legible (que además es requisito de licencia) y salida a la app de mapas del teléfono— son autónomos.

---

## D-08 · Alcance real de "offline-tolerant" en drivers

| Tema | Apps involucradas | Por qué no es autónomo | Opciones | Recomendación (si aplica) |
|---|---|---|---|---|
| Definir qué significa exactamente el requisito "offline-tolerant" ya comprometido | drivers | `project-overview.md:143` lo exige y hoy **no existe nada**: sin service worker, sin manifest, sin cola de acciones, sin indicador de conexión. Cumplirlo de verdad implica idempotencia y resolución de conflictos en la API. Es esfuerzo L con implicación contractual | (a) Dentro de Fase 2 tal como se comprometió; (b) Change Order; (c) alcance reducido: indicador de conexión + reintento manual + `Idempotency-Key` en el cobro | Escalación 05#2. **Decidir D-03 primero y luego reevaluar:** si se aprueba TanStack Query, el reintento automático y `refetchOnReconnect` llegan gratis, y eso es el 60% del valor percibido. Probablemente quede pendiente bastante menos de lo que parece hoy. Relacionado: UX-230, donde un fallo de red a mitad del envío del cobro deja al chofer sin saber si el pago se registró, y sin clave de idempotencia un reintento puede duplicarlo |

**Trabajo bloqueado.** 2 hallazgos (UX-236 esfuerzo L, UX-240 esfuerzo S).

---

## D-12 · Antigüedad de saldos por buckets

| Tema | Apps involucradas | Por qué no es autónomo | Opciones | Recomendación (si aplica) |
|---|---|---|---|---|
| Definir los tramos de antigüedad de saldos del estado de cuenta | midivoc | `project-overview.md` pide el aging "prominente" pero **no define los tramos**; los buckets estándar son convención contable que debe confirmar Janeth, y probablemente requiere cambio en `/client/me/statement` | (a) Buckets estándar (corriente / 1-30 / 31-60 / 61-90 / +90); (b) definición propia con Janeth; (c) fuera de alcance del Hito 3 | Escalación 03#6. Posible alcance de Change Order. Se relaciona con el diagnóstico de integración contable ya abierto |

**Trabajo bloqueado.** 1 hallazgo (UX-104, esfuerzo M) más el cambio de API asociado.

---

## D-14 · Deshacer temporizado en transiciones irreversibles de drivers

| Tema | Apps involucradas | Por qué no es autónomo | Opciones | Recomendación (si aplica) |
|---|---|---|---|---|
| Introducir o no un "Deshacer" en las transiciones de estado irreversibles | drivers | Toca una decisión de diseño **ya tomada y documentada**: `project-overview.md:200` establece sin diálogos de confirmación, priorizando velocidad. Revertirla no es autónomo | (a) Statu quo; (b) "Deshacer" de 5 s sólo en transiciones irreversibles; (c) mayor separación visual entre los dos botones `min-h-14` que hoy están a 8 px | Escalación 05#1. La auditoría 05 respeta la decisión original y propone **(b)** porque preserva la velocidad y sólo actúa cuando el chofer nota el error. La reconciliación comparte ese criterio pero no lo aplica por sí sola |

**Trabajo bloqueado.** 1 hallazgo (UX-203, esfuerzo M).

---

## D-15 · Cuestiones de proceso y contradicciones de dominio

| Tema | Apps involucradas | Por qué no es autónomo | Opciones | Recomendación (si aplica) |
|---|---|---|---|---|
| (i) `divoc-ops` **agotó su rango de IDs** (UX-050–UX-099, 50 hallazgos): una ronda 2 no tiene IDs disponibles bajo `00-metodologia.md:96-104`. (ii) La plataforma real de la flota (iOS vs Android) determina si la safe-area de drivers es High o Low. (iii) Dos contradicciones de dominio abiertas que dejan `divoc-adn/` desactualizado: **quién registra el cobro** (`project-overview.md:54-55` contra lo que `CobroDirecto` hace hoy) y el estado **`at_point`**, que existe en código y no en la máquina de estados documentada | ops, drivers, `divoc-adn/` | (i) y (ii) son asignaciones que sólo Daniel puede hacer. **(iii) no es una decisión de ingeniería: es una pregunta sobre cómo opera realmente el negocio**, y la respuesta la tiene Janeth | (i) Asignar un bloque secundario de IDs antes de una ronda 2; (ii) confirmar la plataforma con la operación; (iii) alinear `divoc-adn/` con la realidad, o alinear el código con `divoc-adn/` | Se recomienda asignar el bloque secundario **antes** de una ronda 2, y tratar (iii) en la misma pasada de actualización de `divoc-adn/` que las 15 correcciones N-01…N-15. **Sobre (iii), con franqueza:** que el documento de producto diga una cosa sobre quién registra el cobro y la app del chofer haga otra es más grave que cualquier hallazgo de interfaz de esta auditoría, porque afecta a dinero y a la bitácora inmutable. Fuera del alcance de una auditoría de UI/UX, pero no se puede dejar sin registrar |

**Trabajo bloqueado.** Una eventual ronda 2 de auditoría, y la vigencia de `divoc-adn/` como fuente de verdad.

---

## Escalaciones de origen que no llegaron a esta lista

Registrado para que la trazabilidad sea completa:

- **Cinco escalaciones de las auditorías originales se resolvieron de forma autónoma** en la Bitácora de Resolución y ya no requieren tiempo de Daniel: la escala neutra `gray`/`slate` (03#4 → R-12), el token `divoc-electric` (03#3 → R-21), la tabla de status badges (02 → R-04), la contradicción light/dark de divochub (02 → R-08) y el contrato tokens-contra-variables-CSS (03#4-bis → R-17). El razonamiento de cada una es auditable en `06-reconciliacion-sistema-diseno.md:99-129`.
- **Una escalación de la auditoría 04 no aparece en la lista consolidada:** 04#5, el seguimiento GPS del vehículo para el pasajero (UX-154). El badge "En vivo" y el mapa insinúan una capacidad que no existe. La reconciliación no la recogió, probablemente porque `project-overview.md:112-115` marca esa extensión como **fuera de los criterios de aceptación del Hito 3**. En el backlog UX-154 figura como `Autónoma` porque existe una salida que no requiere decisión —bajar la promesa del copy, esfuerzo XS—; la otra salida, exponer la posición del vehículo al namespace `/passenger`, es esfuerzo L con implicaciones de privacidad del conductor y probablemente de Change Order. **Si Daniel prefiere no cerrarla por copy, esto vuelve a ser una decisión y debe registrarse como tal.**

---

## Correcciones a los documentos normativos

Las 15 correcciones propuestas a `divoc-adn/ui-context.md` y `divoc-adn/code-standards.md` (N-01 … N-15) están en `06-reconciliacion-sistema-diseno.md:405-421` y **no se han aplicado**. Varias de ellas dependen de las decisiones de este documento (N-03 de D-03/D-04, N-04 de D-02, N-13 de D-02 y D-05); el resto se puede aplicar en cuanto Daniel las apruebe.

Dos merecen mención aquí porque son la clase de defecto que hace que un documento normativo pierda autoridad: **N-01**, la tabla de "Status colors" de `ui-context.md:74-84`, que prescribe combinaciones que rinden entre 1.67:1 y 2.77:1 sobre el fondo blanco que el mismo documento exige — es decir, **no puede implementarse sin incumplir AA**; y **N-06**, el `--text-muted #64748b` que el mismo documento fija para el tema oscuro de `drivoc.com` y que rinde 3.70:1 sobre la superficie que ese documento también fija. Ninguna de las cinco auditorías detectó la segunda.

---

*Documento generado el 2026-08-05 sobre el commit `786f436`, rama `audit/divoc-production-readiness`. Consolida y reordena la sección 6 de `docs/auditoria-divoc/ui-ux/06-reconciliacion-sistema-diseno.md`. **Ninguna de estas quince decisiones está tomada, y ninguna línea de este documento autoriza implementación.** El siguiente paso está descrito en `18-auditoria-ui-ux-resumen.md`.*
