# B2 — D06: acuerdos previos al cierre y evidencia de fin real

Segunda unidad D06, local sobre `a14126c`, rama
`feat/service-credit-agreements-20261004`. Sin despliegue.

## Comportamiento

- Reservaciones permite registrar una fecha de pago pactada para un tramo CxC
  o cortesía con cargo, antes de su cierre financiero. Captura motivo y
  referencia; fecha sin hora significa fin del día civil de Ciudad Juárez.
  Cuando existe una hora pactada se conserva el instante exacto.
- Puede retirarse el acuerdo con motivo y referencia; vuelve a regir fin real
  + días de crédito. Se conserva el historial, incluido el retiro del acuerdo.
- El acuerdo identifica al cliente vigente. Si cambia, el cierre requiere
  reconfirmación del acuerdo; no transfiere silenciosamente el compromiso.
- En una operación ya finalizada, sin cierre financiero y sin `completedAt`,
  permite capturar fin real con motivo, referencia y confirmación de que el
  operador verificó la evidencia. No toma la programación como evidencia ni
  sobrescribe un fin real existente. Rechaza futuro y fin anterior/igual a los
  inicios registrados. No registra un inicio ni mueve recursos o pagos.
- En consolidación, la evidencia de fin pertenece a la operación compartida;
  las fechas pactadas se guardan en cada reservación participante. No se permite
  completar el fin si alguno de sus miembros ya tiene cierre financiero.
- Cierre individual, INVOICE y consolidado respetan el acuerdo. La auditoría
  financiera congela el acuerdo utilizado junto con su actor, motivo y referencia.
  Una fecha pactada puede usarse aun si el fin real está ausente: no inventa ese
  fin. Sin acuerdo ni fin real, el cierre a crédito continúa bloqueado.
- Después del cierre las acciones quedan en consulta; los vencimientos de
  servicios y documentos existentes no se recalculan ni se corrigen por esta vía.

## Persistencia y concurrencia

Migración aditiva `20261004060000_service_credit_agreements`: columna nullable
`reservations.credit_agreement` JSONB y eventos `credit_agreement_changed` /
`completed_at_evidenced`. No UPDATE ni backfill. JSON estricto/versionado
`service-credit-agreement.v1`; versión desconocida bloquea su uso al cerrar.

PATCH `/api/reservations/:id/credit-terms` conserva los roles de cierre existentes
ADMIN/OPS/COORDINADOR, valida también actor activo en servicio y rechaza campos
ajenos. Cada comando requiere `expectedUpdatedAt`; escribe reservación, evento
y auditoría en una transacción Serializable con bloqueo de fila. Repetir una
versión obsoleta produce 409. Conflictos de serialización se traducen a recarga.

El cierre individual bloquea y vuelve a comprobar versión y ausencia de cierre
antes de escribir: un acuerdo o evidencia concurrentes no quedan fuera del cierre
por utilizar una lectura previa. INVOICE ya incorpora versión y acuerdo en su
preview. La respuesta de guardado provoca recarga local; esta unidad no agrega
nuevos mensajes realtime. La comparación de versión protege otros operadores.

La referencia es una descripción/localización de evidencia verificada por el
operador, no un archivo adjunto ni una validación automática de autenticidad.
Registros archivados, cancelados, no-show, fusionados, solicitudes y regularizados
no admiten estas acciones. Acuerdos de directo/anticipo permanecen fuera de esta
unidad. No cambia los permisos de facturación, propinas ni comisiones.

## Validación

- Migración aplicada en PostgreSQL desechable, puerto 5551; 12 pruebas nuevas:
  prioridad del acuerdo, hora exacta, retiro, cliente cambiado, evidencia,
  fin inválido, histórico cerrado, permisos, conflictos, carrera con cierre,
  rollback por fallo de auditoría y preview obsoleto.
- Regresiones en bases separadas: 6 consolidación (incluye acuerdo por
  participante), 13 INVOICE y 5 foráneos. Total PostgreSQL: 36 aprobadas.
- Suite general API: 955 aprobadas / 132 omitidas; las suites de PostgreSQL se
  habilitan por bandera. Corrección posterior sólo del fixture JWT de permisos;
  comprobación final de rutas incluida en la verificación Docker.
- Typecheck final aprobado en los 11 paquetes del workspace; build OPS
  TypeScript/Vite y sus 15 pruebas existentes aprobados.
- Navegador con API sintética: seis recorridos (ADMIN/OPS/COORDINADOR en
  390/1440 px), 24 guardados y seis conflictos con recarga. Fecha sin hora,
  hora expresa, retiro, evidencia ausente, historial y consulta tras cierre;
  navegador en Asia/Tokyo, sin errores ni desbordamiento. Capturas inspeccionadas.
  Reproducible con `scripts/verify-credit-agreements.cjs`; JSON/capturas locales
  en `.logs/credit-agreements-browser/`.
- Docker builder final aprobado, más 82 pruebas acotadas dentro de la imagen;
  diez archivos de implementación idénticos al checkout por SHA-256. Imagen
  `divoc-credit-agreements:verify-20261004`, ID
  `sha256:36b22368e465c6c3bea17e23fa60b562ca3ede91431d6f6b9843d7dc6cc65f0c`.
- `pnpm lint` no encuentra scripts: no cuenta como lint validado. El ensayo
  del stack completo, revisión independiente, operador y release siguen pendientes.

## Siguiente paso y release

D06 sigue parcial: quitar la sugerencia por fecha programada en regularización
y revisar la fecha del remanente de anticipos. Las correcciones de fin real ya
registrado o de servicios financieramente cerrados requieren una unidad distinta
de corrección histórica, con sus efectos explícitos.

Antes de publicar: respaldo, aplicar migración y desplegar API/OPS compatibles;
ensayar stack completo y revisar con operador. No se realizó ese despliegue.
Rollback de aplicación debe conservar el lector de acuerdos nuevos: ignorar el
JSON volvería a calcular por días y perdería el compromiso pactado. No eliminar
columna, eventos ni auditorías como parte de una reversión. Mantener los lectores
de las versiones monetarias previas. No se modificaron bases compartidas.
