ALTER TYPE "ReservationEventType" ADD VALUE 'historical_registered';
ALTER TYPE "PaymentKind" ADD VALUE 'historical';
ALTER TABLE "reservations" ADD COLUMN "registration_mode" TEXT NOT NULL DEFAULT 'regular', ADD COLUMN "historical_reason" TEXT;
ALTER TABLE "reservations" ADD CONSTRAINT "reservation_registration_mode_check" CHECK ("registration_mode" IN ('regular', 'historical'));
CREATE TABLE "historical_registrations" (
  "id" UUID PRIMARY KEY,
  "request_hash" TEXT NOT NULL,
  "created_by_id" UUID NOT NULL,
  "itinerary_id" UUID NOT NULL UNIQUE REFERENCES "itineraries"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "result" JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
