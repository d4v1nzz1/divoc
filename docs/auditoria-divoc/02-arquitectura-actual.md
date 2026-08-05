# 02 - Arquitectura actual

## Arquitectura encontrada

```mermaid
flowchart LR
  Public[cdivoc-web] --> API[divoc-api Fastify]
  Ops[divoc-ops] --> API
  Drivers[divoc-drivers] --> API
  Client[midivoc-client] --> API
  Passenger[divoc-passenger] --> API
  Drivers -. Socket.io /driver .-> API
  Ops -. Socket.io /ops .-> API
  Passenger -. Socket.io /passenger .-> API
  API --> DB[(PostgreSQL 17)]
  API --> Jobs[waiting-time cron]
  Caddy[Caddy] --> Public
  Caddy --> Ops
  Caddy --> Drivers
  Caddy --> Client
  Caddy --> Passenger
  Caddy --> API
  Backup[divoc-backup cron] --> DB
```

## Capas reales

- Frontends no acceden a DB directamente; consumen `/api`.
- API registra 141 declaraciones de ruta Fastify.
- Servicios de negocio viven en `apps/divoc-api/src/services`.
- Middleware RBAC vive en `apps/divoc-api/src/middleware/rbac.ts`.
- Prisma schema es la fuente de entidades y restricciones.
- Jobs: `apps/divoc-api/src/jobs/waiting-time.job.ts`.

## Flujo de datos principal

```mermaid
sequenceDiagram
  participant Ops
  participant API
  participant Service
  participant Prisma
  participant DB
  Ops->>API: accion reserva/itinerario
  API->>API: auth + RBAC + Zod
  API->>Service: regla de negocio
  Service->>Prisma: transaccion/consulta
  Prisma->>DB: reservas, eventos, servicios, pagos
  Service-->>API: respuesta serializada
  API-->>Ops: JSON
  API-->>Ops: evento Socket.io cuando aplica
```

## Autenticacion

```mermaid
flowchart TD
  Login[POST /api/auth/login] --> Argon2[verify argon2]
  Argon2 --> JWT[access JWT 15m]
  Argon2 --> Refresh[refresh token httpOnly cookie]
  Refresh --> DB[(refresh_tokens hashed)]
  Protected[Protected route] --> Bearer[Authorization Bearer]
  Bearer --> RBAC[requireRole]
```

## Diferencias contra arquitectura esperada

- OpenAPI existe solo en dev (`/api/docs`), pero no se genero `openapi.yaml` estatico verificable.
- No se encontro CI/CD en `.github`.
- Backups existen como cron y scripts, pero restauracion comprobada no fue verificada.
- MinIO aparece activo localmente, pero no esta reflejado en docs principales.

