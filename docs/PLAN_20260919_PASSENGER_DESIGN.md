# Portal pasajero: diseño e implementación

Referencia: composición proporcionada por el usuario el 19 de septiembre. Objetivo: reducir contenedores y desplazamiento, dar prioridad al trayecto y reunir conductor, unidad y acciones en una ficha de servicio.

1. Reorganizar el encabezado y saludo: logotipo, idioma, folio y estado legible. Mantener avisos de conexión y transiciones accesibles.
2. Dar al trayecto una cabecera compacta, origen/destino conectados y mapa oscuro. La etapa de servicio no representa porcentaje ni posición GPS. Conservar reencuadre, enlace a Google Maps, direcciones y recuperación ante fallos.
3. Integrar retrato circular, imagen completa de Flotilla y datos de la unidad. Incorporar detalles en un desplegable abierto inicialmente, con fecha, pasajeros, equipaje, folio y notas.
4. Integrar contacto telefónico y solicitud de cambios. Usar únicamente el teléfono guardado del conductor asignado a un servicio activo; mostrar disponibilidad real cuando falte. Conservar validaciones, confirmación de envío y errores.
5. Adaptar móvil, tableta y escritorio con tokens existentes, contraste, foco visible, movimiento reducido y seis idiomas. Probar fotos ausentes/dañadas, estados de servicio y conexiones fallidas.
6. Compilar y verificar API y portal; respaldar, desplegar ambos en Hetzner y comprobar assets, endpoints y navegador. Sin migración de base de datos.

Estado: implementado y publicado. Validación y reversión en [el registro del release](RELEASE_20260919_PASSENGER_DESIGN.md).
