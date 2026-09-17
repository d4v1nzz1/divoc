# Integración del logo DIVOC

Se reutiliza el logotipo vectorial a color de `apps/cdivoc-web/public/divoc-wordmark.svg`. En fondos oscuros se muestra en blanco mediante CSS; se conservan las proporciones y los trazos. El isotipo compacto recorta la D original y sus flechas.

## Ubicaciones

| Aplicación | Secciones actualizadas |
| --- | --- |
| Ops | Barra lateral expandida: sustituye el símbolo amarillo y el texto provisional. Barra contraída: isotipo D. Inicio de sesión: escritorio y móvil. |
| Web pública | Encabezado de navegación, tanto sobre fondo oscuro como al desplazarse o abrir el menú móvil; pie de página. La portada ya utilizaba el logo como marca de agua y se conserva. |
| Portal corporativo | Inicio de sesión en escritorio y móvil, barra lateral de escritorio, menú lateral móvil, encabezado móvil y pantalla pública de aceptación de cotizaciones. |
| Drivers | Inicio de sesión: sustituye la D amarilla por el logotipo, con el nombre Drivers debajo. |
| Pasajeros | Encabezado del servicio, pantalla de carga y pantallas de enlace inválido/caducado o error de carga. |
| Las cinco aplicaciones | Icono de pestaña del navegador (favicon) con la D original. |

La barra compartida de Ops muestra la marca en Dashboard, Centro de Control, Solicitudes, Reservaciones (incluida Nueva Reservación), Operaciones, Flotilla (incluido Rendimiento), Patrimonial, Choferes, Clientes, Pasajeros, Facturación, Contabilidad, Reportes y Auditoría, según los permisos del usuario.

La navegación compartida del portal corporativo muestra la marca en Inicio, Mis servicios, Estado de cuenta, Solicitar servicio, Pasajeros y Mi empresa.

Las cotizaciones y notas de servicio PDF ya tienen su logotipo y no forman parte de este cambio de interfaces.

## Actualizar los archivos

Después de modificar el SVG fuente, ejecutar desde la raíz:

```sh
node scripts/sync-brand-assets.mjs
```

El script sincroniza las copias públicas y genera el isotipo para las cinco aplicaciones, sin dependencias adicionales. Los SVG se sirven desde cada aplicación, sin depender del dominio de la web pública.
