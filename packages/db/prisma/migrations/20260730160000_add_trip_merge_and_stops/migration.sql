ALTER TYPE "ReservationStatus" ADD VALUE IF NOT EXISTS 'merged';
ALTER TYPE "ReservationEventType" ADD VALUE IF NOT EXISTS 'segment_merged';
ALTER TYPE "ReservationEventType" ADD VALUE IF NOT EXISTS 'service_merged';
ALTER TYPE "ReservationEventType" ADD VALUE IF NOT EXISTS 'merge_reversed';

CREATE TYPE "ReservationStopStatus" AS ENUM ('planned', 'arrived', 'completed');
CREATE TYPE "MergeOperationKind" AS ENUM ('segment', 'service');
CREATE TYPE "MergeOperationStatus" AS ENUM ('active', 'reversed');

ALTER TABLE "itineraries" ADD COLUMN "merged_into_id" UUID, ADD COLUMN "merged_at" TIMESTAMP(3);
ALTER TABLE "reservations" ADD COLUMN "merged_into_id" UUID, ADD COLUMN "merged_at" TIMESTAMP(3);

CREATE TABLE "reservation_stops" (
  "id" UUID NOT NULL, "reservation_id" UUID NOT NULL, "sequence" INTEGER NOT NULL,
  "address" TEXT NOT NULL, "lat" DECIMAL(10,7), "lng" DECIMAL(10,7),
  "planned_at" TIMESTAMP(3) NOT NULL,
  "status" "ReservationStopStatus" NOT NULL DEFAULT 'planned',
  "arrived_at" TIMESTAMP(3), "completed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "reservation_stops_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "reservation_passengers"
  ADD COLUMN "pickup_stop_id" UUID,
  ADD COLUMN "dropoff_stop_id" UUID;

CREATE TABLE "merge_operations" (
  "id" UUID NOT NULL, "idempotency_key" TEXT NOT NULL,
  "kind" "MergeOperationKind" NOT NULL,
  "status" "MergeOperationStatus" NOT NULL DEFAULT 'active',
  "primary_itinerary_id" UUID NOT NULL, "secondary_itinerary_id" UUID NOT NULL,
  "snapshot" JSONB NOT NULL, "created_by_id" UUID NOT NULL,
  "reversed_at" TIMESTAMP(3), "reversed_by_id" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "merge_operations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "reservation_merges" (
  "id" UUID NOT NULL, "operation_id" UUID NOT NULL,
  "target_reservation_id" UUID NOT NULL, "source_reservation_id" UUID NOT NULL,
  "resulting_budget" DECIMAL(10,2), "snapshot" JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "reservation_merges_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "reservation_stops_reservation_id_sequence_key" ON "reservation_stops"("reservation_id", "sequence");
CREATE INDEX "reservation_stops_reservation_id_idx" ON "reservation_stops"("reservation_id");
CREATE INDEX "reservation_stops_planned_at_idx" ON "reservation_stops"("planned_at");
CREATE INDEX "reservation_passengers_pickup_stop_id_idx" ON "reservation_passengers"("pickup_stop_id");
CREATE INDEX "reservation_passengers_dropoff_stop_id_idx" ON "reservation_passengers"("dropoff_stop_id");
CREATE UNIQUE INDEX "merge_operations_idempotency_key_key" ON "merge_operations"("idempotency_key");
CREATE INDEX "merge_operations_primary_itinerary_id_status_idx" ON "merge_operations"("primary_itinerary_id", "status");
CREATE INDEX "merge_operations_secondary_itinerary_id_status_idx" ON "merge_operations"("secondary_itinerary_id", "status");
CREATE UNIQUE INDEX "reservation_merges_operation_id_source_reservation_id_key" ON "reservation_merges"("operation_id", "source_reservation_id");
CREATE INDEX "reservation_merges_target_reservation_id_idx" ON "reservation_merges"("target_reservation_id");
CREATE INDEX "reservation_merges_source_reservation_id_idx" ON "reservation_merges"("source_reservation_id");
CREATE INDEX "itineraries_merged_into_id_idx" ON "itineraries"("merged_into_id");
CREATE INDEX "reservations_merged_into_id_idx" ON "reservations"("merged_into_id");

ALTER TABLE "itineraries" ADD CONSTRAINT "itineraries_merged_into_id_fkey" FOREIGN KEY ("merged_into_id") REFERENCES "itineraries"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_merged_into_id_fkey" FOREIGN KEY ("merged_into_id") REFERENCES "reservations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "reservation_stops" ADD CONSTRAINT "reservation_stops_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "reservation_passengers" ADD CONSTRAINT "reservation_passengers_pickup_stop_id_fkey" FOREIGN KEY ("pickup_stop_id") REFERENCES "reservation_stops"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "reservation_passengers" ADD CONSTRAINT "reservation_passengers_dropoff_stop_id_fkey" FOREIGN KEY ("dropoff_stop_id") REFERENCES "reservation_stops"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "merge_operations" ADD CONSTRAINT "merge_operations_primary_itinerary_id_fkey" FOREIGN KEY ("primary_itinerary_id") REFERENCES "itineraries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merge_operations" ADD CONSTRAINT "merge_operations_secondary_itinerary_id_fkey" FOREIGN KEY ("secondary_itinerary_id") REFERENCES "itineraries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merge_operations" ADD CONSTRAINT "merge_operations_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merge_operations" ADD CONSTRAINT "merge_operations_reversed_by_id_fkey" FOREIGN KEY ("reversed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "reservation_merges" ADD CONSTRAINT "reservation_merges_operation_id_fkey" FOREIGN KEY ("operation_id") REFERENCES "merge_operations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "reservation_merges" ADD CONSTRAINT "reservation_merges_target_reservation_id_fkey" FOREIGN KEY ("target_reservation_id") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "reservation_merges" ADD CONSTRAINT "reservation_merges_source_reservation_id_fkey" FOREIGN KEY ("source_reservation_id") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "reservation_stops" ("id","reservation_id","sequence","address","lat","lng","planned_at","updated_at")
SELECT gen_random_uuid(), r.id, 1, r.pickup, r.pickup_lat, r.pickup_lng, r.scheduled_at, CURRENT_TIMESTAMP FROM reservations r;
INSERT INTO "reservation_stops" ("id","reservation_id","sequence","address","lat","lng","planned_at","updated_at")
SELECT gen_random_uuid(), r.id, 2, r.dropoff, r.dropoff_lat, r.dropoff_lng,
       COALESCE(r.scheduled_end_at, r.scheduled_at + INTERVAL '75 minutes'), CURRENT_TIMESTAMP FROM reservations r;

UPDATE "reservation_passengers" rp
SET "pickup_stop_id" = pickup.id, "dropoff_stop_id" = dropoff.id
FROM "reservations" r
JOIN "reservation_stops" pickup ON pickup.reservation_id = r.id AND pickup.sequence = 1
JOIN "reservation_stops" dropoff ON dropoff.reservation_id = r.id AND dropoff.sequence = 2
WHERE rp.reservation_id = r.id;
