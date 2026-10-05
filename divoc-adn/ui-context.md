Public web 2026-10-05: portada/servicios/proceso/experiencia/flotilla/empresa/FAQ/solicitud/contacto; CTA Solicitar servicio y Enviar solicitud. Regreso opcional, resumen y recibo, seis idiomas. Datos comerciales pendientes se consultan, sin placeholders publicados. Edicion de presentacion publica desde Flotilla OPS. Documentos siguen por solicitud de correo hasta recibir versiones aprobadas. Ver docs/RELEASE_20261005_PUBLIC_WEB.md.

# UI Context · DIVOC

Manuales 7 y 8: Administración/talento/permisos y Reportes/control administrativo aparecen sólo para ADMIN. Nueve tarjetas ADMIN; siete OPS/Coordinación. Los nuevos HTML se solicitan a la API privada con autorización y sus enlaces de apertura/descarga son temporales. Fuentes y controles: docs/MANUALES_ADMIN_78.md.

Centro de Aprendizaje: acceso fijo encima del usuario del menú lateral. Biblioteca buscable y lector modal de HTML ilustrado, descarga, nueva pestaña y regreso sin cambiar la pantalla de trabajo. Catálogo sólo con manuales disponibles. Carga diferida, fallo/reintento, Escape de captura independiente y retorno de foco al acceso. Ver docs/CENTRO_DE_APRENDIZAJE.md.

Cierre guiado B4.1: realizado → importes → efectos/confirmación; revisión fija, cargos nuevos y acumulado separados, cobro directo explícito. Respuesta incierta conserva el comando exacto en memoria para reintentar y bloquea navegación; conflicto vuelve al primer paso. Guardado y fallo de actualización se distinguen con aviso del padre Cuenta. Históricos sin cotización conservan desglose de consulta. Reglas de globales/propinas sin ampliar.

Accesos B3.4: cotizaciones actuales/anteriores y reservaciones abren la Cuenta existente con regreso identificado al origen. Modal/Drawer de origen permanecen montados, suspendidos visualmente y para teclado, conservando captura y contexto; no hay dos diálogos activos. Disponibilidad sin caché intermedia, error/reintento y ausencia explícitos; permisos fiscales existentes. Abrir Cuenta no guarda cambios del origen.

Cuenta B5.2: Resumen consume overview de la respuesta completa de Cuenta y elimina su consulta/caché independiente del preview. Actualizar cuenta invalida primero la caché de las rutas de Cuenta y renueva documentos e importes juntos; si overview falta, se informa indisponibilidad sin inventar saldo ni consultar otra fuente. Error/reintento de Cuenta y permisos existentes conservados; editores mantienen sus verificaciones al guardar.

Calendario B5.2: vencimientos muestran saldo pendiente con moneda (MXN/USD según documento) y seguimiento por fecha guardada. Cierres usan MXN. Documentos liquidados no aparecen ni cuentan como pendientes; enlaces a cuenta/factura exacta conservados. No se suma cartera entre monedas ni se modifica la fecha al consultar.

Notas de Cuenta B5.1: historial independiente de cargos editables, con receptor/conceptos/tramos guardados, versión, emisor y cancelación. Facturas relacionadas muestran vínculo directo o cargos comunes, estado y acceso al documento exacto; relación no acredita pago ni cobertura fiscal completa. Coordinación consulta notas sin proyección fiscal. Foráneo conserva referencia del tramo sin sumarla a la nota. PDF/cancelación reutilizan comandos existentes.

Costos vinculados B5.4: nueva pestaña en Cuenta con compras de combustible, tramos, unidad, litros, fecha guardada y cobertura. Total de todas las páginas; compras compartidas fuera del subtotal y registros pendientes de revisión explícitos. Ausencia de registros no significa costo cero; gastos generales, unidad/mantenimiento, comisiones y propinas fuera de la cobertura. No altera saldo del cliente ni calcula margen. Carga/error ocultan cifras anteriores; reintento y actualización disponibles.

Seguimiento B5.3: Facturación enlaza a `/invoice?view=unbilled` y `/invoice?view=reconciliation`. El enlace explícito inicia una búsqueda limpia para evitar ocultar pendientes por filtros guardados. Cuenta agrega Sin factura emitida y acciones para revisar cierres en Resumen, anticipos en Anticipos y abonos compartidos en Facturas/pagos; Coordinación permanece en Resumen sin acceso fiscal. Móvil usa tarjetas con botones independientes. Al volver se conserva el filtro; carga/error ocultan resultados y cifras anteriores. Los totales corresponden a toda la cuenta, con advertencia de conciliación antes de cobrar.

