-- Extend the booking-time payment scheme without changing existing rows.
ALTER TYPE "PaymentType" ADD VALUE IF NOT EXISTS 'prepaid_50';
ALTER TYPE "PaymentType" ADD VALUE IF NOT EXISTS 'prepaid_100';

CREATE TYPE "PaymentRequestStatus" AS ENUM ('pending', 'partially_paid', 'paid', 'cancelled');
CREATE TYPE "FiscalTreatment" AS ENUM ('partial_payment', 'tax_advance');
CREATE TYPE "PaymentKind" AS ENUM ('invoice', 'direct', 'advance', 'refund');
CREATE TYPE "FiscalDocumentPurpose" AS ENUM ('standard', 'advance', 'final', 'payment_receipt');

ALTER TABLE "reservations"
  ADD COLUMN "advance_override_at" TIMESTAMP(3),
  ADD COLUMN "advance_override_reason" TEXT,
  ADD COLUMN "advance_override_by_id" UUID;

ALTER TABLE "invoices"
  ADD COLUMN "purpose" "FiscalDocumentPurpose" NOT NULL DEFAULT 'standard';

CREATE TABLE "payment_requests" (
  "id" UUID NOT NULL,
  "folio" TEXT NOT NULL,
  "reservation_id" UUID NOT NULL,
  "client_id" UUID,
  "quote_id" UUID,
  "version" INTEGER NOT NULL,
  "percentage" INTEGER NOT NULL,
  "base_amount" DECIMAL(12,2) NOT NULL,
  "required_amount" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'MXN',
  "due_at" TIMESTAMP(3) NOT NULL,
  "fiscal_treatment" "FiscalTreatment" NOT NULL DEFAULT 'partial_payment',
  "status" "PaymentRequestStatus" NOT NULL DEFAULT 'pending',
  "created_by_id" UUID,
  "cancelled_at" TIMESTAMP(3),
  "cancelled_by_id" UUID,
  "cancellation_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "payment_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payment_requests_percentage_check" CHECK ("percentage" IN (50, 100)),
  CONSTRAINT "payment_requests_amounts_check" CHECK ("base_amount" > 0 AND "required_amount" > 0)
);

CREATE UNIQUE INDEX "payment_requests_folio_key" ON "payment_requests"("folio");
CREATE UNIQUE INDEX "payment_requests_reservation_id_version_key" ON "payment_requests"("reservation_id", "version");
CREATE INDEX "payment_requests_reservation_id_status_idx" ON "payment_requests"("reservation_id", "status");
CREATE INDEX "payment_requests_client_id_status_idx" ON "payment_requests"("client_id", "status");
CREATE INDEX "payment_requests_due_at_idx" ON "payment_requests"("due_at");

ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_reservation_id_fkey"
  FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_client_id_fkey"
  FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_quote_id_fkey"
  FOREIGN KEY ("quote_id") REFERENCES "service_quotes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_created_by_id_fkey"
  FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_cancelled_by_id_fkey"
  FOREIGN KEY ("cancelled_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "payments"
  ADD COLUMN "payment_request_id" UUID,
  ADD COLUMN "kind" "PaymentKind" NOT NULL DEFAULT 'invoice';

UPDATE "payments" SET "kind" = 'direct' WHERE "service_id" IS NOT NULL;

CREATE UNIQUE INDEX "payments_payment_request_id_idempotency_key_key"
  ON "payments"("payment_request_id", "idempotency_key");
CREATE INDEX "payments_payment_request_id_idx" ON "payments"("payment_request_id");
CREATE INDEX "payments_kind_idx" ON "payments"("kind");
ALTER TABLE "payments" ADD CONSTRAINT "payments_payment_request_id_fkey"
  FOREIGN KEY ("payment_request_id") REFERENCES "payment_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "invoices" ADD COLUMN "payment_request_id" UUID;
CREATE INDEX "invoices_payment_request_id_idx" ON "invoices"("payment_request_id");
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_payment_request_id_fkey"
  FOREIGN KEY ("payment_request_id") REFERENCES "payment_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "payment_applications" (
  "id" UUID NOT NULL,
  "payment_id" UUID NOT NULL,
  "passenger_charge_id" UUID,
  "invoice_id" UUID,
  "amount" DECIMAL(12,2) NOT NULL,
  "created_by_id" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payment_applications_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payment_applications_amount_check" CHECK ("amount" > 0)
);

CREATE INDEX "payment_applications_payment_id_idx" ON "payment_applications"("payment_id");
CREATE INDEX "payment_applications_passenger_charge_id_idx" ON "payment_applications"("passenger_charge_id");
CREATE INDEX "payment_applications_invoice_id_idx" ON "payment_applications"("invoice_id");
ALTER TABLE "payment_applications" ADD CONSTRAINT "payment_applications_payment_id_fkey"
  FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_applications" ADD CONSTRAINT "payment_applications_passenger_charge_id_fkey"
  FOREIGN KEY ("passenger_charge_id") REFERENCES "passenger_charges"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_applications" ADD CONSTRAINT "payment_applications_invoice_id_fkey"
  FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "payment_applications" ADD CONSTRAINT "payment_applications_created_by_id_fkey"
  FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "reservations_advance_override_by_id_idx" ON "reservations"("advance_override_by_id");
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_advance_override_by_id_fkey"
  FOREIGN KEY ("advance_override_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
