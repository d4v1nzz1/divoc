# DIVOC · Ecosistema Digital

> **Proyecto formal de desarrollo de software para Comercializadora DIVOC, S.A. de C.V.**
> Cliente: Lic. Janeth Esparza (Dirección General)
> Prestador: Daniel Eduardo Gutiérrez Fernández (freelance)
> Inicio: lunes 11 de mayo de 2026
> Duración estimada: 2 meses
> Monto contrato: $100,000 MXN (4 hitos de $25,000)

---

## 🎯 Objetivo

Construir un **ecosistema digital de tres portales web** sincronizados con un backend centralizado para una empresa mexicana de transporte ejecutivo con operación en Ciudad Juárez ↔ El Paso.

## 🏗️ Arquitectura

```
┌────────────────────────────────────────────────────────────┐
│                        INTERNET                             │
└──────────┬──────────────┬───────────────┬──────────────────┘
           │              │               │
   ┌───────▼─────┐ ┌──────▼─────┐  ┌─────▼──────┐
   │ cdivoc.com  │ │divochub.com│  │midivoc.com │
   │  Público    │ │  Ops       │  │  Cliente   │
   └───────┬─────┘ └──────┬─────┘  └─────┬──────┘
           │              │               │
           └──────────────┼───────────────┘
                          │
              ┌───────────▼───────────┐
              │      divoc-api        │
              │ Fastify + TypeScript  │
              │ + Prisma + Socket.io  │
              └───────────┬───────────┘
                          │
              ┌───────────▼───────────┐
              │   PostgreSQL 17       │
              └───────────────────────┘

Todo dentro de contenedores Docker · Caddy como reverse proxy
```

## 📦 Stack Tecnológico — "Stack E Soberano"

| Capa | Tecnología | Razón |
|------|-----------|-------|
| Frontend | React 18 + Vite + TypeScript + Tailwind CSS | Estándar moderno, sin lock-in |
| Estado servidor | TanStack Query | Líder absoluto en 2026 |
| Backend | Node.js 22.23.2 + Fastify + TypeScript | Más rápido que Express |
| ORM | Prisma | Type-safety + migraciones versionadas |
| Base de datos | PostgreSQL 17 | Portable a cualquier infraestructura |
| Auth | JWT con refresh tokens + Argon2 | Estándar moderno de seguridad |
| Realtime | Socket.io | WebSockets nativos, dashboard en vivo |
| Infraestructura | Docker + docker-compose + Caddy | Portabilidad total |
| Hosting inicial | Hetzner Cloud (~$5 USD/mes) | Barato, sin lock-in |
| Hosting final | Homelab propio del cliente (12-36 meses) | Soberanía total |

**Filosofía:** TODO migrable. TODO portable. TODO bajo control del cliente. Cero dependencia de empresas externas en el largo plazo.

## 🗂️ Estructura del Monorepo

```
divoc/
├── apps/
│   ├── cdivoc-web/        ← Sitio público (cdivoc.com)
│   ├── divoc-ops/         ← Panel operativo (divochub.com)
│   ├── midivoc-client/    ← Portal de cliente (midivoc.com) [Fase 2]
│   └── divoc-api/         ← Backend Fastify
├── packages/
│   ├── shared-types/      ← Tipos TypeScript compartidos
│   ├── ui/                ← Componentes UI compartidos
│   └── db/                ← Schema Prisma + cliente
├── docker/
│   ├── docker-compose.yml ← Stack completo local
│   ├── docker-compose.prod.yml
│   └── Caddyfile
├── docs/
│   ├── ARCHITECTURE.md
│   ├── CONTRACT_SUMMARY.md
│   ├── BUSINESS_CONTEXT.md
│   └── HITO_3_CHECKLIST.md
├── scripts/
│   ├── backup.sh
│   └── seed.ts
├── pnpm-workspace.yaml
├── package.json
└── README.md
```

## 🎯 Estado Actual del Proyecto

**FASE 1 EN CURSO** — entregable: Hito 3 ($25,000 MXN)

