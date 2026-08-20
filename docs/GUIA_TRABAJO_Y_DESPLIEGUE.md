# DIVOC: guía para desarrollar y desplegar sin romper producción

Esta guía describe el flujo vigente de DIVOC después del primer despliegue público.
Está escrita para trabajar desde Windows con VS Code y publicar en el servidor de
Hetzner mediante un bundle de Git verificable.

## 1. El modelo mental

Hay tres lugares distintos. No deben mezclarse:

| Lugar | Para qué sirve | Regla principal |
|---|---|---|
| Computadora local | Programar, probar y crear migraciones | Aquí se modifica el código |
| Git | Historial y versión aprobada | Cada release tiene un commit y un tag |
| Hetzner | Ejecutar producción | Aquí no se programa ni se edita código |

El servidor ejecuta una copia exacta de un commit en estado `detached HEAD`. Esto es
intencional: producción debe apuntar a una versión inmutable, no a una rama que pueda
cambiar accidentalmente.

### Reglas que no se negocian

1. Nunca modificar archivos de la aplicación directamente en `/opt/divoc`.
2. Nunca copiar `.env` desde la computadora al servidor ni agregarlo a Git.
3. Nunca pegar contraseñas, tokens, llaves o el contenido de `.env` en chats.
4. Nunca ejecutar `prisma db push`, `pnpm db:seed` o migraciones de desarrollo en
   producción.
5. Nunca ejecutar `docker compose down -v`: `-v` elimina los volúmenes y puede borrar
   PostgreSQL.
6. Nunca usar `git add .` sin revisar. Agregar únicamente los archivos intencionales.
7. Nunca desplegar sin pruebas, backup, SHA registrado y plan de reversión.

## 2. Datos actuales de producción

- Servidor: `5.161.226.173`
- Usuario SSH: `divoc`
- Directorio: `/opt/divoc`
- Compose: `docker-compose.prod.yml`
- Release inicial: `b1d5c33a744c47719241c350c99f3905459a31e0`
- Sitio: <https://www.cdivoc.com>
- Operaciones: <https://ops.cdivoc.com>
- Clientes: <https://clientes.cdivoc.com>
- Conductores: <https://conductores.cdivoc.com>
- Pasajeros: <https://pasajero.cdivoc.com>
- Alias de pasajeros: <https://pasajeros.cdivoc.com>

Antes de desplegar una configuración que incluya el alias plural, crear y
verificar su registro DNS `A` hacia `5.161.226.173`. Caddy no puede obtener el
certificado TLS de `pasajeros.cdivoc.com` mientras el nombre responda `NXDOMAIN`.

No escribir secretos reales en este documento.

## 3. Preparar una sesión local

Todos los comandos de esta sección se ejecutan en **PowerShell local**, donde el
prompt comienza normalmente con `PS C:\...>`.

```powershell
cd C:\Users\dangu\OneDrive\Desktop\divoc-kickoff

$env:Path = "$env:LOCALAPPDATA\Programs\node-v22.23.2-win-x64;$env:Path"

node --version
pnpm --version
git status --short
```

Versiones esperadas:

```text
Node.js 22.23.2
pnpm 9.12.0
```

Si `pnpm` no está disponible:

```powershell
corepack enable
corepack prepare pnpm@9.12.0 --activate
```

Instalar dependencias de forma reproducible:

```powershell
pnpm install --frozen-lockfile
```

Antes de comenzar, leer `git status --short`. No borrar ni sobrescribir archivos
desconocidos: pueden ser trabajo pendiente.

## 4. Comenzar una tarea

Crear una rama pequeña por cambio. Los ejemplos de nombres son:

- `feat/cotizaciones-pdf`
- `fix/login-clientes`
- `hotfix/error-operaciones`
- `docs/manual-respaldo`

```powershell
git switch -c feat/nombre-corto
```

Si existe un repositorio remoto, actualizar primero la rama base aprobada:

```powershell
git fetch origin
git switch main
git pull --ff-only origin main
git switch -c feat/nombre-corto
```

Si todavía no existe `origin`, omitir esos tres comandos. Conviene configurar un
repositorio privado cuanto antes para que la computadora no sea la única copia del
código.

### Ciclo diario

1. Hacer un cambio pequeño.
2. Revisarlo en el navegador local.
3. Ejecutar pruebas relacionadas.
4. Revisar `git diff`.
5. Crear un commit descriptivo.

