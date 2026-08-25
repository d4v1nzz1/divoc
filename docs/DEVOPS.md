# DIVOC: runbook de producción

Este documento corresponde al primer go-live en un único servidor. Es la fuente
operativa vigente; reemplaza las instrucciones anteriores del CX22 y de múltiples
dominios.

## Arquitectura inicial

- Hetzner CCX23, Ashburn, Ubuntu 24.04 LTS, backups de Hetzner activados.
- Docker Compose ejecuta Caddy, cinco frontends, API, PostgreSQL y respaldos.
- PostgreSQL no publica ningún puerto al host.
- Object Storage privado en Nuremberg guarda copias cifradas con Restic.
- Un solo dominio registrado: `cdivoc.com`.

| Host | Uso |
|---|---|
| `cdivoc.com` | Redirección permanente a `www` |
| `www.cdivoc.com` | Sitio público |
| `ops.cdivoc.com` | Operación y administración |
| `clientes.cdivoc.com` | Portal de clientes |
| `conductores.cdivoc.com` | Portal de conductores |
| `pasajero.cdivoc.com` | Seguimiento de pasajeros |

Este diseño tiene recuperación, no alta disponibilidad: servidor y base de datos
siguen siendo un único punto de falla.

## 1. Acciones externas

### Hetzner Cloud

1. Crear un proyecto exclusivo para DIVOC y habilitar 2FA en las cuentas con acceso.
2. Cargar la llave SSH pública del administrador. No habilitar acceso por contraseña.
3. Crear una Network `divoc-prod`:
   - rango `10.20.0.0/16`;
   - subnet `10.20.1.0/24`;
   - zona `us-east`.
4. Crear un Firewall `divoc-prod`:
   - entrada TCP 22 solamente desde las IP públicas de administración;
   - entrada TCP 80 desde cualquier IPv4/IPv6;
   - entrada TCP y UDP 443 desde cualquier IPv4/IPv6;
   - ICMP opcional;
   - salida permitida.
5. Crear el CCX23 en Ashburn con Ubuntu 24.04, la llave SSH, Network y Firewall.
6. Activar Backups de Hetzner y anotar la IPv4 pública.

Si la IP de administración cambia con frecuencia, se puede permitir SSH temporalmente
desde cualquier IP, pero debe cerrarse apenas se confirme el acceso del usuario
`divoc`.

### Hetzner Object Storage

1. Crear en Nuremberg un bucket privado con un nombre globalmente único.
2. Crear credenciales S3 exclusivas para producción.
3. Guardar access key, secret key y contraseña Restic en el gestor de contraseñas.
4. No pegar secretos en tickets, chat, Git ni capturas.

### DNS

Crear seis registros `A`, todos apuntando a la IPv4 del CCX23:

`@`, `www`, `ops`, `clientes`, `conductores`, `pasajero`.

Si se usa Cloudflare:

1. Mantenerlos inicialmente como **DNS only**.
2. Activar DNSSEC.
3. Después de que Caddy emita los certificados, usar SSL/TLS **Full (strict)**.
4. Solo entonces activar el proxy naranja y volver a comprobar todos los hosts.

No hacen falta seis dominios: son seis registros dentro de `cdivoc.com`.

### Microsoft 365: avisos de reservaciones web

La aplicación usa credenciales de certificado y **Application RBAC de Exchange Online**. No se debe
conceder `Mail.Send` global en **API permissions** de Microsoft Entra: los permisos de Entra y RBAC
son aditivos y el permiso global anularía en la práctica la restricción al buzón.

Se necesita una cuenta con rol **Exchange Administrator** en Entra y capacidad para delegar roles
desde **Organization Management** en Exchange Online.

#### 1. Certificado dedicado

En el servidor, crear un certificado RSA de 3072 bits con vigencia de 12 meses. El archivo combinado
debe contener primero el certificado público y después la llave privada:

