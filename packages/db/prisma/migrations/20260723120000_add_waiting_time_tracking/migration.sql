-- AlterEnum
ALTER TYPE "ReservationEventType" ADD VALUE 'waiting_time_registered';

-- AlterTable
ALTER TABLE "reservation_events" ADD COLUMN     "waiting_mark_number" INTEGER,
ADD COLUMN     "waiting_session_started_at" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "reservation_events_reservation_id_type_waiting_session_star_key" ON "reservation_events"("reservation_id", "type", "waiting_session_started_at", "waiting_mark_number");
