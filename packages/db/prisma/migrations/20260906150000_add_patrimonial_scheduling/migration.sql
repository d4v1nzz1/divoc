CREATE TYPE "PatrimonialAvailabilityMode" AS ENUM ('scheduled_window', 'immediate_hold');

ALTER TABLE "patrimonial_records"
  ADD COLUMN "availability_mode" "PatrimonialAvailabilityMode" NOT NULL DEFAULT 'immediate_hold',
  ADD COLUMN "destination" TEXT,
  ADD COLUMN "destination_lat" DECIMAL(10,7),
  ADD COLUMN "destination_lng" DECIMAL(10,7),
  ADD COLUMN "destination_place_id" VARCHAR(255),
  ADD COLUMN "destination_country_code" "LocationCountryCode",
  ADD COLUMN "dropoff_driver_id" UUID,
  ADD COLUMN "dropoff_duration_minutes" INTEGER NOT NULL DEFAULT 75,
  ADD COLUMN "pickup_driver_id" UUID,
  ADD COLUMN "pickup_duration_minutes" INTEGER NOT NULL DEFAULT 75;

ALTER TABLE "patrimonial_records"
  ADD CONSTRAINT "patrimonial_records_dropoff_driver_id_fkey"
  FOREIGN KEY ("dropoff_driver_id") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "patrimonial_records_pickup_driver_id_fkey"
  FOREIGN KEY ("pickup_driver_id") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "patrimonial_records"
  ADD CONSTRAINT "patrimonial_records_dropoff_duration_positive"
  CHECK ("dropoff_duration_minutes" BETWEEN 1 AND 1440),
  ADD CONSTRAINT "patrimonial_records_pickup_duration_positive"
  CHECK ("pickup_duration_minutes" BETWEEN 1 AND 1440);

CREATE INDEX "patrimonial_records_availability_window_idx"
  ON "patrimonial_records"("availability_mode", "started_at", "estimated_end_at");
CREATE INDEX "patrimonial_records_dropoff_driver_id_started_at_idx"
  ON "patrimonial_records"("dropoff_driver_id", "started_at");
CREATE INDEX "patrimonial_records_pickup_driver_id_estimated_end_at_idx"
  ON "patrimonial_records"("pickup_driver_id", "estimated_end_at");
