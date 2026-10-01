# Asistente DIVOC

Implementación local sobre `946e0a1`, rama `feat/ops-assistant-20261001`.
No publicada en producción. El checkout principal contiene trabajo ajeno y se conservó.

## Experiencia

El botón **Asistente** aparece para Administración, Operaciones y Coordinación.
**¿Qué falta aquí?** explica los campos pendientes del diseñador de cotizaciones.
**Mis pendientes** reúne procesos del equipo que el usuario puede atender con su rol.
Cada indicación incluye una acción para abrir el campo, tramo, módulo o bandeja correspondiente.
Las correcciones del diseño actualizan la lista sin recargar ni guardar automáticamente.

Ejemplo: «Sábado, 3 de octubre de 2026 · 19:00 — Seleccione el tipo de vehículo».
**Completar tramo** selecciona ese día, abre el tramo correcto y enfoca el selector.
El editor exige vehículo y categoría en Cotizaciones. Los otros consumidores del
editor compartido conservan su comportamiento porque la asistencia es optativa.

## Reglas actuales

- Diseño: pasajeros, contacto, email válido, teléfono cuando la solicitud lo exige,
  elección explícita de cliente para solicitudes, cliente registrado para crédito,
  fechas/tramos, hora, origen, destino, asignación vigente de pasajeros, vehículo,
  categoría, duración de disposición y disponibilidad de la tarifa CORP.
- Una selección incompleta no se confunde con una tarifa inexistente. Foráneo no
  exige CORP: su presupuesto se completa en el proceso comercial existente.
- Operación de hoy: chofer/unidad sin asignar y confirmación del conductor pendiente.
  Servicios completados, cancelados, no presentados o fusionados no generan tareas de asignación.
- Avisos operativos y mecánicos, notas pendientes, expedientes de conductores,
  notificaciones sin resolver y seguimiento de cotizaciones según su estado.
- Cobros y facturación únicamente para roles con acceso a Contabilidad/Facturación.
  Coordinación no ve esas tareas ni sus importes en el asistente.
- Las notificaciones tomadas por otro usuario aparecen únicamente para Administración;
  las compartidas y las propias aparecen para el usuario correspondiente. La API sigue
  aplicando sus filtros de audiencia y autorización.

Se consultan la operación del día de Ciudad Juárez, hasta 100 notificaciones y las
50 cotizaciones más recientes. El total de expedientes viene del paginador de Choferes.
Estos límites se muestran en el panel: la lista no certifica que toda la empresa esté al día.
La revisión detallada de campos está integrada en el diseñador de cotizaciones;
otros formularios pueden registrar sus reglas mediante `useAssistanceSource`.
No se supone que los campos opcionales sean bloqueantes: el email vacío de un borrador
manual se indica como siguiente paso para el envío, respetando su validador existente.

## Funcionamiento

Reglas deterministas sobre el estado del formulario y respuestas de las APIs existentes.
Sin modelo externo, conversaciones almacenadas, claves adicionales, migraciones ni
nuevas escrituras de negocio. Abrir el asistente y corregir un tramo local no publica,
acepta, envía, asigna ni cobra servicios.

`diagnoseSegments` comparte el diagnóstico entre la asistencia y la validación al guardar.
`AssistanceProvider` registra pendientes por pantalla y los elimina al salir.
`operationalTasks` filtra estado, responsable y permisos con `canAccessOpsModule`.
Las consultas usan las claves de invalidación existentes y se actualizan cada minuto.
**Actualizar pendientes** invalida también la caché de lectura antes de consultar.
Si falla una fuente, se avisa que los datos pueden estar incompletos o desactualizados;
no se presenta un mensaje de ausencia de pendientes basado en un fallo.

## Verificación

Resultado local: 15 pruebas automatizadas aprobadas; seis recorridos de navegador
aprobados (tres roles por dos tamaños); build de OPS y typecheck de UI, sitio público
y portal corporativo aprobados. Vite conserva sus avisos de tamaño de bundle y de
tipo de módulo del preset de estilos.

```powershell
pnpm --filter @divoc/ops test
pnpm --filter @divoc/ops build
pnpm --filter @divoc/ui typecheck
# Con OPS local en 5186 y Playwright instalado:
$env:OPS_URL='http://127.0.0.1:5186'
$env:PLAYWRIGHT_MODULE='ruta/al/modulo/playwright'
node scripts/verify-ops-assistant.cjs
```

La regresión de navegador intercepta todas las API y conexiones de sockets. Comprueba
ADMIN/OPS/COORDINADOR a 1440 y 390 px: tramo incompleto en otro día, enfoque del campo,
bloqueo del tramo sin vehículo, retiro del pendiente al corregir, payload de guardado,
permisos, limpieza al navegar y fallo de una fuente. No escribe datos de producción.

Para extender la asistencia, registrar reglas por proceso y reutilizar sus validadores
existentes. Una futura interfaz conversacional puede explicar estos mismos resultados;
las decisiones de obligatoriedad y permisos deben seguir en las reglas y la API.
