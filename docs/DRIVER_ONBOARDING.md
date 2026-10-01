# Alta de conductores desde Talento

Implementado el 1 de octubre de 2026.

## Flujo

1. Administración registra en **Talento** una cuenta con rol **Conductor**, nombre, correo, contraseña y foto opcional.
2. La cuenta se guarda con `driverId = null` y aparece como **Expediente pendiente** en Talento y Choferes.
3. **Completar expediente** abre Choferes con la identidad precargada. Administración, Operaciones y Coordinación pueden capturar los datos operativos con sus permisos actuales.
4. El servidor crea el expediente y lo vincula a la cuenta original en una transacción serializable. Los cambios se reflejan en las listas y en el portal mediante invalidación de caché y eventos en tiempo real.
5. El expediente completo participa en las reglas existentes de disponibilidad, licencia y asignación.

Talento conserva la opción secundaria **Vincular expediente existente**, que permite incorporar expedientes anteriores sin cuenta. La selección es explícita; no se vinculan personas por coincidencias de nombre o correo. La acción principal de alta en Choferes abre Talento con el rol Conductor seleccionado. Los usuarios sin permisos administrativos reciben una indicación para solicitar el alta y pueden completar los pendientes.

## Identidad, acceso y operación

- En cuentas vinculadas, Talento administra nombre, correo y foto. Nombre y correo se sincronizan hacia Driver; la fotografía se obtiene de la cuenta.
- Choferes administra teléfono, licencia, modalidad, remuneración, documentos y estado operativo. La API rechaza cambios de nombre o correo que difieran de la cuenta vinculada.
- Los expedientes anteriores sin cuenta conservan sus datos y su edición de identidad hasta vincularlos.
- Cuenta activa, expediente completo y disponibilidad operativa son conceptos independientes. Completar un expediente no reactiva una cuenta desactivada.
- Una cuenta activa pendiente puede iniciar sesión. El portal muestra **Expediente pendiente de completar** y evita montar las pantallas operativas, incluso con enlaces directos.
- La API del portal consulta el vínculo actual, devuelve perfil pendiente y lista vacía de viajes, y rechaza las demás solicitudes del pendiente con `403 / DRIVER_PROFILE_PENDING`.
- Cambiar el rol, desvincular o eliminar una cuenta conserva el expediente operativo y su foto conforme a las reglas existentes. Las reglas de conservación de autoría y revocación de sesiones siguen vigentes.

## API

| Operación | Permiso | Resultado |
| --- | --- | --- |
| `POST /api/internal-users`, rol `driver` sin `driverId` | Admin | Cuenta pendiente |
| `GET /api/drivers/pending` | Admin, ops, coordinador | Directorio paginado de pendientes con identidad, foto y estado de acceso |
| `GET /api/drivers/pending/:id` | Admin, ops, coordinador | Identidad precargada del pendiente |
| `POST /api/drivers/pending/:id/complete` | Admin, ops, coordinador | Crea y vincula el expediente; acepta únicamente datos operativos |
| `GET /api/driver/me/profile` | Conductor activo | `{ profile: null, onboardingStatus: 'pending' }` o perfil completo |

La finalización utiliza una actualización condicional de la cuenta más aislamiento serializable. Los reintentos sobre una cuenta completada devuelven `409`, sin crear otro expediente. Las restricciones únicas de correo, licencia y `driverId` permanecen. Los errores de concurrencia y duplicados tienen mensajes en español. Tanto el alta de Driver como su vínculo se auditan dentro de la misma transacción.

## Archivos principales

- `packages/shared-types/src/index.ts`: cuenta DRIVER sin expediente, contrato de finalización y tipo del pendiente.
- `apps/divoc-api/src/services/internal-users.service.ts`: altas pendientes y administración de identidad.
- `apps/divoc-api/src/services/drivers.service.ts`: consulta de pendientes, finalización atómica y protección de identidad.
- `apps/divoc-api/src/routes/drivers.ts`, `internal-users.ts`, `driver-portal.ts`: endpoints, permisos, notificaciones y bloqueo operativo.
- `apps/divoc-api/src/services/driver-portal.service.ts`: identidad del perfil desde Talento.
- `apps/divoc-ops/src/components/talent/TalentModal.tsx`, `components/layout/Sidebar.tsx`, `pages/Choferes.tsx`: flujo y navegación de alta, pendientes y finalización.
- `apps/divoc-ops/src/lib/api.ts`, `src/types/index.ts`: contratos de interfaz.
- `apps/divoc-drivers/src/components/AppLayout.tsx`, `pages/Perfil.tsx`, `lib/api.ts`: estado pendiente y actualización del portal.
- `packages/realtime-client/src/index.ts`: coherencia de caché para Talento y el perfil del conductor.

## Validación

- Typecheck de API, OPS y portal del conductor.
- Suite general de API: **836 pruebas aprobadas; 39 omitidas** por sus condiciones de ejecución.
- Pruebas dedicadas de PostgreSQL: **6 aprobadas**, ejecutadas aparte sobre `divoc_onboarding_test_20261001`, una base local separada. Comprueban inicio de sesión pendiente, finalización, concurrencia, rollback tras fallo de auditoría, duplicados, identidad, cambios de rol, eliminación y acceso desactivado.
- Navegador con API interceptada: escritorio de 1440 px y móvil de 390 px; creación desde Talento, finalización con identidad precargada, actualización de Talento, permisos de ops/coordinador, bloqueo de enlaces directos y actualización del portal sin recarga.
- Compilación de producción de OPS y portal del conductor.

Pruebas específicas: `services/internal-users.service.test.ts`, `services/drivers.service.test.ts`, `services/auth.service.integration.test.ts`, `services/driver-onboarding.db.test.ts`, `routes/internal-users.test.ts`, `routes/driver-onboarding.test.ts` y `routes/driver-portal.test.ts`, dentro de `apps/divoc-api/src`.

El navegador se verifica con `node scripts/verify-driver-onboarding.cjs`, usando `PLAYWRIGHT_MODULE` si Playwright está instalado fuera del proyecto. Requiere las interfaces locales en 5173 y 5175. Evidencia en `.logs/driver-onboarding/`.

Para ejecutar las pruebas PostgreSQL, configurar `DATABASE_URL` hacia una **base local de pruebas** con el esquema actualizado y `RUN_DB_INTEGRATION=1`; después ejecutar `pnpm --filter @divoc/api exec vitest run src/services/driver-onboarding.db.test.ts`. El test valida el destino y elimina únicamente sus propias fixtures.

## Migración y publicación

**No requiere migración de datos ni cambios al esquema Prisma.** Se aprovechan `User.driverId` nullable/único y la relación existente. No se generan expedientes ficticios ni se alteran registros existentes durante la instalación.

API, OPS y portal del conductor publicados juntos en Hetzner el 1 de octubre de 2026. Commit, verificaciones, respaldo y reversión: [RELEASE_20261001_DRIVER_ONBOARDING.md](RELEASE_20261001_DRIVER_ONBOARDING.md).
