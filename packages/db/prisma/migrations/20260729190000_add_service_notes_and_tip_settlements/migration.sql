CREATE TYPE "ServiceNoteStatus" AS ENUM ('issued', 'cancelled');

CREATE TABLE "service_notes" (
  "id" UUID NOT NULL,
  "folio" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "status" "ServiceNoteStatus" NOT NULL DEFAULT 'issued',
  "itinerary_id" UUID NOT NULL,
  "client_id" UUID NOT NULL,
  "invoice_id" UUID,
  "replaces_note_id" UUID,
  "currency" TEXT NOT NULL DEFAULT 'MXN',
  "budget_total" DECIMAL(12,2),
  "waiting_total" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "adjustment_total" DECIMAL(12,2),
  "fare_total" DECIMAL(12,2) NOT NULL,
  "tip_total" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "total" DECIMAL(12,2) NOT NULL,
  "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "issued_by_id" UUID NOT NULL,
  "cancelled_at" TIMESTAMP(3),
  "cancelled_by_id" UUID,
  "cancellation_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "service_notes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "service_note_lines" (
  "id" UUID NOT NULL,
  "note_id" UUID NOT NULL,
  "reservation_id" UUID NOT NULL,
  "service_id" UUID,
  "sequence" INTEGER NOT NULL,
  "reservation_folio" TEXT NOT NULL,
  "scheduled_at" TIMESTAMP(3) NOT NULL,
  "passenger_name" TEXT NOT NULL,
  "pickup" TEXT NOT NULL,
  "dropoff" TEXT NOT NULL,
  "driver_name" TEXT,
  "payment_type" "PaymentType" NOT NULL,
  "payment_method" "PaymentMethod",
  "terminal_status" "ReservationStatus" NOT NULL,
  "budget_amount" DECIMAL(12,2),
  "waiting_cost" DECIMAL(12,2),
  "fare" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "adjustment" DECIMAL(12,2),
  "tip" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "total" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "service_note_lines_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "tip_settlements" (
  "id" UUID NOT NULL,
  "service_id" UUID NOT NULL,
  "driver_id" UUID,
  "amount" DECIMAL(10,2) NOT NULL,
  "settled_at" TIMESTAMP(3) NOT NULL,
  "recorded_by_id" UUID NOT NULL,
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tip_settlements_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "service_notes_folio_key" ON "service_notes"("folio");
CREATE UNIQUE INDEX "service_notes_replaces_note_id_key" ON "service_notes"("replaces_note_id");
CREATE UNIQUE INDEX "service_notes_itinerary_id_version_key" ON "service_notes"("itinerary_id", "version");
CREATE INDEX "service_notes_client_id_issued_at_idx" ON "service_notes"("client_id", "issued_at");
CREATE INDEX "service_notes_invoice_id_idx" ON "service_notes"("invoice_id");
CREATE INDEX "service_notes_status_idx" ON "service_notes"("status");
CREATE UNIQUE INDEX "service_note_lines_note_id_reservation_id_key" ON "service_note_lines"("note_id", "reservation_id");
CREATE INDEX "service_note_lines_service_id_idx" ON "service_note_lines"("service_id");
CREATE INDEX "service_note_lines_reservation_id_idx" ON "service_note_lines"("reservation_id");
CREATE UNIQUE INDEX "tip_settlements_service_id_key" ON "tip_settlements"("service_id");
CREATE INDEX "tip_settlements_driver_id_idx" ON "tip_settlements"("driver_id");
CREATE INDEX "tip_settlements_settled_at_idx" ON "tip_settlements"("settled_at");

ALTER TABLE "service_notes" ADD CONSTRAINT "service_notes_itinerary_id_fkey"
  FOREIGN KEY ("itinerary_id") REFERENCES "itineraries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "service_notes" ADD CONSTRAINT "service_notes_client_id_fkey"
  FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "service_notes" ADD CONSTRAINT "service_notes_invoice_id_fkey"
  FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "service_notes" ADD CONSTRAINT "service_notes_replaces_note_id_fkey"
  FOREIGN KEY ("replaces_note_id") REFERENCES "service_notes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "service_notes" ADD CONSTRAINT "service_notes_issued_by_id_fkey"
  FOREIGN KEY ("issued_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "service_notes" ADD CONSTRAINT "service_notes_cancelled_by_id_fkey"
  FOREIGN KEY ("cancelled_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "service_note_lines" ADD CONSTRAINT "service_note_lines_note_id_fkey"
  FOREIGN KEY ("note_id") REFERENCES "service_notes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "service_note_lines" ADD CONSTRAINT "service_note_lines_reservation_id_fkey"
  FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "service_note_lines" ADD CONSTRAINT "service_note_lines_service_id_fkey"
  FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "tip_settlements" ADD CONSTRAINT "tip_settlements_service_id_fkey"
  FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tip_settlements" ADD CONSTRAINT "tip_settlements_driver_id_fkey"
  FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tip_settlements" ADD CONSTRAINT "tip_settlements_recorded_by_id_fkey"
  FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
