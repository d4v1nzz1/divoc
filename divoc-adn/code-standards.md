# Code Standards · DIVOC

## General

- TypeScript strict mode everywhere. No `any` without a written justification comment.
- Keep modules single-purpose. One route file per resource, one service file per domain.
- Fix root causes; do not layer workarounds.
- All third-party packages must have MIT, Apache, or BSD license.

## TypeScript

- `strict: true` in every `tsconfig.json` across the monorepo.
- Prefer `interface` for object contracts; `type` for unions and aliases.
- Use Zod for validation at system boundaries; infer TypeScript types from Zod schemas
  (`z.infer<typeof Schema>`) rather than duplicating type definitions.
- Shared schemas live in `packages/shared-types/`. Import from there in both frontend and API.
- Never widen types to work around a constraint; fix the constraint.

## Fastify (divoc-api)

- Register all plugins (jwt, cors, helmet, rate-limit) in `src/plugins/`.
- Every route file exports a Fastify plugin (arrow function accepting `app` instance).
- Route handlers follow this structure:
  1. Parse and validate input (Zod schema).
  2. Check auth + RBAC (`preHandler` hook or inline).
  3. Call the service function.
  4. Write to `audit_logs` if the action is a critical event.
  5. Emit Socket.io event if needed.
  6. Return the response.
- Route handlers must not contain business logic — delegate to `src/services/`.
- Use Fastify's built-in `reply.send()` with typed response shapes.
- All error responses use Fastify's `reply.status(n).send({ error: string, message: string })`.

## Prisma

- Schema in `packages/db/prisma/schema.prisma`. This is the only source of truth for the DB model.
- All schema changes go through `prisma migrate dev` (development) or `prisma migrate deploy`
  (production). No manual SQL changes to the DB.
- Use `prisma.$transaction()` when an operation must be atomic (e.g., creating a service
  record and registering a payment simultaneously).
- Field naming: `camelCase` in schema → `snake_case` in DB via `@map()`. Always add `@map`.
- Soft deletes: use status fields (`cancelled`, `inactive`) rather than `deletedAt` columns
  unless the entity explicitly requires paranoid deletion.

## Validation (Zod)

- Every API route validates its input before any logic runs. If validation fails → 400.
- Zod schemas for request bodies, query params, and route params live in `packages/shared-types/`.
- Frontends import the same schemas for form validation (React Hook Form + Zod resolver).
- Never trust `req.body` directly; always parse through the Zod schema first.

## Authentication & Audit Logs

- Protect private routes with the JWT `preHandler` hook defined in `src/plugins/auth.ts`.
- RBAC checks come immediately after auth: `if (user.role !== 'admin') return reply.status(403)`.
- The following actions MUST write to `audit_logs` before the handler returns:
  - `LOGIN`, `LOGIN_FAILED`, `LOGOUT`
  - `CREATE`, `UPDATE`, `DELETE` on `reservations`
  - `UPDATE` on `clients` (credit terms, credit limit)
  - `CREATE` on `payments`
  - Any admin action (`ACCESS` with resource = `admin`)
- Audit log entries are immutable. Never update or delete rows in `audit_logs`.

## Frontend (React + Vite)

- Default to functional components with hooks.
- Server state (API data) via TanStack Query. No `useEffect` for fetching.
- Client UI state (open/close, tabs, form steps) via Zustand or `useState`.
- Forms always use React Hook Form + Zod resolver. Never build ad-hoc form state.
- All API calls go through a typed Axios instance with JWT interceptor in `src/lib/api.ts`.
  Never call `fetch` directly.
- Separate concerns: `pages/` = route components, `components/` = reusable UI,
  `hooks/` = custom hooks, `lib/` = utilities, API client, helpers.

## Styling

- Tailwind CSS only. No inline styles, no CSS modules, no styled-components.
- Use CSS variable tokens from `ui-context.md`. No hardcoded hex values.
- Responsive: mobile-first. cdivoc.com is production mobile; divochub.com tablet is minimum.
- Dark mode (divochub.com) is the only theme — no toggle, no light variant to maintain.

## File Naming

- Files named after the responsibility they contain, not the technology.
  - `reservation.service.ts` not `prismaReservation.ts`
  - `auth.plugin.ts` not `fastifyJwt.ts`
  - `useReservations.ts` not `tanstackQueryReservations.ts`
- Test files: `*.test.ts` co-located in a `__tests__/` folder next to the file under test.

## Commits

Conventional commits in English:
```
feat: add driver availability endpoint
fix: correct folio generation sequence
chore: update prisma to 5.18
docs: add runbook for backup restore
refactor: extract reservation status machine to service
test: add auth integration tests
```

No emojis in commit messages. No co-author lines unless pair-programming.

## What Not to Do

- Do not add `console.log` in production code; use `app.log` (Pino).
- Do not store secrets in code or `.env` files committed to git. Use `.env.example` for
  key names only.
- Do not write raw SQL queries; use Prisma.
- Do not run anything outside Docker (no local-only dependencies, no "works on my machine").
- Do not add placeholder features or TODOs in committed code that is part of a deliverable.
- Do not invent business rules not defined in context files; add an Open Question to
  `progress-tracker.md` first.