```bash
sudo install -d -m 700 -o divoc -g divoc /opt/divoc/secrets
sudo -u divoc sh -c 'umask 077 && openssl req -x509 -newkey rsa:3072 -sha256 -days 365 -nodes \
  -subj "/CN=DIVOC Reservation Mailer" \
  -addext "keyUsage=critical,digitalSignature" \
  -keyout /opt/divoc/secrets/m365-graph.key.pem \
  -out /opt/divoc/secrets/m365-graph.crt.pem && \
  cat /opt/divoc/secrets/m365-graph.crt.pem /opt/divoc/secrets/m365-graph.key.pem \
    > /opt/divoc/secrets/m365-graph.pem && \
  rm /opt/divoc/secrets/m365-graph.key.pem && \
  chmod 600 /opt/divoc/secrets/m365-graph.pem'
```

Subir solamente `m365-graph.crt.pem` a **App registrations > DIVOC Reservation Mailer >
Certificates & secrets > Certificates**. La llave privada y el PEM combinado nunca deben salir del
servidor ni entrar a Git, tickets, chat o respaldos sin cifrar.

#### 2. Aplicación y autorización limitada

1. Registrar una aplicación de tenant único llamada `DIVOC Reservation Mailer`.
2. Anotar **Directory (tenant) ID**, **Application (client) ID** y el **Object ID** de la instancia
   correspondiente en **Enterprise applications**.
3. Eliminar permisos API predeterminados que no se utilicen y confirmar que no exista `Mail.Send`
   como permiso global de Microsoft Graph.
4. Conectarse a Exchange Online y crear el scope y la asignación:

```powershell
Connect-ExchangeOnline

$appId = "APPLICATION_CLIENT_ID"
$servicePrincipalObjectId = "ENTERPRISE_APPLICATION_OBJECT_ID"

New-ServicePrincipal `
  -AppId $appId `
  -ObjectId $servicePrincipalObjectId `
  -DisplayName "DIVOC Reservation Mailer"

New-ManagementScope `
  -Name "DIVOC Reservation Mailbox" `
  -RecipientRestrictionFilter "PrimarySmtpAddress -eq 'reservaciones@cdivoc.com'"

New-ManagementRoleAssignment `
  -Name "DIVOC Reservation Mail.Send" `
  -App $servicePrincipalObjectId `
  -Role "Application Mail.Send" `
  -CustomResourceScope "DIVOC Reservation Mailbox"

Test-ServicePrincipalAuthorization `
  -Identity $servicePrincipalObjectId `
  -Resource reservaciones@cdivoc.com | Format-Table

Test-ServicePrincipalAuthorization `
  -Identity $servicePrincipalObjectId `
  -Resource OTRO_BUZON@cdivoc.com | Format-Table