Facturación inicia con pendientes documentales y permite regresar a Todos los documentos/exportaciones. Conteos por categoría, saldo de todo el filtro por moneda, total y pendiente de cada fila, acción exacta. Cifras ocultas durante carga/error; respuestas obsoletas descartadas. Diez recorridos finales aprobados. Actualizado en localhost:5198/facturacion; copia de datos preservada.

Las tarjetas de factura muestran receptor, responsable, alcance, tramos/notas de la cuenta, vínculo con otras cuentas e importe documental identificable. Borrador/cancelación explícitos y saldo por conciliar preservado. Calendario abre `/facturacion?invoice=<id>`; la URL selecciona el documento aun fuera de la página listada. Seis recorridos con 16 estados + 34 de cobros aprobados. Actualizado en localhost:5198, sin despliegue productivo.

Cuenta incorpora “Cierres pendientes de cobro sin factura emitida”: saldo ya incluido, vencimiento guardado o fecha ausente. Enlace al día en Calendario general y regreso desde el evento a Cuenta; tabla CxC abre seguimiento de la cuenta. ADMIN/OPS/Coordinación conservan permisos. 24 recorridos nuevos + 34 de cobros aprobados. Sin despliegue.

Cuenta muestra fecha documental y vencimiento guardados con año y horario de
Juárez en Resumen y Facturas/pagos. Indicadores distinguen borrador, cancelado,
cubierto, vencido, por vencer y fecha ausente. Revisar borrador abre el documento
exacto en el editor existente. ADMIN/OPS; Coordinación conserva acceso limitado.
40 recorridos sintéticos aprobados sobre la imagen OPS final. No desplegado.

D11 local: Cuenta y tarjeta de Reservaciones muestran cierres sin cotización
aceptada, con “Sin cotización vinculada” y fecha de alta identificada como
aceptación o captura del primer cierre. Tramos y cierre consulta importes
guardados sin controles de nuevo cierre ni cifras de un corte nuevo.
Al fallar la consulta oculta importes anteriores hasta actualizar. Mantiene
permisos de documentos/cobros. Móvil/escritorio verificados, no desplegado.

Facturación reviews new receipt allocations before saving: account/segment/person,
balance, proposed amount and remaining balance. Operators may edit and re-review
or restore the proportional proposal. Notes/reference retained; uncertain commands
survive reload with the same idempotency key. History exposes saved applications.
Legacy unallocated invoices show an explicit no-allocation warning. ADMIN/OPS only.
16 synthetic browser cases at 390/1440 px passed, including stale review, custom
80/20, lost response and legacy flow. API `8988d68`; local only, not deployed.
Details: `docs/INVOICE_PAYMENT_ALLOCATION.md`.

Regularizar servicio leaves missing actual timestamps empty. New closes offer
completion-based credit days or an explicit deadline; the review shows the date
resolved by the API. Existing financial dates are read-only, including missing
dates. Eight ADMIN browser runs at 390/1440 px cover automatic/agreed/stored/null,
with preview and confirmation; Asia/Tokyo browser, no errors or overflow.
Consumes API `deec29e`; local only. See `docs/REGULARIZATION_CREDIT_DATES.md`.

Reservaciones exposes payment agreement and missing completion evidence before
financial close, with reason/reference, blank evidence inputs and attestation.
Date-only agreements mean Ciudad Juarez day end; explicit times remain exact.
Changed clients require reconfirmation; conflicts offer reload. Closed records
are read-only. Six synthetic browser runs cover three roles at 390/1440 px,
including 24 successful writes and six conflicts; no errors or overflow.
Consumes API `ae8b934`; deploy compatible API/OPS after the additive migration.
Local only, see `docs/SERVICE_CREDIT_AGREEMENTS.md`.

Facturación now proposes the stored source deadline, never emission + client
credit days. It shows each selected segment's date, asks for a document date and
reason for mixed/missing/overridden dates, and preserves an agreed instant when
all selected deadlines match. Reservaciones explains actual completion as the
credit basis; calendar day keys use Ciudad Juarez rather than UTC string slices.
Verified with 16 browser cases (admin/ops, mobile/desktop, four date scenarios,
browser zone Asia/Tokyo). No deployment; see `docs/SERVICE_CREDIT_DATES.md`.

