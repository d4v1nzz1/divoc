-- CreateEnum
CREATE TYPE "TripCategory" AS ENUM ('local', 'cruce', 'local_el_paso', 'disposicion', 'patrimonial', 'cruce_express', 'especial_multidia');

-- AlterEnum
ALTER TYPE "ReservationEventType" ADD VALUE 'first_passenger_contact';

-- DropIndex
DROP INDEX "vehicles_sentri_status_idx";

-- AlterTable
ALTER TABLE "reservation_events" ADD COLUMN     "duration_seconds" INTEGER,
ADD COLUMN     "event_lat" DECIMAL(10,7),
ADD COLUMN     "event_lng" DECIMAL(10,7);

-- AlterTable
ALTER TABLE "reservations" ADD COLUMN     "category" "TripCategory",
ADD COLUMN     "direct_payment" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "is_multi_day" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "scheduled_end_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "service_catalog" ADD COLUMN     "default_category" "TripCategory";

-- AlterTable
ALTER TABLE "services" ADD COLUMN     "daily_rate" DECIMAL(10,2),
ADD COLUMN     "day_count" INTEGER;

-- CreateIndex
CREATE INDEX "reservations_category_idx" ON "reservations"("category");
