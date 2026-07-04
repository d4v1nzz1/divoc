# DIVOC · DevOps Runbook

> **Audiencia:** Daniel (desarrollador). Janeth no necesita leer esto.  
> **Servidor:** Hetzner CX22 (2 vCPU, 4 GB RAM, 40 GB SSD) — Ubuntu 24.04 LTS  
> **Dominios:** cdivoc.com · divochub.com · midivoc.com

---

## Índice

1. [Primer despliegue](#1-primer-despliegue)
2. [Variables de entorno de producción](#2-variables-de-entorno-de-producción)
3. [Actualizar la aplicación](#3-actualizar-la-aplicación)
4. [Backups y restauración](#4-backups-y-restauración)
5. [Monitoreo y logs](#5-monitoreo-y-logs)
6. [Rollback](#6-rollback)
7. [Gestión de base de datos](#7-gestión-de-base-de-datos)
8. [Renovación de certificados](#8-renovación-de-certificados)
9. [Checklist post-deploy](#9-checklist-post-deploy)

---

## 1. Primer despliegue

### 1.1 Requisitos del servidor

```bash
# Docker Engine
curl -fsSL https://get.docker.com | sh
usermod -aG docker $USER

# Docker Compose plugin
apt-get install -y docker-compose-plugin

# Verificar
docker --version
docker compose version
```

### 1.2 Clonar el repositorio

```bash
cd /opt
git clone <repo-url> divoc
cd divoc
```

### 1.3 Configurar variables de entorno

```bash
cp .env.example .env
nano .env   # Rellenar TODOS los valores. Ver sección 2.
```

### 1.4 Configurar DNS

En el panel de Cloudflare (o donde estén los dominios):

| Registro | Nombre | Valor | Proxy |
|---------|--------|-------|-------|
| A | cdivoc.com | `<IP_HETZNER>` | ☁️ On |
| A | www.cdivoc.com | `<IP_HETZNER>` | ☁️ On |
| A | divochub.com | `<IP_HETZNER>` | ☁️ On |
| A | midivoc.com | `<IP_HETZNER>` | ☁️ On |

⚠️ Caddy necesita resolver los dominios para obtener certificados Let's Encrypt.  
Si Cloudflare está en modo proxy, activar **Full (strict)** SSL/TLS en Cloudflare.

### 1.5 Levantar el stack

```bash
# Construir imágenes y levantar (primera vez, tarda ~3-5 min)
docker compose -f docker-compose.prod.yml up -d --build

# Verificar que todos los servicios estén healthy
docker compose -f docker-compose.prod.yml ps
```

### 1.6 Ejecutar migraciones

```bash
# Entrar al contenedor de la API
docker exec -it divoc-api sh

# Dentro del contenedor
cd /app && pnpm db:migrate

# Salir
exit
```

### 1.7 Verificar

```bash
curl https://cdivoc.com/api/public/health
# Esperado: {"status":"ok","db":"ok"}
```

---

## 2. Variables de entorno de producción

Valores que **deben** cambiar respecto al `.env.example`:

```bash
# Generar secrets seguros
openssl rand -base64 64  # JWT_SECRET
openssl rand -base64 64  # JWT_REFRESH_SECRET

# Passwords fuertes para postgres
openssl rand -hex 32     # POSTGRES_PASSWORD
```

Variables críticas para producción:

| Variable | Valor de prod |
|---------|--------------|
| `LOG_LEVEL` | `warn` |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | Usuario y password fuertes generados, nunca reusar los de desarrollo |
| `JWT_SECRET` | 64 bytes base64 |
| `JWT_REFRESH_SECRET` | 64 bytes base64 (diferente al anterior) |

⚠️ `NODE_ENV`, `DATABASE_URL` y `CORS_ORIGINS` **no se leen de `.env` en producción** — están
fijos directamente en `docker-compose.prod.yml` (`NODE_ENV=production`, `DATABASE_URL` se arma
desde `POSTGRES_USER`/`POSTGRES_PASSWORD`/`POSTGRES_DB`, y `CORS_ORIGINS` lista los 6 dominios
de forma literal). Ponerlos en `.env` no tiene efecto. Si cambia un dominio, editar
`docker-compose.prod.yml` directamente.

---

## 3. Actualizar la aplicación

```bash
cd /opt/divoc

# 1. Obtener cambios
git pull origin main

# 2. Reconstruir solo los servicios que cambiaron
docker compose -f docker-compose.prod.yml up -d --build divoc-api cdivoc-web divoc-ops

# 3. Si hay migraciones nuevas
docker exec -it divoc-api sh -c "cd /app && pnpm db:migrate"

# 4. Verificar
docker compose -f docker-compose.prod.yml ps
curl https://cdivoc.com/api/public/health
```

---

## 4. Backups y restauración

### 4.1 Backup manual

```bash
docker exec divoc-postgres sh -c \
  'POSTGRES_USER=$POSTGRES_USER POSTGRES_PASSWORD=$POSTGRES_PASSWORD \
   POSTGRES_DB=$POSTGRES_DB BACKUP_DIR=/backups /scripts/backup.sh'
```

### 4.2 Configurar backup automático diario

```bash
# Copiar el crontab al servidor
crontab docker/backup.cron

# Verificar
crontab -l
```

El backup corre a las **2:00 AM** y guarda los archivos en el volumen `postgres_backups`.

### 4.3 Ver backups disponibles

```bash
docker exec divoc-postgres ls -lh /backups/
```

### 4.4 Restaurar desde backup

```bash
# 1. Detener la API (evitar escrituras durante restore)
docker compose -f docker-compose.prod.yml stop divoc-api

# 2. Restaurar (reemplaza YYYY MM DD HH MM SS con la fecha del backup)
BACKUP_FILE="divoc_20260523_020000.sql.gz"
docker exec -i divoc-postgres sh -c \
  'PGPASSWORD=$POSTGRES_PASSWORD gunzip -c /backups/'"$BACKUP_FILE"' | \
   psql -U $POSTGRES_USER -d $POSTGRES_DB'

# 3. Reiniciar la API
docker compose -f docker-compose.prod.yml start divoc-api

# 4. Verificar
curl https://cdivoc.com/api/public/health
```

---

## 5. Monitoreo y logs

### Ver logs en tiempo real

```bash
# Todos los servicios
docker compose -f docker-compose.prod.yml logs -f

# Solo la API
docker compose -f docker-compose.prod.yml logs -f divoc-api

# Solo Caddy (access logs)
docker compose -f docker-compose.prod.yml logs -f caddy
```

### Ver logs de acceso de Caddy

```bash
docker exec divoc-caddy tail -f /var/log/caddy/cdivoc-access.log
docker exec divoc-caddy tail -f /var/log/caddy/divochub-access.log
```

### Health checks

```bash
# API
curl https://cdivoc.com/api/public/health

# Estado de contenedores
docker compose -f docker-compose.prod.yml ps

# Uso de recursos
docker stats --no-stream
```

---

## 6. Rollback

```bash
cd /opt/divoc

# Ver commits disponibles
git log --oneline -10

# Volver a un commit específico
git checkout <COMMIT_HASH>

# Reconstruir
docker compose -f docker-compose.prod.yml up -d --build divoc-api cdivoc-web divoc-ops

# Volver a main cuando esté listo
git checkout main
```

---

## 7. Gestión de base de datos

### Acceder a psql

```bash
docker exec -it divoc-postgres psql -U $POSTGRES_USER -d $POSTGRES_DB
```

### Prisma Studio (solo en desarrollo)

```bash
# En tu máquina local con el tunel SSH activo
pnpm db:studio
# Abre http://localhost:5555
```

### Ver migraciones aplicadas

```bash
docker exec -it divoc-api sh -c "cd /app && pnpm --filter @divoc/db exec prisma migrate status"
```

---

## 8. Renovación de certificados

Caddy renueva los certificados Let's Encrypt automáticamente.  
No se requiere acción manual.

Para verificar el estado del certificado:

```bash
docker exec divoc-caddy caddy list-certificates
```

---

## 9. Checklist post-deploy

Ejecutar después de cada deploy importante:

- [ ] `curl https://cdivoc.com/api/public/health` → `{"status":"ok","db":"ok"}`
- [ ] Abrir `https://cdivoc.com` en el navegador — carga el sitio
- [ ] Abrir `https://divochub.com` — carga el panel de login
- [ ] Hacer login con credenciales de admin — dashboard visible
- [ ] Crear una reservación de prueba desde `https://cdivoc.com` — aparece en divochub.com con badge WEB
- [ ] Verificar que el indicador "En vivo" del Dashboard está verde (Socket.io conectado)
- [ ] Comprobar logs sin errores: `docker compose -f docker-compose.prod.yml logs divoc-api | grep ERROR`
- [ ] Verificar que el backup del día existe: `docker exec divoc-postgres ls /backups/`
- [ ] Certificado SSL válido en los 3 dominios
