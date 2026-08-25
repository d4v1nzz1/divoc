-- Public reservation requests remain separate from operational reservations.
-- The existing reservation_email_deliveries table is intentionally retained
-- so already-queued legacy deliveries can drain without data loss.

ALTER TYPE "NotificationType" ADD VALUE 'public_reservation_request';
ALTER TYPE "NotificationType" ADD VALUE 'reservation_request_email_failed';

CREATE TYPE "ReservationRequestStatus" AS ENUM ('received', 'in_review');
CREATE TYPE "ReservationRequestEmailPurpose" AS ENUM ('ops_notification', 'passenger_acknowledgement');
CREATE TYPE "NotificationAudience" AS ENUM ('shared', 'reservations_team');

CREATE TABLE "reservation_requests" (
    "id" UUID NOT NULL,
    "folio" TEXT NOT NULL,
    "submission_id" UUID NOT NULL,
    "status" "ReservationRequestStatus" NOT NULL DEFAULT 'received',
    "passenger_name" TEXT NOT NULL,
    "passenger_phone" TEXT NOT NULL,
    "passenger_email" TEXT NOT NULL,
    "pickup" TEXT NOT NULL,
    "dropoff" TEXT NOT NULL,
    "scheduled_at" TIMESTAMP(3) NOT NULL,
    "passengers" INTEGER NOT NULL DEFAULT 1,
    "luggage" INTEGER NOT NULL DEFAULT 0,
    "flight_number" TEXT,
    "company" TEXT,
    "notes" TEXT,
    "locale" VARCHAR(5) NOT NULL DEFAULT 'es-MX',
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reservation_requests_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "reservation_request_email_deliveries" (
    "id" UUID NOT NULL,
    "reservation_request_id" UUID NOT NULL,
    "purpose" "ReservationRequestEmailPurpose" NOT NULL,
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

    CONSTRAINT "reservation_request_email_deliveries_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "notifications"
    ADD COLUMN "audience" "NotificationAudience" NOT NULL DEFAULT 'shared',
    ADD COLUMN "reservation_request_id" UUID;

CREATE UNIQUE INDEX "reservation_requests_folio_key" ON "reservation_requests"("folio");
CREATE UNIQUE INDEX "reservation_requests_submission_id_key" ON "reservation_requests"("submission_id");
CREATE INDEX "reservation_requests_status_received_at_idx" ON "reservation_requests"("status", "received_at");
CREATE INDEX "reservation_requests_scheduled_at_idx" ON "reservation_requests"("scheduled_at");
CREATE UNIQUE INDEX "reservation_request_email_deliveries_reservation_request_id_purpose_key"
    ON "reservation_request_email_deliveries"("reservation_request_id", "purpose");
CREATE INDEX "reservation_request_email_deliveries_status_next_attempt_at_idx"
    ON "reservation_request_email_deliveries"("status", "next_attempt_at");
CREATE INDEX "reservation_request_email_deliveries_locked_at_idx"
    ON "reservation_request_email_deliveries"("locked_at");
CREATE INDEX "notifications_reservation_request_id_idx" ON "notifications"("reservation_request_id");
CREATE INDEX "notifications_audience_status_created_at_idx" ON "notifications"("audience", "status", "created_at");

ALTER TABLE "reservation_request_email_deliveries"
    ADD CONSTRAINT "reservation_request_email_deliveries_reservation_request_id_fkey"
    FOREIGN KEY ("reservation_request_id") REFERENCES "reservation_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "notifications"
    ADD CONSTRAINT "notifications_reservation_request_id_fkey"
    FOREIGN KEY ("reservation_request_id") REFERENCES "reservation_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;
