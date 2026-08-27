-- Expand-only support for secure, one-time quote acceptance links.
-- Historical quotes and deliveries remain valid with nullable fields.
ALTER TABLE "service_quotes"
  ADD COLUMN "design_fingerprint" VARCHAR(64),
  ADD COLUMN "acceptance_recipient" VARCHAR(254);

ALTER TABLE "quote_deliveries"
  ADD COLUMN "acceptance_token_hash" VARCHAR(64),
  ADD COLUMN "acceptance_token_expires_at" TIMESTAMP(3),
  ADD COLUMN "acceptance_token_used_at" TIMESTAMP(3),
  ADD COLUMN "acceptance_token_revoked_at" TIMESTAMP(3);

CREATE UNIQUE INDEX "quote_deliveries_acceptance_token_hash_key"
  ON "quote_deliveries"("acceptance_token_hash");
CREATE INDEX "quote_deliveries_acceptance_token_expires_at_idx"
  ON "quote_deliveries"("acceptance_token_expires_at");
