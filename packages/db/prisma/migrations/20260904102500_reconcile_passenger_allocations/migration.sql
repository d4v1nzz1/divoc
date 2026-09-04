-- Reconcile financial closes created during the rolling deployment window
-- after the granular billing tables existed but before the new API was live.
WITH missing_services AS (
  SELECT s."id" AS service_id, r."id" AS reservation_id
  FROM "services" s
  JOIN "reservations" r ON r."id" = s."reservation_id"
  WHERE NOT EXISTS (
    SELECT 1
    FROM "passenger_service_allocations" a
    WHERE a."service_id" = s."id"
  )
), assigned AS (
  SELECT ms.service_id,
         'itinerary:' || ip."id"::text AS subject_key,
         ip."id" AS itinerary_passenger_id,
         ip."passenger_id",
         ip."name" AS passenger_name
  FROM missing_services ms
  JOIN "reservation_passengers" rp ON rp."reservation_id" = ms.reservation_id
  JOIN "itinerary_passengers" ip ON ip."id" = rp."itinerary_passenger_id"
), fallback AS (
  SELECT ms.service_id,
         CASE WHEN r."passenger_id" IS NOT NULL
              THEN 'passenger:' || r."passenger_id"::text
              ELSE 'reservation:' || r."id"::text END AS subject_key,
         NULL::uuid AS itinerary_passenger_id,
         r."passenger_id",
         r."passenger_name"
  FROM missing_services ms
  JOIN "reservations" r ON r."id" = ms.reservation_id
  WHERE NOT EXISTS (
    SELECT 1 FROM "reservation_passengers" rp WHERE rp."reservation_id" = r."id"
  )
), subjects AS (
  SELECT * FROM assigned
  UNION ALL
  SELECT * FROM fallback
)
INSERT INTO "passenger_service_allocations" (
  "id", "service_id", "subject_key", "itinerary_passenger_id", "passenger_id", "passenger_name", "created_at", "updated_at"
)
SELECT gen_random_uuid(), service_id, subject_key, itinerary_passenger_id, passenger_id, passenger_name,
       CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM subjects
ON CONFLICT ("service_id", "subject_key") DO NOTHING;

WITH uncharged AS (
  SELECT a.*,
         row_number() OVER (PARTITION BY a."service_id" ORDER BY a."subject_key") AS rn,
         count(*) OVER (PARTITION BY a."service_id") AS cnt
  FROM "passenger_service_allocations" a
  WHERE NOT EXISTS (
    SELECT 1
    FROM "passenger_service_allocations" a2
    JOIN "passenger_charges" pc ON pc."allocation_id" = a2."id"
    WHERE a2."service_id" = a."service_id"
  )
), values_to_split AS (
  SELECT uncharged.*, s."quote_subtotal", s."waiting_amount", s."adjustment_amount", s."fare", s."tip",
         s."base_amount", s."service_amount", s."night_amount", s."tax_base", s."vat_amount", s."total"
  FROM uncharged
  JOIN "services" s ON s."id" = uncharged."service_id"
)
INSERT INTO "passenger_charges" (
  "id", "allocation_id", "kind", "quote_subtotal", "waiting_amount", "adjustment_amount", "fare", "tip",
  "base_amount", "service_amount", "night_amount", "tax_base", "vat_amount", "total",
  "active_note_id", "active_invoice_id"
)
SELECT gen_random_uuid(), v."id", 'base',
  CASE WHEN v."quote_subtotal" IS NULL THEN NULL WHEN v.rn = v.cnt THEN v."quote_subtotal" - ROUND(v."quote_subtotal" / v.cnt, 2) * (v.cnt - 1) ELSE ROUND(v."quote_subtotal" / v.cnt, 2) END,
  CASE WHEN v.rn = v.cnt THEN v."waiting_amount" - ROUND(v."waiting_amount" / v.cnt, 2) * (v.cnt - 1) ELSE ROUND(v."waiting_amount" / v.cnt, 2) END,
  CASE WHEN v.rn = v.cnt THEN v."adjustment_amount" - ROUND(v."adjustment_amount" / v.cnt, 2) * (v.cnt - 1) ELSE ROUND(v."adjustment_amount" / v.cnt, 2) END,
  CASE WHEN v.rn = v.cnt THEN v."fare" - ROUND(v."fare" / v.cnt, 2) * (v.cnt - 1) ELSE ROUND(v."fare" / v.cnt, 2) END,
  CASE WHEN v.rn = v.cnt THEN v."tip" - ROUND(v."tip" / v.cnt, 2) * (v.cnt - 1) ELSE ROUND(v."tip" / v.cnt, 2) END,
  CASE WHEN v.rn = v.cnt THEN v."base_amount" - ROUND(v."base_amount" / v.cnt, 2) * (v.cnt - 1) ELSE ROUND(v."base_amount" / v.cnt, 2) END,
  CASE WHEN v.rn = v.cnt THEN v."service_amount" - ROUND(v."service_amount" / v.cnt, 2) * (v.cnt - 1) ELSE ROUND(v."service_amount" / v.cnt, 2) END,
  CASE WHEN v.rn = v.cnt THEN v."night_amount" - ROUND(v."night_amount" / v.cnt, 2) * (v.cnt - 1) ELSE ROUND(v."night_amount" / v.cnt, 2) END,
  CASE WHEN v.rn = v.cnt THEN v."tax_base" - ROUND(v."tax_base" / v.cnt, 2) * (v.cnt - 1) ELSE ROUND(v."tax_base" / v.cnt, 2) END,
  CASE WHEN v.rn = v.cnt THEN v."vat_amount" - ROUND(v."vat_amount" / v.cnt, 2) * (v.cnt - 1) ELSE ROUND(v."vat_amount" / v.cnt, 2) END,
  CASE WHEN v.rn = v.cnt THEN v."total" - ROUND(v."total" / v.cnt, 2) * (v.cnt - 1) ELSE ROUND(v."total" / v.cnt, 2) END,
  (
    SELECT snl."note_id"
    FROM "service_note_lines" snl
    JOIN "service_notes" sn ON sn."id" = snl."note_id" AND sn."status" = 'issued'
    WHERE snl."service_id" = v."service_id"
    ORDER BY sn."issued_at" DESC
    LIMIT 1
  ),
  (
    SELECT s2."invoice_id"
    FROM "services" s2
    JOIN "invoices" i ON i."id" = s2."invoice_id" AND i."status" <> 'cancelled'
    WHERE s2."id" = v."service_id"
  )
FROM values_to_split v;
