CREATE TYPE "BillingScope" AS ENUM ('segment', 'passenger');

ALTER TABLE "service_notes"
ADD COLUMN "billing_scope" "BillingScope" NOT NULL DEFAULT 'passenger';

ALTER TABLE "invoices"
ADD COLUMN "billing_scope" "BillingScope" NOT NULL DEFAULT 'passenger';

UPDATE "service_notes"
SET "billing_scope" = 'segment'
WHERE "subject_key" IS NULL;

UPDATE "invoices"
SET "billing_scope" = 'segment'
WHERE "subject_key" IS NULL;
