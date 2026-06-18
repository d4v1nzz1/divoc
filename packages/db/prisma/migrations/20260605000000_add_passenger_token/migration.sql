-- Add passenger magic-link token fields to reservations
ALTER TABLE "reservations" ADD COLUMN "passenger_token" TEXT;
ALTER TABLE "reservations" ADD COLUMN "passenger_token_expires_at" TIMESTAMP(3);
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_passenger_token_key" UNIQUE ("passenger_token");
