# Flotilla pública

La web consulta GET /api/public/fleet. Se muestran unidades no inactivas de categorías reconocidas, sin publicar disponibilidad operativa, placas, VIN, propietarios, pólizas ni notas. Marca, modelo, año, color y capacidad proceden de Ops. La primera fotografía ordenada de Ops se sirve desde /api/public/fleet/:id/photo; las imágenes restantes de la galería permanecen privadas.

La categoría se resuelve a partir del tipo registrado y familias de modelos conocidas. Las unidades de tipo desconocido se omiten. Consultar disponibilidad agrega la unidad como preferencia en las notas de la solicitud, sin asignarla ni confirmar disponibilidad.

La API Docker local sigue ejecutando su versión anterior. Para esta sesión, el proceso de solo lectura apps/divoc-api/src/public-fleet-preview.ts (pnpm --filter @divoc/api dev:public-fleet) escucha en 127.0.0.1:3104; apps/cdivoc-web/.env.local dirige solo /api/public/fleet a ese puerto. Al actualizar la API habitual, retirar DIVOC_FLEET_API_TARGET para volver al puerto 3000. No se requieren migraciones. La ruta nueva debe desplegarse junto con la web.

## Imágenes ilustrativas

Generadas con la herramienta integrada image_gen. Se reemplazan automáticamente cuando la unidad tiene foto en Ops. No se escribieron fotografías ni datos ficticios en la base de datos.

### suv

Archivo: apps/cdivoc-web/public/fleet/suv.png

Use case: product-mockup. Asset type: isolated vehicle photograph for DIVOC fleet website. Generate a realistic studio automotive photograph of a graphite gray 2023 Chevrolet Suburban, long wheelbase luxury SUV, three-quarter front view with nose pointing right. Full vehicle completely visible, centered with generous transparent margins, no people. True transparent background, clean precise alpha around tires and windows. Soft neutral studio lighting, natural realistic paint and trim, detailed tires, no floor or backdrop, a very subtle soft contact shadow only. Landscape 3:2 composition. No labels, text overlays, license plate characters, watermarks, or extra vehicles. This is a vehicle image asset, not a website mockup.

### sedan

Archivo: apps/cdivoc-web/public/fleet/sedan.png

Use case: product-mockup. Asset type: isolated vehicle photograph for DIVOC fleet website. Generate a realistic studio automotive photograph of a pearl white Lexus ES 250 executive sedan, three-quarter front view with nose pointing right. Full vehicle completely visible, centered with generous transparent margins, no people. True transparent background, clean precise alpha around tires and windows. Soft neutral studio lighting, natural realistic paint and trim, detailed tires, no floor or backdrop, a very subtle soft contact shadow only. Landscape 3:2 composition. No labels, text overlays, license plate characters, watermarks, or extra vehicles. This is a vehicle image asset, not a website mockup.

### van

Archivo: apps/cdivoc-web/public/fleet/van.png

Use case: product-mockup. Asset type: isolated vehicle photograph for DIVOC fleet website. Generate a realistic studio automotive photograph of a silver Toyota Hiace passenger van with side passenger windows, three-quarter front view with nose pointing right. Full vehicle completely visible, centered with generous transparent margins, no people. True transparent background, clean precise alpha around tires and windows. Soft neutral studio lighting, natural realistic paint and trim, detailed tires, no floor or backdrop, a very subtle soft contact shadow only. Landscape 3:2 composition. No labels, text overlays, license plate characters, watermarks, or extra vehicles. This is a vehicle image asset, not a website mockup.
