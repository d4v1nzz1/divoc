# B4.2 — Inventario y diseño del reparto de conceptos globales

Fecha: 2026-10-04. Base examinada: `dce1a71`. Rama: `docs/global-close-allocation-20261004`.
Estado actual: inventario/diagnóstico y matriz de referencia terminados; G01/G02 confirmadas; núcleo ordinario puro implementado. Adaptador de consulta y propuesta visibles para ordinario compatible sin espera cotizada; cobertura restante, persistencia e interfaz de guardado pendientes. Este documento no habilita cierres ni aprueba una política fiscal.

## Resultado del inventario

| Origen en código | Comportamiento comprobado | Consecuencia para B4.2 |
|---|---|---|
| `packages/shared-types/src/ordinary-quote-pricing.ts` | `ordinary-quote.v2` suma casetas, piso, mascotas y compras; distribuye internamente ese agregado por tarifa base. Reparte servicio por tarifa + extras + espera para determinar la base nocturna. Descuenta después del recargo y calcula IVA global. | Hay un reparto implícito para calcular, pero no una asignación persistida por concepto/tramo. No sustituir el total aceptado por sumas recalculadas independientemente. |
| `apps/divoc-api/src/services/service-quotes.service.ts`, constructor documental | Guarda `snapshot.totals.financialBreakdown`, versión, conceptos, descuento con tipo/valor/motivo/importe, servicio, horario e IVA. Las líneas conservan tarifa y espera de cada tramo. | Usar la cotización aceptada, no el borrador actual. La fotografía documental permite contrastar totales, pero no demuestra qué tramo consumió cada extra. |
| `apps/divoc-api/src/services/service-invoice.service.ts`, `buildInvoice` | Bloquea nuevos cierres cuando encuentra un global positivo en `financialBreakdown`. Proyecta ordinarios desde tarifa de línea + espera real y tasas del tramo. | Conservar el bloqueo hasta que la propuesta y el guardado consuman la misma distribución. Revisar también documentos antiguos sin desglose suficiente; ausencia de campo no demuestra ausencia de globales. |
| `apps/divoc-api/src/services/financial-close.service.ts` | El cierre ordinario deriva `adjustmentAmount = fare - quoteSubtotal - waitingAmount`. No recibe un descuento ordinario separado después del recargo. Foráneo tiene cálculo y desglose propios; consolidación conserva importes aprobados. | No convertir descuentos en tarifa negativa/ajuste genérico. Requiere un contrato explícito para el cálculo y su evidencia; preservar los adaptadores existentes. |
| `packages/db/prisma/schema.prisma`, `Service` y `ServiceQuoteLine` | Guarda importes finales y ajustes, sin un registro de reparto global ordinario por concepto y tramo. | Una diferencia en un cierre histórico no acredita qué extra/descuento se aplicó. Diseñar persistencia aditiva y trazable, sin backfill por inferencia. |
| Confirmación de `service-invoice.service.ts` | Versión revisada, clave de solicitud, transacción Serializable y auditoría del comando; cierres/cancelaciones atómicos. | El reparto debe entrar en versión y huella del comando, validarse dentro de la misma transacción y conservar el reintento exacto. |

La indicación actual del bloqueo propone distribuir globales mediante cierres individuales. El inventario demuestra que ese recorrido no ofrece representación suficiente del descuento ordinario: no debe recomendarse como solución general. Corregir esa indicación al entregar el diagnóstico visible, sin afirmar que ya existe un editor de reparto.

## Decisiones comerciales confirmadas

Daniel confirmó G01/G02 expresamente: «Confirmo ambas reglas.» (2026-10-04). Es una aprobación propia de este reparto, distinta de D09/D13. Rigen las dos propuestas de la tabla, con los controles y ejemplos del [contrato confirmado](CONFIRMED_GLOBAL_ALLOCATION_RULES.md); las alternativas consultadas no fueron elegidas.

