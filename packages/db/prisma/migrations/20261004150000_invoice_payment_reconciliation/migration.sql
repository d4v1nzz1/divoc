CREATE TABLE "invoice_payment_reconciliations" (
  "id" UUID NOT NULL PRIMARY KEY,
  "invoice_id" UUID NOT NULL REFERENCES "invoices"("id") ON DELETE RESTRICT,
  "request_hash" TEXT NOT NULL,
  "actor_id" UUID NOT NULL,
  "actor_name" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "result" JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "invoice_payment_reconciliations_invoice_id_idx" ON "invoice_payment_reconciliations"("invoice_id");
ALTER TABLE "payment_applications"
  ADD COLUMN "source_application_id" UUID REFERENCES "payment_applications"("id") ON DELETE RESTRICT,
  ADD COLUMN "reconciliation_id" UUID REFERENCES "invoice_payment_reconciliations"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "payment_applications_reconciliation_check" CHECK (
    ("source_application_id" IS NULL AND "reconciliation_id" IS NULL) OR
    ("source_application_id" IS NOT NULL AND "reconciliation_id" IS NOT NULL AND "passenger_charge_id" IS NOT NULL)
  );
CREATE UNIQUE INDEX "payment_applications_source_application_id_passenger_charge_id_key" ON "payment_applications"("source_application_id", "passenger_charge_id");
CREATE INDEX "payment_applications_reconciliation_id_idx" ON "payment_applications"("reconciliation_id");
CREATE FUNCTION protect_invoice_payment_reconciliation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Invoice payment reconciliation history is immutable'; END $$;
CREATE TRIGGER protect_invoice_payment_reconciliation BEFORE UPDATE OR DELETE ON "invoice_payment_reconciliations"
  FOR EACH ROW EXECUTE FUNCTION protect_invoice_payment_reconciliation();
