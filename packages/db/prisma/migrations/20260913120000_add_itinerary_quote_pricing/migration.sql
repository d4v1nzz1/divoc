-- Additive, nullable snapshot for the quotation financial structure.
-- Existing published quotes and itineraries remain valid without backfill.
ALTER TABLE "itineraries"
ADD COLUMN "quote_pricing" JSONB;