```

La primera prueba debe devolver `Application Mail.Send` con `InScope=True`; la segunda,
`InScope=False`. Los cambios de permisos de Exchange pueden tardar entre 30 minutos y 2 horas en
reflejarse en llamadas reales, aunque el cmdlet de prueba omite esa caché.

#### 3. Variables, despliegue y activación

Configurar en el `.env` de producción:

```dotenv
RESERVATION_EMAIL_WORKER_ENABLED=false
M365_TENANT_ID=TENANT_ID
M365_CLIENT_ID=APPLICATION_CLIENT_ID
M365_CLIENT_CERTIFICATE_HOST_PATH=/opt/divoc/secrets/m365-graph.pem
RESERVATION_EMAIL_FROM=reservaciones@cdivoc.com
RESERVATIONS_OPS_EMAIL=reservaciones@cdivoc.com
RESERVATION_NOTIFICATION_TO=reservaciones@cdivoc.com
RESERVATION_EMAIL_TIME_ZONE=America/Ciudad_Juarez
```

Docker Compose monta el PEM en `/run/secrets/m365_graph_certificate`; esa ruta interna no se
configura desde el `.env`. Desplegar migraciones y API con el worker apagado, comprobar que una
solicitud controlada queda persistida y genera dos entregas en cola, validar RBAC, cambiar
`RESERVATION_EMAIL_WORKER_ENABLED=true` y recrear `divoc-api`. La cola pendiente se drenará al
arrancar y después se revisará cada minuto.

El API valida al arrancar que el PEM sea legible, incluya certificado y llave privada y esté dentro
de su periodo de vigencia. Un fallo impide activar el worker, sin exponer el certificado en logs.

#### 4. Rotación y rollback

Iniciar la rotación al menos 30 días antes del vencimiento: crear un segundo certificado, subir su
parte pública a la misma aplicación, mantener temporalmente ambos certificados, reemplazar el PEM
del host, recrear `divoc-api`, probar un envío y sólo entonces retirar el certificado anterior de
Entra. La credencial se conserva en memoria, por lo que reemplazar el archivo sin reiniciar no basta.

Para rollback temporal usar `RESERVATION_EMAIL_WORKER_ENABLED=false` y recrear el API. Las
solicitudes continuarán registrándose y los correos permanecerán en cola hasta reactivar el worker.

## 2. Aprovisionar Ubuntu

Desde el equipo del administrador:

```bash
scp scripts/provision-ubuntu-production.sh root@IP_SERVIDOR:/root/
ssh root@IP_SERVIDOR
bash /root/provision-ubuntu-production.sh
```

Conservar abierta esa sesión y comprobar otra antes de continuar:

```bash
ssh divoc@IP_SERVIDOR
docker version
docker compose version
```

El script instala Docker desde el repositorio oficial, Git, actualizaciones
automáticas, Fail2ban y UFW. No deshabilita el acceso inicial hasta que el segundo
login haya sido verificado.

## 3. Publicar y clonar el código

El repositorio debe ser privado. En el servidor, usar una deploy key de solo lectura
o credenciales de máquina; no usar el token personal de una persona.

```bash
sudo chown -R divoc:divoc /opt/divoc
git clone URL_REPOSITORIO_PRIVADO /opt/divoc
cd /opt/divoc
git rev-parse HEAD
```

Registrar el SHA desplegado en el control de cambios.

## 4. Crear `.env` sin exponer secretos

```bash
cd /opt/divoc
cp .env.production.example .env
chmod 600 .env
openssl rand -base64 48
openssl rand -base64 64
openssl rand -base64 64
openssl rand -base64 64
openssl rand -base64 48
nano .env
```

Usar valores distintos para PostgreSQL, JWT access, JWT refresh, verificación de
geocodificación y Restic. Sustituir también correo ACME, endpoint/bucket,
credenciales S3 y los datos legales/contacto del emisor de cotizaciones. La lista
CORS ya contiene únicamente los cinco orígenes públicos autorizados.

Para geocodificacion con Google Maps en produccion, configurar
`GOOGLE_MAPS_API_KEY_SERVER` y revisar [GOOGLE_MAPS_PRODUCTION.md](GOOGLE_MAPS_PRODUCTION.md)
antes del despliegue.

Verificar estructura sin imprimir secretos:

```bash
docker compose --env-file .env -f docker-compose.prod.yml config --quiet
```

## 5. Primer despliegue

```bash
cd /opt/divoc
docker compose --env-file .env -f docker-compose.prod.yml build --pull
docker compose --env-file .env -f docker-compose.prod.yml up -d
docker compose --env-file .env -f docker-compose.prod.yml ps
docker compose --env-file .env -f docker-compose.prod.yml logs --tail=100 divoc-migrate divoc-api caddy
```

`divoc-migrate` aplica migraciones antes de arrancar el API. No ejecutar migraciones
de desarrollo ni `prisma db push` en producción.

## 6. Inicializar respaldo externo

Solo una vez, después de cargar las credenciales S3:

```bash
docker compose --env-file .env -f docker-compose.prod.yml run --rm \
  --entrypoint restic divoc-backup init

docker compose --env-file .env -f docker-compose.prod.yml exec \
  divoc-backup /scripts/backup.sh

docker compose --env-file .env -f docker-compose.prod.yml run --rm \
  --entrypoint restic divoc-backup snapshots
