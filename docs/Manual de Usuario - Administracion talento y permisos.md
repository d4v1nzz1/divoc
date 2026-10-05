# Manual de Usuario - Administración, talento y permisos

Guía exclusiva para **ADMIN**. Objetivo: entregar a cada persona su cuenta y rol correctos, mantener su expediente y retirar el acceso cuando corresponda.

**Antes de empezar:** ingresa a OPS con tu cuenta ADMIN y abre **Talento** en el menú lateral. Esta guía usa personas y correos ficticios. Las capturas no crean ni modifican cuentas reales.

**Caso práctico:** Laura se incorpora a coordinación; Ana cambia de función; Carlos necesita vincular su expediente de conductor. Cada persona conserva una cuenta individual.

## 1. Revisar el personal antes de crear una cuenta

1. Abre **Talento**.
2. Busca por nombre o correo. Usa **Todos los roles** para comprobar que la persona no tenga otra cuenta.
3. Revisa rol, último acceso y estado. **Sin acceso** identifica una cuenta desactivada; **Expediente pendiente** identifica un conductor sin expediente vinculado.
4. Si la cuenta existe, edítala. Si corresponde a otra persona, crea una cuenta nueva.

![Talento: cuentas, roles y conductor con expediente pendiente](recursos/manuales-admin/admin-talento.png)

**Resultado esperado:** identificas si corresponde alta, actualización, reactivación o completar expediente. La fecha de último acceso ayuda a revisar uso; no sustituye la confirmación de que la persona sigue trabajando en DIVOC.

## 2. Crear una cuenta y elegir el rol

1. Pulsa **Nueva cuenta**.
2. Escribe **Nombre completo** y **Correo de acceso**. Comprueba que el correo pertenezca a esa persona.
3. Elige **Rol** según su función. Para Laura selecciona **Coordinador**.
4. Define una **Contraseña temporal** de al menos diez caracteres. La contraseña mostrada como puntos en la captura es ficticia: crea una distinta.
5. Revisa los datos y pulsa **Crear cuenta**. Entrega las credenciales por el canal interno autorizado y comprueba que pueda entrar a su portal.

![Alta de Laura Ejemplo con rol Coordinador, lista para revisión](recursos/manuales-admin/admin-cuenta.png)

| Rol en Talento | Uso al asignarlo |
| --- | --- |
| Administración | Personal autorizado para administrar cuentas y consultar recursos exclusivos ADMIN, incluidos estos dos manuales y Auditoría. |
| Operaciones | Personal que trabaja en el portal operativo. Sus acciones siguen los permisos del sistema. |
| Coordinador | Personal de coordinación que trabaja en el portal operativo. No otorga administración de cuentas. |
| Conductor | Persona que utiliza el portal de conductores y requiere su expediente para operar. |

**Permisos:** Talento asigna uno de los roles existentes. No dispone de un editor de permisos por casilla ni de creación de roles personalizados. Las cuentas de clientes se atienden mediante su flujo de clientes/autoservicio.

## 3. Cambiar datos, función o contraseña

1. Busca la cuenta y pulsa el lápiz **Editar cuenta de…**.
2. Modifica nombre, correo o rol según el cambio autorizado. En el ejemplo, Ana pasa de Operaciones a Coordinador.
3. Deja **Nueva contraseña (opcional)** en blanco para conservarla. Llénala sólo si debes reemplazarla.
4. Verifica **Acceso activo** y pulsa **Guardar cambios**.
5. Comunica el cambio al titular. Si cambió el acceso, pídele iniciar sesión nuevamente y comprobar su función.

![Edición de Ana: cambio de rol y control de acceso activo](recursos/manuales-admin/admin-editar.png)

No puedes desactivar tu propia cuenta ni quitarte tu rol de administrador desde esta operación. Si necesitas modificar tu propio acceso, debe intervenir otro administrador autorizado.

## 4. Vincular al conductor con su expediente

1. Crea o edita la cuenta y elige **Conductor**.
2. Si ya existe su expediente, despliega **Vincular expediente existente (opcional)**.
3. Selecciona en **Expediente de chofer** a la misma persona y confirma su licencia. Guarda los cambios.
4. Si no tiene expediente, guarda la cuenta sin vínculo y pulsa **Completar expediente** en su tarjeta. Termina los datos requeridos en **Choferes**.
5. Comprueba que la cuenta quede asociada a su expediente antes de asignarle operación.

![Carlos Ejemplo: selección de su expediente y licencia](recursos/manuales-admin/admin-conductor.png)

La lista ofrece expedientes disponibles para vincular. Si no aparece el esperado, revisa si está inactivo o asociado a otra cuenta. No uses el expediente de otra persona para completar el alta. El nombre y correo de la cuenta se administran desde Talento.

## 5. Retirar o restablecer el acceso

1. Busca la cuenta correcta y confirma nombre y correo.
2. Para una baja de acceso, usa **Desactivar** en su tarjeta o desmarca **Acceso activo** al editar y guarda.
3. Comprueba la etiqueta **Sin acceso**. Desactivar conserva la cuenta y su relación con el historial.
4. Si la persona regresa y corresponde autorizarla, utiliza **Activar** o marca **Acceso activo**, revisa rol y expediente y guarda.

**Eliminar cuenta** es una operación distinta: solicita escribir el correo de confirmación. No se puede eliminar tu propia cuenta. Si DIVOC indica que existen documentos o movimientos que requieren conservar su autoría, desactiva el acceso. Eliminar una cuenta de conductor no elimina su historial operativo.

**Ejemplo:** si Ana deja de operar temporalmente, desactiva su cuenta. Para asignar su trabajo a Laura, utiliza la cuenta individual de Laura; no renombres la cuenta de Ana para reutilizarla.

## 6. Comprobar la trazabilidad en Auditoría

1. Abre **Auditoría** en el menú lateral.
2. Acota **Desde**, **Hasta** y **Acción**. Si conoces el nombre del recurso, úsalo en **Recurso**; para las cuentas internas es **internal_user**.
3. Selecciona el evento de la tabla.
4. Revisa fecha, usuario, acción, recurso y **Detalle**. Compara el cambio con la solicitud que lo motivó.

![Detalle de un cambio de rol ficticio en Auditoría](recursos/manuales-admin/admin-auditoria.png)

La bitácora es de consulta. No corrige la cuenta: si identificas un error, vuelve a Talento y realiza la corrección autorizada. El evento muestra los datos que el sistema registró; no todos los eventos incluyen los mismos campos.

## 7. Cerrar la revisión de accesos

- Cada persona tiene su cuenta y correo correctos.
- El rol coincide con su función autorizada.
- Los conductores tienen el expediente de la misma persona.
- Las bajas figuran **Sin acceso** y no se reutilizan cuentas ajenas.
- El titular conoce sus cambios y pudo iniciar sesión cuando correspondía.
- Los cambios relevantes se contrastaron con Auditoría.
- Los manuales 7 y 8 se consultan y descargan desde una sesión ADMIN. Guarda sus copias únicamente en espacios autorizados para administración.

**Si algo falla:** revisa el mensaje junto al campo; confirma que el correo no esté duplicado y que el expediente esté disponible. Si expiró tu sesión, vuelve a ingresar como ADMIN. Una cuenta OPS o Coordinador no puede abrir estos manuales aunque tenga su enlace.
