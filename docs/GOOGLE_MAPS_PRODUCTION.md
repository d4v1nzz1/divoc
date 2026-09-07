# Google Maps en produccion

Runbook para operar geocodificacion, rutas viales y mapas de seguimiento con Google Maps Platform.

## Decision operativa

- Proveedor productivo: `GEOCODING_PROVIDER=google`.
- Geocodificacion: `GOOGLE_MAPS_API_KEY_SERVER`, solo backend.
- Calculo vial: `GOOGLE_ROUTES_API_KEY_SERVER`, solo backend.
- Render del mapa: `GOOGLE_MAPS_API_KEY_BROWSER`, entregada en runtime y restringida por dominio.
- APIs necesarias: Places API (New), Geocoding API, Routes API y Maps JavaScript API.
- El mapa de OPS y Passenger es Google Maps; no se dibuja contenido de Routes sobre mapas de terceros.
- OPS puede solicitar alternativas y fijar una ruta mediante hasta 10 puntos de paso `via`.
- La geometria devuelta por Google permanece en cache transitorio; la base conserva solo los puntos confirmados por OPS.

## Crear y restringir la llave

1. En Google Cloud, selecciona el proyecto de produccion.
2. Habilita billing y configura alertas de presupuesto.
3. Habilita:
   - Places API (New)
   - Geocoding API
   - Routes API
   - Maps JavaScript API
4. Crea una llave server-side para Places + Geocoding, restringida por IP publica del backend.
5. Crea otra llave server-side para Routes API, restringida por IP publica del backend.
6. Crea una llave web para Maps JavaScript API, restringida por HTTP referrer a los dominios de OPS y Passenger y a `http://localhost:5173/*` y `http://localhost:5177/*` durante desarrollo.
7. Crea un Map ID para web. `DEMO_MAP_ID` solo debe usarse durante desarrollo.
8. Define cuotas y alertas de presupuesto independientes para Routes y Maps JavaScript.

## Variables de entorno

```env
GEOCODING_PROVIDER=google
GOOGLE_MAPS_API_KEY_SERVER=SET_ON_SERVER
GOOGLE_ROUTES_API_KEY_SERVER=SET_ON_SERVER
GOOGLE_MAPS_API_KEY_BROWSER=SET_ON_SERVER
GOOGLE_MAPS_MAP_ID=SET_ON_SERVER
ROUTES_CACHE_TTL_MS=60000
ROUTES_TIMEOUT_MS=5000
TRIP_LOCATION_RETENTION_DAYS=30
GEOCODING_RATE_LIMIT_MAX=10
GEOCODING_RATE_LIMIT_WINDOW=1000
GEOCODING_CACHE_TTL_MS=300000
GOOGLE_MAPS_RESULT_LIMIT=6
GEOCODING_VERIFICATION_SECRET=GENERATE_WITH_OPENSSL_RAND_BASE64_64
GEOCODING_VERIFICATION_TOKEN_TTL_SECONDS=900
```

`GEOCODING_CACHE_TTL_MS` reduce llamadas repetidas de direcciones. `ROUTES_CACHE_TTL_MS` limita recalculos cuando OPS y Passenger consultan el mismo tramo. `GEOCODING_VERIFICATION_SECRET` debe ser distinto de los secretos JWT. Las llaves server-side nunca se exponen; la llave browser es visible por naturaleza y por eso debe restringirse por referrer y API.

## Validacion previa al despliegue

```bash
docker compose --env-file .env -f docker-compose.prod.yml config --quiet
docker compose --env-file .env -f docker-compose.prod.yml up -d --build divoc-api
docker compose --env-file .env -f docker-compose.prod.yml logs --tail=100 divoc-api
```

Prueba el endpoint desde una sesion autenticada de ops o desde el formulario publico:

```text
GET /api/geocoding/search?q=aeropuerto
GET /api/public/geocoding/search?q=aeropuerto
GET /api/public/maps/config
GET /api/routes/reservations/:reservationId
GET /api/routes/reservations/:reservationId/options
POST /api/routes/reservations/:reservationId/preview
PUT /api/routes/reservations/:reservationId/plan
DELETE /api/routes/reservations/:reservationId/plan
GET /api/public/passenger/:token/route
```

Los endpoints de edicion requieren rol `admin` u `ops`. `options` solicita la ruta
principal y las alternativas disponibles. `preview` recalcula sin persistir. `plan`
guarda o restablece los puntos de paso y escribe una entrada de auditoria.

## Edicion operativa de rutas

1. En Operaciones, selecciona una reservacion con coordenadas completas.
2. Pulsa **Modificar ruta**.
3. Elige una sugerencia de Google o activa **Personalizar con puntos de paso**.
4. En modo personalizado, haz clic sobre avenidas para agregar puntos y arrastra los
   marcadores numerados para corregirlos.
5. Pulsa **Guardar ruta**. El mapa de Pasajero utilizara el mismo plan.

La ruta hacia el punto de partida no usa los puntos del tramo. Durante el traslado al
destino, el backend descarta automaticamente los puntos ya recorridos para evitar que
un recalculo envie al vehiculo hacia atras. Restablecer elimina el plan y recupera el
calculo automatico de Google.

Respuesta esperada:

```json
{
  "suggestions": [
    { "id": "...", "label": "...", "lat": 31.0, "lon": -106.0 }
  ]
}
```

## Rollback

Rollback de geocodificacion:

```env
GEOCODING_PROVIDER=nominatim
```

Luego reinicia `divoc-api`.

Rollback operativo de emergencia:

1. Deshabilita la llave afectada o baja cuota a cero en Google Cloud.
2. Cambia `GEOCODING_PROVIDER=nominatim`.
3. Reinicia `divoc-api`.
4. Revisa logs por respuestas `502`, `503` y `429`.

## Riesgos pendientes

- Costo: cada busqueda consulta autocomplete/geocoding y cada ruta no cacheada consume Compute Routes.
- Privacidad: Passenger solo recibe ubicacion mediante su token temporal; no existe endpoint publico por chofer.
- Retencion: `trip_location_points` contiene la traza operativa y debe incluirse en la politica formal de retencion de DIVOC.
- Observabilidad: revisar latencia, cache hit/miss, respuestas 429/5xx y consumo por llave en Google Cloud.
