# HITO 3 · CHECKLIST DE ENTREGA

> **Objetivo:** Liberar el cobro de $32,000 MXN del Hito 3 demostrando que la Fase 1 está completa según los criterios objetivos del contrato.

---

## Criterios objetivos contractuales

> *"cdivoc.com funcional con formulario de reserva conectado al backend, divochub.com con autenticación, dashboard, módulos de reservaciones, flotilla, choferes y clientes operativos; sistema de logs y auditoría activo."*

---

## ✅ Checklist completo

### Backend (divoc-api)

#### Infraestructura básica
- [ ] Proyecto Fastify + TypeScript inicializado
- [ ] Prisma configurado con schema completo de Fase 1
- [ ] Migraciones versionadas funcionando
- [ ] Variables de entorno documentadas en `.env.example`
- [ ] Servidor de desarrollo corriendo en Docker
- [ ] Servidor de producción desplegado en Hetzner

#### Endpoints públicos
- [ ] `GET /api/public/health` retorna 200 con status del sistema
- [ ] `GET /api/public/services` retorna catálogo de servicios
- [ ] `POST /api/public/reservations` acepta solicitudes web con validación Zod
- [ ] Rate limiting activo en endpoints públicos

#### Autenticación
- [ ] `POST /api/auth/login` funcional con Argon2
- [ ] `POST /api/auth/refresh` rota tokens correctamente
- [ ] `POST /api/auth/logout` revoca refresh token
- [ ] `GET /api/auth/me` retorna usuario actual
- [ ] Middleware JWT protegiendo endpoints privados
- [ ] RBAC operativo (admin / ops / client)

#### Reservaciones
- [ ] CRUD completo de reservaciones
- [ ] Filtros por estatus, fecha, cliente, driver
- [ ] Asignación de driver y vehicle
- [ ] Cambio de estatus con transiciones válidas
- [ ] Badge "WEB" para reservaciones venidas del sitio público
- [ ] Soft delete para cancelaciones

#### Flotilla
- [ ] CRUD de vehículos
- [ ] Filtros por estatus
- [ ] Validación de placas únicas
- [ ] Capacidad de pasajeros respetada en asignación

#### Choferes
- [ ] CRUD de drivers
- [ ] Endpoint de disponibilidad (`/api/drivers/:id/availability`)
- [ ] Validación de licencias y vigencias
- [ ] Status: disponible / en servicio / no disponible

#### Clientes (CxC)
- [ ] CRUD de clientes corporativos
- [ ] Validación de RFC mexicano
- [ ] Cálculo de saldos pendientes
- [ ] Estado de cuenta (`/api/clients/:id/statement`)
- [ ] Días de crédito configurables por cliente

#### Dashboard
- [ ] KPIs del día (ingresos, viajes, ocupación)
- [ ] Comparativa día/semana/mes
- [ ] Timeline de eventos recientes

#### Logs y auditoría
- [ ] Tabla `audit_logs` creada y poblándose
- [ ] Login/logout registrados
- [ ] Modificaciones de reservaciones registradas
- [ ] Cambios en clientes/créditos registrados
- [ ] Registro de pagos auditado
- [ ] Endpoint `/api/audit-logs` solo para admins

#### Realtime
- [ ] Socket.io operativo
- [ ] Namespace `/ops` autenticado
- [ ] Evento `reservation:created` emitiendo
- [ ] Evento `reservation:updated` emitiendo
- [ ] Evento `dashboard:update` emitiendo

#### Calidad
- [ ] OpenAPI/Swagger documentación generada
- [ ] Tests unitarios de servicios críticos
- [ ] Tests de integración de auth y reservaciones
- [ ] Logs estructurados con Pino
- [ ] Health check incluye estado de DB

---

### Frontend público (cdivoc.com)

#### Páginas
- [ ] Landing / Inicio con hero y propuesta de valor
- [ ] Servicios con catálogo (consume `/api/public/services`)
- [ ] Cobertura con zonas de servicio (Juárez ↔ El Paso)
- [ ] Contacto con info corporativa, WhatsApp, email
- [ ] Formulario de Reserva funcional

#### Formulario de reserva
- [ ] Captura: nombre, email, teléfono, fecha, hora, origen, destino, pasajeros, notas
- [ ] Validación cliente con Zod (mismo schema que backend)
- [ ] Conexión a `POST /api/public/reservations`
- [ ] Feedback de éxito/error claro
- [ ] Honeypot anti-spam
- [ ] Confirmación visible para el cliente

#### Calidad
- [ ] Responsive mobile-first
- [ ] LCP < 2.5s
- [ ] SEO básico (meta tags, sitemap, robots.txt)
- [ ] Accesibilidad básica (WCAG AA)
- [ ] Desplegado en producción con HTTPS

---

### Frontend operativo (divochub.com)

