# DIVOC — matriz de red, puertos y DNS

## Puertos

| Servicio | Puerto | Protocolo | Visibilidad actual | Producción | Evidencia | Recomendación |
|---|---:|---|---|---|---|---|
| SSH host | 22 | TCP | Público según firewall | Sí, administrativo | `scripts/provision-ubuntu-production.sh:51-56` | Solo CIDR/IP de administradores; nunca `0.0.0.0/0` permanente |
| Caddy HTTP | 80 | TCP | Público host | Sí | `docker-compose.prod.yml:178-180` | Público para ACME y redirect HTTPS |
| Caddy HTTPS | 443 | TCP | Público host | Sí | `docker-compose.prod.yml:178-180` | Público |
| Caddy HTTP/3 | 443 | UDP | Público host | Opcional/configurado | `docker-compose.prod.yml:181` | Público si se conserva HTTP/3; si se elimina el mapping, cerrar |
| API | 3000 | TCP | Solo `divoc-net`; bind `0.0.0.0` del contenedor | Sí, interno | `server.ts:10-12`; prod compose sin `ports` | No publicar al host/Internet |
| Frontends | 80 | TCP | Solo `divoc-net` | Sí, interno | Dockerfiles `EXPOSE 80`; prod compose sin `ports` | Solo Caddy |
| PostgreSQL | 5432 | TCP | Solo `divoc-net` | Sí, interno | `docker-compose.prod.yml:10-28` | Nunca público |
| PostgreSQL dev | host 5434 -> 5432 | TCP | Host en compose de desarrollo | No | `docker-compose.yml:12-16` | No usar compose dev en producción |
| API dev | host 3000 | TCP | Host en compose de desarrollo | No | `docker-compose.yml:71-72` | No publicar en producción |
| Vite ops/web/drivers/client/passenger | 5173/5174/5175/5176/5177 | TCP | Desarrollo | No | `apps/*/vite.config.ts:26` | Cerrados en producción |
| Socket.io | misma 443 pública -> 3000 interna | HTTP upgrade/WebSocket y polling | Vía Caddy | Sí para ops/drivers/passenger | `Caddyfile.prod:25-28,59-60,94-95,118` | No abrir puerto adicional |

No se encontró listener IPv6 explícito en la aplicación. Caddy/Docker pueden aceptar IPv6 si el host lo tiene, pero no hay registros AAAA ni dependencia IPv6 documentada. IPv6 público: **NO requerido / OPERATOR DECISION**; si se activa, duplicar controles de firewall y crear AAAA deliberadamente.

## DNS y TLS

| Nombre | Servicio | Registro esperado | Puerto | TLS | Fuente |
|---|---|---|---:|---|---|
| `cdivoc.com` | redirect a `www` | A a IPv4 del servidor | 443 | Sí, automático | `Caddyfile.prod:31-34`; `docs/DEVOPS.md:57-70` |
| `www.cdivoc.com` | sitio público + API pública | A | 443 | Sí | `Caddyfile.prod:36-55` |
| `ops.cdivoc.com` | panel ops + API + WS | A | 443 | Sí | `Caddyfile.prod:57-73` |
| `clientes.cdivoc.com` | portal cliente + API | A | 443 | Sí | `Caddyfile.prod:75-90` |
| `conductores.cdivoc.com` | portal conductor + API + WS | A | 443 | Sí | `Caddyfile.prod:92-108` |
| `pasajero.cdivoc.com` | portal token + API + WS | A | 443 | Sí | `Caddyfile.prod:110-131` |

El dominio legacy `divochub.com`/`midivoc.com` aparece en `docker/Caddyfile` y README, pero el manifiesto productivo monta `Caddyfile.prod`, cuya fuente vigente es el único dominio `cdivoc.com`. No crear DNS legacy sin decisión explícita.

TTL, proveedor DNS, estado de propiedad del dominio, IP final, uso de Cloudflare y registros AAAA: **UNKNOWN / REQUIRES OPERATOR DECISION**.

## CORS, proxy y callbacks

- CORS HTTP y Socket.io usan la lista exacta `CORS_ORIGINS`, con credenciales; no se observó wildcard. SOURCE: `apps/divoc-api/src/app.ts:84-89`, `realtime/socket.ts:9-13`.
- Producción exige `CORS_ORIGINS` en Compose y activa `TRUST_PROXY=true`. Como el API no se publica al host y Caddy es el único ingress, el boundary es coherente. SOURCE: `docker-compose.prod.yml:63-69`.
- Caddy solo expone `/api/public/*` en `www`; los otros hosts enrutan scopes según portal. SOURCE: `Caddyfile.prod:39-46,57-121`.
- Socket.io namespaces `/ops` y `/driver` validan JWT y rol; `/passenger` valida token de reservación/expiración. SOURCE: `realtime/socket.ts:16-85`.
- No se encontraron callbacks/webhooks entrantes. `QUOTE_VERIFY_BASE_URL` es URL de verificación documental, no callback.
- El backend escucha `0.0.0.0` dentro del contenedor. Es necesario para el bridge Docker, pero peligroso si se añade un mapping de host.

## Hetzner Firewall propuesto

### INBOUND

| PORT | PROTOCOL | SOURCE | PURPOSE |
|---:|---|---|---|
| 22 | TCP | CIDR(s) administrativos — OPERATOR INPUT REQUIRED | SSH |
| 80 | TCP | `0.0.0.0/0`; `::/0` solo si IPv6 se habilita | ACME y redirect |
| 443 | TCP | `0.0.0.0/0`; `::/0` solo si IPv6 se habilita | HTTPS/API/WebSocket |
| 443 | UDP | mismas fuentes; opcional | HTTP/3 |

Todo lo demás: deny. En particular, no abrir 3000, 5432, 5434 ni 5173-5177. ICMP puede permitirse limitado para diagnóstico/PMTU; no es dependencia de aplicación demostrada.

### OUTBOUND

| PORT | PROTOCOL | DESTINATION | PURPOSE |
|---:|---|---|---|
| 53 | TCP/UDP | resolvers configurados — OPERATOR INPUT REQUIRED | DNS |
| 80 | TCP | Internet | repositorios de paquetes, redirects/ACME |
| 443 | TCP | Internet | ACME, registros/imágenes, geocoding, email API, Object Storage, actualizaciones |
| 123 | UDP | proveedor NTP configurado | sincronización horaria necesaria para TLS/tokens/logs |

Una allowlist de destinos 443 no puede derivarse completamente: registries, mirrors de Ubuntu/Docker, ACME y endpoints S3 pueden cambiar. Si Hetzner Firewall aplica deny outbound, validar resolución DNS, actualizaciones, pull de imágenes, ACME, geocoding, email y Restic. El tráfico 5432 entre contenedores no cruza el firewall Hetzner.
