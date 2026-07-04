-- CreateEnum
CREATE TYPE "VehicleExpenseCategory" AS ENUM ('parking', 'car_wash', 'tolls', 'supplies', 'light_bulbs', 'tire_repair', 'other');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "VehicleStatus" ADD VALUE 'cleaning';
ALTER TYPE "VehicleStatus" ADD VALUE 'incident';

-- AlterTable
ALTER TABLE "vehicles" ADD COLUMN     "petty_cash_balance" DECIMAL(12,2) DEFAULT 0;

-- CreateTable
CREATE TABLE "vehicle_expenses" (
    "id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "patrimonial_record_id" UUID,
    "category" "VehicleExpenseCategory" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "incurred_at" TIMESTAMP(3) NOT NULL,
    "description" TEXT,
    "receipt_url" TEXT,
    "recorded_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vehicle_expenses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "vehicle_expenses_vehicle_id_idx" ON "vehicle_expenses"("vehicle_id");

-- CreateIndex
CREATE INDEX "vehicle_expenses_category_idx" ON "vehicle_expenses"("category");

-- CreateIndex
CREATE INDEX "vehicle_expenses_incurred_at_idx" ON "vehicle_expenses"("incurred_at");

-- AddForeignKey
ALTER TABLE "vehicle_expenses" ADD CONSTRAINT "vehicle_expenses_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_expenses" ADD CONSTRAINT "vehicle_expenses_patrimonial_record_id_fkey" FOREIGN KEY ("patrimonial_record_id") REFERENCES "patrimonial_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_expenses" ADD CONSTRAINT "vehicle_expenses_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