```powershell
git status --short
git diff
git add ruta\al\archivo1 ruta\al\archivo2
git diff --cached
git commit -m "feat: descripción concreta del cambio"
```

No trabajar directamente sobre el commit que está desplegado ni crear un nuevo
release por cada línea editada.

## 5. Ejecutar DIVOC localmente

El entorno local usa su propia base de datos. Nunca debe apuntar a la base productiva.

Crear un `.env` local ignorado por Git. Como mínimo debe usar PostgreSQL local en el
puerto `5434` y secretos exclusivos de desarrollo:

```dotenv
DATABASE_URL=postgresql://divoc:DEV_CHANGE_ME@localhost:5434/divoc
POSTGRES_USER=divoc
POSTGRES_PASSWORD=DEV_CHANGE_ME
POSTGRES_DB=divoc
JWT_SECRET=SOLO_DESARROLLO_CAMBIAR
JWT_REFRESH_SECRET=SOLO_DESARROLLO_CAMBIAR
```

Iniciar PostgreSQL local:

```powershell
docker compose up -d postgres
docker compose ps
```

Aplicar migraciones existentes y arrancar las aplicaciones:

```powershell
pnpm db:migrate:deploy
pnpm dev
```

Detener el proceso de desarrollo con `Ctrl + C`. PostgreSQL puede detenerse con:

```powershell
docker compose stop postgres
```

### Datos de demostración

Solo para una base local desechable:

```powershell
pnpm db:seed
```

El seed crea información ficticia y cuentas demo. **Nunca ejecutarlo en producción.**

## 6. Cambios en la base de datos

Una modificación de `packages/db/prisma/schema.prisma` siempre debe incluir una
migración versionada.

Con PostgreSQL local activo:

```powershell
pnpm --filter @divoc/db exec prisma migrate dev --name nombre_descriptivo
pnpm db:generate
```

Después revisar los dos elementos:

```powershell
git diff -- packages/db/prisma/schema.prisma
git status --short packages/db/prisma/migrations
```

Principio recomendado: migraciones **expandir y después contraer**.

1. Agregar primero columnas/tablas compatibles y opcionales.
2. Desplegar código capaz de trabajar con la estructura anterior y la nueva.
3. Migrar o rellenar datos.
4. Eliminar estructuras antiguas en un release posterior.

No renombrar o borrar columnas con datos en el mismo release sin un plan específico
de migración y restauración.

## 7. Gate obligatorio antes de publicar

Cerrar los servidores de desarrollo y ejecutar desde PowerShell:

```powershell
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
git diff --check
git status --short
```

Si el cambio afecta Docker o dependencias, validar también producción localmente:

```powershell
docker compose --env-file .env.production.example `
  -f docker-compose.prod.yml config --quiet

$env:COMPOSE_PARALLEL_LIMIT = "2"
docker compose --env-file .env.production.example `
  -f docker-compose.prod.yml build
```

No desplegar si cualquier comando falla. Resolver la causa; no desactivar la prueba.

Además, comprobar manualmente los flujos afectados: login, permisos, formularios,
API, tiempo real y vista móvil según corresponda.

## 8. Preparar un release

El árbol debe contener únicamente cambios intencionales:

```powershell
git status --short
git diff --cached
git log -3 --oneline
```

Crear el commit final si aún falta:

```powershell
git add ruta\archivo1 ruta\archivo2
git diff --cached
git commit -m "feat: resumen del release"
```

Crear un tag único y un bundle. El tag permite identificar el release sin depender
del nombre de una rama:

```powershell
$ReleaseTag = "release-$(Get-Date -Format 'yyyyMMdd-HHmm')"
$ReleaseSha = git rev-parse HEAD
$Bundle = "$env:TEMP\divoc-$ReleaseTag.bundle"

git tag -a $ReleaseTag -m "DIVOC $ReleaseTag"
git bundle create $Bundle $ReleaseTag
git bundle verify $Bundle
Get-FileHash $Bundle -Algorithm SHA256

Write-Host "TAG=$ReleaseTag"
Write-Host "SHA=$ReleaseSha"
Write-Host "BUNDLE=$Bundle"
```

Registrar el tag, SHA y hash SHA-256 en la bitácora del cambio. Si hay `origin`,
publicar la rama y el tag en el repositorio privado antes del despliegue:

```powershell
git push origin HEAD
git push origin $ReleaseTag
```

## 9. Transferir el release

Todavía en PowerShell local:

```powershell
scp -i "$env:USERPROFILE\.ssh\divoc_production_ed25519" `
  $Bundle `
  divoc@5.161.226.173:/home/divoc/
```

Después conectarse:

```powershell
ssh -i "$env:USERPROFILE\.ssh\divoc_production_ed25519" `
  divoc@5.161.226.173
```

A partir de aquí el prompt debe comenzar con
`divoc@divoc-prod-ash-01`. Los siguientes comandos son de **Ubuntu**, no de
PowerShell.

## 10. Desplegar en Hetzner

Definir los valores que se registraron al crear el release. Sustituir los ejemplos:

```bash
RELEASE_TAG='release-AAAAMMDD-HHMM'
BUNDLE='/home/divoc/divoc-release-AAAAMMDD-HHMM.bundle'
EXPECTED_SHA256='HASH_SHA256_REGISTRADO'
```

### 10.1 Verificar y respaldar

```bash
cd /opt/divoc || exit 1

echo "${EXPECTED_SHA256}  ${BUNDLE}" | sha256sum --check || exit 1

CURRENT_SHA="$(git rev-parse HEAD)"
echo "VERSION_ANTERIOR=${CURRENT_SHA}"

git status --short
docker compose --env-file .env -f docker-compose.prod.yml ps

docker compose --env-file .env -f docker-compose.prod.yml exec \
  divoc-backup /scripts/backup.sh
```

El backup debe terminar correctamente. Mientras Restic no esté configurado, este
respaldo permanece en el mismo servidor y no protege contra pérdida total del host.

Si `git status --short` muestra cambios versionados en el servidor, detener el
despliegue e investigar. No descartarlos automáticamente.

### 10.2 Cargar el commit aprobado

```bash
git fetch "${BUNDLE}" \
  "refs/tags/${RELEASE_TAG}:refs/tags/${RELEASE_TAG}" || exit 1

git checkout --detach "${RELEASE_TAG}^{commit}" || exit 1

git rev-parse HEAD
git status --short
docker compose --env-file .env -f docker-compose.prod.yml config --quiet
```

El SHA mostrado debe ser exactamente el SHA aprobado. `.env` permanece en el
servidor porque Git lo ignora.

### 10.3 Construir sin interrumpir el sitio actual

```bash
export COMPOSE_PARALLEL_LIMIT=2
export DIVOC_RELEASE_SHA="$(git rev-parse HEAD)"
docker compose --env-file .env -f docker-compose.prod.yml build --pull
```

`DIVOC_RELEASE_SHA` queda guardado en las etiquetas OCI de las imágenes del API,
sitio público y portal de pasajeros. Después de activar el release se puede
comprobar el commit exacto sin depender del nombre mutable de la imagen:

```bash
docker inspect divoc-api divoc-cdivoc-web divoc-passenger \
  --format '{{.Name}} {{index .Config.Labels "org.opencontainers.image.revision"}} {{.Image}}'
```

Si el build falla, los contenedores anteriores continúan atendiendo tráfico. Corregir
el código localmente y preparar otro release; no parchear el servidor.

### 10.4 Activar el release

```bash
docker compose --env-file .env -f docker-compose.prod.yml up -d --remove-orphans

docker compose --env-file .env -f docker-compose.prod.yml ps -a
docker compose --env-file .env -f docker-compose.prod.yml logs \
  --no-color --tail=100 divoc-migrate divoc-api caddy
```

Condiciones mínimas de éxito:

- `divoc-migrate` termina con `Exited (0)`;
- PostgreSQL aparece `healthy`;
- API, Caddy, backup y cinco frontends aparecen `Up`;
- no hay errores repetidos en los logs.

## 11. Validar después de cada despliegue

Desde el servidor:

```bash
curl -fsS https://www.cdivoc.com/api/public/health
curl -fsSI https://www.cdivoc.com
curl -fsSI https://ops.cdivoc.com
curl -fsSI https://clientes.cdivoc.com
curl -fsSI https://conductores.cdivoc.com
curl -fsSI https://pasajero.cdivoc.com
curl -fsSI https://pasajeros.cdivoc.com
```

El health debe indicar `status: ok` y `db: ok`; los portales deben responder sin
errores HTTP.

Revisar recursos y errores recientes:

```bash
docker compose --env-file .env -f docker-compose.prod.yml logs \
  --no-color --since=10m divoc-api postgres caddy \
  | grep -Ei 'error|fatal|panic' || echo 'NO_RECENT_CRITICAL_ERRORS'

