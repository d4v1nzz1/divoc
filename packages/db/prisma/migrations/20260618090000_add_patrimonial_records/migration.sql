-- CreateEnum
CREATE TYPE "PatrimonialType" AS ENUM (
  'preventive_maintenance',
  'corrective_maintenance',
  'interior_cleaning',
  'exterior_cleaning',
  'full_wash',
  'detailing',
  'mechanical_review',
  'verification',
  'other'
);

-- CreateEnum
CREATE TYPE "PatrimonialStatus" AS ENUM (
  'scheduled',
  'in_maintenance',
  'in_cleaning',
  'in_review',
  'ready_for_release',
  'released',
  'cancelled'
);

-- CreateEnum
CREATE TYPE "PatrimonialPriority" AS ENUM ('low', 'medium', 'high', 'urgent');

-- CreateTable
CREATE TABLE "patrimonial_records" (
  "id" UUID NOT NULL,
  "vehicle_id" UUID NOT NULL,
  "type" "PatrimonialType" NOT NULL,
  "status" "PatrimonialStatus" NOT NULL DEFAULT 'scheduled',
  "priority" "PatrimonialPriority" NOT NULL DEFAULT 'medium',
  "started_at" TIMESTAMP(3) NOT NULL,
  "estimated_end_at" TIMESTAMP(3),
  "completed_at" TIMESTAMP(3),
  "provider" TEXT,
  "responsible" TEXT,
  "estimated_cost" DECIMAL(12,2),
  "final_cost" DECIMAL(12,2),
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "patrimonial_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "patrimonial_records_vehicle_id_idx" ON "patrimonial_records"("vehicle_id");
CREATE INDEX "patrimonial_records_status_idx" ON "patrimonial_records"("status");
CREATE INDEX "patrimonial_records_type_idx" ON "patrimonial_records"("type");
CREATE INDEX "patrimonial_records_started_at_idx" ON "patrimonial_records"("started_at");

-- Enforce one blocking intervention per vehicle while preserving full history.
CREATE UNIQUE INDEX "patrimonial_records_one_active_per_vehicle"
ON "patrimonial_records"("vehicle_id")
WHERE "status" IN (
  'scheduled',
  'in_maintenance',
  'in_cleaning',
  'in_review',
  'ready_for_release'
);

-- AddForeignKey
ALTER TABLE "patrimonial_records"
ADD CONSTRAINT "patrimonial_records_vehicle_id_fkey"
FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