| Decisión | Regla confirmada | Alternativa no elegida |
|---|---|---|
| G01 — Extras aceptados | Respetar destino expreso si existe evidencia. Para lo no asignado, proponer proporción por tarifa base de todos los tramos de la cotización aceptada, mostrando reparto antes de guardar. No trasladar automáticamente la parte cancelada a lo realizado. | Asignación manual obligatoria por concepto. |
| G02 — Descuento aceptado | Conservar el importe absoluto aceptado, incluso si nació como porcentaje; proponer reparto por subtotal cotizado antes del descuento. Extras posteriores aparte. Si depende de completar el servicio, revisar el acuerdo al terminar anticipadamente. | Revisar cada descuento manualmente antes del cierre. |

Un destino expreso propuesto no se presume a partir de texto libre, ni existe hoy un campo ordinario estructurado que garantice esa asignación. El diseño deberá agregar captura/evidencia suficiente. D06 remanentes y D03/D14/D15 contables mantienen su estado previo.

## Cuatro diferencias reproducibles

Prueba: `apps/divoc-api/src/services/global-close-allocation.characterization.test.ts`. Usa los calculadores reales; no introduce un motor alterno ni valida G01/G02.

| Caso | Cotización actual | Cálculo alternativo incorrecto para conciliarla | Diferencia |
|---|---|---|---|
| Tarifa 1,000; servicio 10%; horario 15%; descuento fijo 100; IVA 16% | Servicio 100; recargo 165; base después del descuento 1,165; IVA 186.40; total **1,351.40** | Restar 100 a la tarifa antes de cerrar genera **1,320.66** | **30.74**; cambia la base de servicio y horario. |
| Dos tarifas de 0.05; servicio 10%; IVA 16% | Servicio 0.01; IVA 0.01; total **0.12** | Dos cierres independientes de 0.05 suman **0.10** | **0.02** por truncamientos. |
| Dos tarifas de 0.04; sin servicio; IVA 16% | IVA 0.01; total **0.09** | Dos cierres independientes suman **0.08** | **0.01**; también ocurre sin globales. |
| Dos tarifas de 0.06, primera nocturna; casetas 0.01 + piso 0.01; sin servicio; IVA 16% | Reparto agregado de extras 0.01/0.01; base nocturna 0.07; recargo 0.01; total **0.17** | Repartir el residuo de cada concepto por separado asignaría 0.00/0.02; recalcular por tramo suma **0.15** | **0.02**; no basta conservar la suma de extras. |

Los valores pequeños aíslan el efecto de los centavos; no son datos de clientes. La discrepancia sin globales amplía la matriz de validación de B2.1: el ejemplo ordinario ya probado no demuestra igualdad para cualquier combinación de tramos.

## Contrato técnico propuesto, todavía sin implementar