df -h /
free -h
```

Finalmente probar en incógnito el flujo que cambió. Una respuesta HTTP `200` no
garantiza que botones, permisos o datos funcionen correctamente.

## 12. Rollback

Rollback de código es seguro solamente cuando las nuevas migraciones son compatibles
con el código anterior.

Usar el valor `VERSION_ANTERIOR` registrado antes del despliegue:

```bash
cd /opt/divoc || exit 1
git checkout --detach SHA_ANTERIOR || exit 1

export COMPOSE_PARALLEL_LIMIT=2
docker compose --env-file .env -f docker-compose.prod.yml build
docker compose --env-file .env -f docker-compose.prod.yml up -d --remove-orphans

docker compose --env-file .env -f docker-compose.prod.yml ps -a
curl -fsS https://www.cdivoc.com/api/public/health
```

No intentar deshacer una migración destructiva improvisando SQL. Si el release borró
o transformó datos incompatiblemente:

1. detener escrituras;
2. conservar evidencia y logs;
3. restaurar el backup en una base aislada;
4. validar integridad y conteos;
5. ejecutar un procedimiento de restauración aprobado.

## 13. Hotfix urgente

Urgente no significa sin control:

1. crear `hotfix/descripcion` desde el último SHA desplegado;
2. hacer el cambio mínimo;
3. ejecutar al menos typecheck, tests relacionados y build;
4. crear commit, tag y bundle nuevos;
5. tomar backup;
6. desplegar con el mismo procedimiento;
7. validar y documentar el incidente.

No editar JavaScript dentro de un contenedor ni archivos en `/opt/divoc`.

## 14. Operación rutinaria

Una vez por semana:

```bash
cd /opt/divoc
docker compose --env-file .env -f docker-compose.prod.yml ps -a
docker system df
df -h /
free -h
sudo fail2ban-client status sshd
sudo ufw status verbose
```

Una vez por mes:

- aplicar actualizaciones de Ubuntu en ventana de mantenimiento;
- comprobar renovación y vigencia de HTTPS;
- verificar backups de Hetzner;
- comprobar el backup externo Restic;
- realizar una restauración de prueba en un entorno aislado;
- revisar usuarios con acceso a Hetzner, SSH y producción;
- revisar crecimiento de disco, PostgreSQL y logs.

No ejecutar `docker system prune --volumes`. Si hace falta recuperar espacio, revisar
primero qué ocupa el disco y eliminar únicamente artefactos identificados.

## 15. Qué mejorar a continuación

El flujo de bundle es seguro y auditable, pero manual. La evolución recomendada es:

1. alojar el repositorio en GitHub privado;
2. proteger `main` y exigir pull request;
3. ejecutar typecheck, tests y build en CI;
4. generar imágenes Docker etiquetadas con el SHA;
5. publicarlas en un registro privado;
6. desplegar una imagen aprobada en vez de construir en producción;
7. automatizar smoke tests y rollback;
8. configurar Restic/Object Storage y ensayar restauración;
9. agregar monitoreo y alertas de disponibilidad, disco, memoria y backup.

Hasta implementar esa automatización, este documento es el procedimiento obligatorio.

## 16. Checklist breve por release

### Local

- [ ] Rama específica y cambios revisados.
- [ ] Ningún secreto ni `.env` en Git.
- [ ] Migración incluida si cambió Prisma.
- [ ] `pnpm typecheck`, `pnpm test` y `pnpm build` aprobados.
- [ ] Prueba manual del flujo afectado.
- [ ] Commit, tag, SHA y hash del bundle registrados.

### Servidor

- [ ] Bundle verificado con SHA-256.
- [ ] SHA anterior registrado.
- [ ] Backup completado.
- [ ] Build completado.
- [ ] Migración terminó con código 0.
- [ ] Todos los contenedores están activos.
- [ ] Health y cinco portales validados.
- [ ] Logs y recursos revisados.
- [ ] Resultado del despliegue documentado.
