CREATE TYPE "VatRate" AS ENUM ('reduced_8', 'standard_16');
CREATE TYPE "ClientContractType" AS ENUM ('without_service', 'service_included');

ALTER TABLE "clients"
  ADD COLUMN "vat_rate" "VatRate" NOT NULL DEFAULT 'standard_16',
  ADD COLUMN "contract_type" "ClientContractType" NOT NULL DEFAULT 'without_service';

ALTER TABLE "reservations"
  ADD COLUMN "vat_rate_snapshot" "VatRate" NOT NULL DEFAULT 'standard_16',
  ADD COLUMN "contract_type_snapshot" "ClientContractType" NOT NULL DEFAULT 'without_service',
  ADD COLUMN "tip_allowed_snapshot" BOOLEAN NOT NULL DEFAULT true;

UPDATE "reservations" AS r
SET "tip_allowed_snapshot" = COALESCE(c."tip_allowed", true)
FROM "clients" AS c
WHERE r."client_id" = c."id"
  AND NOT EXISTS (SELECT 1 FROM "services" AS s WHERE s."reservation_id" = r."id");

ALTER TABLE "services"
  ADD COLUMN "quote_subtotal" DECIMAL(12,2),
  ADD COLUMN "waiting_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "adjustment_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "tip_percent" DECIMAL(5,2),
  ADD COLUMN "base_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "service_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN "service_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "night_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN "night_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "tax_base" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "vat_rate" "VatRate" NOT NULL DEFAULT 'standard_16',
  ADD COLUMN "vat_amount" DECIMAL(12,2) NOT NULL DEFAULT 0;

UPDATE "services"
SET "base_amount" = "fare" + "tip",
    "tax_base" = "fare" + "tip";

ALTER TABLE "service_notes"
  ADD COLUMN "base_total" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "service_total" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "night_total" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "tax_base_total" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "vat_total" DECIMAL(12,2) NOT NULL DEFAULT 0;

UPDATE "service_notes"
SET "base_total" = "fare_total" + "tip_total",
    "tax_base_total" = "fare_total" + "tip_total";

ALTER TABLE "service_note_lines"
  ADD COLUMN "tip_percent" DECIMAL(5,2),
  ADD COLUMN "base_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "service_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN "service_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "night_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN "night_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "tax_base" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "vat_rate" "VatRate" NOT NULL DEFAULT 'standard_16',
  ADD COLUMN "vat_amount" DECIMAL(12,2) NOT NULL DEFAULT 0;

UPDATE "service_note_lines"
SET "base_amount" = "fare" + "tip",
    "tax_base" = "fare" + "tip";
