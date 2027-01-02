# Servicios extemporáneos publicados en Hetzner

Publicado el 25 de septiembre de 2026 a las 14:40:07 UTC.

- Acceso: https://ops.cdivoc.com/reservaciones/extemporaneo
- Menú: Reservaciones → Servicio extemporáneo; roles admin y ops.
- Tag: `release-20260925-historical-services`.
- Commit desplegado: `20284f30964814a710c89501892208169da99535`.
- Commit anterior: `d1bc02454d25eb13a90f82a89eedc75d9ee19231`.
- Bundle: `deliverables/divoc-release-20260925-historical-services.bundle`.
- SHA-256: `facd58f5727e7609aa0231d16bc151ef806f298a584c605a7f9e532d328af2b8`.

API y Operaciones incorporan el registro de servicios realizados nunca capturados,
con CxC, cobro directo, cortesía, prepago 50% y prepago 100%. La captura transaccional
conserva ejecución, recepciones, aplicaciones, saldos, procedencia y auditoría.
Los reportes permiten seleccionar realización o programación. Alcance y límites:
[documentación funcional](RELEASE_20260924_SERVICIOS_EXTEMPORANEOS.md).

La release se preparó en un checkout aislado sobre el commit productivo: conserva
el cambio de forma de pago efectiva del conductor. Los cambios locales pendientes
de cotizaciones, descuentos, seeds y datos de demostración quedaron fuera.

## Verificación

- Instalación con lockfile fijo, generación de Prisma, typecheck y build del workspace.
- 731 pruebas de API aprobadas; 30 pruebas DB opcionales omitidas en esa ejecución.
- 11 pruebas específicas contra PostgreSQL local aislado aprobadas: modalidades,
  concurrencia, reintentos, rollback, facturación/cancelación, saldos y cobro conjunto.
- Cinco recorridos de navegador sobre el build local y sobre los assets publicados,
  con API interceptada: formulario, resumen, confirmación, zona horaria, recuperación
  tras recarga y vista móvil. Verificado también el botón desde Reservaciones.
- HTML y siete assets de OPS publicados coinciden byte a byte con el build validado.
- En la API productiva: cinco vistas previas con importes comprobados, catálogos,
  reportes JSON/CSV por realización y rechazo sin autenticación. Ningún servicio
  ficticio creado; `historical_registrations` seguía vacío al terminar el smoke.
- API/DB saludables, cinco portales HTTP 200, cero reinicios y cero logs error/fatal
  del API después de activar. Se observó un 502 transitorio durante la recreación
  del API; el reintento de salud pasó antes de activar OPS.
- DRIVER, sitio público, cliente, pasajero, PostgreSQL y Caddy conservaron imagen y
  hora de inicio. Espacio libre al finalizar: 14 GB.

## Migración y respaldos

Se comprobaron los checksums de todas las migraciones anteriores. La única pendiente,
`20260924120000_historical_services`, se aplicó correctamente: 82 migraciones en total.
Agrega columnas, tabla y valores de enum; conserva los registros ordinarios.

Respaldo de ensayo: `/backups/divoc_20260925_083404.sql.gz`, 6.8 MB.
SHA-256: `7087dec3dfc2f237b3ebd28a44cbc030a1f521a871488e3df4e1725a0d2848d4`.
Se restauró completo en un PostgreSQL temporal sin red ni puertos, sobre tmpfs.
Después se aplicó la migración; se conservaron las 289 reservaciones y 8 pagos
del respaldo. El contenedor y los datos temporales se eliminaron al terminar.

Respaldo inmediato anterior a migrar: `/backups/divoc_20260925_083959.sql.gz`, 6.8 MB.
SHA-256: `0a46de148a94859da1e9920b96f9597f18db2c4aa75a571c8824d7a6327bcc9a`.
Gzip y checksum verificados. Los respaldos permanecen en Hetzner; Restic no está configurado.

## Reversión

Imágenes previas preservadas:
`divoc-rollback/divoc-api:pre-historical-20260925` y
`divoc-rollback/divoc-ops:pre-historical-20260925`.
Override: `/home/divoc/historical-rollback.yml`.

**Antes de volver al API anterior, comprobar que no hay registros extemporáneos ni
un despliegue posterior.** El lector anterior no considera pagos `historical` en
todas las vistas financieras. Si ya hay registros, conservar los lectores nuevos
y corregir hacia adelante; no restaurar automáticamente el respaldo ni borrar hechos.

Si aún no hay registros y se confirma que esta sigue siendo la release activa,
se pueden restaurar las imágenes anteriores conservando el esquema expandido:

```bash
cd /opt/divoc
docker compose --env-file .env -f docker-compose.prod.yml \
  -f /home/divoc/historical-rollback.yml \
  up -d --no-build --no-deps divoc-api divoc-ops
```

Evidencia remota: `/home/divoc/historical-build.log`,
`/home/divoc/historical-restore.log`, `/home/divoc/historical-api-health.log`
y archivos `historical-unaffected-before.txt` / `historical-unaffected-after.txt`.
