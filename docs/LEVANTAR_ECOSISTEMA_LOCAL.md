# DIVOC Kickoff - Levantar ecosistema local completo

Guia literal para levantar DIVOC en localhost desde PowerShell.

Repo correcto:

```powershell
cd "C:\Users\dangu\OneDrive\Desktop\divoc-kickoff"
```

---

## 1. Entrar al repo DIVOC

```powershell
cd "C:\Users\dangu\OneDrive\Desktop\divoc-kickoff"
```

Verifica que estas en el repo correcto:

```powershell
Get-ChildItem package.json, pnpm-workspace.yaml, docker-compose.yml
```

---

## 2. Validar prerequisitos

```powershell
node -v
pnpm -v
docker -v
docker ps
```

Versiones esperadas:

```text
Node.js: 22.23.2
pnpm: 9.12.0
Docker Desktop: corriendo
```

El proyecto fija Node `22.23.2` y pnpm `9.12.0`; usa `.nvmrc` y el campo `packageManager` de `package.json` para mantener el entorno alineado.

---

## 3. Instalar dependencias

Ejecutar desde la raiz de `divoc-kickoff`:

```powershell
pnpm install
```

Si ya existe `node_modules`, este paso normalmente sera rapido.

---

## 4. Revisar `.env`

Confirma que existe:

```powershell
Test-Path .env
```

Debe responder:

```text
True
```

Valores locales clave esperados dentro de `.env`:

```env
PORT=3000
HOST=127.0.0.1
DATABASE_URL="postgresql://divoc:DEV_CHANGE_ME_BEFORE_PROD@localhost:5434/divoc"
PUBLIC_API_URL=http://127.0.0.1:3000
PUBLIC_WS_URL=ws://127.0.0.1:3000
PUBLIC_OPS_URL=http://localhost:5173
PUBLIC_CDIVOC_URL=http://localhost:5174
PUBLIC_MIDIVOC_URL=http://localhost:5176
```

No pegues secretos en chats ni commits.

---

## 5. Levantar PostgreSQL DIVOC

```powershell
docker-compose up -d postgres
```

Verifica contenedor:

```powershell
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
```

Resultado esperado:

```text
divoc-postgres   Up ... healthy   0.0.0.0:5434->5432/tcp
```

Puerto local de DB:

```text
localhost:5434
```

---

## 6. Generar Prisma Client

```powershell
pnpm db:generate
```

Resultado esperado:

```text
Generated Prisma Client
```

Si falla con `EPERM` sobre `.prisma/client`, significa que la API o algun proceso Node esta usando Prisma. Cierra procesos DIVOC y vuelve a intentar:

```powershell
Get-CimInstance Win32_Process -Filter "name = 'node.exe'" | Where-Object { $_.CommandLine -like '*divoc-kickoff*' } | Select-Object ProcessId,CommandLine
Stop-Process -Id <PID> -Force
pnpm db:generate
```

---

## 7. Correr migraciones

Para aplicar migraciones existentes:

```powershell
pnpm db:migrate:deploy
```

Resultado esperado:

```text
No pending migrations to apply.
```

Si estas creando una migracion nueva durante desarrollo, usa en su lugar:

```powershell
pnpm db:migrate
```

---

## 8. Sembrar datos demo

```powershell
pnpm db:seed
```

Para llenar solamente la Bitacora de rendimiento con una unidad ficticia,
10 cargas del mes vigente, servicios relacionados y una alerta de revision:

```powershell
pnpm db:seed:fleet-performance
```

Este seed es idempotente, identifica sus registros con `DEMO` y rechaza cualquier
`DATABASE_URL` cuyo host no sea local.

Resultado esperado:

```text
Seed complete.
```

Credenciales demo locales:

```text
admin@divoc.mx        / DivocDemo2026!  Ops
carlos@divoc.mx       / DivocDemo2026!  Drivers
juan@empresa-demo.com / DivocDemo2026!  Portal corporativo
```

---

## 9. Levantar la API

Abre una terminal nueva en el repo:

```powershell
cd "C:\Users\dangu\OneDrive\Desktop\divoc-kickoff"
pnpm --filter @divoc/api dev
```

URL esperada:

```text
http://127.0.0.1:3000
```

Health check:

```powershell
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:3000/api/public/health
```

Resultado esperado:

```text
StatusCode: 200
```

---

## 10. Levantar Operaciones

Abre otra terminal:

```powershell
cd "C:\Users\dangu\OneDrive\Desktop\divoc-kickoff"
pnpm --filter @divoc/ops dev
```

URL:

```text
http://localhost:5173
```

Login demo:

```text
admin@divoc.mx / DivocDemo2026!
```

---

## 11. Levantar sitio publico CDIVOC

Abre otra terminal:

```powershell
cd "C:\Users\dangu\OneDrive\Desktop\divoc-kickoff"
pnpm --filter @divoc/cdivoc-web dev
```

URL:

```text
http://localhost:5174
```

---

## 12. Levantar Conductores

Abre otra terminal:

```powershell
cd "C:\Users\dangu\OneDrive\Desktop\divoc-kickoff"
pnpm --filter @divoc/drivers dev
```

URL:

```text
http://localhost:5175
```

Login demo:

```text
carlos@divoc.mx / DivocDemo2026!
```

---

## 13. Levantar MiDIVOC cliente

Abre otra terminal:

```powershell
cd "C:\Users\dangu\OneDrive\Desktop\divoc-kickoff"
pnpm --filter @divoc/midivoc-client dev
```

URL:

```text
http://localhost:5176
```

Login demo:

```text
juan@empresa-demo.com / DivocDemo2026!
```

---

## 14. Levantar portal Pasajero

Abre otra terminal:

```powershell
cd "C:\Users\dangu\OneDrive\Desktop\divoc-kickoff"
pnpm --filter @divoc/passenger dev
```

URL:

```text
http://localhost:5177
```

---

## 15. Mapa final de URLs

```text
API                http://127.0.0.1:3000
API health         http://127.0.0.1:3000/api/public/health
Operaciones        http://localhost:5173
CDIVOC publico     http://localhost:5174
Conductores        http://localhost:5175
MiDIVOC cliente    http://localhost:5176
Pasajero           http://localhost:5177
Postgres           localhost:5434
```

---

## 16. Verificacion rapida completa

Ejecuta desde cualquier PowerShell:

```powershell
foreach ($url in @(
  'http://127.0.0.1:3000/api/public/health',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175',
  'http://localhost:5176',
  'http://localhost:5177'
)) {
  try {
    $r = Invoke-WebRequest -UseBasicParsing $url -TimeoutSec 15
    "$url -> $($r.StatusCode)"
  } catch {
    "$url -> ERROR: $($_.Exception.Message)"
  }
}
```

Resultado esperado:

```text
http://127.0.0.1:3000/api/public/health -> 200
http://localhost:5173 -> 200
http://localhost:5174 -> 200
http://localhost:5175 -> 200
http://localhost:5176 -> 200
http://localhost:5177 -> 200
```

Tambien puedes ver listeners:

```powershell
netstat -ano | Select-String ':3000.*LISTENING|:5173.*LISTENING|:5174.*LISTENING|:5175.*LISTENING|:5176.*LISTENING|:5177.*LISTENING|:5434.*LISTENING'
```

---

## 17. Forma alternativa: levantar todas las apps con un solo comando

Desde la raiz:

```powershell
pnpm dev
```

Importante: el comando raiz corre todos los workspaces en paralelo. Si una app falla, PNPM puede detener el grupo completo. Para una demo o revision estable, usa terminales separadas como se describe arriba.

---

## 18. Apagar ecosistema DIVOC

Cierra las terminales donde corren:

```text
@divoc/api
@divoc/ops
@divoc/cdivoc-web
@divoc/drivers
@divoc/midivoc-client
@divoc/passenger
```

Si algun proceso queda colgado, identifica PIDs:

```powershell
Get-CimInstance Win32_Process -Filter "name = 'node.exe'" | Where-Object { $_.CommandLine -like '*divoc-kickoff*' } | Select-Object ProcessId,CommandLine
```

Cierra solo los PIDs de `divoc-kickoff`:

```powershell
Stop-Process -Id <PID> -Force
```

Para apagar Postgres local:

```powershell
docker-compose stop postgres
```

Para apagar y remover contenedores de este compose:

```powershell
docker-compose down
```

---

## 19. Problemas comunes

### Puerto ocupado

Verifica el puerto:

```powershell
netstat -ano | Select-String ':3000|:5173|:5174|:5175|:5176|:5177'
```

Cierra el PID que corresponda, solo si es de `divoc-kickoff`.

### Prisma EPERM

Cierra API/procesos Node de DIVOC y repite:

```powershell
pnpm db:generate
```

### Docker no responde

Abre Docker Desktop y espera a que diga que esta corriendo. Luego:

```powershell
docker ps
docker-compose up -d postgres
```

### Warning de Node

Si ves:

```text
Unsupported engine: wanted node >=22 <23
```

Aunque las apps lleguen a levantar con otra versión, el runtime fijado para este repo es Node 22.23.2.
