# Alta de conductores desde Talento — Hetzner

Publicado el **1 de octubre de 2026 a las 17:54:55 UTC**.

- Operaciones: https://ops.cdivoc.com/choferes
- Conductores: https://conductores.cdivoc.com
- Commit publicado: `30d5d67c0ada6d7030fe8096085b342a0e88449f`.
- Tag: `release-20261001-driver-onboarding`.
- Base productiva: `adcfbbd776be9516e9eefffe8547e8eca11f086f`.
- Rama: `feat/driver-onboarding-20261001`.
- Worktree: `C:/Users/dangu/AppData/Local/Temp/divoc-driver-onboarding-20261001`.
- Bundle: `deliverables/divoc-release-20261001-driver-onboarding.bundle`.
- SHA-256 del bundle: `b4e3e21b2ec66e43cf3ab0e47ce8a1d56461079d086586f6a4157e6569050510`.

TALENTO crea la cuenta DRIVER sin expediente. CHOFERES muestra los pendientes y
permite completar y vincular un expediente en una transacción. El portal admite
inicio de sesión pendiente, muestra un aviso y bloquea acciones operativas hasta
completarlo. Identidad, permisos, compatibilidad y endpoints se describen en
[DRIVER_ONBOARDING.md](DRIVER_ONBOARDING.md).

La entrega se integró sobre el commit realmente publicado, conservando las
funciones de Cotizaciones, consolidaciones, foráneos y regularización que no
estaban completas en la rama del workspace principal. Se transfirieron únicamente
los 25 archivos del cambio; se preservó el trabajo local ajeno.

## Verificación

- Instalación con lockfile fijo, generación de Prisma, typecheck y build de todo el workspace aprobados.
- Suite integrada: **888 pruebas aprobadas, 86 omitidas** por sus condiciones de ejecución.
- **6 pruebas PostgreSQL aprobadas** aparte, en una base local de pruebas: creación, login pendiente, finalización, concurrencia, rollback, duplicados, identidad, cambios de rol, eliminación y cuenta inactiva.
- Navegador sobre el build aislado y sobre los archivos publicados: escritorio 1440 px, móvil 390 px, alta desde Talento, identidad precargada, finalización, actualización de ambas pantallas y permisos de ops/coordinador.
- Portal publicado: enlaces directos bloqueados mientras está pendiente y actualización sin recarga al completar. Todas las solicitudes API de estas pruebas de navegador fueron interceptadas; no crearon cuentas ni viajes de prueba en producción.
- Prueba real de lectura en la API: directorio pendiente permite admin/ops/coordinador, rechaza driver y anónimos; perfil de conductor responde correctamente. Los tokens efímeros se generaron y utilizaron dentro del contenedor, sin publicarlos ni crear sesiones persistentes.
- **16 archivos HTML/JS/CSS**, ocho de OPS y ocho de Conductores, coinciden por SHA-256 con la compilación local validada.
- API y DB: `ok`. Cinco portales: HTTP 200. API, OPS y Conductores: activos, cero reinicios y cero logs error/fatal durante la comprobación.
- Se observó un 502 transitorio al recrear la API; el reintento de salud pasó antes de activar las interfaces.

## Operación y respaldo

Se reconstruyeron y recrearon únicamente **divoc-api, divoc-ops y divoc-drivers**.
Sitio público, Clientes, Pasajeros, PostgreSQL, Caddy y backup conservaron imagen y
fecha de inicio. No hubo cambios de esquema, migraciones ni transformaciones de
registros productivos.

Respaldo previo: `/backups/divoc_20261001_115205.sql.gz`, 9.1 MB. Gzip verificado.
SHA-256: `00adf01bdd0da7ae50579fb91d1057890ae1f72ee2a7601366d3ab6cb3f462da`.
El respaldo permanece en Hetzner; Restic sigue sin configurarse.

Imágenes activas:

| Servicio | Imagen |
| --- | --- |
| API | `sha256:9c980e912baec2630c1b3cce11657475a070542b32a2a31b9cc2afd4bf2977d0` |
| OPS | `sha256:f917e39ff773b1093615b48d8b33ef348378cf51eb471193b5843a61e8367489` |
| Conductores | `sha256:48d4432aa47bae09d37373085cf43f24b2dfa5794ec0613a508852471db49a0f` |

## Reversión

Las imágenes anteriores se conservaron como
`divoc-rollback/divoc-{api,ops,drivers}:pre-onboarding-20261001`.
Override: `/home/divoc/onboarding-rollback.yml`.

Antes de revertir, comprobar que esta sigue siendo la release activa y revisar
si ya se crearon cuentas pendientes: el código anterior no ofrece su flujo de
finalización. No eliminar esas cuentas ni restaurar la base de datos; preferir
corregir hacia adelante si ya están en uso.

Desde `/opt/divoc`, la reversión de imágenes es:

```sh
docker compose --env-file .env -f docker-compose.prod.yml \
  -f /home/divoc/onboarding-rollback.yml \
  up -d --no-build --no-deps divoc-api divoc-ops divoc-drivers
```

Scripts, logs, comprobaciones de contenedores, health y hora de activación están
en `/home/divoc/onboarding-*`. Evidencia local de la versión integrada en
`.logs/onboarding-release-*` y, dentro del worktree, `.logs/driver-onboarding/`.
