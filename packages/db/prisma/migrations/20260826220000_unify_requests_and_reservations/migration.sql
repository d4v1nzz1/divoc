-- SOL is a digital request header; RSV is an operational reservation segment.
-- This is an expand/backfill migration: legacy rows are preserved and hidden,
-- never deleted, so their events and audit trail remain intact.

CREATE TYPE "ReservationRequestOrigin" AS ENUM ('cdivoc_web', 'client_portal', 'legacy_web');

-- Align legacy hand-written names/defaults with the Prisma datamodel before
-- adding the new structures, so future drift checks remain deterministic.
ALTER TABLE "folio_sequences" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "reservation_request_email_deliveries"
  RENAME CONSTRAINT "reservation_request_email_deliveries_reservation_request_id_fke"
  TO "reservation_request_email_deliveries_reservation_request_i_fkey";
ALTER INDEX "reservation_request_email_deliveries_reservation_request_id_pur"
  RENAME TO "reservation_request_email_deliveries_reservation_request_id_key";

ALTER TABLE "reservation_requests"
  ADD COLUMN "origin" "ReservationRequestOrigin" NOT NULL DEFAULT 'cdivoc_web',
  ADD COLUMN "cancelled_at" TIMESTAMP(3),
  ADD COLUMN "cancellation_reason" TEXT,
  ADD COLUMN "client_id" UUID;
ALTER TABLE "reservation_requests"
  ADD CONSTRAINT "reservation_requests_client_id_fkey"
    FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "reservation_requests_origin_status_received_at_idx"
  ON "reservation_requests"("origin", "status", "received_at");
CREATE INDEX "reservation_requests_client_id_idx" ON "reservation_requests"("client_id");

ALTER TABLE "reservations"
  ADD COLUMN "request_draft" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "archived_at" TIMESTAMP(3),
  ADD COLUMN "archive_reason" TEXT,
  ADD COLUMN "source_request_id" UUID,
  ADD COLUMN "superseded_by_request_id" UUID;
ALTER TABLE "reservations"
  ADD CONSTRAINT "reservations_source_request_id_fkey"
    FOREIGN KEY ("source_request_id") REFERENCES "reservation_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "reservations_superseded_by_request_id_fkey"
    FOREIGN KEY ("superseded_by_request_id") REFERENCES "reservation_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "reservations_request_draft_archived_at_idx" ON "reservations"("request_draft", "archived_at");
CREATE INDEX "reservations_source_request_id_idx" ON "reservations"("source_request_id");
CREATE INDEX "reservations_superseded_by_request_id_idx" ON "reservations"("superseded_by_request_id");

