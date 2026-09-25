# Forma de pago efectiva en DRIVER

Release preparada para Hetzner el 25 de septiembre de 2026.

El conductor puede cambiar la forma de pago en Registrar Cobro y confirmar el medio
realmente utilizado. Service y Payment guardan el método efectivo; la cotización
aceptada conserva lo pactado y el importe se calcula en servidor. La bitácora de
Operaciones muestra método anterior/nuevo, conductor, motivo y fecha.

Incluye cobro individual, Todo al Final y cierre anticipado. Las confirmaciones
concurrentes y reintentos conservan el primer recibo confirmado. Una respuesta
incierta bloquea los campos del formulario y permite verificar el mismo envío.
Métodos: efectivo, Zettle, transferencia y cheque. No agrega pagos divididos ni
configuración nueva del catálogo de métodos.

Alcance de despliegue: API, DRIVER y OPS. No requiere migración de base de datos.
Esta release aislada excluye servicios extemporáneos, cambios de cotización y seeds.
Los viajes mock y su reasignación a Alejandro Josafat permanecen únicamente en local.

Validación del flujo: contratos/permisos, regresiones de API, PostgreSQL aislado
(cobro concurrente, cotización inmutable, recibo/auditoría y rollback), navegador
móvil con APIs interceptadas. El script `scripts/verify-driver-payment.cjs` usa
assets compilados locales; `VERIFY_DRIVER_PAYMENT_PRODUCTION=1` usa los publicados
sin enviar cobros reales. Registrar resultados y datos de reversión al activar.

Verificado en el checkout aislado: instalación con lockfile fijo, generación de
Prisma, typecheck y build de todo el workspace, 720 pruebas de API y 7 pruebas en
PostgreSQL local aislado. Pasaron los seis recorridos móviles. Las 19 pruebas DB
opcionales se omiten en la ejecución general; las siete relevantes se ejecutaron
por separado. El comando lint no tiene scripts definidos en los paquetes.
