CREATE TYPE "BillingPartyType" AS ENUM ('client', 'passenger');
CREATE TYPE "PassengerChargeKind" AS ENUM ('base', 'adjustment');
CREATE TYPE "InvoiceDocumentType" AS ENUM ('invoice', 'credit_note');

ALTER TABLE "service_notes"
  ALTER COLUMN "client_id" DROP NOT NULL,
  ADD COLUMN "subject_key" TEXT,
  ADD COLUMN "passenger_id" UUID,
  ADD COLUMN "itinerary_passenger_id" UUID,
  ADD COLUMN "passenger_name" TEXT,
  ADD COLUMN "recipient_type" "BillingPartyType",
  ADD COLUMN "recipient_name" TEXT,
  ADD COLUMN "recipient_client_id" UUID,
  ADD COLUMN "recipient_passenger_id" UUID;

UPDATE "service_notes" n
SET "recipient_type" = 'client',
    "recipient_client_id" = n."client_id",
    "recipient_name" = c."name"
FROM "clients" c
WHERE c."id" = n."client_id";

ALTER TABLE "service_notes"
  ALTER COLUMN "recipient_type" SET NOT NULL,
  ALTER COLUMN "recipient_name" SET NOT NULL;

ALTER TABLE "service_note_lines"
  ADD COLUMN "passenger_charge_id" UUID,
  ADD COLUMN "itinerary_passenger_id" UUID,
  ADD COLUMN "passenger_id" UUID;

DROP INDEX "service_note_lines_note_id_reservation_id_key";
CREATE UNIQUE INDEX "service_note_lines_note_id_passenger_charge_id_key"
  ON "service_note_lines"("note_id", "passenger_charge_id");
CREATE INDEX "service_note_lines_passenger_id_idx" ON "service_note_lines"("passenger_id");
CREATE INDEX "service_note_lines_itinerary_passenger_id_idx" ON "service_note_lines"("itinerary_passenger_id");

