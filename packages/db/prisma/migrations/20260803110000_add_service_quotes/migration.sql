-- CreateEnum
CREATE TYPE "ServiceQuoteStatus" AS ENUM ('published', 'accepted', 'cancelled');

-- CreateEnum
CREATE TYPE "QuoteDeliveryChannel" AS ENUM ('email', 'portal');

-- CreateEnum
CREATE TYPE "QuoteDeliveryStatus" AS ENUM ('queued', 'sent', 'failed');

-- CreateTable
CREATE TABLE "service_quotes" (
    "id" UUID NOT NULL,
    "folio" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "ServiceQuoteStatus" NOT NULL DEFAULT 'published',
    "itinerary_id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'MXN',
    "budget_total" DECIMAL(12,2) NOT NULL,
    "published_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_by_id" UUID NOT NULL,
    "accepted_at" TIMESTAMP(3),
    "accepted_by_id" UUID,
    "cancelled_at" TIMESTAMP(3),
    "cancelled_by_id" UUID,
    "cancellation_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "service_quotes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_quote_lines" (
    "id" UUID NOT NULL,
    "quote_id" UUID NOT NULL,
    "reservation_id" UUID,
    "sequence" INTEGER NOT NULL,
    "reservation_folio" TEXT NOT NULL,
    "scheduled_at" TIMESTAMP(3) NOT NULL,
    "passenger_name" TEXT NOT NULL,
    "pickup" TEXT NOT NULL,
    "dropoff" TEXT NOT NULL,
    "category" "TripCategory",
    "passengers" INTEGER NOT NULL,
    "vehicle_class" "RateVehicleClass",
    "vehicle_plate" TEXT,
    "terminal_status" "ReservationStatus" NOT NULL,
    "budget_amount" DECIMAL(12,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "service_quote_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quote_deliveries" (
    "id" UUID NOT NULL,
    "quote_id" UUID NOT NULL,
    "channel" "QuoteDeliveryChannel" NOT NULL,
    "status" "QuoteDeliveryStatus" NOT NULL DEFAULT 'queued',
    "recipient" TEXT,
    "error" TEXT,
    "sent_at" TIMESTAMP(3),
    "sent_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "quote_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "service_quotes_folio_key" ON "service_quotes"("folio");
CREATE UNIQUE INDEX "service_quotes_itinerary_id_version_key" ON "service_quotes"("itinerary_id", "version");
CREATE INDEX "service_quotes_client_id_published_at_idx" ON "service_quotes"("client_id", "published_at");
CREATE INDEX "service_quotes_status_idx" ON "service_quotes"("status");

-- CreateIndex
CREATE UNIQUE INDEX "service_quote_lines_quote_id_sequence_key" ON "service_quote_lines"("quote_id", "sequence");
CREATE INDEX "service_quote_lines_reservation_id_idx" ON "service_quote_lines"("reservation_id");

-- CreateIndex
CREATE INDEX "quote_deliveries_quote_id_created_at_idx" ON "quote_deliveries"("quote_id", "created_at");
CREATE INDEX "quote_deliveries_status_idx" ON "quote_deliveries"("status");

-- AddForeignKey
ALTER TABLE "service_quotes" ADD CONSTRAINT "service_quotes_itinerary_id_fkey"
FOREIGN KEY ("itinerary_id") REFERENCES "itineraries"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "service_quotes" ADD CONSTRAINT "service_quotes_client_id_fkey"
FOREIGN KEY ("client_id") REFERENCES "clients"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "service_quotes" ADD CONSTRAINT "service_quotes_published_by_id_fkey"
FOREIGN KEY ("published_by_id") REFERENCES "users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "service_quotes" ADD CONSTRAINT "service_quotes_accepted_by_id_fkey"
FOREIGN KEY ("accepted_by_id") REFERENCES "users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "service_quotes" ADD CONSTRAINT "service_quotes_cancelled_by_id_fkey"
FOREIGN KEY ("cancelled_by_id") REFERENCES "users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "service_quote_lines" ADD CONSTRAINT "service_quote_lines_quote_id_fkey"
FOREIGN KEY ("quote_id") REFERENCES "service_quotes"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "service_quote_lines" ADD CONSTRAINT "service_quote_lines_reservation_id_fkey"
FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "quote_deliveries" ADD CONSTRAINT "quote_deliveries_quote_id_fkey"
FOREIGN KEY ("quote_id") REFERENCES "service_quotes"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "quote_deliveries" ADD CONSTRAINT "quote_deliveries_sent_by_id_fkey"
FOREIGN KEY ("sent_by_id") REFERENCES "users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