1. **Origen fijo.** Identificar cotización aceptada, versión de cálculo, moneda, líneas y secuencia original. Obtener conceptos y totales de su snapshot. No reconstruir una cotización antigua usando tarifas/tasas/configuración actuales. Datos insuficientes, tasas incompatibles o versión desconocida requieren revisión, no ceros implícitos.
2. **Universo completo.** Preparar la distribución sobre todos los tramos cotizados, conservando identificadores de pendientes, realizados, cancelados y cierres previos. El corte sólo selecciona lo que se puede cerrar. Un orden distinto del listado o dos cortes sucesivos no deben cambiar a quién pertenece el centavo residual.
3. **Matriz de conceptos.** Conservar simultáneamente suma por concepto y suma por tramo. Para `ordinary-quote.v2`, respetar el reparto agregado de extras y servicio que determinó el horario cotizado. Distribuir conceptos por separado con el algoritmo actual no garantiza ambas sumas: el caso de 0.17/0.15 lo demuestra. Resolver esta matriz en centavos enteros con orden estable y documentar la regla residual antes de habilitarla.
4. **Magnitudes separadas.** Tarifa, espera, cada extra, servicio, horario, descuento, base gravable e IVA deben quedar distinguibles. El descuento no se suma a un subtotal de extras; resta después del horario. IVA y servicio globales también necesitan conciliación de centavos. Cualquier cambio manual de destino que altere una base/total aceptado exige mostrar esa diferencia y resolver el acuerdo; nunca ocultarla como redondeo.
5. **Cotizado frente a realizado.** La condición de conservación exacta del total aplica cuando todos los conceptos/tramos/tasas/horarios coinciden con lo aceptado. Espera real, extras posteriores, cancelaciones o acuerdos nuevos deben explicar cada diferencia. No forzar el total cotizado sobre una ejecución distinta ni volver a aplicar el descuento porcentual a cargos posteriores sin política aprobada.
6. **Persistencia aditiva.** Preparar una revisión de reparto ligada a cotización/itinerario, detalle por concepto/tramo y vínculo con cada cierre que lo consumió. Guardar importes cotizados, aplicados, pendientes o excluidos, motivo, autor y versión. No crear un segundo ledger de deuda: el movimiento financiero sigue entrando por cierres/cargos existentes. El schema y migración exactos se definen después de cerrar G01/G02.
7. **Validación del servidor.** No confiar en totales del cliente. Verificar identidad, moneda, precisión, sumas, elegibilidad, motivo, descuento máximo por tramo y no duplicidad. El descuento asignado no puede dejar base negativa. Un global distinto de cero sin pesos válidos queda sin propuesta y bloquea el cierre afectado.
8. **Concurrencia y auditoría.** Propuesta de lectura sin escrituras. Confirmación única con versión y clave idempotente; reservar/consumir reparto y cerrar dentro de una transacción. Cambio de cotización, alcance o revisión exige releer. Un cierre individual que compita debe encontrar la misma protección de consumo; no basta bloquear sólo INVOICE. No recalcular partes de cierres previos.
9. **Históricos y modalidades.** Cierres anteriores sin evidencia de reparto quedan en revisión explícita; no deducirlo de `adjustmentAmount`. Conservar snapshots y pagos existentes. Mantener fuera del primer alcance foráneos, consolidaciones, cortes con cortesías/tasas mixtas, monedas no compatibles y propinas pendientes hasta definir/adaptar sus reglas y pruebas.

El truncamiento y residuo al último peso positivo son comportamiento vigente de la cotización, no una nueva política universal. No cambiar silenciosamente a mayor residuo: puede modificar bases nocturnas y totales ya aceptados. Para documentos nuevos, cualquier cambio de algoritmo necesitaría versión nueva.

## Recorrido del operador propuesto

En **Realizado**, identificar globales de la cotización y conceptos pendientes de asignación. En **Importes**, mostrar por concepto el monto aceptado, tramo propuesto, cuánto entra en este corte y cuánto corresponde a otros tramos. El operador revisa el reparto y los motivos; cualquier parte sin resolver impide continuar. En **Confirmar**, congelar distribución y efectos junto con la revisión B4.1. Un reintento conserva exactamente esa decisión.

Los importes cotizados se muestran como referencia y no como otra deuda. El calendario, notas, facturas y pagos seguirán consumiendo los cargos resultantes; no sumar el registro de reparto al saldo de Cuenta. Las decisiones fiscales permanecen con contabilidad.

## Fases siguientes y criterios de salida