CREATE TABLE "passenger_service_allocations" (
  "id" UUID NOT NULL,
  "service_id" UUID NOT NULL,
  "subject_key" TEXT NOT NULL,
  "itinerary_passenger_id" UUID,
  "passenger_id" UUID,
  "passenger_name" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "passenger_service_allocations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "passenger_service_allocations_service_id_subject_key_key"
  ON "passenger_service_allocations"("service_id", "subject_key");
CREATE INDEX "passenger_service_allocations_subject_key_idx" ON "passenger_service_allocations"("subject_key");
CREATE INDEX "passenger_service_allocations_passenger_id_idx" ON "passenger_service_allocations"("passenger_id");
CREATE INDEX "passenger_service_allocations_itinerary_passenger_id_idx" ON "passenger_service_allocations"("itinerary_passenger_id");

ALTER TABLE "invoices"
  ALTER COLUMN "client_id" DROP NOT NULL,
  ALTER COLUMN "due_at" DROP NOT NULL,
  ADD COLUMN "document_type" "InvoiceDocumentType" NOT NULL DEFAULT 'invoice',
  ADD COLUMN "responsible_passenger_id" UUID,
  ADD COLUMN "recipient_type" "BillingPartyType" NOT NULL DEFAULT 'client',
  ADD COLUMN "recipient_client_id" UUID,
  ADD COLUMN "recipient_passenger_id" UUID,
  ADD COLUMN "recipient_name" TEXT,
  ADD COLUMN "subject_key" TEXT,
  ADD COLUMN "subject_passenger_name" TEXT,
  ADD COLUMN "related_invoice_id" UUID;

UPDATE "invoices" i
SET "recipient_client_id" = i."client_id",
    "recipient_name" = c."name"
FROM "clients" c
WHERE c."id" = i."client_id";

ALTER TABLE "invoices" ALTER COLUMN "recipient_name" SET NOT NULL;

CREATE INDEX "invoices_responsible_passenger_id_idx" ON "invoices"("responsible_passenger_id");
CREATE INDEX "invoices_recipient_client_id_idx" ON "invoices"("recipient_client_id");
CREATE INDEX "invoices_recipient_passenger_id_idx" ON "invoices"("recipient_passenger_id");
CREATE INDEX "invoices_subject_key_idx" ON "invoices"("subject_key");
CREATE INDEX "service_notes_subject_key_issued_at_idx" ON "service_notes"("subject_key", "issued_at");
CREATE INDEX "service_notes_recipient_client_id_idx" ON "service_notes"("recipient_client_id");
CREATE INDEX "service_notes_recipient_passenger_id_idx" ON "service_notes"("recipient_passenger_id");

CREATE TABLE "passenger_charges" (
  "id" UUID NOT NULL,
  "allocation_id" UUID NOT NULL,
  "kind" "PassengerChargeKind" NOT NULL DEFAULT 'base',
  "adjustment_batch_id" UUID,
  "adjusts_charge_id" UUID,
  "reason" TEXT,
  "quote_subtotal" DECIMAL(12,2),
  "waiting_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "adjustment_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "fare" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "tip" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "base_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "service_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "night_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "tax_base" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "vat_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "total" DECIMAL(12,2) NOT NULL,
  "active_note_id" UUID,
  "active_invoice_id" UUID,
  "created_by_id" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "passenger_charges_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "passenger_charges_allocation_id_created_at_idx" ON "passenger_charges"("allocation_id", "created_at");
CREATE INDEX "passenger_charges_active_note_id_idx" ON "passenger_charges"("active_note_id");
CREATE INDEX "passenger_charges_active_invoice_id_idx" ON "passenger_charges"("active_invoice_id");
CREATE INDEX "passenger_charges_adjustment_batch_id_idx" ON "passenger_charges"("adjustment_batch_id");

CREATE TABLE "invoice_lines" (
  "id" UUID NOT NULL,
  "invoice_id" UUID NOT NULL,
  "passenger_charge_id" UUID NOT NULL,
  "allocation_id" UUID NOT NULL,
  "service_id" UUID NOT NULL,
  "reservation_id" UUID NOT NULL,
  "reservation_folio" TEXT NOT NULL,
  "itinerary_folio" TEXT NOT NULL,
  "scheduled_at" TIMESTAMP(3) NOT NULL,
  "passenger_name" TEXT NOT NULL,
  "pickup" TEXT NOT NULL,
  "dropoff" TEXT NOT NULL,
  "quote_subtotal" DECIMAL(12,2),
  "waiting_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "adjustment_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "fare" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "tip" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "service_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "night_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "vat_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "total" DECIMAL(12,2) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "invoice_lines_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "invoice_lines_invoice_id_passenger_charge_id_key"
  ON "invoice_lines"("invoice_id", "passenger_charge_id");
CREATE INDEX "invoice_lines_allocation_id_idx" ON "invoice_lines"("allocation_id");
CREATE INDEX "invoice_lines_service_id_idx" ON "invoice_lines"("service_id");
CREATE INDEX "invoice_lines_reservation_id_idx" ON "invoice_lines"("reservation_id");

ALTER TABLE "passenger_service_allocations" ADD CONSTRAINT "passenger_service_allocations_service_id_fkey"
  FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "passenger_service_allocations" ADD CONSTRAINT "passenger_service_allocations_itinerary_passenger_id_fkey"
  FOREIGN KEY ("itinerary_passenger_id") REFERENCES "itinerary_passengers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "passenger_service_allocations" ADD CONSTRAINT "passenger_service_allocations_passenger_id_fkey"
  FOREIGN KEY ("passenger_id") REFERENCES "passengers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "passenger_charges" ADD CONSTRAINT "passenger_charges_allocation_id_fkey"
  FOREIGN KEY ("allocation_id") REFERENCES "passenger_service_allocations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "passenger_charges" ADD CONSTRAINT "passenger_charges_adjusts_charge_id_fkey"
  FOREIGN KEY ("adjusts_charge_id") REFERENCES "passenger_charges"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "passenger_charges" ADD CONSTRAINT "passenger_charges_active_note_id_fkey"
  FOREIGN KEY ("active_note_id") REFERENCES "service_notes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "passenger_charges" ADD CONSTRAINT "passenger_charges_active_invoice_id_fkey"
  FOREIGN KEY ("active_invoice_id") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "passenger_charges" ADD CONSTRAINT "passenger_charges_created_by_id_fkey"
  FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "service_notes" ADD CONSTRAINT "service_notes_passenger_id_fkey"
  FOREIGN KEY ("passenger_id") REFERENCES "passengers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "service_notes" ADD CONSTRAINT "service_notes_itinerary_passenger_id_fkey"
  FOREIGN KEY ("itinerary_passenger_id") REFERENCES "itinerary_passengers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "service_notes" ADD CONSTRAINT "service_notes_recipient_client_id_fkey"
  FOREIGN KEY ("recipient_client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "service_notes" ADD CONSTRAINT "service_notes_recipient_passenger_id_fkey"
  FOREIGN KEY ("recipient_passenger_id") REFERENCES "passengers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "service_note_lines" ADD CONSTRAINT "service_note_lines_passenger_charge_id_fkey"
  FOREIGN KEY ("passenger_charge_id") REFERENCES "passenger_charges"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "service_note_lines" ADD CONSTRAINT "service_note_lines_itinerary_passenger_id_fkey"
  FOREIGN KEY ("itinerary_passenger_id") REFERENCES "itinerary_passengers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "service_note_lines" ADD CONSTRAINT "service_note_lines_passenger_id_fkey"
  FOREIGN KEY ("passenger_id") REFERENCES "passengers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "invoices" ADD CONSTRAINT "invoices_responsible_passenger_id_fkey"
  FOREIGN KEY ("responsible_passenger_id") REFERENCES "passengers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_recipient_client_id_fkey"
  FOREIGN KEY ("recipient_client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_recipient_passenger_id_fkey"
  FOREIGN KEY ("recipient_passenger_id") REFERENCES "passengers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_related_invoice_id_fkey"
  FOREIGN KEY ("related_invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_invoice_id_fkey"
  FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_passenger_charge_id_fkey"
  FOREIGN KEY ("passenger_charge_id") REFERENCES "passenger_charges"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "service_notes" ADD CONSTRAINT "service_notes_recipient_check" CHECK (
  ("recipient_type" = 'client' AND "recipient_client_id" IS NOT NULL AND "recipient_passenger_id" IS NULL)
  OR ("recipient_type" = 'passenger' AND "recipient_client_id" IS NULL AND "recipient_passenger_id" IS NOT NULL)
);
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_responsible_check" CHECK (
  (("client_id" IS NOT NULL)::int + ("responsible_passenger_id" IS NOT NULL)::int) = 1
);
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_recipient_check" CHECK (
  ("recipient_type" = 'client' AND "recipient_client_id" IS NOT NULL AND "recipient_passenger_id" IS NULL)
  OR ("recipient_type" = 'passenger' AND "recipient_client_id" IS NULL AND "recipient_passenger_id" IS NOT NULL)
);
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_document_amount_check" CHECK (
  ("document_type" = 'invoice' AND "amount" >= 0 AND "due_at" IS NOT NULL)
  OR ("document_type" = 'credit_note' AND "amount" < 0 AND "due_at" IS NULL AND "related_invoice_id" IS NOT NULL)
);

-- Backfill one stable allocation per assigned passenger. Services without a
-- manifest retain one allocation using the reservation snapshot.
WITH assigned AS (
  SELECT s."id" AS service_id,
         'itinerary:' || ip."id"::text AS subject_key,
         ip."id" AS itinerary_passenger_id,
         ip."passenger_id",
         ip."name" AS passenger_name
  FROM "services" s
  JOIN "reservations" r ON r."id" = s."reservation_id"
  JOIN "reservation_passengers" rp ON rp."reservation_id" = r."id"
  JOIN "itinerary_passengers" ip ON ip."id" = rp."itinerary_passenger_id"
), fallback AS (
  SELECT s."id" AS service_id,
         CASE WHEN r."passenger_id" IS NOT NULL
              THEN 'passenger:' || r."passenger_id"::text
              ELSE 'reservation:' || r."id"::text END AS subject_key,
         NULL::uuid AS itinerary_passenger_id,
         r."passenger_id",
         r."passenger_name"
  FROM "services" s
  JOIN "reservations" r ON r."id" = s."reservation_id"
  WHERE NOT EXISTS (
    SELECT 1 FROM "reservation_passengers" rp WHERE rp."reservation_id" = r."id"
  )
), subjects AS (
  SELECT * FROM assigned UNION ALL SELECT * FROM fallback
)
INSERT INTO "passenger_service_allocations" (
  "id", "service_id", "subject_key", "itinerary_passenger_id", "passenger_id", "passenger_name", "created_at", "updated_at"
)
SELECT gen_random_uuid(), service_id, subject_key, itinerary_passenger_id, passenger_id, passenger_name, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM subjects;

WITH ranked AS (
  SELECT a.*,
         row_number() OVER (PARTITION BY a."service_id" ORDER BY a."subject_key") AS rn,
         count(*) OVER (PARTITION BY a."service_id") AS cnt
  FROM "passenger_service_allocations" a
), values_to_split AS (
  SELECT ranked.*, s."quote_subtotal", s."waiting_amount", s."adjustment_amount", s."fare", s."tip",
         s."base_amount", s."service_amount", s."night_amount", s."tax_base", s."vat_amount", s."total"
  FROM ranked JOIN "services" s ON s."id" = ranked."service_id"
)
INSERT INTO "passenger_charges" (
  "id", "allocation_id", "kind", "quote_subtotal", "waiting_amount", "adjustment_amount", "fare", "tip",
  "base_amount", "service_amount", "night_amount", "tax_base", "vat_amount", "total"
)
SELECT gen_random_uuid(), "id", 'base',
  CASE WHEN "quote_subtotal" IS NULL THEN NULL WHEN rn = cnt THEN "quote_subtotal" - ROUND("quote_subtotal" / cnt, 2) * (cnt - 1) ELSE ROUND("quote_subtotal" / cnt, 2) END,
  CASE WHEN rn = cnt THEN "waiting_amount" - ROUND("waiting_amount" / cnt, 2) * (cnt - 1) ELSE ROUND("waiting_amount" / cnt, 2) END,
  CASE WHEN rn = cnt THEN "adjustment_amount" - ROUND("adjustment_amount" / cnt, 2) * (cnt - 1) ELSE ROUND("adjustment_amount" / cnt, 2) END,
  CASE WHEN rn = cnt THEN "fare" - ROUND("fare" / cnt, 2) * (cnt - 1) ELSE ROUND("fare" / cnt, 2) END,
  CASE WHEN rn = cnt THEN "tip" - ROUND("tip" / cnt, 2) * (cnt - 1) ELSE ROUND("tip" / cnt, 2) END,
  CASE WHEN rn = cnt THEN "base_amount" - ROUND("base_amount" / cnt, 2) * (cnt - 1) ELSE ROUND("base_amount" / cnt, 2) END,
  CASE WHEN rn = cnt THEN "service_amount" - ROUND("service_amount" / cnt, 2) * (cnt - 1) ELSE ROUND("service_amount" / cnt, 2) END,
  CASE WHEN rn = cnt THEN "night_amount" - ROUND("night_amount" / cnt, 2) * (cnt - 1) ELSE ROUND("night_amount" / cnt, 2) END,
  CASE WHEN rn = cnt THEN "tax_base" - ROUND("tax_base" / cnt, 2) * (cnt - 1) ELSE ROUND("tax_base" / cnt, 2) END,
  CASE WHEN rn = cnt THEN "vat_amount" - ROUND("vat_amount" / cnt, 2) * (cnt - 1) ELSE ROUND("vat_amount" / cnt, 2) END,
  CASE WHEN rn = cnt THEN "total" - ROUND("total" / cnt, 2) * (cnt - 1) ELSE ROUND("total" / cnt, 2) END
FROM values_to_split;

-- Preserve active document coverage for historical rows.
UPDATE "passenger_charges" pc
SET "active_note_id" = covered."note_id"
FROM (
  SELECT DISTINCT ON (a."id") a."id" AS allocation_id, snl."note_id"
  FROM "passenger_service_allocations" a
  JOIN "service_note_lines" snl ON snl."service_id" = a."service_id"
  JOIN "service_notes" sn ON sn."id" = snl."note_id" AND sn."status" = 'issued'
  ORDER BY a."id", sn."issued_at" DESC
) covered
WHERE pc."allocation_id" = covered.allocation_id;

UPDATE "passenger_charges" pc
SET "active_invoice_id" = s."invoice_id"
FROM "passenger_service_allocations" a
JOIN "services" s ON s."id" = a."service_id"
JOIN "invoices" i ON i."id" = s."invoice_id" AND i."status" <> 'cancelled'
WHERE pc."allocation_id" = a."id";

INSERT INTO "invoice_lines" (
  "id", "invoice_id", "passenger_charge_id", "allocation_id", "service_id", "reservation_id",
  "reservation_folio", "itinerary_folio", "scheduled_at", "passenger_name", "pickup", "dropoff",
  "quote_subtotal", "waiting_amount", "adjustment_amount", "fare", "tip", "service_amount", "night_amount", "vat_amount", "total"
)
SELECT gen_random_uuid(), pc."active_invoice_id", pc."id", a."id", s."id", r."id",
       r."folio", it."folio", r."scheduled_at", a."passenger_name", r."pickup", r."dropoff",
       pc."quote_subtotal", pc."waiting_amount", pc."adjustment_amount", pc."fare", pc."tip",
       pc."service_amount", pc."night_amount", pc."vat_amount", pc."total"
FROM "passenger_charges" pc
JOIN "passenger_service_allocations" a ON a."id" = pc."allocation_id"
JOIN "services" s ON s."id" = a."service_id"
JOIN "reservations" r ON r."id" = s."reservation_id"
JOIN "itineraries" it ON it."id" = r."itinerary_id"
WHERE pc."active_invoice_id" IS NOT NULL;
