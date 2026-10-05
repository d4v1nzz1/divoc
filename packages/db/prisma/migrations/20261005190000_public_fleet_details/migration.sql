-- Optional, verified public specifications. Existing units remain unclassified.
ALTER TABLE "vehicles" ADD COLUMN "public_name" VARCHAR(100),
ADD COLUMN "public_size" VARCHAR(20), ADD COLUMN "luggage_capacity" INTEGER;
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_public_size_check" CHECK ("public_size" IS NULL OR "public_size" IN ('compact', 'full_size')),
ADD CONSTRAINT "vehicles_luggage_capacity_check" CHECK ("luggage_capacity" IS NULL OR "luggage_capacity" BETWEEN 0 AND 50);
