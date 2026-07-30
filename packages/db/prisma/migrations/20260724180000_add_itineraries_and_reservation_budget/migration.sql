-- CreateTable
CREATE TABLE "itineraries" (
    "id" UUID NOT NULL,
    "folio" TEXT NOT NULL,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "itineraries_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "itineraries_folio_key" ON "itineraries"("folio");
CREATE INDEX "itineraries_created_by_id_idx" ON "itineraries"("created_by_id");

ALTER TABLE "itineraries" ADD CONSTRAINT "itineraries_created_by_id_fkey"
FOREIGN KEY ("created_by_id") REFERENCES "users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable — itinerary_id starts nullable so existing rows aren't rejected;
-- closed to NOT NULL below, after the backfill populates every row.
ALTER TABLE "reservations" ADD COLUMN "itinerary_id" UUID;
ALTER TABLE "reservations" ADD COLUMN "itinerary_sequence" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "reservations" ADD COLUMN "budget_amount" DECIMAL(10,2);

-- Backfill: every pre-existing Reservation becomes its own single-tramo
-- Itinerary. Reusing the reservation's own id as the itinerary id lets this
-- INSERT/UPDATE pair correlate 1:1 without a PL/pgSQL loop — both tables are
-- UUID-keyed and "itineraries" is empty before this migration runs, so no
-- collision is possible. Itineraries created after this migration always get
-- a fresh id via the application (see itineraries.service.ts).
INSERT INTO "itineraries" ("id", "folio", "created_by_id", "created_at", "updated_at")
SELECT
  "id",
  'ITN-' || to_char("created_at", 'YYYYMMDD') || '-' || upper(substr(md5("id"::text), 1, 6)),
  "created_by_id",
  "created_at",
  "updated_at"
FROM "reservations";

UPDATE "reservations" SET "itinerary_id" = "id";

-- Close the contract now that every row is populated.
ALTER TABLE "reservations" ALTER COLUMN "itinerary_id" SET NOT NULL;

CREATE INDEX "reservations_itinerary_id_idx" ON "reservations"("itinerary_id");
CREATE UNIQUE INDEX "reservations_itinerary_id_itinerary_sequence_key" ON "reservations"("itinerary_id", "itinerary_sequence");

ALTER TABLE "reservations" ADD CONSTRAINT "reservations_itinerary_id_fkey"
FOREIGN KEY ("itinerary_id") REFERENCES "itineraries"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
