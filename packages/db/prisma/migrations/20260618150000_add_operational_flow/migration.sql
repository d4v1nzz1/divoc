-- CreateEnum
CREATE TYPE "OperationalStatus" AS ENUM (
  'assigned',
  'en_route_pickup',
  'passenger_on_board',
  'in_transit',
  'waiting',
  'finishing',
  'completed',
  'cancelled'
);

-- CreateEnum
CREATE TYPE "ReservationEventType" AS ENUM (
  'service_created',
  'driver_assigned',
  'driver_reassigned',
  'vehicle_assigned',
  'vehicle_reassigned',
  'scheduled_at_changed',
  'destination_changed',
  'operational_status_changed',
  'service_cancelled',
  'service_no_show',
  'financial_closed'
);

-- CreateEnum
CREATE TYPE "ReservationEventSource" AS ENUM (
  'ops',
  'driver',
  'public',
  'client',
  'system'
);

-- AlterTable
ALTER TABLE "reservations" ADD COLUMN "operational_status" "OperationalStatus";

-- Backfill existing reservations without changing their administrative state.
UPDATE "reservations"
SET "operational_status" = CASE
  WHEN "status" = 'assigned' THEN 'assigned'::"OperationalStatus"
  WHEN "status" = 'in_progress' THEN 'in_transit'::"OperationalStatus"
  WHEN "status" = 'completed' THEN 'completed'::"OperationalStatus"
  WHEN "status" IN ('cancelled', 'no_show') THEN 'cancelled'::"OperationalStatus"
  ELSE NULL
END;

-- CreateTable
CREATE TABLE "reservation_events" (
  "id" UUID NOT NULL,
  "reservation_id" UUID NOT NULL,
  "type" "ReservationEventType" NOT NULL,
  "source" "ReservationEventSource" NOT NULL,
  "actor_user_id" UUID,
  "actor_name" TEXT,
  "previous_value" TEXT,
  "new_value" TEXT,
  "reason" TEXT,
  "metadata" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "reservation_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "reservations_operational_status_idx" ON "reservations"("operational_status");
CREATE INDEX "reservation_events_reservation_id_created_at_idx"
ON "reservation_events"("reservation_id", "created_at");
CREATE INDEX "reservation_events_type_idx" ON "reservation_events"("type");
CREATE INDEX "reservation_events_actor_user_id_idx" ON "reservation_events"("actor_user_id");

ALTER TABLE "reservation_events"
ADD CONSTRAINT "reservation_events_reservation_id_fkey"
FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "reservation_events"
ADD CONSTRAINT "reservation_events_actor_user_id_fkey"
FOREIGN KEY ("actor_user_id") REFERENCES "users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

-- Seed the immutable timeline for existing records.
INSERT INTO "reservation_events" (
  "id",
  "reservation_id",
  "type",
  "source",
  "new_value",
  "metadata",
  "created_at"
)
SELECT
  gen_random_uuid(),
  "id",
  'service_created'::"ReservationEventType",
  'system'::"ReservationEventSource",
  "status"::TEXT,
  jsonb_build_object('backfilled', true),
  "created_at"
FROM "reservations";
