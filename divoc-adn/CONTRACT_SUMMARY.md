# CONTRACT SUMMARY · DIVOC

> Resumen ejecutivo de los compromisos contractuales firmados. **Leer antes de cualquier decisión que pueda afectar alcance o cronograma.**

---

## Partes

| Concepto | Detalle |
|----------|---------|
| **Cliente** | Comercializadora DIVOC, S.A. de C.V. |
| **Representante** | Lic. Janeth Esparza (Dirección General) |
| **Prestador** | Daniel Eduardo Gutiérrez Fernández (freelance, persona física) |
| **Fecha de inicio** | Lunes 11 de mayo de 2026 |
| **Duración estimada** | 2 meses (Fase 1: 4 semanas, Fase 2: 4 semanas) |
| **Monto total** | $100,000.00 MXN + IVA |
| **Jurisdicción** | Tribunales de Ciudad Juárez, Chihuahua |

## Cronograma de pagos (4 hitos)

| Hito | Concepto | Monto | Estado |
|------|----------|-------|--------|
| 1 | Anticipo · Firma de contrato | $25,000 ($23,833.32 netos) | ✅ Cobrado |
| 2 | Avance funcional Fase 1 | $25,000 ($23,833.32 netos) | ⏳ Por entregar |
| 3 | **Fase 1 completa** (← OBJETIVO ACTUAL) | $25,000 ($23,833.32 netos) | 🎯 En curso |
| 4 | Entrega final | $25,000 ($23,833.32 netos) | Pendiente |

**Mecánica de cobro:** Acta de Aceptación firmada → CFDI en 2 días hábiles → cliente paga a 5 días naturales.

## Criterios objetivos verificables del Hito 3

Para considerar Fase 1 completa según contrato, **TODO esto debe estar funcionando y desplegado en producción:**

- [ ] `cdivoc.com` funcional con formulario de reserva conectado al backend
- [ ] `divochub.com` con autenticación operativa
- [ ] `divochub.com` con dashboard funcional
- [ ] Módulo de reservaciones (CRUD completo + badge "WEB" para solicitudes públicas)
- [ ] Módulo de flotilla operativo
- [ ] Módulo de choferes operativo
- [ ] Módulo de clientes (CxC) operativo
- [ ] Sistema de logs y auditoría activo (capturando eventos críticos)

## Alcance funcional (Cláusula Tercera)

### Servicios incluidos en el alcance base
- Análisis y diseño técnico de los 3 portales + backend
- Desarrollo completo del Código Fuente
- Esquema PostgreSQL con migraciones versionadas
- Pruebas unitarias y de integración
- Configuración de entornos de producción
- Configuración de dominios, HTTPS, variables de entorno
- Documentación técnica funcional + manual de usuario
- **4 horas de capacitación inicial** al personal de DIVOC
- **Sistema de logs y auditoría** de acciones críticas (login, modificaciones de reservaciones, cambios de cobranza, accesos admin)
- **Garantía Extendida** de 6 meses post-entrega

### Servicios adicionales (negociados, incluidos en el alcance base tras CO-002)
- **Documentación DevOps profesional completa**
- **Paquete de Seguridad Avanzada**: respaldos automatizados, cifrado en reposo, plan de recuperación
- **Garantía extendida** de 6 meses

> Estos tres servicios se cotizaron originalmente como adicionales dentro del monto
> total de $160K. Tras el ajuste de CO-002 a $100K, se mantienen incluidos en el
> alcance sin costo adicional — el ajuste de monto ya los absorbe.

### Servicios NO incluidos (cotización separada)
- Costos de infraestructura cloud (los paga DIVOC directamente)
- Timbrado CFDI / facturación electrónica SAT (requiere PAC externo)
- Integraciones con pasarelas de pago, SMS, correo masivo
- Aplicación móvil nativa
- Migración de datos históricos previos
- Diseño gráfico, branding, fotografía, copy

## Plazos (Cláusula Cuarta)

⚠️ Los plazos son **estimaciones técnicas razonables, no plazos fatales**. Pueden ajustarse por:
- Cambios de alcance (van por Change Order)
- Retrasos en entrega de información por parte del cliente
- Atrasos en pagos del cliente (derecho a suspender servicios)

**Compromiso firme:** reporte semanal escrito de avance todos los viernes vía correo a Janeth.

## Aceptación de entregables (Cláusula Sexta)

- **10 días naturales** para que Janeth revise cada entrega
- Sin respuesta en 10 días → **aceptación tácita**
- Observaciones limitadas al alcance original; cualquier funcionalidad nueva → Change Order

## Propiedad Intelectual (Cláusula Octava)

- Cesión total, exclusiva, definitiva e irrevocable al cliente
- **Surte efectos al recibir el ÚLTIMO pago** (Hito 4)
- Daniel conserva derechos morales (paternidad, inalienables)
- **Cláusula de NO REUTILIZACIÓN:** arquitectura específica DIVOC no se usa para terceros (vigencia indefinida)

## Confidencialidad (Cláusula Novena)

- **Mutua**, 5 años de vigencia post-término
- Cubre datos de clientes, tarifas, procesos, finanzas, equipo, drivers

## Soporte Post-Garantía (Cláusula Décima Segunda)

**Periodo total de 6 años** con estructura escalonada:

| Tramo | Meses | Modalidad | Tarifa |
|-------|-------|-----------|--------|
| 1 | 1-24 | Disponibilidad **obligatoria** | $580 MXN/hora (fija) |
| 2 | 25-72 | Disponibilidad bajo **mejor esfuerzo razonable** | $580 MXN/hora ajustada por INPC |

**Tiempo de respuesta inicial:** 72 horas hábiles.

## Change Orders firmados

| # | Concepto | Fecha | Costo | Impacto |
|---|----------|-------|-------|---------|
| **CO-001** | Adopción de Stack Soberano (TypeScript + Docker + monorepo) | Mayo 2026 | $0 MXN | Sin cambio en alcance ni cronograma |
| **CO-002** | Ajuste de monto total y reestructuración de cronograma de pagos (5→4 hitos) | Fecha pendiente | -$60,000 MXN | Acuerdo verbal con Janeth; borrador listo en `CO-002.md`, folio formal pendiente de firma |

---

## ⚠️ Reglas críticas

1. **Cualquier solicitud de Janeth fuera del alcance = Change Order.** No trabajar hasta que firme.
2. **Comunicación semanal obligatoria** todos los viernes. Omitir una semana = incumplimiento.
3. **Repositorios y credenciales se entregan DESPUÉS del último pago.**
4. **No reutilizar arquitectura para otros clientes.**
5. **CFDI dentro de 2 días hábiles** tras Acta de Aceptación firmada.
6. **TypeScript end-to-end NO negociable** — CO-001.
7. **Todo en Docker desde día 1** — CO-001.
