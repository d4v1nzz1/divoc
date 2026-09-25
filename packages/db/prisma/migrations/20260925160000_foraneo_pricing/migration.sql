ALTER TYPE "TripCategory" ADD VALUE IF NOT EXISTS 'foraneo';
ALTER TABLE "reservations" ADD COLUMN "foraneo_pricing" JSONB, ADD COLUMN "foraneo_final_pricing" JSONB;
ALTER TABLE "services" ADD COLUMN "foraneo_pricing" JSONB;
ALTER TABLE "service_note_lines" ADD COLUMN "foraneo_pricing" JSONB;
ALTER TABLE "invoice_lines" ADD COLUMN "foraneo_pricing" JSONB;
