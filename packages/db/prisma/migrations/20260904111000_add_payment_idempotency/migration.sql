ALTER TABLE "payments"
ADD COLUMN "idempotency_key" UUID;

CREATE UNIQUE INDEX "payments_invoice_id_idempotency_key_key"
ON "payments"("invoice_id", "idempotency_key");