QuotePricingStructure previews new saved pricing through the same integer-cent
calculator as the API. It shows service base including registered waiting and a
separate eligible nighttime charge before discount/VAT. Accepted structures use
server values. The commercial editor shows frozen pricing until a draft changes,
hides stale results while recalculating, and disables saving unchanged drafts.
Evidence: `scripts/verify-ordinary-quote.cjs`, 18 browser cases at 390/1440 px.
Depends on API commit `8efe768`; local only, release both together.

INVOICE accounts now open on Resumen: server-provided closed amounts, attributable
payments, unapplied advances, explicit partial totals and role-aware navigation.
Shared partial receipts remain unresolved; foreign-currency advances are shown
per request. The view does not introduce receipt commands or new money policies.
See `docs/SERVICE_INVOICE.md`. Implemented locally; not deployed.

Cotizaciones precedes Reservaciones in the sidebar. A searchable status-filtered board opens a responsive three-step modal (customer/service, amounts, conditions/delivery), with live totals, draft saves, PDF preview/publication and recorded acceptance. Named passengers are completed after acceptance and before assignment.


DIVOC has two distinct frontend personalities that share a component package but have
different visual identities.

---

## cdivoc.com — Public site

### Theme
Light. Professional, modern Mexican executive transport brand. Clean white backgrounds with
the brand palette as accent. Conveys trust, professionalism, and premium service.

### Brand palette
⚠️ **PENDING:** Client (Janeth) has not yet delivered the definitive logo and brand palette.
Use these placeholder tokens until the brand kit arrives. Update this file immediately when
received.

| Role | CSS Variable | Placeholder |
|------|-------------|-------------|
| Brand primary | `--brand-primary` | `#1a2744` (dark navy) |
| Brand accent | `--brand-accent` | `#c9a84c` (gold) |
| Page background | `--bg-base` | `#ffffff` |
| Surface | `--bg-surface` | `#f8f9fa` |
| Primary text | `--text-primary` | `#0f172a` |
| Muted text | `--text-muted` | `#64748b` |
| Border | `--border-default` | `#e2e8f0` |
| Error | `--state-error` | `#dc2626` |
| Success | `--state-success` | `#16a34a` |

### Typography
| Role | Font | Variable |
|------|------|---------|
| UI / body | Inter | `--font-sans` |
| Display headings | Inter (weight 700) | `--font-sans` |

### Layout Patterns
- **Navbar:** fixed top, white background, brand logo left, navigation links right,
  CTA "Reservar" button in brand accent.
- **Hero section:** full-viewport with background image (overlay), centered headline + CTA.
- **Sections:** max-width `1200px`, centered, generous vertical padding (`py-16` to `py-24`).
- **Cards:** white surface with subtle shadow (`shadow-md`), `rounded-xl`.
- **Booking form:** centered card layout, single column on mobile, two-column on desktop.

### Icons
Lucide React. Stroke-based only. Inline `h-5 w-5`, buttons `h-5 w-5`.

### UI Language
Spanish formal Mexican. "Usted." Professional tone. No slang, no anglicisms.
Example: "Reserve su traslado ejecutivo" — not "Book your ride."

---

## divochub.com — Operations dashboard

### Theme
Light only. Dense, functional and data-forward, with white surfaces, navy text and gold
accents. Every pixel serves operational clarity for the DIVOC team.

### Colors
| Role | CSS Variable | Value |
|------|-------------|-------|
| Page background | `--bg-base` | `#ffffff` |
| Surface | `--bg-surface` | `#ffffff` |
| Elevated surface | `--bg-elevated` | `#f8fafc` |
| Primary text | `--text-primary` | `#0f172a` |
| Muted text | `--text-muted` | `#64748b` |
| Brand accent | `--accent-primary` | `#c9a961` (gold) |
| Success / active | `--state-success` | `#22c55e` |
| Warning / pending | `--state-warning` | `#f59e0b` |
| Error / cancelled | `--state-error` | `#ef4444` |
| Border | `--border-default` | `#e2e8f0` |

### Status colors (reservation + driver + vehicle badges)
| Status | Color class |
|--------|------------|
| `pending` | `text-amber-400 bg-amber-400/10` |
| `confirmed` | `text-blue-400 bg-blue-400/10` |
| `assigned` | `text-violet-400 bg-violet-400/10` |
| `in_progress` | `text-green-400 bg-green-400/10` |
| `completed` | `text-slate-400 bg-slate-400/10` |
| `cancelled` | `text-red-400 bg-red-400/10` |
| `no_show` | `text-orange-400 bg-orange-400/10` |
| WEB badge | `text-sky-300 bg-sky-300/10 border border-sky-300/30` |

