# 00 - Metodologia de auditoria UI/UX

Fecha: 2026-08-05.
Rama: `audit/divoc-production-readiness`.

## 1. Proposito y alcance

Esta es una auditoria de diseno UI/UX, complementaria a la auditoria de produccion (backend/infraestructura) que ya existe en `docs/auditoria-divoc/`. No repite hallazgos de esa auditoria (seguridad, datos, backups, CI/CD); se enfoca exclusivamente en experiencia de usuario, accesibilidad, consistencia visual y calidad de interfaz de los 5 frontends del ecosistema:

- `apps/cdivoc-web` — landing publica.
- `apps/divoc-ops` — back-office (operacion interna).
- `apps/midivoc-client` — portal corporativo B2B.
- `apps/divoc-passenger` — rastreo de viaje sin login.
- `apps/divoc-drivers` — app de choferes.

Cinco agentes independientes trabajan en paralelo, uno por app, cada uno produciendo su propio documento (`01-cdivoc-web.md` ... `05-divoc-drivers.md`). Este documento fija las reglas comunes -dimensiones, severidad, esfuerzo, IDs, formato de salida- para que los 5 resultados sean comparables y se puedan reconciliar en una Fase 2 posterior sin reescritura.

## 2. Dimensiones de evaluacion

Cada auditoria por app debe cubrir exactamente estas 9 dimensiones, en este orden. No agregar dimensiones nuevas ni renumerar; si una dimension no aplica a una app, se documenta como tal (ver seccion 2.4) en vez de omitirse.

### 2.1 Evaluacion heuristica (10 heuristicas de Nielsen Norman)

1. Visibilidad del estado del sistema.
2. Correspondencia entre el sistema y el mundo real.
3. Control y libertad del usuario.
4. Consistencia y estandares.
5. Prevencion de errores.
6. Reconocimiento antes que recuerdo.
7. Flexibilidad y eficiencia de uso.
8. Diseno estetico y minimalista.
9. Ayudar a reconocer, diagnosticar y recuperarse de errores.
10. Ayuda y documentacion.

### 2.2 Accesibilidad WCAG 2.1 AA

- **Contraste de color**: calculado manualmente a partir de los tokens hex definidos en cada app (no hay axe-core/Lighthouse/Playwright instalados en el repo, ver seccion 6). Reportar el ratio calculado contra el minimo AA (4.5:1 texto normal, 3:1 texto grande/iconografia).
- **Tamano de zonas tactiles**: minimo 44x44px. Critico en `divoc-drivers` por su diseno "una mano, una tarea".
- **HTML semantico / ARIA**: uso correcto de landmarks, roles, labels, `alt`.
- **Navegacion por teclado**: orden de foco, estados `:focus-visible`, trampas de foco en modales.

### 2.3 Consistencia responsive/layout

Breakpoints realmente usados en el codigo (`sm:`, `md:`, `lg:`, `xl:`, valores custom en `tailwind.config.ts`) contra los defaults de Tailwind. Senalar breakpoints custom no documentados y layouts que rompen entre breakpoints.

### 2.4 Consistencia visual contra `divoc-adn/ui-context.md`

Comparar tokens, tipografia, espaciado e iconografia usados en el codigo contra lo definido en `divoc-adn/ui-context.md`. Para `midivoc-client` y `divoc-passenger`, marcar explicitamente **"sin cobertura en ui-context.md"** en vez de forzar una comparacion que no existe en la fuente de diseno.

### 2.5 Reutilizacion de componentes vs. duplicacion

Cruzar contra los exports actuales de `packages/ui/src/index.ts` (`@divoc/ui`). Senalar componentes reimplementados localmente que ya existen en el paquete compartido, y candidatos a extraer al paquete compartido.

### 2.6 UX de validacion de formularios

Patrones React Hook Form + Zod segun `divoc-adn/code-standards.md`: mensajes de error, validacion en tiempo real vs. al submit, feedback visual de campo invalido, prevencion de doble submit.

### 2.7 Estados de carga/error/vacio

Cobertura de estados `loading`, `error` y `empty` en vistas con datos asincronos: skeletons/spinners, mensajes de error accionables, empty states con siguiente paso claro.

### 2.8 Senales de performance

Tamano de bundle (via `vite build`), uso de lazy loading/code splitting, manejo de imagenes (formato, tamano, lazy loading de imagen). Analisis estatico, no hay Lighthouse instalado (ver seccion 6).

### 2.9 Consistencia de copy/tono

Verificar que se respeta el split intencional documentado en `divoc-adn/ui-context.md`: **"usted"** formal en `cdivoc-web`, `divoc-ops` y `midivoc-client`; **"tu"** informal en `divoc-drivers`. Este split es una decision de diseno deliberada -no marcarla como inconsistencia-. Si aparece, reportar unicamente desviaciones respecto al tono que le corresponde a cada app (p. ej. un "tu" suelto en `divoc-ops`, o un "usted" en `divoc-drivers`). `divoc-passenger` no tiene tono documentado en `ui-context.md`; evaluar consistencia interna únicamente.

## 3. Taxonomia de severidad

Se reutiliza la escala P1/P2/P3 ya establecida en `docs/auditoria-divoc/13-registro-defectos.md`. Cada hallazgo UX se clasifica primero en una escala de severidad de diseno (Critical/High/Medium/Low) y se mapea a P1/P2/P3 con esta tabla:

