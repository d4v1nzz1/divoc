# Manual de Usuario · DIVOC
**Versión:** 1.0 — Fase 1  
**Para:** Equipo operativo de Comercializadora DIVOC, S.A. de C.V.  
**Soporte:** Daniel Gutiérrez — d4v1nzz1@gmail.com

---

## Acceso al sistema

El ecosistema DIVOC tiene tres módulos:

| Módulo | Dirección web | Para quién |
|---|---|---|
| Panel operativo | divochub.com | Equipo interno |
| Sitio público | cdivoc.com | Clientes externos |
| Plataforma choferes | drivoc.com | Choferes (Fase 2) |

### Iniciar sesión (divochub.com)

1. Abra **divochub.com** en su navegador.
2. Ingrese su **correo electrónico** y **contraseña**.
3. Haga clic en **Ingresar al sistema**.

> Si olvidó su contraseña, contacte al administrador del sistema.

---

## Dashboard

Al ingresar verá el **Panel Principal** con:

- **Ingresos del día** — total facturado hoy.
- **Viajes activos** — servicios en curso en este momento.
- **Reservaciones pendientes** — solicitudes sin confirmar.
- **Choferes disponibles** — conductores libres para asignar.

Los datos se actualizan **automáticamente** cada vez que alguien realiza un cambio. No es necesario recargar la página.

---

## Reservaciones

### Ver lista de reservaciones

1. En el menú lateral, haga clic en **Reservaciones**.
2. Use los filtros (estatus, fecha, cliente) para encontrar reservaciones específicas.
3. Haga clic en cualquier fila para ver el detalle completo.

### Estados de una reservación

| Estado | Significado |
|---|---|
| **Pendiente** | Solicitud recibida, sin confirmar |
| **Confirmado** | Confirmado con el cliente |
| **Asignado** | Driver y vehículo asignados |
| **En curso** | Servicio en progreso |
| **Completado** | Servicio finalizado |
| **Cancelado** | Servicio cancelado |
| **No se presentó** | El cliente no apareció |

### Crear una reservación

1. En la lista de reservaciones, haga clic en **+ Nueva reservación**.
2. Complete los datos del pasajero: nombre, teléfono, correo.
3. Ingrese origen y destino.
4. Seleccione fecha y hora del servicio.
5. Haga clic en **Guardar**.

### Procesar una reservación (flujo normal)

1. **Confirmar** — Verifique datos con el cliente y presione *Confirmar*.
2. **Asignar** — Seleccione el chofer disponible y el vehículo. Presione *Asignar*.
3. **En curso** — El chofer inicia el servicio.
4. **Completar** — El servicio termina. Registre tarifa, propina y método de pago.

### Cancelar una reservación

1. Abra la reservación.
2. Haga clic en **Cancelar**.
3. Confirme la acción en el diálogo.

> Las cancelaciones quedan registradas en el sistema. No se eliminan.

---

## Flotilla (Vehículos)

### Ver flota

En el menú lateral, haga clic en **Flotilla**. Verá todos los vehículos con su estado actual.

### Agregar un vehículo

1. Haga clic en **+ Nuevo vehículo**.
2. Complete: marca, modelo, año, placas, capacidad.
3. Haga clic en **Guardar**.

### Estados de vehículo

| Estado | Descripción |
|---|---|
| **Disponible** | Listo para asignar |
| **En servicio** | Asignado a un viaje activo |
| **Mantenimiento** | Fuera de servicio temporalmente |
| **Inactivo** | Dado de baja |

---

## Choferes

### Ver lista de choferes

En el menú lateral, haga clic en **Choferes**.

### Cambiar estatus de un chofer (rápido)

En la lista de choferes, haga clic en el indicador de estatus de la fila del chofer. El cambio es inmediato, sin confirmación.

### Agregar un chofer

1. Haga clic en **+ Nuevo chofer**.
2. Complete nombre, teléfono, correo, número de licencia y vencimiento.
3. Seleccione modalidad (comisión / sueldo / mixto).
4. Haga clic en **Guardar**.

> **Importante:** Si la licencia de un chofer está próxima a vencer, el sistema mostrará una alerta.

---

## Clientes

### Ver lista de clientes

En el menú lateral, haga clic en **Clientes**.

### Estado de cuenta

1. Haga clic en un cliente.
2. Haga clic en la pestaña **Estado de cuenta**.
3. Verá: saldo pendiente, total facturado, total cobrado, facturas vencidas.

### Agregar un cliente

1. Haga clic en **+ Nuevo cliente**.
2. Complete: razón social, RFC, correo, teléfono.
3. Configure días de crédito y límite de crédito si aplica.
4. Haga clic en **Guardar**.

---

## Reservaciones desde el sitio público (cdivoc.com)

Cuando un cliente llena el formulario en **cdivoc.com**, la reservación aparece en el panel operativo con la etiqueta **WEB** en color azul.

Estas reservaciones inician en estado **Pendiente** y deben procesarse igual que las reservaciones creadas internamente.

---

## Preguntas frecuentes

**¿Se cierra la sesión automáticamente?**  
La sesión dura 15 minutos de inactividad. El sistema la renueva automáticamente si usted está activo. Si se cierra, simplemente vuelva a iniciar sesión.

**¿Puedo usar el sistema en el celular?**  
Sí. El panel operativo funciona en tablets y celulares. Para los choferes existe una plataforma dedicada (drivoc.com) disponible en Fase 2.

**¿Qué pasa si registro mal una reservación?**  
Puede editarla mientras no esté en estado *Completado* o *Cancelado*. Si ya está completada, contacte al administrador del sistema.

**¿Dónde quedan registradas las cancelaciones?**  
En la lista de reservaciones, filtrando por estado *Cancelado*. También en los registros de auditoría (solo visible para administradores).

**¿Cómo sé si el sistema está funcionando correctamente?**  
El indicador **"En vivo"** en la parte superior del dashboard indica que la conexión en tiempo real está activa. Si aparece **"Offline"**, contacte a soporte.

---

## Soporte técnico

**Daniel Eduardo Gutiérrez Fernández**  
Correo: d4v1nzz1@gmail.com  
Tiempo de respuesta: máximo 24 horas en días hábiles.

Para urgencias fuera de horario, consulte el runbook técnico en `docs/DEVOPS.md`.
