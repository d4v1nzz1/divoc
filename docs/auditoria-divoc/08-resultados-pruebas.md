# 08 - Resultados de pruebas

## Ejecutado

- `pnpm typecheck`: pasa.
- `pnpm test` inicial: falla por mock incompleto en `itineraries.service.test.ts`.
- Correccion aplicada: agregar mock `prisma.serviceQuote.findFirst`.
- `pnpm --filter @divoc/api test -- src/services/itineraries.service.test.ts`: 12/12 pasa.
- `pnpm test` final: 251/251 pasan, 3 omitidas.
- `pnpm build`: pasa.
- `pnpm lint`: no valida lint real.
- `pnpm audit`: no verificado por bloqueo de salida externa.

## No ejecutado/no verificado

- E2E navegador.
- Restore de backup.
- Smoke HTTP autenticado completo.
- Pruebas de concurrencia contra DB real.
- Seguridad dinamica OWASP.

