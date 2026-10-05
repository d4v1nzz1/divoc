# Landing DIVOC — solicitudes del correo

Autorización: Daniel pidió completar el plan y publicar en Hetzner. Confirmó que
las capacidades de equipaje, documentos aprobados y políticas se completarán después.
Base: `011b29db3b27e1db8342ec393ef02396b39b74fa`, verificada por SSH.
Worktree: `C:/Users/dangu/AppData/Local/Temp/divoc-public-web-20261005`.

## Alcance

- Identidad conservada; portada explícita Juárez/El Paso, CTA «Solicitar servicio»,
  acceso móvil, proceso de solicitud/cotización/confirmación y orden de contenido.
- Servicios con preferencia conservada, condiciones de Línea Express sin garantías,
  fotografía B ya seleccionada, empresa compacta y misión/visión del correo.
- Logotipos provisionales y archivos retirados. Fotos propias y testimonios vacíos
  hasta recibir contenido real autorizado, sin identidades de clientes.
- Experiencia antes/durante/después concreta; seguimiento por folio sin prometer
  comprobantes automáticos ni tiempos de respuesta no validados.
- Flotilla desde OPS: publicName/publicSize/luggageCapacity opcionales y editables.
  No se rellenan valores supuestos. Equipaje se define como maletas de cabina hasta
  55 × 40 × 25 cm a la ocupación indicada; otro equipaje requiere consulta.
  Nombre sin apodo Shark como presentación, colores traducidos, año secundario,
  preferencia sujeta a disponibilidad y confirmación. No asigna ni bloquea unidad.
- Formulario de tres pasos, regreso opcional con ruta/fecha/hora, mismos pasajeros
  y equipaje explícitos, notas para paradas/cambios. Usa segments existente y un
  solo folio. Aviso sin cobro junto al envío; recibo diferenciado de confirmación.
- Correos nuevos conservan todos los tramos en su snapshot y muestran recepción,
  sin afirmar revisión humana iniciada ni respuesta inmediata. Snapshots previos
  sin segments siguen funcionando. Sin cambios de destinatarios/credenciales.
- FAQ con nueve temas: sólo flujo existente y consulta de condiciones particulares.
- Seis idiomas, textos del flujo, FAQ, flotilla, resumen, errores y correos.
- Analítica propia: contact_phone, contact_email, request_start, request_success y
  locale. Lista cerrada, rechazo de propiedades adicionales, sin datos del formulario,
  cookies, URLs ni identificadores del visitante. Respeta Do Not Track. Eventos en
  logs de API con metric=public_web_event, no un sistema de usuarios únicos; los
  logs de acceso ordinarios del servidor conservan su tratamiento existente.

## Datos pendientes por instrucción de Daniel

1. Equipaje y tamaño de SUV verificados por unidad: OPS → Flotilla → Editar →
   Presentación en cdivoc.com. null significa por confirmar, 0 es un dato real.
2. Aviso de privacidad, términos y cookies aprobados. DOCUMENTS en
   apps/cdivoc-web/src/lib/documents.ts acepta URL; mientras es null, el enlace
   solicita el documento por correo y se identifica así, sin afirmar acceso directo
   ni aceptación de un documento no disponible. El requisito de descarga directa
   permanece pendiente, también junto al envío final.
3. Horarios/días de atención, plazo de respuesta, cancelación, pagos y facturación.
   Recepción digital 24/7 no implica atención inmediata. No se agrega WhatsApp.
4. Validación comercial de cobertura y condiciones concretas, material de marketing
   y testimonios anónimos. Los textos publicados remiten a confirmación individual.
5. Prueba coordinada de entrega real de correo a DIVOC. Pruebas de este trabajo
   usan datos sintéticos y cola aislada; no se envían mensajes a personas.

## Migración y compatibilidad

20261005190000_public_fleet_details agrega tres columnas nullable a vehicles y
restricciones de tamaño/equipaje. Sin backfill ni modificación de valores existentes.
Contratos públicos aditivos y opcionales. Primero migración, después API y luego
OPS/web. La reversión conserva columnas y los snapshots; no restaura una DB antigua.

## Validación local

- 36 tamaños/idiomas, cuatro servicios en seis idiomas y flujo desktop/móvil con
  reintento, límite de notas, preferencia y recibo: verify-public-services.cjs.
- 30 escenarios adicionales: ida/regreso, idioma, horario inválido, doble clic,
  resumen/recibo, analítica, CTA visible y teclado: verify-public-release.cjs.
- Base PostgreSQL 17 aislada: 91 migraciones; concurrencia de submissionId crea
  un folio, dos tramos y dos correos en cola, sin reservación confirmada. Edición,
  borrado nullable y lectura pública de metadatos de flotilla comprobados.
- Catálogos francés, alemán y ambas variantes de chino cubren las claves de inglés.
- Registro de activación y comprobaciones productivas se añadirá al publicar.

No se consideran terminados los datos pendientes ni una prueba de entrega real
de correo. Lint no cuenta con scripts en los paquetes y no se declara ejecutado.
