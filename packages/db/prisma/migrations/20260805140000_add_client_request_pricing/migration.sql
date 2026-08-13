-- Keep legacy trip-category enum values for historical rows while adding
-- auditable request geography and tariff calculation metadata.
CREATE TYPE "LocationCountryCode" AS ENUM ('MX', 'US');
CREATE TYPE "ReservationPricingStatus" AS ENUM ('calculated', 'requires_review', 'manual_override');

ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'service_quote_accepted';

ALTER TABLE "reservations"
  ADD COLUMN "pricing_status" "ReservationPricingStatus" NOT NULL DEFAULT 'requires_review',
  ADD COLUMN "pricing_snapshot" JSONB,
  ADD COLUMN "requested_vehicle_class" "RateVehicleClass",
  ADD COLUMN "pickup_place_id" VARCHAR(255),
  ADD COLUMN "pickup_country_code" "LocationCountryCode",
  ADD COLUMN "dropoff_place_id" VARCHAR(255),
  ADD COLUMN "dropoff_country_code" "LocationCountryCode";

ALTER TABLE "reservation_stops"
  ADD COLUMN "place_id" VARCHAR(255),
  ADD COLUMN "country_code" "LocationCountryCode";
