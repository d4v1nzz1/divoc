# HITO 3 · CHECKLIST DE ENTREGA

> **Objetivo:** Liberar el cobro de $25,000 MXN ($23,833.32 MXN netos) del Hito 3 demostrando que la Fase 1 está completa según los criterios objetivos del contrato.

---

## Criterios objetivos contractuales

> *"cdivoc.com funcional con formulario de reserva conectado al backend, divochub.com con autenticación, dashboard, módulos de reservaciones, flotilla, choferes y clientes operativos; sistema de logs y auditoría activo."*

---

## ✅ Checklist completo

### Backend (divoc-api)

#### Infraestructura básica
- [x] Proyecto Fastify + TypeScript inicializado
- [x] Prisma configurado con schema completo de Fase 1
- [x] Migraciones versionadas funcionando
- [x] Variables de entorno documentadas en `.env.example`
- [x] Servidor de desarrollo corriendo (PostgreSQL nativo — migrado de Docker por estabilidad en Windows)
- [ ] Servidor de producción desplegado en Hetzner ⏳ _bloqueado: DNS pendiente con Janeth_

#### Endpoints públicos
- [x] `GET /api/public/health` retorna 200 con status del sistema
- [x] `GET /api/public/services` retorna catálogo de servicios
- [x] `POST /api/public/reservations` acepta solicitudes web con validación Zod
- [x] Rate limiting activo en endpoints públicos

#### Autenticación
- [x] `POST /api/auth/login` funcional con Argon2
- [x] `POST /api/auth/refresh` rota tokens correctamente
- [x] `POST /api/auth/logout` revoca refresh token
- [x] `GET /api/auth/me` retorna usuario actual
- [x] Middleware JWT protegiendo endpoints privados
- [x] RBAC operativo (admin / ops / driver / client)

#### Reservaciones
- [x] CRUD completo de reservaciones
- [x] Filtros por estatus, fecha, cliente, driver
- [x] Asignación de driver y vehicle
- [x] Cambio de estatus con transiciones válidas
- [x] Badge "WEB" para reservaciones venidas del sitio público
- [x] Soft delete para cancelaciones

#### Flotilla
- [x] CRUD de vehículos
- [x] Filtros por estatus
- [x] Validación de placas únicas
- [x] Capacidad de pasajeros respetada en asignación

#### Choferes
- [x] CRUD de drivers
- [x] Endpoint de disponibilidad (`/api/drivers/:id/availability`)
- [x] Validación de licencias y vigencias
- [x] Status: disponible / en servicio / no disponible

#### Clientes (CxC)
- [x] CRUD de clientes corporativos
- [x] Validación de RFC mexicano
- [x] Cálculo de saldos pendientes
- [x] Estado de cuenta (`/api/clients/:id/statement`)
- [x] Días de crédito configurables por cliente

#### Dashboard
- [x] KPIs del día (ingresos, viajes, ocupación)
- [x] Comparativa día/semana/mes
- [x] Timeline de eventos recientes

#### Logs y auditoría
- [x] Tabla `audit_logs` creada y poblándose
- [x] Login/logout registrados
- [x] Modificaciones de reservaciones registradas
- [x] Cambios en clientes/créditos registrados
- [x] Registro de pagos auditado
- [x] Endpoint `/api/audit-logs` solo para admins

#### Realtime
- [x] Socket.io operativo
- [x] Namespace `/ops` autenticado
- [x] Evento `reservation:created` emitiendo
- [x] Evento `reservation:updated` emitiendo
- [x] Evento `dashboard:update` emitiendo

#### Calidad
- [x] OpenAPI/Swagger documentación generada (visible en `/api/docs` en dev)
- [x] Tests unitarios de servicios críticos (18 tests — state machine + auth)
- [x] Tests de integración de auth y reservaciones (19 tests — 6 auth + 13 reservaciones, 37 total)
- [x] Logs estructurados con Pino
- [x] Health check incluye estado de DB

---

### Frontend público (cdivoc.com)

#### Páginas
- [x] Landing / Inicio con hero y propuesta de valor
- [x] Servicios con catálogo (consume `/api/public/services`)
- [x] Cobertura con zonas de servicio (Juárez ↔ El Paso)
- [x] Contacto con info corporativa, WhatsApp, email
- [x] Formulario de Reserva funcional

#### Formulario de reserva
- [x] Captura: nombre, email, teléfono, fecha, hora, origen, destino, pasajeros, notas
- [x] Validación cliente con Zod (mismo schema que backend)
- [x] Conexión a `POST /api/public/reservations`
- [x] Feedback de éxito/error claro
- [x] Honeypot anti-spam (frontend + backend)
- [x] Confirmación visible para el cliente

#### Calidad
- [x] Responsive mobile-first
- [ ] LCP < 2.5s ⏳ _pendiente medición en producción_
- [x] SEO básico (meta tags, sitemap, robots.txt)
- [ ] Accesibilidad básica (WCAG AA) ⏳ _pendiente auditoría formal_
- [ ] Desplegado en producción con HTTPS ⏳ _bloqueado: DNS_

---

### Frontend operativo (divochub.com)

#### Autenticación
- [x] Página de login funcional
- [x] Manejo de access + refresh tokens
- [x] Logout
- [x] Persistencia de sesión (refresh silencioso cada 13 min + logout automático en fallo)
- [x] Redirect a login si token expira