Para considerar Fase 1 completa según el contrato, debes entregar:

1. ✅ `divoc-api` completo y desplegado
2. ✅ `cdivoc.com` funcional con formulario de reserva conectado
3. ✅ `divochub.com` con autenticación, dashboard, módulos de reservaciones, flotilla, choferes y clientes operativos
4. ✅ Sistema de logs y auditoría activo

Ver `docs/HITO_3_CHECKLIST.md` para criterios objetivos verificables.

## 📚 Documentación de Contexto

Antes de tocar código, leer en este orden:

1. `docs/BUSINESS_CONTEXT.md` — Qué es DIVOC, quién es el equipo, cómo opera
2. `docs/CONTRACT_SUMMARY.md` — Resumen del contrato firmado y compromisos
3. `docs/ARCHITECTURE.md` — Arquitectura técnica detallada
4. `docs/HITO_3_CHECKLIST.md` — Lo que se debe entregar específicamente

## 🚀 Quick Start

### 1. Prerequisitos

Tener instalado y disponible en terminal:

- `Node.js >= 22`
- `pnpm >= 9`
- `Docker Desktop`

Validar:

```bash
node -v
pnpm -v
docker -v
```

### 2. Instalar dependencias

Desde la raíz del monorepo:

```bash
pnpm install
```

### 3. Revisar variables de entorno

Este proyecto ya incluye `.env`. Antes de correr las apps, confirmar que los valores locales de desarrollo apunten a estos puertos:

```bash
PORT=3000
DATABASE_URL="postgresql://divoc:DEV_CHANGE_ME_BEFORE_PROD@localhost:5434/divoc"
CORS_ORIGINS=http://localhost:5173,http://localhost:5174,http://localhost:5175,http://localhost:5176,http://localhost:5177
PUBLIC_API_URL=http://127.0.0.1:3000
PUBLIC_WS_URL=ws://127.0.0.1:3000
PUBLIC_OPS_URL=http://localhost:5173
PUBLIC_CDIVOC_URL=http://localhost:5174
PUBLIC_DRIVERS_URL=http://localhost:5175
PUBLIC_MIDIVOC_URL=http://localhost:5176
PUBLIC_PASSENGER_URL=http://localhost:5177
```

### 4. Levantar PostgreSQL

La base de datos local corre en Docker.

```bash
docker-compose up -d postgres
```

Puerto local de PostgreSQL:

```bash
localhost:5434
```

### 5. Correr migraciones

Con PostgreSQL ya arriba:

```bash
pnpm db:migrate
```

### 6. Sembrar datos iniciales

Si ocupas datos de prueba:

```bash
pnpm db:seed
```

Credenciales demo locales:

```text
admin@divoc.mx        / DivocDemo2026!  (Ops)
carlos@divoc.mx       / DivocDemo2026!  (Drivers)
juan@empresa-demo.com / DivocDemo2026!  (Portal corporativo)
```

### 7. Levantar `divoc-api`

En una terminal nueva:

```bash
pnpm --filter @divoc/api dev
```

Disponible en:

```bash
http://127.0.0.1:3000
```

### 8. Levantar `divoc-ops`

En otra terminal:

```bash
pnpm --filter @divoc/ops dev
```

Disponible en:

```bash
http://localhost:5173
```

### 9. Levantar `cdivoc-web`

En otra terminal:

```bash
pnpm --filter @divoc/cdivoc-web dev
```

Disponible en:

```bash
http://localhost:5174
```

### 10. Levantar portales restantes

En terminales separadas:

```bash
pnpm --filter @divoc/drivers dev
pnpm --filter @divoc/midivoc-client dev
pnpm --filter @divoc/passenger dev
```

Disponibles en:

```bash
http://localhost:5175
http://localhost:5176
http://localhost:5177
```

### 11. Correr todo lo disponible al mismo tiempo

Si quieres arrancar todas las apps declaradas en `apps/*` con un solo comando:

