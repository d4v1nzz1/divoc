-- Quote acceptance is the customer's confirmation of the service. Repair
-- direct reservations accepted before this invariant was enforced: their
-- quote was accepted, but the itinerary and pending tramos could remain in
-- quote_approved/pending and therefore could not receive a driver or vehicle.

WITH reservation_candidates AS MATERIALIZED (
  SELECT DISTINCT ON (r."id")
    r."id" AS reservation_id,
    r."itinerary_id",
    r."folio" AS reservation_folio,
    q."id" AS quote_id,
    q."folio" AS quote_folio,
    q."accepted_at",
    q."acceptance_source"
  FROM "service_quotes" q
  JOIN "service_quote_lines" ql
    ON ql."quote_id" = q."id"
  JOIN "reservations" r
    ON r."id" = ql."reservation_id"
   AND r."itinerary_id" = q."itinerary_id"
  WHERE q."status" = 'accepted'
    AND q."accepted_at" IS NOT NULL
    AND r."status" = 'pending'
    AND r."request_draft" = FALSE
    AND r."archived_at" IS NULL
  ORDER BY r."id", q."accepted_at" DESC, q."version" DESC
),
itinerary_candidates AS MATERIALIZED (
  SELECT DISTINCT ON (c."itinerary_id")
    c."itinerary_id",
    c."quote_id",
    c."quote_folio",
    c."accepted_at",
    c."acceptance_source",
    i."design_status"::text AS previous_status
  FROM reservation_candidates c
  JOIN "itineraries" i ON i."id" = c."itinerary_id"
  ORDER BY c."itinerary_id", c."accepted_at" DESC
),
updated_reservations AS (
  UPDATE "reservations" r
  SET
    "status" = 'confirmed',
    "confirmed_at" = COALESCE(r."confirmed_at", c."accepted_at"),
    "updated_at" = CURRENT_TIMESTAMP
  FROM reservation_candidates c
  WHERE r."id" = c."reservation_id"
    AND r."status" = 'pending'
    AND r."request_draft" = FALSE
    AND r."archived_at" IS NULL
  RETURNING r."id"
),
updated_itineraries AS (
  UPDATE "itineraries" i
  SET
    "design_status" = 'confirmed',
    "updated_at" = CURRENT_TIMESTAMP
  FROM itinerary_candidates c
  WHERE i."id" = c."itinerary_id"
    AND i."design_status" <> 'confirmed'
  RETURNING i."id"
)
INSERT INTO "audit_logs" (
  "id", "action", "resource", "resource_id", "payload", "timestamp"
)
SELECT
  gen_random_uuid(),
  'UPDATE'::"AuditAction",
  'reservation',
  c."reservation_id"::text,
  jsonb_build_object(
    'event', 'accepted_quote_reservation_confirmed',
    'previousStatus', 'pending',
    'newStatus', 'confirmed',
    'reservationFolio', c."reservation_folio",
    'itineraryId', c."itinerary_id"::text,
    'quoteId', c."quote_id"::text,
    'quoteFolio', c."quote_folio",
    'acceptanceSource', c."acceptance_source",
    'migration', '20260914233000_confirm_accepted_quote_reservations'
  ),
  CURRENT_TIMESTAMP
FROM reservation_candidates c
JOIN updated_reservations u ON u."id" = c."reservation_id"

UNION ALL

SELECT
  gen_random_uuid(),
  'UPDATE'::"AuditAction",
  'itinerary',
  c."itinerary_id"::text,
  jsonb_build_object(
    'event', 'accepted_quote_itinerary_confirmed',
    'previousStatus', c.previous_status,
    'newStatus', 'confirmed',
    'quoteId', c."quote_id"::text,
    'quoteFolio', c."quote_folio",
    'acceptanceSource', c."acceptance_source",
    'migration', '20260914233000_confirm_accepted_quote_reservations'
  ),
  CURRENT_TIMESTAMP
FROM itinerary_candidates c
JOIN updated_itineraries u ON u."id" = c."itinerary_id";