### Typography
| Role | Font | Variable |
|------|------|---------|
| UI text | Inter | `--font-sans` |
| Numeric / data | Inter (tabular-nums) | `--font-sans` |
| Code / IDs | JetBrains Mono | `--font-mono` |

### Border Radius
| Context | Class |
|---------|-------|
| Inline badges / tags | `rounded-md` |
| Cards / panels | `rounded-xl` |
| Modals / overlays | `rounded-2xl` |
| Buttons | `rounded-lg` |

### Layout Patterns
- **App shell:** full-viewport. Fixed sidebar left (`w-64`), main content area right.
  Top header bar with user info and notification bell.
- **Sidebar:** white surface, logo at top, nav items with icon + label, active item
  highlighted with a gold left border and soft slate background.
- **Data tables:** full-width inside content area with subtle row separators.
  Sortable columns. Pagination at bottom. Filter bar above.
- **Modals:** centered overlay, `max-w-2xl`, backdrop blur, slide-in animation.
- **Dashboard cards (KPI):** `2×4` grid on desktop, single column on mobile.
  Large number, label, trend indicator (▲ green / ▼ red).
- **Empty states:** centered icon + message + action button.
- **Loading states:** skeleton placeholders matching the shape of real content.

### Operations Console (`/operaciones`)
- The queue is first in visual and keyboard order; the map remains the largest spatial canvas.
- Desktop uses queue + map + inspector. Below `2xl`, the inspector becomes a bounded bottom overlay;
  below `lg`, users switch explicitly between queue and map so the fixed sidebar does not compress either surface.
- The queue includes `assigned` and `in_progress` services, local search and factual filters.
  It never auto-selects a service.
- Missing coordinates remain unknown. Never fabricate a position or present pickup/dropoff as the vehicle.
- GPS freshness: up to 60 seconds is live, up to 5 minutes is a last known location, and older
  positions are not rendered as current.
- Origin/destination lines are labeled as references and explicitly state that they are not road routes.
- The inspector exposes only the next safe operational transition; reassignment, cancellation and
  other high-risk changes remain in the reservation record.

### Advance-payment presentation
- Show `Pago anticipado (50%)` and `Pago anticipado (100%)` beside CxC, Cobro directo and Cortesía.
- The reservation drawer owns the commercial request, received-payment ledger, fiscal-treatment
  selector, external CFDI references and audited override. Never label the commercial request as a factura.
- Use amber for a pending prepayment, emerald for covered cash and a distinct warning treatment for overrides.
- Final invoices show the applied advance as a separate payment row and retain their full service total.

### Component Library
Tailwind CSS 3 with custom design tokens. Components live in `packages/ui/src/`.
No shadcn/ui or third-party component library — custom components only to avoid
external style lock-in and keep bundle small. Use the `packages/ui` package for
any component shared between `cdivoc-web` and `divoc-ops`.

### Icons
Lucide React. Stroke-based. `h-4 w-4` inline, `h-5 w-5` for nav and buttons.

### Charts (divochub.com only)
Recharts on white surfaces. Use `--accent-primary` for primary series,
`--state-success` for positive, `--state-error` for negative. No default Recharts colors.

### Fleet performance log
- The selected vehicle owns a compact `Rendimiento y combustible` summary card and a dedicated
  `/flotilla/:vehicleId/rendimiento` view; returning preserves the selected vehicle.
- Registration uses the existing modal pattern and presents client-side previews only. Server
  calculations remain authoritative.
- Evidence upload stays disabled until movement-scoped private storage and access control exist.

### UI Language
Spanish formal Mexican for all visible labels, messages, and confirmations.
English only for code identifiers, console output, and technical error codes.

---

## drivoc.com — Driver workstation (Fase 2)

### Principio de diseño
**Una pantalla, una tarea.** El chofer está manejando. La app tiene que ser legible de un vistazo, operable con una mano, y nunca distraer. Menos es más.

### Theme
Actualización aprobada el 2026-09-18: las listas **Hoy** y **Próximos** usan fondo blanco, navegación clara y tarjetas azul oficial DIVOC `#004D78` con texto blanco. El resto de las pantallas conserva su tema oscuro en esta primera etapa del rediseño.