#### Autenticación
- [ ] Página de login funcional
- [ ] Manejo de access + refresh tokens
- [ ] Logout
- [ ] Persistencia de sesión (refresh en background)
- [ ] Redirect a login si token expira

#### Layout principal
- [ ] Sidebar con navegación a módulos
- [ ] Header con usuario actual y logout
- [ ] Notificaciones realtime visibles

#### Dashboard
- [ ] KPIs visibles: ingresos del día, viajes activos, ocupación
- [ ] Gráficos básicos (línea, barras) con Recharts
- [ ] Lista de eventos recientes
- [ ] **Actualización en vivo vía Socket.io**

#### Módulo de Reservaciones
- [ ] Lista con tabla paginada y filtros
- [ ] Badge "WEB" en reservaciones del sitio público
- [ ] Modal de detalle con todos los datos
- [ ] Asignación de driver y vehicle
- [ ] Cambio de estatus
- [ ] Cancelación con confirmación

#### Módulo de Flotilla
- [ ] Lista de vehículos con estatus
- [ ] Crear / editar vehículo
- [ ] Indicadores visuales de disponibilidad

#### Módulo de Choferes
- [ ] Lista de drivers con datos clave
- [ ] Crear / editar driver
- [ ] Estatus de disponibilidad cambiar rápido (un tap — sin confirmación)
- [ ] Documentos vigentes vs vencidos

#### Módulo de Clientes (CxC)
- [ ] Lista de clientes con saldos
- [ ] Detalle con historial de servicios y pagos
- [ ] Estado de cuenta con aging (días vencido)
- [ ] Crear / editar cliente

#### Calidad
- [ ] Responsive (funcional en tablet mínimo)
- [ ] Loading states claros
- [ ] Error states con mensajes accionables
- [ ] Form validation con feedback inmediato
- [ ] Desplegado en producción con HTTPS

---

### Infraestructura y DevOps

#### Docker
- [ ] `Dockerfile` para divoc-api (dev + prod)
- [ ] `Dockerfile` para cada frontend (build estático)
- [ ] `docker-compose.yml` para desarrollo
- [ ] `docker-compose.prod.yml` para producción
- [ ] `docker-compose up -d` levanta TODO el stack

#### Caddy / Reverse Proxy
- [ ] Caddyfile configurado para 3 subdominios
- [ ] HTTPS automático funcionando
- [ ] Redirección HTTP → HTTPS
- [ ] Headers de seguridad (HSTS, X-Frame, X-Content-Type)

#### Despliegue
- [ ] Servidor Hetzner aprovisionado
- [ ] DNS apuntando correctamente
- [ ] SSL/TLS válido en los 3 dominios
- [ ] Variables de entorno de producción configuradas
- [ ] Stack arriba 24/7

#### Backups
- [ ] Script `backup.sh` funcional
- [ ] Cron job ejecutando backups diarios
- [ ] Retención de 30 días
- [ ] Documentación de proceso de restore
- [ ] Prueba de restore validada (al menos una vez)

#### Documentación operativa
- [ ] `docs/DEVOPS.md` con runbook completo
- [ ] Procedimiento de actualización documentado
- [ ] Procedimiento de rollback documentado

---

### Documentación funcional

- [ ] Manual de usuario básico para el equipo de DIVOC
- [ ] FAQ de operación común
- [ ] Capacitación inicial agendada (4 horas según contrato)

---

### Pre-entrega: validación interna

- [ ] Levantar el stack en limpio con `docker-compose up` (validar que NO hay nada manual)
- [ ] Smoke tests pasando en producción
- [ ] Recorrer cada criterio de este checklist con check visual
- [ ] Auto-revisión del código (TODOs eliminados, console.logs limpios)
- [ ] Versión del software etiquetada en git (`v1.0.0-fase-1`)

### Entrega formal

- [ ] Enviar correo a Janeth con notificación de entrega
- [ ] Adjuntar Acta de Aceptación pre-llenada (Anexo D)
- [ ] Agendar sesión de demo (1-2 horas)
- [ ] Resolver observaciones (si las hay)
- [ ] Recibir firma del Acta
- [ ] Emitir CFDI dentro de 2 días hábiles
- [ ] Cobrar $32,000 MXN dentro de 5 días naturales

---

## 🎯 Definición de "DONE" para Hito 3

1. ✅ Todos los checks de este documento están marcados
2. ✅ El stack está corriendo en producción en Hetzner
3. ✅ Janeth puede entrar a divochub.com, hacer login, navegar todos los módulos sin error
4. ✅ El formulario público en cdivoc.com acepta solicitudes y aparecen en divochub.com con badge WEB
5. ✅ El dashboard se actualiza solito cuando alguien hace cambios (validación de realtime)
6. ✅ Al menos una jornada completa de operación de DIVOC procesada por el sistema
7. ✅ Janeth firma el Acta de Aceptación (Anexo D)
