# B4.2 — Matriz de centavos y primer calculador ordinario

Rama `feat/ordinary-quote-allocation-20261004`, base `6890a61`.
Implementación: `packages/shared-types/src/ordinary-quote-allocation.ts`.
Versión del reparto: `ordinary-quote-allocation.v1`.

## Alcance implementado

Función pura para proponer un reparto completo de una cotización ordinaria
aceptada `ordinary-quote.v2`, en MXN, con importes, tasas, horarios y espera
cotizados sin cambios. Conserva G01/G02 y no modifica el calculador de cotizaciones
ni el cierre existente. No está conectada todavía a una ruta, botón o escritura.

La entrada exige ID de cotización, desglose monetario completo y todas las líneas
con ID, secuencia aceptada, tarifa, fecha/hora y espera. El futuro adaptador debe
leer el snapshot aceptado, no la reservación/configuración actual, validar su
esquema y comprobar que corresponden todas sus líneas. El núcleo verifica IDs y
secuencias únicos, importes, versión, moneda y conciliación con el desglose.
No determina por sí mismo si un tramo fue realizado, cancelado, cortés, consolidado,
si la cotización está aceptada en DB, o si existe un cierre previo.

Puede recibir destino expreso de un concepto completo, aportado por evidencia
externa validada. No interpreta texto libre ni acredita esa evidencia. Repartos
manuales parciales de un mismo concepto quedan para el contrato del editor.

## Algoritmo versionado

1. Ordenar las líneas por su secuencia aceptada. Trabajar sólo con centavos
   enteros `bigint`; retornar cadenas decimales. Ningún cálculo monetario usa
   coma flotante ni un bucle por peso/centavo del importe.
2. Conciliar tarifa, espera, servicio, horario, base, IVA y total con el calculador
   v2 existente. Usar el **importe aceptado del descuento**, sin volver a aplicar
   su porcentaje. Rechazar importes inconsistentes, negativos o con más de dos
   decimales; no inventar bases para snapshots incompletos/versiones desconocidas.
3. Separar extras de destino expreso y extras generales. Para los generales,
   calcular primero el objetivo agregado por tramo con la regla v2: proporción
   por tarifa, truncamiento y residuo al último peso positivo. Construir cada
   celda concepto/tramo truncando su proporción individual. Completar los déficits
   de fila utilizando sólo capacidad residual de las columnas: orden fijo de
   conceptos **casetas → piso → mascotas → compras**, recorriendo tramos desde
   la última secuencia a la primera. Así se conservan simultáneamente cada
   concepto y los objetivos agregados, sin asignar a pesos cero. Incorporar luego
   los conceptos con destino expreso, sin repartirlos de nuevo.
4. Conservar el servicio global y su reparto v2 por base de tarifa + extras +
   espera, con residuo al último peso positivo. Calcular la base nocturna de cada
   tramo a partir de esas bases y servicio. Si un destino expreso altera la suma
   nocturna aceptada, rechazar con revisión del acuerdo, incluso si por truncamiento
   el total final aparentemente coincide. No ocultar esa diferencia.
5. Para **horario, descuento e IVA**, cuyos importes por tramo no estaban
   definidos en v2, repartir cada total aceptado proporcionalmente por su base:
   horario sólo entre bases nocturnas; descuento por subtotal antes del descuento;
   IVA por base después del descuento. Truncar cuotas y asignar los centavos
   restantes por mayor fracción, empatando por secuencia aceptada ascendente.
   Este método es nuevo y versionado; no sustituye los residuos v2 de extras o
   servicio que determinan la base nocturna.
6. Descontar después de servicio/horario. La cuota de descuento nunca supera el
   subtotal de su tramo: si el descuento global es menor o igual a la suma de
   subtotales, las cuotas proporcionales con un máximo de un centavo residual por
   fila respetan ese límite. Total del tramo = base después del descuento + IVA.
7. Un corte selecciona filas del reparto completo y suma sus importes; **no vuelve
   a distribuir**. IDs repetidos o ajenos se rechazan; corte vacío suma cero.
   Seleccionar no acredita consumo, elegibilidad, idempotencia o persistencia.

## Casos comprobados

| Caso | Resultado esperado del núcleo |
|---|---|
| Ejemplo aprobado, extras 300 y descuento 363 | Tramos 1,263.24 y 2,526.48; total 3,789.72; mismos importes en dos cortes |
| Dos tarifas 0.06, primera nocturna; casetas/piso de 0.01 cada uno | Matriz distribuye un centavo de extras a cada tramo; conserva total 0.17 |
| Dos tarifas 0.05, servicio 10% e IVA 16% | Conserva 0.01 de servicio y 0.01 de IVA; total 0.12 |
| Dos tarifas 0.04, sólo IVA | Conserva total 0.09; empate de IVA a primera secuencia |
| Tres subtotales 0.01 y descuento total 0.02 | Descuento 0.01/0.01/0.00; ninguna base negativa |
| Tarifa 1,000, servicio 10%, horario 15%, descuento fijo 100 | Total 1,351.40; conserva servicio 100 y horario 165 |
| Destino expreso compatible | Concepto completo en su tramo; los demás generales mantienen proporción |
| Destino expreso que cambia base nocturna | Rechazado, requiere revisar el acuerdo |
| Orden de entrada diferente o cortes separados | Mismo reparto por identidad/secuencia y mismo total |

La suite incluye 240 combinaciones deterministas con 1–8 tramos, espera,
horarios mixtos, servicio 0/10%, IVA 8/16%, cuatro extras y descuentos 0–100%.
Verifica márgenes de filas/columnas, conceptos, bases no negativas, corte en dos
subconjuntos y orden de entrada invertido. También prueba ceros, importes grandes,
moneda/versión/modalidad incompatibles, destinos inválidos y precisión inválida.
Los importes grandes prueban exactitud del núcleo, no capacidad de columnas DB.

## Límites y trabajo siguiente

B4.2.b: matriz definida y comprobada para el alcance ordinario v2 indicado.
B4.2.c: primer núcleo implementado; falta adaptarlo a documentos aceptados reales
y mostrar su propuesta en lectura. Nuevos cargos/espera/horarios posteriores,
descuentos condicionados, términos mixtos/cortesías, propinas, foráneo y consolidado
requieren sus adaptadores o revisión; este núcleo no decide esas diferencias.

Antes de habilitar cierres: persistir revisión y consumo por concepto/tramo,
autor/motivo/versión, proteger competencia con cierres individuales, mantener
reintentos idempotentes y conservar cierres históricos sin inferir su reparto.
Una función de selección de filas no reemplaza esas garantías transaccionales.
Continúan B4.2.d–f y validación integral. No hay migración, despliegue ni cambios
de localhost en esta unidad. G01/G02 siguen confirmadas; no se vuelven a consultar.

Actualización posterior: el adaptador de consulta ya consume documentos aceptados
compatibles sin espera cotizada positiva y expone la propuesta en Realizado.
Ver ACCEPTED_ALLOCATION_PREVIEW.md. Faltan cobertura/evidencia restante y guardado;
no se habilita el consumo del reparto por existir esta consulta.