### Colors
| Role | CSS Variable | Value |
|------|-------------|-------|
| Page background | `--bg-base` | `#0c0e14` |
| Surface / card | `--bg-surface` | `#151820` |
| Primary text | `--text-primary` | `#f1f5f9` |
| Muted text | `--text-muted` | `#64748b` |
| Brand accent | `--accent-primary` | `#C9A961` (gold — same as DIVOC brand) |
| Active / en curso | `--state-active` | `#22c55e` |
| Pending / próximo | `--state-pending` | `#f59e0b` |
| Cancelled | `--state-cancel` | `#ef4444` |
| Border | `--border-default` | `#1e2535` |

### Typography
- UI body: **Arial**, con **Arial Bold** para la jerarquía; sin descarga de fuentes externas.
- Tarjetas: hora 20–24px, pasajero 24–28px bold, direcciones 18px, estado 16px bold. Metadatos compactos al pie (14px y folio de 12px desde 375px); en pantallas estrechas el folio pasa a otra línea para conservarlo completo.
- Sin fuentes de display (no Playfair aquí — este es un tool, no un sitio de marketing).

### Layout Patterns
- **Mobile-first, max-w-md centrado en desktop.** No es un dashboard de escritorio.
- **Tarjeta de viaje activo:** siempre visible en la parte superior si hay un viaje en curso, distinguida con un anillo azul y su estado explícito.
- **Lista de viajes:** cards apiladas, cada una muestra hora, pasajero, pickup → dropoff.
  Sin tablas. Sin paginación en móvil — scroll infinito o "cargar más".
- **Acomodo de tarjeta (2026-09-18):** hora y estado en la primera fila; pasajero destacado; origen/destino conectados por una línea vertical y acceso circular a la derecha; separador y pasajeros, automóvil/placa, folio al pie. Confirmación pendiente debajo de los datos, con reintento visible si falla.
- **Botones de acción:** `min-h-14`, full-width en móvil. Solo 1-2 acciones posibles a la vez.
  Nunca ambigüedad sobre qué hacer a continuación.
- **Notificaciones de asignación nueva:** banner en la parte superior, dorado, con vibración si
  el browser lo permite. El driver no puede perderse un viaje nuevo.

### Navigation
Bottom tab bar (móvil): Hoy · Próximos · Perfil. Sin sidebar. Sin hamburger.

### Cierre anticipado de Todo al Final
Al finalizar un tramo con cobro diferido, Drivers ofrece **Completar tramo y continuar** y **Finalizar servicio y cobrar**. La segunda opción abre una vista previa con tarifa y WT por tramo realizado, total según las condiciones financieras existentes y lista de tramos posteriores que se cancelarán sin cobro. Requiere motivo y confirmación del cliente antes de **Confirmar cierre y cobro**. Volver sin confirmar no cambia el servicio. La opción también permite recuperar el cierre desde un tramo ya completado, todavía pendiente de cobro.

### Icons
Lucide React. `h-6 w-6` mínimo en elementos táctiles. Stroke-based.

### UI Language
Español mexicano informal y directo. El chofer es parte del equipo, no un cliente externo.
Ejemplos: "Tu viaje de hoy" — "Iniciar viaje" — "Viaje completado" — "Sin viajes por ahora".
No usar "usted" aquí — usar "tú" o forma directa sin pronombre.

## Cotización PDF — plantilla 2026.09.1

Referencia visual proporcionada el 2026-09-17: azul marino, bandas gris claro, tarjetas de cliente/contacto, resumen del servicio, tabla unificada de fechas/rutas/importes y total azul claro junto a condiciones. Se conservan exclusivamente los datos del snapshot actual, sus importes y condiciones. El documento mantiene información fiscal, aceptación, verificación y paginación. Los snapshots anteriores conservan el renderer 2026.08.1. No se agregan campos, políticas, logotipos ni datos de contacto de la referencia.

Actualización `2026.09.2`: el usuario proporcionó `LOGOS-14.svg`. Se conserva el archivo original en `apps/divoc-api/src/assets/divoc-logo.svg` y se dibujan sus trazos negros como vectores PDFKit en encabezado, continuaciones y pie, sin dependencias ni lectura de archivos en producción. `scripts/generate-quote-logo.py` regenera el módulo compilable desde el SVG. La plantilla `2026.09.1` mantiene su marca tipográfica anterior.

## Nota de servicio PDF — plantilla 2026.09.2

El usuario confirmó que «invoice» se refiere a la nota de servicio. Se adopta la identidad de la cotización: logotipo vectorial, encabezado azul marino, tarjetas de receptor e información del servicio, tabla de tramos y tarjetas de conciliación/composición del cobro con total azul claro. Se conservan presupuesto, espera, ajustes, tarifa, propinas, cargo de servicio, recargo fuera de horario, IVA, total, estado y trazabilidad del cierre. No se incorporan condiciones, contactos ni vigencias de cotización que no estén en la nota. La ruta de exportación y el dataset XLSX existentes permanecen iguales.