| Severidad (UX) | Definicion | Equivalente P1/P2/P3 |
|---|---|---|
| Critical | Bloquea o impide completar una tarea; riesgo de accesibilidad que excluye usuarios (contraste ilegible, zona tactil inoperable, flujo sin salida) | P1 |
| High | Genera error de usuario, confusion severa o abandono probable; no bloquea pero degrada la tarea principal | P1 |
| Medium | Friccion notoria, inconsistencia visible entre apps/vistas, o incumplimiento AA no critico | P2 |
| Low | Mejora cosmetica o de pulido; no afecta la capacidad de completar la tarea | P3 |

## 4. Escala de esfuerzo

Se reutiliza tal cual la escala de la columna "Estimacion" de `docs/auditoria-divoc/13-registro-defectos.md`:

| Esfuerzo | Referencia |
|---|---|
| XS | Cambio trivial, minutos, un archivo |
| S | Cambio acotado, horas, uno o pocos archivos |
| M | Cambio de alcance medio, puede tocar varios archivos o requerir coordinacion |
| L | Cambio grande, requiere diseno/planificacion adicional o toca multiples apps/paquetes |

## 5. Convencion de IDs de hallazgo

Prefijo `UX-###`, con bloques pre-reservados por app para que los 5 agentes paralelos no colisionen sin coordinacion en vivo. Cada agente usa unicamente su rango asignado, en orden ascendente, sin saltos innecesarios:

| App | Rango reservado |
|---|---|
| cdivoc-web | UX-001 a UX-049 |
| divoc-ops | UX-050 a UX-099 |
| midivoc-client | UX-100 a UX-149 |
| divoc-passenger | UX-150 a UX-199 |
| divoc-drivers | UX-200 a UX-249 |

Si un agente agota su rango, se detiene y lo reporta en su documento en vez de invadir el rango de otra app.

## 6. Nota de tooling

Verificado en esta sesion (Glob/Grep sobre `package.json` de la raiz y de cada app en `apps/*`): **no hay `axe-core`, `@axe-core/*`, `lighthouse`, `playwright`, `pa11y` ni `cypress` instalados en el repo**. Por lo tanto, en esta ronda el analisis de accesibilidad y de performance es manual/estatico por defecto: lectura de codigo, calculo manual de contraste desde tokens hex, y revision del output de `vite build` para tamano de bundle.

**Decision Needed**

| Tema | Apps involucradas | Por que no es autonomo | Opciones | Recomendacion (si aplica) |
|---|---|---|---|---|
| Herramienta de accesibilidad/performance automatizada | Las 5 apps frontend | Instalar una dependencia nueva no esta autorizado sin decision explicita de Daniel (regla de CLAUDE.md sobre dependencias/licencias); ademas afecta el setup de todas las apps por igual | (a) Mantener analisis manual/estatico en esta ronda; (b) agregar `@axe-core/cli` (MIT) como devDependency de raiz para chequeos automatizados en rondas futuras; (c) agregar `pa11y` (Lightweight, MIT) como alternativa mas simple sin navegador headless propio | Sin recomendacion forzada aqui; queda abierta para que Daniel decida antes de una ronda 2. Ningun agente debe instalar nada por su cuenta sin esta aprobacion. |

## 7. Plantilla de salida obligatoria por app

Cada documento `01-cdivoc-web.md` ... `05-divoc-drivers.md` debe seguir esta estructura:

```
# 0N - <app> - Auditoria UI/UX

## 1. Evaluacion heuristica
...(analisis narrativo breve por heuristica aplicable)...

| ID | Severidad | Hallazgo | Evidencia (archivo:linea) | Recomendacion | Esfuerzo |
|---|---|---|---|---|---|

## 2. Accesibilidad WCAG 2.1 AA
...

## 3. Consistencia responsive/layout
...

## 4. Consistencia visual contra ui-context.md
...

## 5. Reutilizacion de componentes vs. duplicacion
...

## 6. UX de validacion de formularios
...

## 7. Estados de carga/error/vacio
...

## 8. Senales de performance
...

## 9. Consistencia de copy/tono
...
```

Cada una de las 9 dimensiones (numeradas exactamente en ese orden, igual que la seccion 2 de este documento) cierra con una tabla de hallazgos con estas columnas exactas:

| ID | Severidad | Hallazgo | Evidencia (archivo:línea) | Recomendación | Esfuerzo |
|---|---|---|---|---|---|
| UX-001 | Medium | Ejemplo ilustrativo: boton primario usa `text-sm` (14px) por debajo del minimo tipografico definido en ui-context.md | `apps/cdivoc-web/src/components/Hero.tsx:42` | Ajustar a `text-base` (16px) segun escala tipografica del design system | XS |
| UX-002 | High | Ejemplo ilustrativo: input de telefono sin `aria-label` ni `<label>` asociado, lector de pantalla no anuncia el campo | `apps/midivoc-client/src/pages/Login.tsx:58` | Agregar `<label htmlFor>` visible o `aria-label` explicito | S |

Las filas de ejemplo de arriba son solo formato ilustrativo, **no son hallazgos reales**; cada agente reemplaza la tabla con sus hallazgos verificados en la app que le corresponde. Si una dimension no arroja hallazgos, la tabla se deja con encabezado y una fila `| — | — | Sin hallazgos | — | — | — |`.

## 8. Plantilla "Decision Needed" (Fase 2 - reconciliacion cross-app)

En la Fase 2 (posterior a esta), al reconciliar los 5 documentos, cualquier conflicto entre apps que no se pueda resolver de forma autonoma (p. ej. dos apps implementan el mismo patron de forma distinta y no hay una fuente de verdad clara en `divoc-adn/ui-context.md`) se documenta con este formato exacto:

| Tema | Apps involucradas | Por que no es autonomo | Opciones | Recomendación (si aplica) |
|---|---|---|---|---|
| ... | ... | ... | ... | ... |

