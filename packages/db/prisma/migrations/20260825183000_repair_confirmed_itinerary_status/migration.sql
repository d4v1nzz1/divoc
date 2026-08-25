-- Legacy per-segment confirmations could leave the itinerary header in
-- quote_approved even though one or more current segments were confirmed and
-- later assigned/executed. Align those headers with the atomic confirmation
-- invariant without touching quotes, documents, or historical events.

WITH changes AS MATERIALIZED (
  SELECT DISTINCT i."id", i."design_status"::text AS previous_status
  FROM "itineraries" i
  JOIN "reservations" r ON r."itinerary_id" = i."id"
  WHERE r."confirmed_at" IS NOT NULL
    AND i."design_status" <> 'confirmed'
),
updated AS (
  UPDATE "itineraries" i
  SET "design_status" = 'confirmed'
  FROM changes c
  WHERE i."id" = c."id"
  RETURNING i."id"
)
INSERT INTO "audit_logs" (
  "id", "action", "resource", "resource_id", "payload", "timestamp"
)
SELECT
  gen_random_uuid(),
  'UPDATE'::"AuditAction",
  'itinerary',
  c."id"::text,
  jsonb_build_object(
    'event', 'confirmed_itinerary_status_repaired',
    'previousStatus', c.previous_status,
    'newStatus', 'confirmed',
    'migration', '20260825183000_repair_confirmed_itinerary_status'
  ),
  CURRENT_TIMESTAMP
FROM changes c
JOIN updated u ON u."id" = c."id";