## Service schedule panel (2026-09-25)

Reservation details show original/known-at-migration, current planned and actual customer start times. Authorized users reschedule active regular reservations or correct actual start after completion with mandatory reason. History and export retain all corrections. Report trip rows show the three timestamps. Times use Ciudad Juarez; absent actual values say Sin registrar. Existing consolidated schedule approvals remain locked.
# Service INVOICE

Accepted quotes expose a reusable INVOICE card in Quotations and Reservations.
Its wide modal retains per-leg operational, financial, document and payment
states. Partial closure and early termination have explicit review steps;
direct collection additionally requires receipt acknowledgment. Nested OPS
modals restrict Escape/Tab handling to the topmost dialog.

## 2026-10-04 — Review historical invoice receipts

Facturación adds “Revisar conciliación de abonos” for invoices with unallocated
receipts, including paid invoices; it remains available after reconciliation for
safe recovery. ADMIN/OPS see all receipts in original date order, previous estimated
service allocations, editable destinations and successive available balances.
Reason is required; edits invalidate review. Explain the possible correction of
historical service/commission reports. Preserve a pending exact command by user and
invoice in sessionStorage, reuse the same key after conflict, and display actor,
date and reason in invoice history. Existing roles are unchanged. No new receipt
or editable original payment fields appear in this flow.

## 2026-10-04 — Account payment entry points

Resumen and Facturas/pagos expose per-document review actions. A single eligible
document can open from Siguiente paso; multiple documents require selection.
Unapplied advances retain reconciliation guidance rather than automatically
suggesting another collection. Reuse one embedded InvoiceModal, focus its payment
section and identify the origin account and whole-document scope. Validate the
latest detail before opening the requested ordinary command. Allow exact pending
payment verification on already-paid documents. Detail loading failures suppress
stale content and offer retry. ADMIN/OPS only; coordinator access is unchanged.

## 2026-10-04 — Accepted global concepts in guided close B4.2

Realizado shows accepted quote folio/currency and each positive global extra or
discount as read-only reference. Discount has a deduction sign, with no combined
extra/discount total and no addition to debt. Unreadable amounts display Importe
por revisar; missing breakdowns direct review to the accepted document. Existing
closes do not prove allocation. Remove the misleading direction to distribute
via individual fare adjustments. Allocation is not yet available; no new action
or permission is implied. Three existing close roles retain their access.

## 2026-10-04 — Read-only allocation proposal from accepted quote

Realizado shows Propuesta sobre la cotización aceptada and a collapsible per-line
breakdown. Identify full quoted scope and separate it from current charges/debt.
Label current-cut, closed, future and inactive lines without implying prior
allocation or collection. General-extra proposals require review of explicit
destinations, conditions and later changes before application. Unavailable data
shows the server reason; no invented zero matrix. No save-allocation action or
new permissions; ADMIN/OPS/Coordinación retain existing preview access.


Centro de Aprendizaje amplía el catálogo a cuatro manuales: dinero, operación/despacho, comercial/reservaciones y conductor. Búsqueda por tema y descarga HTML autónoma existentes. Sin cambios al lector ni permisos. Ver docs/MANUALES_OPERATIVOS.md.


Centro de Aprendizaje: se agregan manuales 4–6, para un catálogo de siete. Guías de especiales/correcciones, flotilla/patrimonio y clientes/pasajeros/autoservicio. Ver docs/MANUALES_456.md para estado de publicación y evidencia.


Centro de Aprendizaje: siete manuales publicados en Hetzner y localhost, OPS 112f845. Manuales 4–6 disponibles con 16 capturas, fuentes Markdown y HTML autónomos. Validación y evidencia en docs/MANUALES_456.md.


Reportes PDF/Excel: plantilla documental 2026.10.1, logotipo oficial y paleta de cotizaciones/notas. Tablas completas y paginación de columnas/textos, Excel con encabezados en fila 6 y filtros. Alcance y evidencia en docs/DISENO_DOCUMENTAL_REPORTES.md.


Diseño documental de reportes publicado en Hetzner y localhost, API a616408. Veinte reportes PDF/Excel y bitácoras con identidad DIVOC y contenido completo. Ver docs/DISENO_DOCUMENTAL_REPORTES.md.
