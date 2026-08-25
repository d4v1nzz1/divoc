CREATE TYPE "ItineraryDesignStatus" AS ENUM ('in_design', 'quote_sent', 'quote_approved', 'confirmed');

ALTER TYPE "ReservationRequestStatus" ADD VALUE IF NOT EXISTS 'converted';
ALTER TYPE "ReservationRequestStatus" ADD VALUE IF NOT EXISTS 'rejected';
ALTER TYPE "ReservationRequestEmailPurpose" ADD VALUE IF NOT EXISTS 'rejection_notification';

ALTER TABLE "rate_groups" ADD COLUMN "system_key" TEXT;
CREATE UNIQUE INDEX "rate_groups_system_key_key" ON "rate_groups"("system_key");

ALTER TABLE "itineraries"
  ADD COLUMN "design_status" "ItineraryDesignStatus" NOT NULL DEFAULT 'in_design',
  ADD COLUMN "client_id" UUID,
  ADD COLUMN "customer_name" TEXT,
  ADD COLUMN "customer_email" TEXT,
  ADD COLUMN "customer_phone" TEXT,
  ADD COLUMN "customer_company" TEXT,
  ADD COLUMN "rate_group_id" UUID,
  ADD COLUMN "quote_terms_addendum" JSONB;

ALTER TABLE "itineraries"
  ADD CONSTRAINT "itineraries_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "itineraries_rate_group_id_fkey" FOREIGN KEY ("rate_group_id") REFERENCES "rate_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "itineraries_design_status_idx" ON "itineraries"("design_status");
CREATE INDEX "itineraries_client_id_idx" ON "itineraries"("client_id");
CREATE INDEX "itineraries_rate_group_id_idx" ON "itineraries"("rate_group_id");

WITH source AS (
  SELECT DISTINCT ON (r."itinerary_id")
    r."itinerary_id", r."client_id", r."passenger_name", r."passenger_email", r."passenger_phone"
  FROM "reservations" r
  ORDER BY r."itinerary_id", r."itinerary_sequence" ASC
)
UPDATE "itineraries" i
SET
  "client_id" = source."client_id",
  "customer_name" = source."passenger_name",
  "customer_email" = source."passenger_email",
  "customer_phone" = source."passenger_phone",
  "rate_group_id" = c."rate_group_id"
FROM source
LEFT JOIN "clients" c ON c."id" = source."client_id"
WHERE source."itinerary_id" = i."id";

UPDATE "itineraries" i SET "design_status" = 'confirmed'
WHERE EXISTS (
  SELECT 1 FROM "reservations" r
  WHERE r."itinerary_id" = i."id" AND r."status" <> 'pending'
);
UPDATE "itineraries" i SET "design_status" = 'quote_sent'
WHERE EXISTS (
  SELECT 1 FROM "service_quotes" q JOIN "quote_deliveries" d ON d."quote_id" = q."id"
  WHERE q."itinerary_id" = i."id" AND d."channel" = 'email' AND d."status" = 'sent'
);
UPDATE "itineraries" i SET "design_status" = 'quote_approved'
WHERE EXISTS (SELECT 1 FROM "service_quotes" q WHERE q."itinerary_id" = i."id" AND q."status" = 'accepted');

ALTER TABLE "reservation_requests"
  ADD COLUMN "itinerary_id" UUID,
  ADD COLUMN "rejected_at" TIMESTAMP(3),
  ADD COLUMN "rejection_reason" TEXT;
ALTER TABLE "reservation_requests"
  ADD CONSTRAINT "reservation_requests_itinerary_id_fkey" FOREIGN KEY ("itinerary_id") REFERENCES "itineraries"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE UNIQUE INDEX "reservation_requests_itinerary_id_key" ON "reservation_requests"("itinerary_id");
CREATE INDEX "reservation_requests_itinerary_id_idx" ON "reservation_requests"("itinerary_id");

ALTER TABLE "service_quotes" ALTER COLUMN "client_id" DROP NOT NULL;
ALTER TABLE "service_quotes"
  ADD COLUMN "acceptance_source" VARCHAR(30),
  ADD COLUMN "acceptance_channel" VARCHAR(30),
  ADD COLUMN "acceptance_note" TEXT;

