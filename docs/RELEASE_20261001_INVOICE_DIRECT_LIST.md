# Invoice — listado directo de cuentas

Aplicación: `a1b0f391292a596605a2e4083457948339919750`.
Base: `29eb9077e22dad6844bf3afd21cd1b64edad8c56`.
Tag: `release-20261001-invoice-direct-list`.
Rama: `fix/invoice-direct-list-20261001`.

El menú **Invoice** muestra las tarjetas, búsqueda, filtros y paginación
directamente en `/invoice`, siguiendo la referencia del usuario. Se eliminó la
pantalla con el botón «Abrir INVOICE». Seleccionar una cuenta abre su modal de
administración; cerrar o volver a todas las cuentas revela el listado conservando
sus filtros. Menú, título, tarjetas y modal usan **Invoice**, sin mayúsculas completas.

Validación local: compilación OPS con TypeScript aprobada; navegador real para
ADMIN/OPS/COORDINADOR a 1440 y 390 px, incluyendo entrada directa, búsqueda,
conservación de filtros, regreso al menú, notas, facturas/pagos y anticipos.
Seis regresiones adicionales desde las tarjetas de Reservaciones aprobaron
foco, cierre anticipado, conflicto y confirmación de cobro. APIs interceptadas.

## Despliegue

Publicado el **1 de octubre de 2026 a las 23:59:18 UTC** en
https://ops.cdivoc.com/invoice. Cinco portales HTTP 200, API/BD saludables.
Ocho archivos publicados coinciden con el build local por SHA-256. Las seis
combinaciones de rol/tamaño también aprobaron sobre los assets publicados.
Se despliega únicamente OPS. La imagen anterior queda conservada en
`divoc-rollback/divoc-ops:pre-invoice-direct-20261001`.
Los otros ocho contenedores conservaron imagen y fecha de inicio.
OPS activo: `sha256:a6e899ac78871d2d0c06df691ac963ca976ad760269e1a04ee325b560d29e775`.

Bundle: `divoc-release-20261001-invoice-direct-list.bundle`.
SHA-256: `d0c2ee1752ae6321e7e51a9f49648437a7c20811f5f3764c08d032322f5a397e`.
Scripts y evidencias en Hetzner: `/home/divoc/invoice-direct-*`.

Si esta sigue siendo la release activa, rollback desde `/opt/divoc`:

```sh
docker compose --env-file .env -f docker-compose.prod.yml \
  -f /home/divoc/invoice-direct-rollback.yml \
  up -d --no-build --no-deps divoc-ops
git checkout --detach 29eb9077e22dad6844bf3afd21cd1b64edad8c56
```
