# Invoice: clientes, fechas y pendientes

Release: `release-20261002-invoice-filters`  
Commit de aplicación: `6176baf575c37e839be98900dc89e26efbb4ee08`  
Base productiva: `a1b0f391292a596605a2e4083457948339919750`

## Comportamiento

Invoice abre directamente el directorio. Permite seleccionar un cliente por
razón social o nombre comercial, acotar fecha de alta y ordenar cuentas por la
primera aceptación registrada de la cotización. La fecha usa Ciudad Juárez y
no se confunde con servicio o emisión de CFDI.

Las vistas Todas, En operación, Por cerrar, Por cobrar y Por conciliar muestran
contadores según los filtros; una cuenta puede aparecer en varios pendientes.
Los totales por moneda incluyen todas las páginas de la selección. Las filas
abren la administración existente y preservan filtros al regresar.

Se utiliza tabla en escritorio y tarjetas en móvil, con filtros secundarios
plegables. Las vistas guardadas son por usuario y navegador, hasta diez, sin
sincronización entre dispositivos. Las cuentas sin fecha registrada permanecen
al final del listado general y no se incluyen en periodos acotados.

La consulta financiera conserva las reglas de cobros de DIVOC: anticipos sin
aplicar y facturas compartidas pendientes de atribución van a conciliación.
No hay cambios al cierre financiero, migraciones ni envíos de correo.

## Validación local

- Compilación de shared-types, API y OPS completada.
- API: 909 pruebas aprobadas; 99 de integración omitidas por la suite general.
- Base PostgreSQL local aislada: 13 pruebas financieras aprobadas, incluidos
  primera aceptación frente a revisiones, límites de fecha de negocio, clientes,
  orden, paginación y totales, anticipos de tramos cancelados y pagos compartidos.
- Navegador: listado y administración, tres roles a 1440/390 px; selección de
  cliente, fechas, orden, vistas guardadas, recarga y persistencia del filtro.
- Regresión de cortes desde Reservaciones: los mismos tres roles y dos tamaños.
- Los recorridos de navegador interceptan todas las API y sockets y no crean
  movimientos financieros reales, incluso cuando apuntan al frontend publicado.

## Entrega

Bundle de aplicación SHA-256:
`afcd899b7559e8d4a6d3c636482939fc42d61f97a89421e5c72283c237c5acf7`.

La activación usa un candado de despliegue, exige la base y el árbol rastreado
esperados, compila API/OPS antes de reemplazarlos y conserva ambas imágenes
anteriores con etiqueta `pre-invoice-filters-20261002`. El script de reversión
está en `/home/divoc/invoice-filters-rollback.yml`.

## Activación y comprobación en Hetzner

Activado el `2026-10-02T23:04:40Z` en `/opt/divoc`, exclusivamente API y OPS.
Los otros siete contenedores conservaron imagen y hora de arranque. Los cinco
portales respondieron HTTP 200; salud de API y base de datos en estado `ok`.

- API: `sha256:fe9d5de97ef4c7dea62f8809183e4938008d9fe6454586c827eb54eb63acfdfd`.
- OPS: `sha256:202fba9eda8d7c1da4b7a18264cdfc8a350022a3472e6c5fee716008a2bd430c`.
- Respaldo local previo a la activación:
  `/backups/divoc_20261002_170434.sql.gz`, comprobado con `gzip -t`.
  SHA-256: `d62331ac3e5a07f965ee6896e5348e520ec31be2f680e91996439c4346cba838`.
- Coincidieron los hashes de los once módulos compilados de API/shared-types
  verificados y los ocho archivos de OPS publicados, incluido `index.html`.
- Consultas reales de solo lectura: 90 cuentas; clientes, fechas inclusivas,
  orden, vistas y totales entre páginas correctos. ADMIN/OPS/COORDINADOR tienen
  acceso; DRIVER recibe 403 y una consulta anónima 401. La consulta inicial de
  una fila con totales completos tardó 127 ms para ADMIN en esta comprobación.
- Los contenedores API/OPS no declaran Docker Healthcheck: su disponibilidad se
  verificó por HTTP y consultas autenticadas, además de su estado `running`.
- Navegador contra los archivos publicados: seis recorridos aprobados
  (ADMIN/OPS/COORDINADOR, escritorio y móvil), con las APIs interceptadas.
