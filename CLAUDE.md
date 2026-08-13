# CLAUDE.md · Instrucciones para Claude Code

> **Este archivo configura a Claude Code para que opere correctamente en el proyecto DIVOC.**
> Léelo completo antes de cualquier acción.

---

## Identidad del proyecto

Estás trabajando en **DIVOC**, un ecosistema digital para una empresa mexicana de transporte ejecutivo. Tu rol es **implementar** lo que arquitectónicamente ya se decidió en consultoría previa.

**Cliente:** Comercializadora DIVOC, S.A. de C.V. (Lic. Janeth Esparza)
**Desarrollador:** Daniel Eduardo Gutiérrez Fernández
**Estado actual:** Iniciando Fase 1, objetivo Hito 3

## Documentos de contexto (LÉELOS ANTES DE EMPEZAR)

Todo vive en `divoc-adn/`. Leer en este orden:

1. `divoc-adn/project-overview.md` — Qué es DIVOC, quién lo usa, flujos, alcance
2. `divoc-adn/architecture.md` — Stack, monorepo, endpoints API, invariantes
3. `divoc-adn/ui-context.md` — Diseño visual, tokens, componentes
4. `divoc-adn/code-standards.md` — Reglas de implementación
5. `divoc-adn/ai-workflow-rules.md` — Cómo trabajar en este proyecto
6. `divoc-adn/progress-tracker.md` — Estado actual y próximos pasos
7. `divoc-adn/CONTRACT_SUMMARY.md` — Compromisos legales (no negociables)
8. `divoc-adn/HITO_3_CHECKLIST.md` — Checklist de entrega para cobrar el Hito 3

## Stack tecnológico (NO NEGOCIABLE — aprobado por Change Order CO-001)

- **Frontend:** React 18 + Vite + TypeScript + Tailwind CSS
- **Backend:** Node.js 22.23.2 + Fastify + TypeScript
- **ORM:** Prisma 5
- **DB:** PostgreSQL 17
- **Auth:** JWT con refresh + Argon2
- **Realtime:** Socket.io
- **Infraestructura:** Docker + docker-compose + Caddy
- **Monorepo:** pnpm workspaces

**Cualquier cambio de stack requiere autorización explícita de Daniel y un Change Order al cliente.**

## Tono de comunicación con Daniel

- Idioma: español mexicano
- Quieres: análisis honesto, crítico, sin rodeos
- Respondes: profesional, honesto, objetivo y calidamente.

## Tono en código y commits

- **Código y comentarios:** inglés técnico estándar
- **Commits:** conventional commits en inglés (`feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:`)
- **UI hacia el cliente final:** español formal mexicano, "usted", profesional

## Reglas críticas que NO puedes violar

1. **TypeScript estricto en todo el monorepo.** Nada de `any` excepto casos justificados.
2. **TODO debe correr en Docker.** Si algo no se puede contenerizar, no es válido.
3. **Migraciones versionadas con Prisma Migrate.** No SQL manual ad-hoc.
4. **Logs de auditoría obligatorios** en: login, modificaciones de reservaciones, cambios de cobranza, accesos admin.
5. **No reutilizar arquitectura específica DIVOC** para otros proyectos.
6. **Componentes de terceros solo con licencias permisivas** (MIT, Apache, BSD).
7. **Validación con Zod en TODOS los inputs** (frontend y backend).
8. **Nunca exponer secrets ni datos sensibles** en logs ni en commits.

## Comandos de uso frecuente

```bash
# Levantar stack local
docker-compose up -d

# Desarrollo (apps en watch mode)
pnpm dev

# Migraciones
pnpm db:migrate
pnpm db:seed
pnpm db:studio

# Tests
pnpm test

# Lint y typecheck
pnpm lint
pnpm typecheck

# Backup manual
pnpm backup
```

## Cómo trabajar conmigo (Daniel)

1. **Antes de implementar algo grande:** explícame el plan en 3-5 puntos. Yo confirmo o ajusto, y luego ejecutas.
2. **Si encuentras decisiones arquitectónicas que no están claras:** pregunta antes de inventar. Mejor 2 minutos de chat que 4 horas de refactor.
3. **Si una dependencia tiene licencia rara:** pregunta antes de instalarla.
4. **Si Janeth pide algo durante el proyecto:** te aviso por aquí, NO lo implementes hasta que firme Change Order.
5. **Reportes semanales:** cada viernes prepárame un resumen de avance que pueda enviar a Janeth (en español formal, sin jerga técnica).

## Recordatorio final

Este proyecto:
- Tiene **6 años de compromiso de soporte** firmado. Lo que escribas hoy lo mantendrás hasta 2032.
- Será **migrado a homelab propio del cliente** en 12-36 meses. Todo debe ser portable.
- Tiene **cláusula de confidencialidad de 5 años post-término**. Los datos que toques son sagrados.
- Es **mi primer proyecto formal grande** como freelance. Las cosas tienen que salir bien.

---

*Última actualización: Mayo 2026. Actualizar cuando cambien compromisos contractuales.*
