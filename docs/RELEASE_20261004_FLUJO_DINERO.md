# Flujo del dinero — release desplegada en Hetzner

Activación: **2026-10-05 04:38:08 UTC** (4 de octubre, 22:38 en Denver).
Producción: https://ops.cdivoc.com/invoice.
Commit: `ff837ec8afe22babdb20502dd9fa8571eeb1f4a0`.
Tag: `release-20261004-money-flow`. Base productiva: `6176baf575c37e839be98900dc89e26efbb4ee08`.

## Alcance publicado

Cuenta del servicio con resumen y accesos, anticipos sobre total cotizado,
cotización ordinaria v2, vencimientos desde fin real/acuerdos, reparto revisado
de abonos y conciliación histórica, cierre guiado, cobertura documental,
seguimiento de CxC/calendario y costos vinculados. Incluye diagnóstico y propuesta
de reparto de la cotización aceptada. Se preservan los bloqueos de los recorridos
que todavía no tienen guardado implementado.

La nueva unidad congela el costo de espera registrado por línea en documentos
nuevos. La propuesta admite espera positiva cuando toda la evidencia es válida
y concilia con el total. Históricos sin evidencia no se reconstruyen. Sin cambio
del PDF aceptado, fórmula fiscal o importes anteriores.

[Manual de Usuario - Flujo del dinero](<Manual de Usuario - Flujo del dinero.md>).

**Esta release no completa el plan al 100%.** Siguen pendientes el guardado/consumo
del reparto global, destinos/condiciones y variaciones realizadas; recepción
independiente y aplicaciones/correcciones adicionales; reglas y liquidación de
propinas/comisiones; remanentes de anticipos; revisión independiente y aceptación
con operadores. Las consultas a Daniel sobre contabilidad y remanentes quedaron
pendientes de respuesta. No se atribuye aprobación por silencio.

## Evidencia de esta entrega

- 1,057 pruebas API unitarias/regresión aprobadas. La corrida omitió 184 pruebas
  condicionadas a DB; no se cuentan como aprobadas por estar omitidas.
- 137 pruebas DB ejecutadas aparte y aprobadas: 7 publicación/aceptación y 130
  en 17 suites de anticipos, crédito, abonos, conciliación, cuenta, calendario,
  notas, costos, cierre, regularización, directo, históricos, foráneo y consolidación.
- 20 pruebas OPS y tipos de los 11 paquetes aprobados. Lint no tiene scripts de
  paquete y no se declara validado. Builds API production/OPS en Hetzner aprobados.
- 162 casos de navegador: 48 resumen, 78 cierre guiado, 16 reparto de abonos,
  20 conciliación; pruebas con respuestas sintéticas, sin movimientos reales.
  Los 11 archivos del build OPS final coinciden por SHA-256 con los probados.
- Respaldo productivo restaurado en contenedor aislado; migraciones de 88 a 90
  aprobadas. Conteos y sumas de servicios, pagos, aplicaciones y cotizaciones
  conservados. Contenedor y volumen de ensayo retirados.
- Producción: ADMIN/OPS/Coordinación consultan con 200, DRIVER recibe 403 y
  anónimo 401. Diez cuentas verificadas; sus cotizaciones históricas muestran
  propuesta no disponible. Cero escrituras de negocio en estas verificaciones.
- Navegador real productivo en 1440/390 px: resumen y cierre visibles, cero
  errores JS, sin desbordamiento ni escrituras. La propuesta disponible quedó
  cubierta en DB aislada y escenarios sintéticos, no en estos datos productivos.
- Cinco portales HTTP 200; API y DB saludables; API/OPS sin reinicios ni errores
  de nivel 50/60 durante la revisión. Los otros siete contenedores conservaron
  imagen y fecha de inicio.

Incidencias de verificación: la primera conexión al PostgreSQL recién creado
falló antes de estar listo; al estar disponible pasó. PowerShell trató stderr
informativo de Git como error local, aunque el build remoto terminó BUILD_READY;
se comprobaron salida, imágenes y ensayo. Durante activación hubo un 502
transitorio al recrear API. El primer verificador leyó el envoltorio de la
respuesta como si fuera la factura y falló; se corrigió el verificador para leer
`invoice`, pasó y después se activó OPS. No se modificó la aplicación por esa
corrección ni se repitió la migración/creación de movimientos.

## Versiones y respaldo

API: `sha256:68af068b7541ed879b201fc9eba49295fa1852423ecf9091415c10413c21f80d`.
OPS: `sha256:69e7285b9f30e992931242588e1429d462ceb1351c9858ff17fea4fa039c2ff4`.

Bundle: `/home/divoc/money-flow-20261004.bundle`.
SHA-256: `e02643f2d87957a887c183a854dd3b8c5df87e394e0b9270506319d9d16d803e`.

Respaldo anterior a activar:
`/home/divoc/money-flow-preactivation-20261005T043646Z.sql.gz`.
SHA-256: `c28539c7838e109b87ddf32ebd106d6596f1366a37ae0f0c3f7d83a30060a2b5`.
Gzip e integridad verificados; permanece privado en el servidor.

## Reversión compatible

No restaurar una base anterior encima de pagos nuevos. Las migraciones son
aditivas y se conservan. Tampoco volver al API anterior después de registrar
nuevas atribuciones: sus lectores no acreditan compatibilidad con esos registros.

Para revertir sólo la interfaz manteniendo los lectores actuales, primero
verificar que esta sigue siendo la release activa y ejecutar desde `/opt/divoc`:

```sh
docker compose --env-file .env -f docker-compose.prod.yml \
  -f /home/divoc/money-flow-compatible-rollback.yml \
  up -d --no-build --no-deps divoc-api divoc-ops
```

Esa configuración fija el API de esta release y la imagen OPS anterior. Ante
un problema del API se requiere corregir y publicar una versión compatible;
el respaldo y las imágenes anteriores no autorizan perder movimientos nuevos.

Scripts e inventarios: `/home/divoc/money-flow-*`.
Evidencia local copiada al checkout principal: `docs/evidencia/flujo-dinero/`.
Worktree: `C:/Users/dangu/AppData/Local/Temp/divoc-account-overview-20261003`.
