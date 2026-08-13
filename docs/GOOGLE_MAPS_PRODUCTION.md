# Google Maps en produccion

Runbook para operar la geocodificacion de origen/destino con Google Maps Platform.

## Decision operativa

- Proveedor productivo: `GEOCODING_PROVIDER=google`.
- Llave: `GOOGLE_MAPS_API_KEY_SERVER`, solo en backend.
- No exponer llaves `VITE_*` ni browser keys para este flujo.
- APIs necesarias: Places API (New) y Geocoding API.

## Crear y restringir la llave

1. En Google Cloud, selecciona el proyecto de produccion.
2. Habilita billing y configura alertas de presupuesto.
3. Habilita solamente:
   - Places API (New)
   - Geocoding API
4. Crea una API key para servidor.
5. Restringe la key por IP publica del backend.
6. Restringe la key por API a las dos APIs anteriores.
7. Define cuotas diarias conservadoras para el piloto.

## Variables de entorno

```env
GEOCODING_PROVIDER=google
GOOGLE_MAPS_API_KEY_SERVER=SET_ON_SERVER
GEOCODING_RATE_LIMIT_MAX=10
GEOCODING_RATE_LIMIT_WINDOW=1000
GEOCODING_CACHE_TTL_MS=300000
GOOGLE_MAPS_RESULT_LIMIT=6
GEOCODING_VERIFICATION_SECRET=GENERATE_WITH_OPENSSL_RAND_BASE64_64
GEOCODING_VERIFICATION_TOKEN_TTL_SECONDS=900
```

`GEOCODING_CACHE_TTL_MS` reduce llamadas repetidas para la misma busqueda. No es una base de datos de lugares; solo protege costo y latencia. `GEOCODING_VERIFICATION_SECRET` debe ser distinto de los secretos JWT y nunca debe exponerse al frontend.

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
```

Respuesta esperada:

```json
{
  "suggestions": [
    { "id": "...", "label": "...", "lat": 31.0, "lon": -106.0 }
  ]
}
```

## Rollback

Rollback sin migracion de base de datos:

```env
GEOCODING_PROVIDER=nominatim
```

Luego reinicia `divoc-api`.

Rollback operativo de emergencia:

1. Deshabilita la key o baja cuota a cero en Google Cloud.
2. Cambia `GEOCODING_PROVIDER=nominatim`.
3. Reinicia `divoc-api`.
4. Revisa logs por respuestas `502`, `503` y `429`.

## Riesgos pendientes

- Costo: cada busqueda Google consulta autocomplete y geocodifica resultados para obtener coordenadas.
- Legal/producto: revisar terminos si se decide renderizar contenido derivado de Google sobre mapas Leaflet/OSM.
- Observabilidad: conviene agregar metricas por proveedor, latencia, cache hit/miss, errores y conteo de llamadas.