CREATE TABLE "quote_terms_templates" (
  "id" UUID NOT NULL,
  "version" INTEGER NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "inclusions" JSONB NOT NULL,
  "exclusions" JSONB NOT NULL,
  "additional_charges" TEXT,
  "cancellation_policy" TEXT,
  "tax_disclosure" TEXT,
  "created_by_id" UUID NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "quote_terms_templates_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "quote_terms_templates_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "quote_terms_templates_version_key" ON "quote_terms_templates"("version");
CREATE INDEX "quote_terms_templates_active_version_idx" ON "quote_terms_templates"("active", "version");

INSERT INTO "quote_terms_templates" (
  "id", "version", "active", "inclusions", "exclusions", "additional_charges",
  "cancellation_policy", "tax_disclosure", "created_by_id"
)
SELECT
  gen_random_uuid(), 1, true,
  '["Traslado en la ruta indicada", "Unidad de la categoría especificada"]'::jsonb,
  '["Tiempo de espera adicional", "Cambios de ruta", "Propinas y estacionamientos"]'::jsonb,
  'Los cambios solicitados durante el servicio se documentarán y reflejarán en la nota final.',
  'Sujeta a las condiciones comerciales acordadas con DIVOC.',
  'Impuestos no desglosados. El tratamiento aplicable se confirmará antes de la aceptación.',
  u."id"
FROM "users" u
WHERE u."role" = 'admin' AND u."active" = true
ORDER BY u."created_at" ASC
LIMIT 1;

INSERT INTO "rate_groups" ("id", "name", "notes", "system_key", "created_at", "updated_at")
VALUES (
  gen_random_uuid(),
  'Tarifario estándar público general',
  'Promedio MXN de los tarifarios corporativos activos. Se regenera únicamente por Administración.',
  'STANDARD_PUBLIC',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("system_key") DO NOTHING;

DO $$
DECLARE source_count INTEGER;
DECLARE cell_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO source_count
  FROM "tariff_rates" tr
  JOIN "rate_groups" rg ON rg."id" = tr."rate_group_id"
  WHERE tr."currency" = 'MXN' AND rg."system_key" IS NULL
    AND EXISTS (SELECT 1 FROM "clients" c WHERE c."rate_group_id" = rg."id" AND c."active" = true);

  IF source_count > 0 THEN
    SELECT COUNT(*) INTO cell_count FROM (
      SELECT tr."vehicle_class", tr."service_type"
      FROM "tariff_rates" tr
      JOIN "rate_groups" rg ON rg."id" = tr."rate_group_id"
      WHERE tr."currency" = 'MXN' AND rg."system_key" IS NULL
        AND EXISTS (SELECT 1 FROM "clients" c WHERE c."rate_group_id" = rg."id" AND c."active" = true)
      GROUP BY tr."vehicle_class", tr."service_type"
    ) cells;
    IF cell_count <> 48 THEN
      RAISE EXCEPTION 'Cannot create STANDARD_PUBLIC: expected 48 source cells, found %', cell_count;
    END IF;

    INSERT INTO "tariff_rates" ("id", "rate_group_id", "vehicle_class", "service_type", "currency", "amount", "updated_at")
    SELECT
      gen_random_uuid(), standard."id", tr."vehicle_class", tr."service_type", 'MXN', ROUND(AVG(tr."amount"), 2), CURRENT_TIMESTAMP
    FROM "tariff_rates" tr
    JOIN "rate_groups" rg ON rg."id" = tr."rate_group_id"
    CROSS JOIN (SELECT "id" FROM "rate_groups" WHERE "system_key" = 'STANDARD_PUBLIC') standard
    WHERE tr."currency" = 'MXN' AND rg."system_key" IS NULL
      AND EXISTS (SELECT 1 FROM "clients" c WHERE c."rate_group_id" = rg."id" AND c."active" = true)
    GROUP BY standard."id", tr."vehicle_class", tr."service_type"
    ON CONFLICT ("rate_group_id", "vehicle_class", "service_type", "currency")
    DO UPDATE SET "amount" = EXCLUDED."amount", "updated_at" = CURRENT_TIMESTAMP;
  END IF;
END $$;