```

El respaldo diario genera primero un dump atómico y checksum, luego cifra y envía
ambos a Object Storage. Conserva 30 diarios, 12 semanales y 12 mensuales. Un snapshot
de Hetzner no sustituye este respaldo externo.

## 7. Crear el primer administrador

Ejecutar en la sesión SSH. La contraseña se solicita sin mostrarse ni quedar en el
historial:

```bash
cd /opt/divoc
read -rp "Correo del administrador: " ADMIN_EMAIL
read -rp "Nombre del administrador: " ADMIN_NAME
read -srp "Contraseña (mínimo 16 caracteres): " ADMIN_PASSWORD
echo
export ADMIN_EMAIL ADMIN_NAME ADMIN_PASSWORD
docker compose --env-file .env -f docker-compose.prod.yml run --rm \
  -e NODE_ENV=production -e ADMIN_EMAIL -e ADMIN_NAME -e ADMIN_PASSWORD \
  divoc-api pnpm --filter @divoc/db admin:create
unset ADMIN_EMAIL ADMIN_NAME ADMIN_PASSWORD
```

El comando rechaza duplicados, exige entorno productivo y almacena Argon2id.

## 8. Validación del go-live

```bash
curl -fsS https://www.cdivoc.com/api/public/health
curl -I https://cdivoc.com
curl -I https://www.cdivoc.com
curl -I https://ops.cdivoc.com
curl -I https://clientes.cdivoc.com
curl -I https://conductores.cdivoc.com
curl -I https://pasajero.cdivoc.com
```

Además:

- iniciar sesión en `https://ops.cdivoc.com`;
- crear un registro de prueba no sensible y confirmar lectura;
- comprobar WebSocket en Operaciones y portal de conductores;
- revisar `docker compose ... ps` y logs sin errores repetidos;
- confirmar el snapshot en Object Storage;
- probar restauración en una base aislada antes de declarar cerrada la puesta en marcha;
- enviar una reservación controlada desde `www.cdivoc.com` y confirmar que la pantalla muestra un folio `SOL-*`;
- confirmar en menos de un minuto el acuse al solicitante, el aviso a `reservaciones@cdivoc.com` y ambas copias en Elementos enviados, todos con el mismo folio;
- si un correo no llega, revisar la alerta **Correo de solicitud no enviado** en OPS y usar **Reintentar correo** después de corregir la configuración de Microsoft 365;
- recordar que `202 Accepted` de Microsoft Graph sólo confirma la aceptación de la solicitud: validar la entrega en las bandejas o mediante el rastreo de mensajes de Exchange.

## 9. Actualización controlada

```bash
cd /opt/divoc
docker compose --env-file .env -f docker-compose.prod.yml exec \
  divoc-backup /scripts/backup.sh
git fetch origin
git checkout SHA_APROBADO
docker compose --env-file .env -f docker-compose.prod.yml build
docker compose --env-file .env -f docker-compose.prod.yml up -d --remove-orphans
docker compose --env-file .env -f docker-compose.prod.yml ps
```

No desplegar directamente una rama mutable sin registrar el SHA. Para rollback de
código, volver al SHA anterior y reconstruir. Las migraciones de base de datos no se
revierten automáticamente: si una migración no es retrocompatible, restaurar el
respaldo conforme a un procedimiento ensayado.

## 10. Operación y emergencia

```bash
# Estado y consumo
docker compose --env-file .env -f docker-compose.prod.yml ps
docker stats --no-stream
df -h

# Logs
docker compose --env-file .env -f docker-compose.prod.yml logs --since=30m divoc-api
docker compose --env-file .env -f docker-compose.prod.yml logs --since=30m caddy

# Reinicio acotado
docker compose --env-file .env -f docker-compose.prod.yml restart divoc-api
```

No publicar 5432, no copiar `.env` fuera del servidor/gestor de secretos y no borrar
volúmenes durante una incidencia. Si el CCX23 falla, crear otro servidor, clonar el
SHA registrado, restaurar el último snapshot Restic y cambiar los seis registros DNS.
