# Cotización: referencia frente al documento del sistema

Comparación del 17 de septiembre de 2026 con el snapshot oficial (`QuoteDocumentV1`), su constructor y los términos predeterminados del repositorio. Los valores configurados en producción no pudieron consultarse: el acceso SSH agotó el tiempo de conexión. Los términos son configurables; ausencia de un texto predeterminado no significa que ningún cliente lo tenga configurado.

## Diseño adoptado

- Encabezado azul marino con identidad existente del emisor y sus datos guardados.
- Título, folio, versión, emisión y vigencia; se conservan hora y zona horaria del documento.
- Tarjetas de cliente y contacto, sin inventar valores ausentes.
- Información del servicio con rango de fechas, pasajeros y categorías de unidad existentes. Si cambia la cantidad de pasajeros entre tramos, se muestra el rango y se aclara que es por tramo; no se suman pasajeros repetidos.
- Tabla con número, fecha/hora, descripción, origen/destino, pasajero, folio, cantidad/unidad, precio e importe.
- Inversión y condiciones en paralelo cuando caben; total destacado en azul claro.
- Información fiscal, aceptación, verificación y pie numerado conservados.

La plantilla no cambia cálculos, tasas ni condiciones comerciales. Omite cargos adicionales de importe cero, conservando subtotales. Los documentos extensos continúan en páginas adicionales sin recortar contenido. La referencia muestra cantidades agrupadas por varios días; el sistema conserva sus tramos individuales y sus cantidades guardadas.

## Elementos de la referencia ausentes del PDF actual

| Elemento de la referencia | Situación en el sistema | Tratamiento |
|---|---|---|
| Logotipo gráfico completo con símbolo, «Transporte ejecutivo» y «Juárez – El Paso TX» | Resuelto: el usuario proporcionó `LOGOS-14.svg` después de la comparación inicial. | Se integra el SVG negro original como vectores en encabezado, continuaciones y pie desde la plantilla `2026.09.2`. |
| «Seguro · Profesional · Confiable» y «Tu destino, nuestra prioridad» | No forman parte del snapshot ni de la plantilla PDF anterior. | No se agregan. |
| Sitio web del emisor en encabezado y pie | No existe un campo de sitio web en el snapshot del emisor. | No se agrega una URL fija. |
| Referencia externa del cliente, como `#EST68` | El snapshot tiene folio de itinerario y folios de reservación, pero no referencia externa. | Se conservan los folios reales sin presentarlos como referencia externa. |
| Sección independiente «Observaciones» | No existe campo de observaciones en el snapshot oficial. | No se añade ni se sustituye por notas internas del servicio. |
| «Tarifas sujetas a disponibilidad y cambios sin previo aviso» | No es un texto predeterminado del documento. | No se agrega. |
| Iconos de edificio, contacto, calendario, unidad y condiciones | No están integrados en el renderer PDF anterior. | Se adopta la jerarquía con bandas y acentos de color. |

## Textos de referencia no presentes en las condiciones predeterminadas

El sistema permite guardar inclusiones, exclusiones, cargos adicionales y política de cancelación; también recibe las condiciones de pago del cliente. Se imprimen esos textos existentes, sin imponer los siguientes valores del ejemplo:

- Cancelación gratuita hasta 24 horas antes, 50% después y 100% por no presentarse.
- Modificaciones sujetas a disponibilidad.
- Quince minutos de espera incluidos.
- Mascotas en transportadora con cargo de 20 USD por mascota.
- Texto de recargo de 15% entre 00:00 y 05:00. El recargo fuera de horario sí existe en la lógica tarifaria del sistema; lo que falta por defecto es esa cláusula en el PDF.
- Lista fija de formas de pago: orden de compra, tarjeta y transferencia. Se conserva el texto de condiciones de pago guardado para el cliente; no se infiere de métodos operativos.

El cargo de servicio y el IVA **sí existen** como porcentajes e importes guardados. No se fijan a 10% y 8% por aparecer en la referencia. La categoría de unidad también existe, pero no se renombra una SUV como «SUV Premium» sin que ese dato esté guardado.

## Versionado

Las nuevas cotizaciones usan `2026.09.2`, que incorpora el logotipo proporcionado. La plantilla `2026.09.1` conserva su identidad tipográfica y `2026.08.1` su renderer original. Los PDF ya publicados permanecen intactos, incluso al generar su copia de aceptación. Para usar el diseño nuevo en un servicio ya cotizado, se debe publicar una nueva versión mediante el flujo existente.
