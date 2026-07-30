-- AlterEnum
ALTER TYPE "ReservationEventType" ADD VALUE 'payment_collected';

-- AlterTable
ALTER TABLE "services" ADD COLUMN     "scheduled_collection_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "services_scheduled_collection_at_idx" ON "services"("scheduled_collection_at");
