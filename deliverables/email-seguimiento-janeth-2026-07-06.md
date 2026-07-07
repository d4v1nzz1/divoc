# Email de seguimiento — Lic. Janeth Esparza
**Fecha:** 6 de julio de 2026
**Asunto:** DIVOC · Seguimiento — pendientes para deploy en producción (Hito 3)

---

**Para:** Lic. Janeth Esparza
**De:** Daniel Eduardo Gutiérrez Fernández

---

Estimada Licenciada Esparza:

Espero que se encuentre muy bien. Le escribo nuevamente dando seguimiento a mi correo
del 5 de junio, ya que llevamos más de un mes sin poder avanzar con el despliegue en
producción del sistema DIVOC por los puntos pendientes que le compartí en esa ocasión.

Mientras tanto, de mi lado he seguido avanzando: ya incorporé al sistema a los **7
choferes reales de DIVOC** con su licencia vigente, y seguí reforzando el sistema con
funcionalidad adicional (control patrimonial financiero de la flotilla, facturación,
gestión de pasajeros frecuentes y reportes de combustible) para que, una vez que
salgamos a producción, el sistema quede lo más completo posible desde el primer día.

Sin embargo, para poder desplegar en producción y firmar el Acta de Aceptación del
Hito 3, sigo necesitando su apoyo con los siguientes puntos — son los mismos del
correo anterior, ya que aún no he recibido respuesta:

---

## 1. Acceso al panel DNS de cdivoc.com

Para poner el sistema en línea, necesito poder configurar los registros DNS del dominio
**cdivoc.com** para apuntar los siguientes subdominios al servidor de producción:

- `divochub.com` — Panel operativo (uso interno del equipo DIVOC)
- `drivoc.com` — App de choferes
- `midivoc.com` — Portal de clientes corporativos
- `cdivoc.com` — Sitio público (reservaciones en línea)

**Acción requerida:** Acceso de edición al panel DNS (Cloudflare, GoDaddy, o el que use su
proveedor actual), o bien, que su proveedor de dominio agregue los registros que yo le indique.

---

## 2. Confirmación de dominios drivoc.com y midivoc.com

¿Están registrados a nombre de DIVOC los dominios **drivoc.com** y **midivoc.com**?
Si aún no están registrados, le solicito autorización para proceder con su registro.
El costo aproximado es de **$300 MXN por dominio al año** (servicio Namecheap o similar).

**Acción requerida:** Confirmar si ya están registrados o autorizar el registro.

---

## 3. Datos reales del negocio para la carga inicial

Ya cuento con el roster real de choferes, así que este punto quedó reducido a lo
siguiente:

### a) Catálogo de servicios
Para cada tipo de servicio que ofrece DIVOC:
- Nombre del servicio
- Descripción breve
- Tarifa base aproximada

### b) Clientes corporativos actuales
Para cada empresa cliente:
- Razón social y RFC
- Nombre del contacto principal
- Correo y teléfono del contacto
- Días de crédito acordados (si aplica)
- Límite de crédito (si aplica)

### c) Flotilla actual
Para cada vehículo:
- Placas
- Marca, modelo y año
- Color
- Capacidad de pasajeros
- Fecha del último servicio de mantenimiento (si la tiene)

**Acción requerida:** Enviar la información al correo d4v1nzz1@gmail.com o vía WhatsApp.

---

## 4. Fecha para la sesión de capacitación

El contrato contempla **4 horas de capacitación inicial** para el equipo que operará el sistema.
Esta sesión puede realizarse en formato presencial o por videollamada, y la agendaremos para
cuando el sistema ya esté en producción.

**Acción requerida:** Indicarme qué fechas le funcionan mejor una vez desplegado el sistema.

---

## Resumen de tiempos estimados

Una vez que cuente con el acceso DNS y el servidor Hetzner esté aprovisionado, el proceso
de puesta en producción toma aproximadamente **2 a 4 horas**. Después de eso, el sistema
estará en vivo y podremos agendar la sesión de demostración y firma del Acta de Aceptación.

Quedo a sus órdenes para cualquier duda o aclaración, o para agendar una llamada breve
si le resulta más práctico resolver estos puntos por teléfono.

Saludos cordiales,

**Daniel Eduardo Gutiérrez Fernández**
Desarrollador de Software · Proyecto DIVOC
d4v1nzz1@gmail.com

---

_Nota para Daniel: este es un correo de seguimiento (segundo intento) — el del
2026-06-05 no obtuvo respuesta. Considera adjuntar el reporte semanal más reciente
como evidencia de avance continuo. Enviar desde correo profesional._