#### Layout principal
- [x] Sidebar con navegación a módulos
- [x] Header con usuario actual y logout
- [x] Notificaciones realtime visibles (indicador "En vivo" / "Offline")

#### Dashboard
- [x] KPIs visibles: ingresos del día, viajes activos, ocupación
- [x] Gráficos básicos (barras, pie) con Recharts
- [x] Lista de eventos recientes
- [x] **Actualización en vivo vía Socket.io**

#### Módulo de Reservaciones
- [x] Lista con tabla paginada y filtros
- [x] Badge "WEB" en reservaciones del sitio público
- [x] Modal de detalle con todos los datos
- [x] Asignación de driver y vehicle
- [x] Cambio de estatus
- [x] Cancelación con confirmación

#### Módulo de Flotilla
- [x] Lista de vehículos con estatus
- [x] Crear / editar vehículo
- [x] Indicadores visuales de disponibilidad

#### Módulo de Choferes
- [x] Lista de drivers con datos clave
- [x] Crear / editar driver
- [x] Estatus de disponibilidad cambiar rápido (un tap — sin confirmación)
- [x] Documentos vigentes vs vencidos

#### Módulo de Clientes (CxC)
- [x] Lista de clientes con saldos
- [x] Detalle con historial de servicios y pagos
- [x] Estado de cuenta con aging (días vencido)
- [x] Crear / editar cliente

#### Calidad
- [x] Responsive (funcional en tablet mínimo)
- [x] Loading states claros
- [x] Error states con mensajes accionables
- [x] Form validation con feedback inmediato
- [ ] Desplegado en producción con HTTPS ⏳ _bloqueado: DNS_

---

### Infraestructura y DevOps

#### Docker
- [x] `Dockerfile` para divoc-api (dev + prod)
- [x] `Dockerfile` para cada frontend (build estático — cdivoc-web, divoc-ops, divoc-drivers, midivoc-client)
- [x] `docker-compose.yml` para desarrollo
- [x] `docker-compose.prod.yml` para producción
- [ ] `docker-compose up -d` levanta TODO el stack ⏳ _validar en servidor de producción_

#### Caddy / Reverse Proxy
- [x] Caddyfile configurado para 3 subdominios (+ drivoc.com y midivoc.com de Fase 2)
- [ ] HTTPS automático funcionando ⏳ _bloqueado: DNS_
- [ ] Redirección HTTP → HTTPS ⏳ _bloqueado: DNS_
- [x] Headers de seguridad configurados (HSTS, X-Frame, X-Content-Type, Permissions-Policy)

#### Despliegue
- [ ] Servidor Hetzner aprovisionado ⏳ _bloqueado: DNS + dominios con Janeth_
- [ ] DNS apuntando correctamente ⏳ _bloqueado_
- [ ] SSL/TLS válido en los 3 dominios ⏳ _bloqueado_
- [ ] Variables de entorno de producción configuradas ⏳ _bloqueado_
- [ ] Stack arriba 24/7 ⏳ _bloqueado_

#### Backups
- [x] Script `backup.sh` funcional
- [ ] Cron job ejecutando backups diarios ⏳ _requiere servidor de producción_
- [x] Retención de 30 días (configurada en script)
- [x] Documentación de proceso de restore (en `docs/DEVOPS.md`)
- [ ] Prueba de restore validada ⏳ _requiere servidor de producción_

#### Documentación operativa
- [x] `docs/DEVOPS.md` con runbook completo
- [x] Procedimiento de actualización documentado
- [x] Procedimiento de rollback documentado

---

### Documentación funcional

- [x] Manual de usuario básico para el equipo de DIVOC (`docs/MANUAL.md`)
- [x] FAQ de operación común (`docs/FAQ.md`)
- [ ] Capacitación inicial agendada (4 horas según contrato) ⏳ _coordinar con Janeth_

---

### Pre-entrega: validación interna

- [ ] Levantar el stack en limpio con `docker-compose up` (validar en servidor) ⏳
- [ ] Smoke tests pasando en producción ⏳
- [x] Recorrer cada criterio de este checklist con check visual ✓ (sesiones de desarrollo)
- [x] Auto-revisión del código (TODOs eliminados, console.logs limpios)
- [x] Versión del software etiquetada en git (`v1.0.0-fase-1`, `v2.0.0-fase-2`)

### Entrega formal

- [ ] Enviar correo a Janeth con notificación de entrega ⏳
- [ ] Adjuntar Acta de Aceptación pre-llenada (Anexo D) ⏳
- [ ] Agendar sesión de demo (1-2 horas) ⏳
- [ ] Resolver observaciones (si las hay) ⏳
- [ ] Recibir firma del Acta ⏳
- [ ] Emitir CFDI dentro de 2 días hábiles ⏳
- [ ] Cobrar $25,000 MXN ($23,833.32 MXN netos) dentro de 5 días naturales ⏳

---

## 🎯 Definición de "DONE" para Hito 3

1. ✅ Todos los checks de este documento están marcados
2. ✅ El stack está corriendo en producción en Hetzner
3. ✅ Janeth puede entrar a divochub.com, hacer login, navegar todos los módulos sin error
4. ✅ El formulario público en cdivoc.com acepta solicitudes y aparecen en divochub.com con badge WEB
5. ✅ El dashboard se actualiza solito cuando alguien hace cambios (validación de realtime)
6. ✅ Al menos una jornada completa de operación de DIVOC procesada por el sistema
7. ✅ Janeth firma el Acta de Aceptación (Anexo D)
