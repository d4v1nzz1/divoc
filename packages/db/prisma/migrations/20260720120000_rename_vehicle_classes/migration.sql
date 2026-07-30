-- Consolidate the 7-tier RateVehicleClass enum into the 6 client-facing classes:
-- Sedan / SUV / SUV Blindada / Van (S) / Van (M) / Van (L).
--
-- suv_premium (COPR 1) and suv_compact (CORP 2) are real, distinctly-priced
-- tariff tiers with no overlap against each other or against the plain "suv"
-- rows for the same rate group/service type, so both are folded into the new
-- "suv_blindada" tier rather than merged into "suv" (which would collide on
-- the (rate_group_id, vehicle_class, service_type, currency) unique constraint
-- and silently discard one of the two contracted prices).

-- 1. Consolidate suv_compact under suv_premium first (no collision: CORP 2 has
--    no suv_premium rows), so both end up renamed to suv_blindada together.
UPDATE "tariff_rates"
SET "vehicle_class" = 'suv_premium'
WHERE "vehicle_class" = 'suv_compact';

-- 2. Rename values in place (no need to recreate the type for renames).
ALTER TYPE "RateVehicleClass" RENAME VALUE 'suv_premium' TO 'suv_blindada';
ALTER TYPE "RateVehicleClass" RENAME VALUE 'van_11' TO 'van_s';
ALTER TYPE "RateVehicleClass" RENAME VALUE 'van_14' TO 'van_m';
ALTER TYPE "RateVehicleClass" RENAME VALUE 'van_20' TO 'van_l';

-- 3. Drop the now-unused suv_compact value. Postgres has no DROP VALUE, so the
--    type must be recreated and the column re-pointed at it.
ALTER TABLE "tariff_rates" ALTER COLUMN "vehicle_class" TYPE TEXT;
DROP TYPE "RateVehicleClass";
CREATE TYPE "RateVehicleClass" AS ENUM ('sedan', 'suv', 'suv_blindada', 'van_s', 'van_m', 'van_l');
ALTER TABLE "tariff_rates" ALTER COLUMN "vehicle_class" TYPE "RateVehicleClass" USING "vehicle_class"::"RateVehicleClass";