| Unidad | Entregable | Verificación necesaria | Estado |
|---|---|---|---|
| B4.2.a — Inventario | Orígenes, brechas y ejemplos reproducibles | Caracterización contra funciones actuales | Terminada en esta unidad |
| B4.2.b — Contrato | Resolver G01/G02; fijar matriz y regla residual; revisión visible del diagnóstico | Ejemplos íntegro/parcial/anticipado con importes por concepto/tramo | Definida y probada para ordinario v2 sin cambios; G01/G02 confirmadas y diagnóstico entregado |
| B4.2.c — Cálculo | Proyección versionada común para preview y cierre | Sumas exactas; cero/negativo inválido; descuento máximo; orden estable; subtotal/servicio/horario/IVA; variaciones reales explicadas | Parcial: núcleo y consulta desde cotización aceptada probados; espera positiva/evidencia y variaciones reales pendientes |
| B4.2.d — Guardado | Migración aditiva y consumo atómico del reparto | Dos cortes, cierre individual competidor, replay, conflicto, rollback, históricos intactos | Pendiente |
| B4.2.e — Interfaz | Revisar asignación y efectos en B4.1 | ADMIN/OPS/Coordinación sin ampliar permisos; móvil/escritorio; fallos de respuesta y lectura | Pendiente |
| B4.2.f — Conciliación | Cuenta, notas, facturas, anticipos y CxC consumen el mismo cierre | No duplicidad; anticipo cotizado intacto; cancelados sin traslado automático; evidencia integral | Pendiente |

Casos de aceptación por ejecutar además de los cuatro caracterizados: concepto con destino expreso; pesos desiguales y cero; descuento fijo/porcentual; base insuficiente; espera posterior; cuota cancelada; descuento condicionado; dos cierres parciales vs uno total; cierre previo sin evidencia; cambio de cotización; duplicación concurrente; moneda/modalidad incompatible; copias históricas invariantes. No se declaran aprobados por estar enumerados aquí.

## Evidencia y límites de esta unidad

- 15 pruebas aprobadas: cuatro nuevas de caracterización y once existentes de cotización ordinaria. Sin conexión ni escrituras a bases de negocio.
- Typecheck global aprobado. `pnpm lint` ejecutado: los paquetes no tienen scripts de lint. Preview API/OPS/PostgreSQL activos y salud HTTP 200. Sin reconstruir imágenes: esta unidad sólo agrega pruebas y documentos.
- Se añadieron pruebas y documentación; no se modificaron calculadores, contratos API, schema, interfaz ni imágenes de ejecución.
- El cierre guiado B4.1 permanece en localhost. No se habilitó reparto ni se corrigió aún el mensaje del bloqueo; es parte del próximo cambio de interfaz.
- B4.2 sigue en curso. Esta evidencia no equivale a aceptación operativa, validación fiscal ni despliegue productivo.

## Actualización posterior — Diagnóstico visible de globales

El diagnóstico ya está implementado y probado localmente en la rama
`feat/quoted-global-diagnostic-20261004`, base `0e1e894`; API/shared `f844e50`.
Muestra conceptos aceptados y datos no verificables, reconoce descuento legado
y elimina la guía de repartir mediante ajustes individuales. No implementa reparto.
69 pruebas y 66 recorridos aprobados; tipos, Docker y localhost verificados.
Ver documento técnico `docs/QUOTED_GLOBAL_DIAGNOSTIC.md` y reporte raíz
`docs/IMPLEMENTACION_DIAGNOSTICO_GLOBALES_B4.md`. B4.2.b permanece parcial por
matriz de centavos; G01/G02 fueron confirmadas posteriormente según el contrato enlazado. Las fases de cálculo/guardado/reparto siguen pendientes.

## Avance — Matriz y núcleo ordinario

[Algoritmo, casos y límites](ORDINARY_QUOTE_ALLOCATION.md). Reparto versionado puro implementado,
27 pruebas aprobadas con 240 combinaciones internas. Conserva residuos v2 en
extras/servicio; usa mayor fracción sólo para importes por tramo nuevos de
horario/descuento/IVA. No reescribe cotizaciones. Siguiente: adaptador de snapshot
aceptado y consulta de propuesta, antes de habilitar revisión/guardado.

## Avance — Consulta desde documento aceptado

[Implementación y límites](ACCEPTED_ALLOCATION_PREVIEW.md): propuesta completa compatible o motivo de
indisponibilidad, con cotejo de documento/líneas/importes y desglose visible.
93 pruebas y 78 recorridos aprobados. Cotización ordinaria v2 MXN sin espera
cotizada positiva; no se infiere evidencia por tramo ni se habilita guardado.
