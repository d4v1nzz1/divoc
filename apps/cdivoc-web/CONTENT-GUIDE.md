## Actualización del 5 de octubre de 2026

Daniel autorizó publicar los ajustes en Hetzner y completar después los datos comerciales y documentos que aún no tiene. El estado y los pendientes vigentes están en `docs/RELEASE_20261005_PUBLIC_WEB.md`. Las referencias siguientes al trabajo local describen la preparación del 25 de septiembre.

# Contenido público: empresa, fotografías y testimonios

Actualizado el 25 de septiembre de 2026 por solicitud del usuario.

## Regla vigente

No publicar información que identifique empresas o clientes. No se incorporarán logotipos de clientes, carteras de clientes, nombres de empresas atendidas ni identidades de pasajeros. Se retiraron la franja de socios, sus cinco logotipos ficticios y la afirmación asociada.

Los materiales que aporte marketing se revisarán conforme a esta instrucción. El acceso al Drive aún está pendiente; no se ha solicitado ni recibido material de una persona externa.

## Quiénes somos

La presentación es breve y las dos declaraciones institucionales se consultan mediante desplegables nativos, cerrados inicialmente y operables con teclado o toque. Sus textos en español son los indicados por el usuario; se añadieron las traducciones del portal.

Se retiró de esta sección el collage de imágenes ilustrativas y las tarjetas fotográficas grandes de misión y visión.

## Fotografías propias

`src/content/company.ts` contiene `companyPhotos`, inicialmente vacío. Permite incorporar tres categorías: `vehicles`, `interiors` y `team`. Al añadir fotos reales autorizadas aparecerá una galería bajo la presentación; sin fotos no se generan tarjetas vacías.

Para preparar la entrega de marketing:

- Seleccionar fotografías originales de unidades, interiores y equipo, con sus versiones aptas para publicación.
- Usar archivos sin información de clientes, logotipos de empresas atendidas, documentos, pantallas con datos ni otros detalles que permitan identificar viajes o pasajeros.
- Confirmar el permiso de uso de las fotografías y de las personas del equipo que aparezcan. Guardar esa documentación fuera de `public/` y del código que se entrega al navegador.
- Preparar versiones web con nombres neutros y sin metadatos de ubicación o información privada. Conservar los originales fuera del sitio público.
- Añadir ruta local, texto alternativo, ancho y alto a `companyPhotos`; revisar los encuadres en computadora y móvil.

La flotilla ya prioriza `photoUrl` de cada unidad. Solo usa una imagen de categoría, identificada como ilustrativa, cuando no hay foto o esta falla. Las fotos específicas de las unidades se gestionan desde su origen existente.

La fotografía B aprobada para “Durante el trayecto” conserva su selección y licencia. Las imágenes restantes de portada y contacto se podrán revisar con marketing cuando estén disponibles las fotografías propias. No se presentan los recursos de banco como fotografías reales de DIVOC.

## Testimonios reales

`src/sections/Testimonios.tsx` está situado después de “La experiencia DIVOC”. Usa `testimonials` de `src/content/company.ts`.

La lista queda vacía hasta contar con citas reales y autorización para publicarlas de forma anónima. El componente no muestra sección, estrellas, cifras, citas ficticias ni mensajes de «próximamente» mientras no haya contenido.

Cada entrada contiene únicamente un identificador interno neutro, `quote` y `language`. No hay campos para nombres, empresas, puestos, retratos o logotipos. La cita también debe revisarse para eliminar información identificable sin alterar su sentido; la redacción final debe estar autorizada.

Las citas se muestran en su idioma original con el atributo `lang`; no se traducen ni reformulan automáticamente. La atribución visible es genérica: «Opinión compartida de forma anónima». No incluir autorizaciones, contactos, fuentes privadas o expedientes en esta lista, porque el contenido del frontend se entrega al navegador.

No añadir testimonios de muestra a esta lista para probar el diseño. Las maquetas se generan fuera de la aplicación con etiquetas explícitas de reserva de espacio.

## Contacto y documentos

El teléfono de oficina es `+52 656 611 4296`, con enlace `tel:+526566114296` y horario de 9:00 a. m. a 6:00 p. m. Están pendientes de confirmación los días de atención y la zona horaria; no se han supuesto en el texto público.

El usuario confirmó recepción de solicitudes 24/7 por correo y página web, con atención por confirmar. Esta disponibilidad corresponde únicamente a recepción; el sitio aclara que no implica atención inmediata. No anunciar operación o atención humana 24/7 sin confirmación.

El contacto directo se recomienda para itinerarios con varias etapas, grupos y acuerdos corporativos. No incorporar WhatsApp hasta confirmar tanto la línea como el responsable de atención.

Los enlaces de documentos del pie permiten solicitar por correo el aviso de privacidad, los términos y condiciones y la política de cookies. Sustituirlos por enlaces a los archivos cuando DIVOC proporcione las versiones aprobadas. No se han elaborado documentos ni enviado correos como parte de estos cambios.

## Estado de publicación

Cambios locales. La carga de fotografías y testimonios reales queda pendiente de marketing. La validación comercial de cobertura y condiciones de servicios solicitada en el punto 3 sigue pendiente antes de publicar el conjunto de cambios.