```bash
pnpm dev
```

> **Importante:** el comando raíz usa `pnpm -r --parallel` con comportamiento
> *fail-fast*. Si un workspace termina o falla, pnpm puede cerrar también los
> demás procesos del grupo.
>
> Para diagnosticar una aplicación o mantener un entorno parcial estable,
> inicia cada servicio con su comando `pnpm --filter ... dev` en una terminal
> independiente. Así, el fallo o reinicio de una app no interrumpe las demás.

Resultado esperado:

- `divoc-api` corre en `http://127.0.0.1:3000`
- `divoc-ops` corre en `http://localhost:5173`
- `cdivoc-web` corre en `http://localhost:5174`
- `divoc-drivers` corre en `http://localhost:5175`
- `midivoc-client` corre en `http://localhost:5176`
- `divoc-passenger` corre en `http://localhost:5177`

Mapa oficial de desarrollo local:

| Servicio | Workspace | URL |
|---|---|---|
| API | `@divoc/api` | `http://127.0.0.1:3000` |
| Operaciones | `@divoc/ops` | `http://localhost:5173` |
| Sitio público | `@divoc/cdivoc-web` | `http://localhost:5174` |
| Conductores | `@divoc/drivers` | `http://localhost:5175` |
| MiDIVOC | `@divoc/midivoc-client` | `http://localhost:5176` |
| Pasajero | `@divoc/passenger` | `http://localhost:5177` |

## 🔐 Variables de Entorno

Ver `.env.example` para la lista completa. Los valores clave para desarrollo local son:

```bash
NODE_ENV="development"
PORT=3000
DATABASE_URL="postgresql://divoc:DEV_CHANGE_ME_BEFORE_PROD@localhost:5434/divoc"
JWT_SECRET="<generar con openssl rand -base64 64>"
JWT_REFRESH_SECRET="<generar con openssl rand -base64 64>"
CORS_ORIGINS="http://localhost:5173,http://localhost:5174,http://localhost:5175,http://localhost:5176,http://localhost:5177"
PUBLIC_API_URL="http://127.0.0.1:3000"
PUBLIC_WS_URL="ws://127.0.0.1:3000"
PUBLIC_OPS_URL="http://localhost:5173"
PUBLIC_CDIVOC_URL="http://localhost:5174"
PUBLIC_DRIVERS_URL="http://localhost:5175"
PUBLIC_MIDIVOC_URL="http://localhost:5176"
PUBLIC_PASSENGER_URL="http://localhost:5177"
```

## 💾 Backups

Backups automatizados por `pg_dump` + cron. Ver `scripts/backup.sh`.
**Bajo control total del cliente** — los respaldos viven donde DIVOC decida (NAS, S3 propio, homelab).

## 👤 Tono del proyecto

- **Cliente:** Lic. Janeth Esparza — formal, "usted", profesional mexicano.
- **Equipo de Daniel ↔ Claude Code:** español mexicano, "compadre", técnico-cómplice.
- En el código y los commits: inglés técnico.
- En la UI para el cliente: español formal mexicano.

## 🎨 Identidad Visual

Pendiente recibir de DIVOC:
- Logo vectorial (requerido día 1)
- Confirmación de dominios cdivoc.com, divochub.com, midivoc.com
- Paleta y tipografía corporativa (definir en proyecto si no la tienen)

## 📜 Compromisos Contractuales Clave

- **Garantía extendida:** 6 meses post-entrega (sin costo)
- **Soporte post-garantía:** 6 años con estructura escalonada
  - Meses 1-24: disponibilidad obligatoria @ $580 MXN/hora
  - Meses 25-72: mejor esfuerzo razonable @ $580 MXN/hora ajustada por INPC
- **No reutilización:** la arquitectura específica DIVOC no se reutiliza para terceros
- **Cesión total de PI al cliente** al recibir el último pago
- **Comunicación semanal de avance** todos los viernes

---

*Stack E aprobado mediante Change Order CO-001 firmado el [fecha por completar]*
