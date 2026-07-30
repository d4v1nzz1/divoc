-- Replace the 9-value PatrimonialType catalog with Janeth's operational list of 8
-- concepts (deep cleaning / cleaning / full wash / mechanical review / eco
-- verification / tires / insurance policy / SENTRI processing).
--
-- sentri_processing backs the "Línea express" label — it is the administrative
-- SENTRI border-crossing paperwork trámite, not a wash lane, so it buckets as
-- `maintenance` (not `cleaning`) in patrimonial-records.service.ts.

-- 1. Fold retired maintenance variants into mechanical_review (its closest
--    equivalent), matching how existing preventive_maintenance rows are handled.
UPDATE "patrimonial_records"
SET "type" = 'mechanical_review'
WHERE "type" IN ('preventive_maintenance', 'corrective_maintenance', 'other');

-- 2. Fold detailing into interior_cleaning before it gets renamed below.
UPDATE "patrimonial_records"
SET "type" = 'interior_cleaning'
WHERE "type" = 'detailing';

-- 3. Rename values in place (no need to recreate the type for renames).
ALTER TYPE "PatrimonialType" RENAME VALUE 'interior_cleaning' TO 'deep_cleaning';
ALTER TYPE "PatrimonialType" RENAME VALUE 'exterior_cleaning' TO 'cleaning';
ALTER TYPE "PatrimonialType" RENAME VALUE 'verification' TO 'eco_verification';

-- 4. Drop the now-unused values (preventive_maintenance, corrective_maintenance,
--    detailing, other) and add the new ones. Postgres has no DROP VALUE, so the
--    type must be recreated and the column re-pointed at it.
ALTER TABLE "patrimonial_records" ALTER COLUMN "type" TYPE TEXT;
DROP TYPE "PatrimonialType";
CREATE TYPE "PatrimonialType" AS ENUM (
  'deep_cleaning', 'cleaning', 'full_wash', 'mechanical_review',
  'eco_verification', 'tires', 'insurance_policy', 'sentri_processing'
);
ALTER TABLE "patrimonial_records" ALTER COLUMN "type" TYPE "PatrimonialType" USING "type"::"PatrimonialType";
