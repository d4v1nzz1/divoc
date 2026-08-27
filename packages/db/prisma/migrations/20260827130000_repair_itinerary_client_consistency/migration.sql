-- Repair only unambiguous services: every active, non-archived tramo has the
-- same non-null corporate client while the itinerary header is still null.
-- Mixed-client services remain untouched so they require explicit review.
WITH eligible AS (
  SELECT
    r."itinerary_id",
    MIN(r."client_id"::text)::uuid AS "client_id"
  FROM "reservations" r
  WHERE r."archived_at" IS NULL
    AND r."status" NOT IN ('cancelled', 'no_show', 'merged')
  GROUP BY r."itinerary_id"
  HAVING COUNT(*) = COUNT(r."client_id")
    AND COUNT(DISTINCT r."client_id") = 1
),
source AS (
  SELECT
    e."itinerary_id",
    e."client_id",
    first_segment."passenger_name",
    first_segment."passenger_email",
    first_segment."passenger_phone"
  FROM eligible e
  JOIN LATERAL (
    SELECT r."passenger_name", r."passenger_email", r."passenger_phone"
    FROM "reservations" r
    WHERE r."itinerary_id" = e."itinerary_id"
      AND r."archived_at" IS NULL
      AND r."status" NOT IN ('cancelled', 'no_show', 'merged')
    ORDER BY r."itinerary_sequence" ASC
    LIMIT 1
  ) first_segment ON true
),
repaired AS (
  UPDATE "itineraries" i
  SET
    "client_id" = source."client_id",
    "customer_name" = COALESCE(i."customer_name", source."passenger_name"),
    "customer_email" = COALESCE(i."customer_email", source."passenger_email", c."email"),
    "customer_phone" = COALESCE(i."customer_phone", source."passenger_phone", c."phone"),
    "customer_company" = COALESCE(i."customer_company", c."commercial_name", c."name"),
    "rate_group_id" = COALESCE(i."rate_group_id", c."rate_group_id"),
    "updated_at" = CURRENT_TIMESTAMP
  FROM source
  JOIN "clients" c ON c."id" = source."client_id"
  WHERE i."id" = source."itinerary_id"
    AND i."client_id" IS NULL
  RETURNING i."id", i."folio", i."client_id"
)
INSERT INTO "audit_logs" (
  "id", "action", "resource", "resource_id", "payload", "timestamp"
)
SELECT
  gen_random_uuid(),
  'UPDATE'::"AuditAction",
  'itinerary',
  repaired."id"::text,
  jsonb_build_object(
    'operation', 'repair_itinerary_client_consistency',
    'itineraryFolio', repaired."folio",
    'clientId', repaired."client_id"
  ),
  CURRENT_TIMESTAMP
FROM repaired;
