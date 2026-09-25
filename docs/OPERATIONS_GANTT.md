# Gantt de Operaciones

Acceso: `/operaciones?view=gantt`, roles admin, ops y coordinador. La vista Cola
operativa mantiene lista, mapa e inspector. El Gantt muestra agenda diaria por
chofer y unidad, fotos existentes, horarios, pasajeros, duración y estado.
Si un chofer utiliza varias unidades, cada combinación tiene su propia fila.
Se incluyen choferes activos sin servicios y una sección Sin asignar.

## Reglas

- Zona horaria: America/Ciudad_Juarez. Los días pueden tener 23, 24 o 25 horas.
- Consulta por intersección de intervalos: incluye multidía, estimaciones que
  cruzan medianoche y servicios aún en curso iniciados antes del día seleccionado.
- Fin programado cuando existe; de otro modo 75 minutos, marcados con ≈.
  Las barras conservan programación, los tiempos reales se consultan en detalle.
- Próximo disponible es el primer hueco desde ahora (hoy) o desde el inicio de
  la fecha (consulta programada), con su límite hasta el siguiente compromiso.
  No es una promesa de tiempo de traslado ni incluye reposicionamiento geográfico.
- Disponibilidad y empalmes consideran todos los servicios, aunque se filtre la
  pantalla. Se cruzan chofer y unidad incluso entre filas diferentes.
- Se respetan bloqueos patrimoniales de unidad y ventanas de entrega/recogida
  de chofer. Los bloqueos sin fin ocupan el resto de la jornada.
- Un servicio en curso que rebasa su fin previsto muestra Pendiente de finalizar.
  Recursos fuera de servicio, licencia vencida u ocupación sin servicio asociado
  no se anuncian disponibles. El estado actual no se proyecta como turno futuro;
  en fechas distintas de hoy se etiqueta Programada.
- Los completados no bloquean disponibilidad actual; sí mantienen su ocupación
  programada al consultar otras fechas. Cancelados y absorbidos quedan excluidos.
- Los empalmes se señalan visualmente; el Gantt no reasigna ni reprograma.

## Implementación y comprobación

Endpoint de solo lectura `/api/dashboard/operations-gantt?date=YYYY-MM-DD`:
cuatro consultas agregadas, sin migraciones ni datos de demostración en producción.
No se devuelven imágenes en base64 ni datos financieros. Las fotos utilizan el
endpoint autenticado existente.

La consulta observada recibe invalidaciones del proveedor de tiempo real existente
y actualización periódica cada minuto. Actualizar conserva scroll y selección;
un fallo conserva el último resultado y muestra Reintentar. En móvil el cronograma
se desplaza dentro de la pantalla, con identificación fija y detalle superpuesto.

Pruebas: `src/lib/operations-gantt.test.ts`,
`src/services/operations-gantt.service.test.ts`, `src/routes/operations-gantt.test.ts`
en API. Recorrido de escritorio/móvil:
`node scripts/verify-operations-gantt.cjs` tras compilar OPS. La opción
`--production` verifica assets publicados con todas las APIs interceptadas,
sin crear ni modificar servicios reales.
