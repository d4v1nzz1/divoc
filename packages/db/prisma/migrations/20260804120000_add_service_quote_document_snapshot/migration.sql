-- Add immutable publication data and lifecycle metadata to service quotes.
ALTER TABLE "service_quotes"
ADD COLUMN "snapshot" JSONB,
ADD COLUMN "schema_version" INTEGER,
ADD COLUMN "template_version" TEXT,
ADD COLUMN "valid_until" TIMESTAMP(3),
ADD COLUMN "published_pdf_data" BYTEA,
ADD COLUMN "published_pdf_sha256" VARCHAR(64),
ADD COLUMN "accepted_pdf_data" BYTEA,
ADD COLUMN "accepted_pdf_sha256" VARCHAR(64);

UPDATE "service_quotes" AS quote
SET
  "snapshot" = jsonb_build_object(
    'schemaVersion', 'quote-document.v1',
    'templateVersion', '2026.08.1',
    'quote', jsonb_build_object(
      'id', quote."id",
      'folio', quote."folio",
      'version', quote."version",
      'status', quote."status",
      'issuedAt', quote."published_at",
      'validUntil', quote."published_at" + INTERVAL '15 days',
      'currency', quote."currency",
      'locale', 'es-MX',
      'timeZone', 'America/Ciudad_Juarez',
      'itineraryFolio', (SELECT itinerary."folio" FROM "itineraries" AS itinerary WHERE itinerary."id" = quote."itinerary_id")
    ),
    'issuer', jsonb_build_object('legalName', 'DIVOC'),
    'customer', (SELECT jsonb_build_object(
      'legalName', client."name",
      'commercialName', client."commercial_name",
      'rfc', client."rfc",
      'address', client."address",
      'contactName', client."contact_name",
      'contactRole', client."contact_role",
      'email', client."email",
      'phone', client."phone"
    ) FROM "clients" AS client WHERE client."id" = quote."client_id"),
    'lines', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'sequence', line."sequence",
        'reservationFolio', line."reservation_folio",
        'scheduledAt', line."scheduled_at",
        'passengerName', line."passenger_name",
        'pickup', line."pickup",
        'dropoff', line."dropoff",
        'category', line."category",
        'passengers', line."passengers",
        'vehicleClass', line."vehicle_class",
        'description', 'Servicio de transporte ejecutivo',
        'quantity', '1',
        'unit', 'servicio',
        'unitPrice', line."budget_amount"::text,
        'amount', line."budget_amount"::text
      ) ORDER BY line."sequence")
      FROM "service_quote_lines" AS line
      WHERE line."quote_id" = quote."id"
    ), '[]'::jsonb),
    'totals', jsonb_build_object(
      'subtotal', quote."budget_total"::text,
      'discount', '0.00',
      'taxes', '[]'::jsonb,
      'total', quote."budget_total"::text,
      'taxDisclosure', 'Impuestos no desglosados. El tratamiento aplicable se confirmará antes de la aceptación.'
    ),
    'terms', jsonb_build_object(
      'paymentTerms', (SELECT client."payment_terms" FROM "clients" AS client WHERE client."id" = quote."client_id"),
      'inclusions', jsonb_build_array('Traslado en la ruta indicada', 'Unidad de la categoría especificada'),
      'exclusions', jsonb_build_array('Tiempo de espera adicional', 'Cambios de ruta', 'Propinas y estacionamientos'),
      'additionalCharges', 'Los cambios solicitados durante el servicio se documentarán y reflejarán en la nota final.',
      'cancellationPolicy', 'Sujeta a las condiciones comerciales acordadas con DIVOC.'
    ),
    'publishedBy', jsonb_build_object(
      'name', (SELECT publisher."name" FROM "users" AS publisher WHERE publisher."id" = quote."published_by_id")
    ),
    'acceptance', CASE WHEN quote."accepted_at" IS NOT NULL THEN jsonb_build_object(
      'acceptedAt', quote."accepted_at",
      'acceptedByName', COALESCE((SELECT accepter."name" FROM "users" AS accepter WHERE accepter."id" = quote."accepted_by_id"), 'Cliente autorizado'),
      'channel', 'Portal DIVOC'
    ) ELSE NULL END,
    'verification', jsonb_build_object('code', quote."folio" || ':' || quote."version")
  ),
  "schema_version" = 1,
  "template_version" = '2026.08.1',
  "valid_until" = quote."published_at" + INTERVAL '15 days';

ALTER TABLE "service_quotes"
ALTER COLUMN "snapshot" SET NOT NULL,
ALTER COLUMN "schema_version" SET NOT NULL,
ALTER COLUMN "template_version" SET NOT NULL,
ALTER COLUMN "valid_until" SET NOT NULL;

ALTER TABLE "quote_deliveries"
ADD COLUMN "pdf_sha256" VARCHAR(64);

ALTER TABLE "service_quotes"
ADD CONSTRAINT "service_quotes_published_pdf_sha256_check"
CHECK ("published_pdf_sha256" IS NULL OR "published_pdf_sha256" ~ '^[0-9a-f]{64}$'),
ADD CONSTRAINT "service_quotes_accepted_pdf_sha256_check"
CHECK ("accepted_pdf_sha256" IS NULL OR "accepted_pdf_sha256" ~ '^[0-9a-f]{64}$');

ALTER TABLE "quote_deliveries"
ADD CONSTRAINT "quote_deliveries_pdf_sha256_check"
CHECK ("pdf_sha256" IS NULL OR "pdf_sha256" ~ '^[0-9a-f]{64}$');

CREATE OR REPLACE FUNCTION prevent_service_quote_document_mutation()
RETURNS trigger AS $$
BEGIN
  IF OLD."snapshot" IS DISTINCT FROM NEW."snapshot"
     OR OLD."schema_version" IS DISTINCT FROM NEW."schema_version"
     OR OLD."template_version" IS DISTINCT FROM NEW."template_version"
     OR OLD."valid_until" IS DISTINCT FROM NEW."valid_until"
     OR (OLD."published_pdf_data" IS NOT NULL AND OLD."published_pdf_data" IS DISTINCT FROM NEW."published_pdf_data")
     OR (OLD."published_pdf_sha256" IS NOT NULL AND OLD."published_pdf_sha256" IS DISTINCT FROM NEW."published_pdf_sha256")
     OR (OLD."accepted_pdf_data" IS NOT NULL AND OLD."accepted_pdf_data" IS DISTINCT FROM NEW."accepted_pdf_data")
     OR (OLD."accepted_pdf_sha256" IS NOT NULL AND OLD."accepted_pdf_sha256" IS DISTINCT FROM NEW."accepted_pdf_sha256") THEN
    RAISE EXCEPTION 'service quote document snapshot is immutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "service_quotes_document_immutable"
BEFORE UPDATE ON "service_quotes"
FOR EACH ROW EXECUTE FUNCTION prevent_service_quote_document_mutation();

CREATE OR REPLACE FUNCTION prevent_quote_delivery_artifact_mutation()
RETURNS trigger AS $$
BEGIN
  IF OLD."pdf_sha256" IS NOT NULL AND OLD."pdf_sha256" IS DISTINCT FROM NEW."pdf_sha256" THEN
    RAISE EXCEPTION 'quote delivery PDF artifact metadata is immutable once recorded';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "quote_deliveries_artifact_immutable"
BEFORE UPDATE ON "quote_deliveries"
FOR EACH ROW EXECUTE FUNCTION prevent_quote_delivery_artifact_mutation();
