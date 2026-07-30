CREATE TYPE "NotificationType" AS ENUM ('credit_limit_exceeded', 'passenger_change_request');
CREATE TYPE "NotificationStatus" AS ENUM ('pending', 'in_progress', 'resolved');
CREATE TYPE "PassengerChangeRequestStatus" AS ENUM ('pending', 'applied', 'not_possible');

CREATE TABLE "passenger_change_requests" (
  "id" UUID NOT NULL,
  "reservation_id" UUID NOT NULL,
  "message" TEXT NOT NULL,
  "new_pickup" TEXT,
  "new_dropoff" TEXT,
  "status" "PassengerChangeRequestStatus" NOT NULL DEFAULT 'pending',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "passenger_change_requests_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "notifications" (
  "id" UUID NOT NULL,
  "type" "NotificationType" NOT NULL,
  "status" "NotificationStatus" NOT NULL DEFAULT 'pending',
  "severity" "OperationalNoteSeverity" NOT NULL DEFAULT 'warning',
  "title" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "data" JSONB,
  "dedupe_key" TEXT,
  "reservation_id" UUID,
  "client_id" UUID,
  "change_request_id" UUID,
  "claimed_at" TIMESTAMP(3),
  "claimed_by_id" UUID,
  "resolved_at" TIMESTAMP(3),
  "resolved_by_id" UUID,
  "resolution_code" TEXT,
  "resolution_note" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "notifications_dedupe_key_key" ON "notifications"("dedupe_key");
CREATE UNIQUE INDEX "notifications_change_request_id_key" ON "notifications"("change_request_id");
CREATE INDEX "passenger_change_requests_reservation_id_idx" ON "passenger_change_requests"("reservation_id");
CREATE INDEX "passenger_change_requests_status_idx" ON "passenger_change_requests"("status");
CREATE INDEX "passenger_change_requests_created_at_idx" ON "passenger_change_requests"("created_at");
CREATE INDEX "notifications_status_created_at_idx" ON "notifications"("status", "created_at");
CREATE INDEX "notifications_type_idx" ON "notifications"("type");
CREATE INDEX "notifications_reservation_id_idx" ON "notifications"("reservation_id");
CREATE INDEX "notifications_client_id_idx" ON "notifications"("client_id");
CREATE INDEX "notifications_claimed_by_id_idx" ON "notifications"("claimed_by_id");

ALTER TABLE "passenger_change_requests"
  ADD CONSTRAINT "passenger_change_requests_reservation_id_fkey"
  FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notifications"
  ADD CONSTRAINT "notifications_reservation_id_fkey"
  FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "notifications"
  ADD CONSTRAINT "notifications_client_id_fkey"
  FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "notifications"
  ADD CONSTRAINT "notifications_change_request_id_fkey"
  FOREIGN KEY ("change_request_id") REFERENCES "passenger_change_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notifications"
  ADD CONSTRAINT "notifications_claimed_by_id_fkey"
  FOREIGN KEY ("claimed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "notifications"
  ADD CONSTRAINT "notifications_resolved_by_id_fkey"
  FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
