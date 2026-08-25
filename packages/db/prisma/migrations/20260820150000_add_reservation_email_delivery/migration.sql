-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'reservation_email_failed';

-- CreateEnum
CREATE TYPE "ReservationEmailDeliveryStatus" AS ENUM ('queued', 'processing', 'sent', 'failed');

-- CreateTable
CREATE TABLE "reservation_email_deliveries" (
    "id" UUID NOT NULL,
    "reservation_id" UUID NOT NULL,
    "recipient" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "ReservationEmailDeliveryStatus" NOT NULL DEFAULT 'queued',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_at" TIMESTAMP(3),
    "last_error" TEXT,
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reservation_email_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "reservation_email_deliveries_reservation_id_key" ON "reservation_email_deliveries"("reservation_id");
CREATE INDEX "reservation_email_deliveries_status_next_attempt_at_idx" ON "reservation_email_deliveries"("status", "next_attempt_at");
CREATE INDEX "reservation_email_deliveries_locked_at_idx" ON "reservation_email_deliveries"("locked_at");

-- AddForeignKey
ALTER TABLE "reservation_email_deliveries" ADD CONSTRAINT "reservation_email_deliveries_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
