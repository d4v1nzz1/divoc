-- Extend the existing fuel log into the single fleet performance movement.
-- Existing rows are preserved and marked for review because they do not contain
-- the authoritative previous odometer or responsible driver required today.
CREATE TYPE "FuelLogStatus" AS ENUM ('complete', 'needs_review');

ALTER TABLE "vehicles"
  ADD COLUMN "current_odometer_km" INTEGER;

ALTER TABLE "fuel_logs"
  ADD COLUMN "fuel_level_eighths" SMALLINT,
  ADD COLUMN "requested_amount" DECIMAL(12,2),
  ADD COLUMN "previous_odometer_km" INTEGER,
  ADD COLUMN "distance_km" INTEGER,
  ADD COLUMN "price_per_liter" DECIMAL(10,2),
  ADD COLUMN "efficiency_km_l" DECIMAL(10,2),
  ADD COLUMN "estimated_km" DECIMAL(10,2),
  ADD COLUMN "actual_operational_km" DECIMAL(10,2),
  ADD COLUMN "variance_km" DECIMAL(10,2),
  ADD COLUMN "status" "FuelLogStatus" NOT NULL DEFAULT 'needs_review',
  ADD COLUMN "justification" TEXT,
  ADD COLUMN "is_initial_entry" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "idempotency_key" UUID,
  ADD COLUMN "created_by_id" UUID,
  ADD COLUMN "updated_by_id" UUID;

ALTER TABLE "vehicles"
  ADD CONSTRAINT "vehicles_current_odometer_km_check"
  CHECK ("current_odometer_km" IS NULL OR "current_odometer_km" >= 0);

ALTER TABLE "fuel_logs"
  ADD CONSTRAINT "fuel_logs_fuel_level_eighths_check"
    CHECK ("fuel_level_eighths" IS NULL OR "fuel_level_eighths" BETWEEN 0 AND 8),
  ADD CONSTRAINT "fuel_logs_requested_amount_check"
    CHECK ("requested_amount" IS NULL OR "requested_amount" >= 0),
  ADD CONSTRAINT "fuel_logs_positive_cost_check" CHECK ("cost" > 0),
  ADD CONSTRAINT "fuel_logs_positive_liters_check" CHECK ("liters" > 0),
  ADD CONSTRAINT "fuel_logs_odometer_sequence_check"
    CHECK ("previous_odometer_km" IS NULL OR "odometer" IS NULL OR "odometer" >= "previous_odometer_km"),
  ADD CONSTRAINT "fuel_logs_distance_check"
    CHECK ("distance_km" IS NULL OR "distance_km" >= 0),
  ADD CONSTRAINT "fuel_logs_created_by_id_fkey"
    FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "fuel_logs_updated_by_id_fkey"
    FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE UNIQUE INDEX "fuel_logs_idempotency_key_key" ON "fuel_logs"("idempotency_key");
CREATE INDEX "fuel_logs_vehicle_id_filled_at_idx" ON "fuel_logs"("vehicle_id", "filled_at");
CREATE INDEX "fuel_logs_status_idx" ON "fuel_logs"("status");

CREATE TABLE "fuel_log_services" (
  "fuel_log_id" UUID NOT NULL,
  "reservation_id" UUID NOT NULL,
  CONSTRAINT "fuel_log_services_pkey" PRIMARY KEY ("fuel_log_id", "reservation_id"),
  CONSTRAINT "fuel_log_services_fuel_log_id_fkey"
    FOREIGN KEY ("fuel_log_id") REFERENCES "fuel_logs"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "fuel_log_services_reservation_id_fkey"
    FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "fuel_log_services_reservation_id_idx" ON "fuel_log_services"("reservation_id");
