CREATE TYPE "VehicleSentriStatus" AS ENUM ('pending', 'registered', 'not_registered', 'expired');

ALTER TABLE "vehicles"
  ADD COLUMN "owner_name" TEXT,
  ADD COLUMN "vehicle_type" TEXT,
  ADD COLUMN "oil_type" TEXT,
  ADD COLUMN "aquacar_club_amount" DECIMAL(12, 2),
  ADD COLUMN "sentri_status" "VehicleSentriStatus" NOT NULL DEFAULT 'pending';

CREATE INDEX "vehicles_sentri_status_idx" ON "vehicles"("sentri_status");