CREATE TABLE "reservation_request_folio_aliases" (
  "id" UUID NOT NULL,
  "reservation_request_id" UUID NOT NULL,
  "folio" TEXT NOT NULL,
  "reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "reservation_request_folio_aliases_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reservation_request_folio_aliases_reservation_request_id_fkey"
    FOREIGN KEY ("reservation_request_id") REFERENCES "reservation_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "reservation_request_folio_aliases_folio_key" ON "reservation_request_folio_aliases"("folio");
CREATE INDEX "reservation_request_folio_aliases_reservation_request_id_idx" ON "reservation_request_folio_aliases"("reservation_request_id");

CREATE TABLE "reservation_request_segments" (
  "id" UUID NOT NULL,
  "reservation_request_id" UUID NOT NULL,
  "draft_reservation_id" UUID,
  "sequence" INTEGER NOT NULL,
  "passenger_name" TEXT NOT NULL,
  "pickup" TEXT NOT NULL,
  "pickup_lat" DECIMAL(10,7), "pickup_lng" DECIMAL(10,7),
  "pickup_place_id" VARCHAR(255), "pickup_country_code" "LocationCountryCode",
  "dropoff" TEXT NOT NULL,
  "dropoff_lat" DECIMAL(10,7), "dropoff_lng" DECIMAL(10,7),
  "dropoff_place_id" VARCHAR(255), "dropoff_country_code" "LocationCountryCode",
  "scheduled_at" TIMESTAMP(3) NOT NULL, "scheduled_end_at" TIMESTAMP(3),
  "category" "TripCategory", "requested_vehicle_class" "RateVehicleClass",
  "disposition_hours" INTEGER, "waiting_hours" DECIMAL(4,2),
  "passengers" INTEGER NOT NULL DEFAULT 1, "luggage" INTEGER NOT NULL DEFAULT 0,
  "notes" TEXT, "internal_notes" TEXT,
  "payment_type" "PaymentType" NOT NULL DEFAULT 'cxc',
  "budget_amount" DECIMAL(10,2),
  "pricing_status" "ReservationPricingStatus" NOT NULL DEFAULT 'requires_review',
  "pricing_snapshot" JSONB,
  "draft_authorized_amount" DECIMAL(10,2),
  "draft_authorized_payment_method" "PaymentMethod",
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "reservation_request_segments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reservation_request_segments_reservation_request_id_fkey"
    FOREIGN KEY ("reservation_request_id") REFERENCES "reservation_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "reservation_request_segments_draft_reservation_id_key" ON "reservation_request_segments"("draft_reservation_id");
CREATE UNIQUE INDEX "reservation_request_segments_reservation_request_id_sequenc_key" ON "reservation_request_segments"("reservation_request_id", "sequence");
CREATE INDEX "reservation_request_segments_scheduled_at_idx" ON "reservation_request_segments"("scheduled_at");
ALTER TABLE "reservation_request_segments"
  ADD CONSTRAINT "reservation_request_segments_draft_reservation_id_fkey"
    FOREIGN KEY ("draft_reservation_id") REFERENCES "reservations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "reservation_request_passengers" (
  "id" UUID NOT NULL,
  "reservation_request_id" UUID NOT NULL,
  "passenger_id" UUID,
  "key" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "phone" TEXT,
  "email" TEXT,
  "sequence" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "reservation_request_passengers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reservation_request_passengers_reservation_request_id_fkey"
    FOREIGN KEY ("reservation_request_id") REFERENCES "reservation_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "reservation_request_passengers_reservation_request_id_key_key"
  ON "reservation_request_passengers"("reservation_request_id", "key");
CREATE UNIQUE INDEX "reservation_request_passengers_reservation_request_id_seque_key"
  ON "reservation_request_passengers"("reservation_request_id", "sequence");
CREATE INDEX "reservation_request_passengers_passenger_id_idx" ON "reservation_request_passengers"("passenger_id");

CREATE TABLE "reservation_request_segment_passengers" (
  "segment_id" UUID NOT NULL,
  "request_passenger_id" UUID NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "reservation_request_segment_passengers_pkey" PRIMARY KEY ("segment_id", "request_passenger_id"),
  CONSTRAINT "reservation_request_segment_passengers_segment_id_fkey"
    FOREIGN KEY ("segment_id") REFERENCES "reservation_request_segments"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "reservation_request_segment_passengers_request_passenger_i_fkey"
    FOREIGN KEY ("request_passenger_id") REFERENCES "reservation_request_passengers"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "reservation_request_segment_passengers_request_passenger_id_idx"
  ON "reservation_request_segment_passengers"("request_passenger_id");

ALTER TABLE "service_quote_lines" ADD COLUMN "request_segment_id" UUID;
ALTER TABLE "service_quote_lines" ADD CONSTRAINT "service_quote_lines_request_segment_id_fkey"
  FOREIGN KEY ("request_segment_id") REFERENCES "reservation_request_segments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "service_quote_lines_request_segment_id_idx" ON "service_quote_lines"("request_segment_id");

-- Never rewind or reuse the operational RSV sequence. Historical RSV folios
-- stay untouched; this only advances the allocator if imported data is ahead.
INSERT INTO "folio_sequences" ("key", "last_value", "updated_at")
SELECT 'reservation', COALESCE(MAX(RIGHT("folio", 6)::INTEGER), 0), CURRENT_TIMESTAMP
FROM "reservations"
WHERE "folio" ~ '^RSV-[0-9]{6}-[0-9]{6}$'
ON CONFLICT ("key") DO UPDATE
SET "last_value" = GREATEST("folio_sequences"."last_value", EXCLUDED."last_value"),
    "updated_at" = CURRENT_TIMESTAMP;

-- Earlier releases assigned SOL to every pending capture. Active manual rows
-- are operational reservations, not digital requests, so normalize only those
-- contradictory active rows to fresh RSV folios. Cancelled SOL rows remain
-- untouched as historical evidence. The prior folio is retained in audit.
DO $$
DECLARE
  next_value INTEGER;
  item RECORD;
  old_folio TEXT;
  new_folio TEXT;
  folio_month TEXT;
BEGIN
  SELECT "last_value" INTO next_value
  FROM "folio_sequences"
  WHERE "key" = 'reservation'
  FOR UPDATE;

  FOR item IN
    SELECT "id", "folio"
    FROM "reservations"
    WHERE "folio" LIKE 'SOL-%'
      AND "channel" <> 'web'
      AND "status" IN ('pending', 'confirmed', 'assigned', 'in_progress')
    ORDER BY "created_at", "id"
  LOOP
    next_value := next_value + 1;
    old_folio := item."folio";
    folio_month := COALESCE(
      (regexp_match(old_folio, '^SOL-([0-9]{6})-'))[1],
      to_char(CURRENT_TIMESTAMP, 'YYYYMM')
    );
    new_folio := 'RSV-' || folio_month || '-' || lpad(next_value::text, 6, '0');

    UPDATE "reservations" SET "folio" = new_folio WHERE "id" = item."id";
    INSERT INTO "audit_logs" ("id", "action", "resource", "resource_id", "payload", "timestamp")
    VALUES (
      gen_random_uuid(), 'UPDATE', 'reservation', item."id"::text,
      jsonb_build_object(
        'event', 'manual_reservation_folio_normalized',
        'previousFolio', old_folio,
        'reservationFolio', new_folio
      ),
      CURRENT_TIMESTAMP
    );
  END LOOP;

  UPDATE "folio_sequences"
  SET "last_value" = next_value, "updated_at" = CURRENT_TIMESTAMP
  WHERE "key" = 'reservation';
END $$;

-- Promote legacy active web SOL rows without a request header into a canonical
-- request. Existing public request folios remain canonical/customer-facing.
INSERT INTO "reservation_requests" (
  "id", "folio", "submission_id", "status", "origin", "itinerary_id",
  "passenger_name", "passenger_phone", "passenger_email", "pickup", "dropoff",
  "scheduled_at", "passengers", "luggage", "notes", "received_at", "created_at", "updated_at"
)
SELECT
  gen_random_uuid(), r."folio", gen_random_uuid(), 'in_design', 'legacy_web', r."itinerary_id",
  r."passenger_name", COALESCE(r."passenger_phone", ''), COALESCE(r."passenger_email", ''),
  r."pickup", r."dropoff", r."scheduled_at", r."passengers", r."luggage", r."notes",
  r."created_at", r."created_at", CURRENT_TIMESTAMP
FROM "reservations" r
LEFT JOIN "reservation_requests" rr ON rr."itinerary_id" = r."itinerary_id"
WHERE r."folio" LIKE 'SOL-%' AND r."channel" = 'web'
  AND r."status" IN ('pending', 'confirmed', 'assigned', 'in_progress')
  AND rr."id" IS NULL
ON CONFLICT ("folio") DO NOTHING;

INSERT INTO "folio_sequences" ("key", "last_value", "updated_at")
SELECT 'reservation-request:' || SUBSTRING("folio" FROM 5 FOR 6), MAX(RIGHT("folio", 6)::INTEGER), CURRENT_TIMESTAMP
FROM "reservation_requests"
WHERE "folio" ~ '^SOL-[0-9]{6}-[0-9]{6}$'
GROUP BY SUBSTRING("folio" FROM 5 FOR 6)
ON CONFLICT ("key") DO UPDATE
SET "last_value" = GREATEST("folio_sequences"."last_value", EXCLUDED."last_value"),
    "updated_at" = CURRENT_TIMESTAMP;

INSERT INTO "reservation_request_folio_aliases" ("id", "reservation_request_id", "folio", "reason")
SELECT gen_random_uuid(), rr."id", r."folio", 'legacy_operational_sol'
FROM "reservations" r
JOIN "reservation_requests" rr ON rr."itinerary_id" = r."itinerary_id"
WHERE r."folio" LIKE 'SOL-%' AND rr."folio" <> r."folio"
ON CONFLICT ("folio") DO NOTHING;

INSERT INTO "reservation_request_segments" (
  "id", "reservation_request_id", "draft_reservation_id", "sequence", "passenger_name",
  "pickup", "pickup_lat", "pickup_lng", "pickup_place_id", "pickup_country_code",
  "dropoff", "dropoff_lat", "dropoff_lng", "dropoff_place_id", "dropoff_country_code",
  "scheduled_at", "scheduled_end_at", "category", "requested_vehicle_class",
  "disposition_hours", "waiting_hours", "passengers", "luggage", "notes", "internal_notes",
  "payment_type", "budget_amount", "pricing_status", "pricing_snapshot",
  "draft_authorized_amount", "draft_authorized_payment_method", "created_at", "updated_at"
)
SELECT
  gen_random_uuid(), rr."id", r."id", r."itinerary_sequence", r."passenger_name",
  r."pickup", r."pickup_lat", r."pickup_lng", r."pickup_place_id", r."pickup_country_code",
  r."dropoff", r."dropoff_lat", r."dropoff_lng", r."dropoff_place_id", r."dropoff_country_code",
  r."scheduled_at", r."scheduled_end_at", r."category", r."requested_vehicle_class",
  r."disposition_hours", r."waiting_hours", r."passengers", r."luggage", r."notes", r."internal_notes",
  r."payment_type", r."budget_amount", r."pricing_status", r."pricing_snapshot",
  r."authorized_amount", r."authorized_payment_method", r."created_at", CURRENT_TIMESTAMP
FROM "reservations" r
JOIN "reservation_requests" rr ON rr."itinerary_id" = r."itinerary_id"
WHERE r."folio" LIKE 'SOL-%' AND r."channel" = 'web'
  AND r."status" IN ('pending', 'confirmed', 'assigned', 'in_progress')
ON CONFLICT ("reservation_request_id", "sequence") DO NOTHING;

INSERT INTO "reservation_request_passengers" (
  "id", "reservation_request_id", "passenger_id", "key", "name", "phone", "email", "sequence", "created_at", "updated_at"
)
SELECT DISTINCT ON (s."reservation_request_id", ip."id")
  gen_random_uuid(), s."reservation_request_id", ip."passenger_id", ip."id"::text, ip."name", ip."phone", ip."email", ip."sequence",
  ip."created_at", CURRENT_TIMESTAMP
FROM "reservation_request_segments" s
JOIN "reservation_passengers" rp ON rp."reservation_id" = s."draft_reservation_id"
JOIN "itinerary_passengers" ip ON ip."id" = rp."itinerary_passenger_id"
ON CONFLICT ("reservation_request_id", "key") DO NOTHING;

INSERT INTO "reservation_request_segment_passengers" ("segment_id", "request_passenger_id")
SELECT s."id", rqp."id"
FROM "reservation_request_segments" s
JOIN "reservation_passengers" rp ON rp."reservation_id" = s."draft_reservation_id"
JOIN "reservation_request_passengers" rqp
  ON rqp."reservation_request_id" = s."reservation_request_id"
 AND rqp."key" = rp."itinerary_passenger_id"::text
ON CONFLICT DO NOTHING;

-- A linked request previously marked converted but still backed only by an
-- active SOL reservation returns to design. It will become converted again
-- only after quote approval creates/promotes its confirmed RSV segments.
UPDATE "reservation_requests" rr
SET "status" = 'in_design', "updated_at" = CURRENT_TIMESTAMP
FROM "reservations" r
WHERE rr."itinerary_id" = r."itinerary_id"
  AND rr."status" = 'converted'
  AND r."folio" LIKE 'SOL-%'
  AND r."channel" = 'web'
  AND r."status" IN ('pending', 'confirmed', 'assigned', 'in_progress');

UPDATE "reservations" r
SET "request_draft" = true,
    "archived_at" = CURRENT_TIMESTAMP,
    "archive_reason" = 'migrated_to_unified_request',
    "superseded_by_request_id" = rr."id",
    "authorized_amount" = NULL,
    "authorized_payment_method" = NULL,
    "authorized_at" = NULL,
    "authorized_by_id" = NULL
FROM "reservation_requests" rr
WHERE rr."itinerary_id" = r."itinerary_id"
  AND r."folio" LIKE 'SOL-%' AND r."channel" = 'web'
  AND r."status" IN ('pending', 'confirmed', 'assigned', 'in_progress');

-- Preserve already-converted historical requests and explicitly link their
-- existing RSV rows. These rows are not re-numbered and their financial state
-- remains intact.
UPDATE "reservations" r
SET "source_request_id" = rr."id"
FROM "reservation_requests" rr
WHERE rr."status" = 'converted'
  AND rr."itinerary_id" = r."itinerary_id"
  AND r."folio" LIKE 'RSV-%'
  AND r."archived_at" IS NULL
  AND r."source_request_id" IS NULL;

INSERT INTO "reservation_request_segments" (
  "id", "reservation_request_id", "sequence", "passenger_name",
  "pickup", "pickup_lat", "pickup_lng", "pickup_place_id", "pickup_country_code",
  "dropoff", "dropoff_lat", "dropoff_lng", "dropoff_place_id", "dropoff_country_code",
  "scheduled_at", "scheduled_end_at", "category", "requested_vehicle_class",
  "disposition_hours", "waiting_hours", "passengers", "luggage", "notes", "internal_notes",
  "payment_type", "budget_amount", "pricing_status", "pricing_snapshot", "created_at", "updated_at"
)
SELECT
  gen_random_uuid(), rr."id", r."itinerary_sequence", r."passenger_name",
  r."pickup", r."pickup_lat", r."pickup_lng", r."pickup_place_id", r."pickup_country_code",
  r."dropoff", r."dropoff_lat", r."dropoff_lng", r."dropoff_place_id", r."dropoff_country_code",
  r."scheduled_at", r."scheduled_end_at", r."category", r."requested_vehicle_class",
  r."disposition_hours", r."waiting_hours", r."passengers", r."luggage", r."notes", r."internal_notes",
  r."payment_type", r."budget_amount", r."pricing_status", r."pricing_snapshot", r."created_at", CURRENT_TIMESTAMP
FROM "reservations" r
JOIN "reservation_requests" rr ON rr."id" = r."source_request_id"
WHERE rr."status" = 'converted' AND r."folio" LIKE 'RSV-%' AND r."archived_at" IS NULL
ON CONFLICT ("reservation_request_id", "sequence") DO NOTHING;

INSERT INTO "reservation_request_passengers" (
  "id", "reservation_request_id", "passenger_id", "key", "name", "phone", "email", "sequence", "created_at", "updated_at"
)
SELECT DISTINCT ON (r."source_request_id", ip."id")
  gen_random_uuid(), r."source_request_id", ip."passenger_id", ip."id"::text, ip."name", ip."phone", ip."email", ip."sequence",
  ip."created_at", CURRENT_TIMESTAMP
FROM "reservations" r
JOIN "reservation_passengers" rp ON rp."reservation_id" = r."id"
JOIN "itinerary_passengers" ip ON ip."id" = rp."itinerary_passenger_id"
WHERE r."source_request_id" IS NOT NULL AND r."folio" LIKE 'RSV-%' AND r."archived_at" IS NULL
ON CONFLICT ("reservation_request_id", "key") DO NOTHING;

INSERT INTO "reservation_request_segment_passengers" ("segment_id", "request_passenger_id")
SELECT s."id", rqp."id"
FROM "reservations" r
JOIN "reservation_request_segments" s
  ON s."reservation_request_id" = r."source_request_id"
 AND s."sequence" = r."itinerary_sequence"
JOIN "reservation_passengers" rp ON rp."reservation_id" = r."id"
JOIN "reservation_request_passengers" rqp
  ON rqp."reservation_request_id" = r."source_request_id"
 AND rqp."key" = rp."itinerary_passenger_id"::text
WHERE r."source_request_id" IS NOT NULL AND r."folio" LIKE 'RSV-%' AND r."archived_at" IS NULL
ON CONFLICT DO NOTHING;

INSERT INTO "audit_logs" ("id", "action", "resource", "resource_id", "payload", "timestamp")
SELECT gen_random_uuid(), 'UPDATE', 'reservation_request', rr."id"::text,
       jsonb_build_object('event','unified_request_backfill','legacyReservationId',s."draft_reservation_id",
                          'legacyFolio',r."folio",'canonicalFolio',rr."folio",
                          'draftAuthorizedAmount',s."draft_authorized_amount"), CURRENT_TIMESTAMP
FROM "reservation_request_segments" s
JOIN "reservation_requests" rr ON rr."id"=s."reservation_request_id"
JOIN "reservations" r ON r."id"=s."draft_reservation_id"
WHERE r."archive_reason"='migrated_to_unified_request';

-- Any remaining SOL reservation is non-operational history (for example the
-- cancelled manual case). Keep the row and every event, but classify it as
-- archived so every operational surface can consistently rely on archived_at.
WITH archived_history AS (
  UPDATE "reservations"
  SET "archived_at" = COALESCE("archived_at", "updated_at", CURRENT_TIMESTAMP),
      "archive_reason" = COALESCE("archive_reason", 'historical_sol_non_operational')
  WHERE "folio" LIKE 'SOL-%' AND "archived_at" IS NULL
  RETURNING "id", "folio", "status", "channel", "archive_reason"
)
INSERT INTO "audit_logs" ("id", "action", "resource", "resource_id", "payload", "timestamp")
SELECT gen_random_uuid(), 'UPDATE', 'reservation', "id"::text,
       jsonb_build_object(
         'event', 'historical_sol_archived',
         'folio', "folio",
         'status', "status",
         'channel', "channel",
         'archiveReason', "archive_reason"
       ),
       CURRENT_TIMESTAMP
FROM archived_history;
