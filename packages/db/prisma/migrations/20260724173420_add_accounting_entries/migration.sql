-- CreateEnum
CREATE TYPE "AccountingEntryType" AS ENUM ('income', 'expense');

-- CreateEnum
CREATE TYPE "AccountingEntryCategory" AS ENUM ('non_operational_income', 'financial_income', 'payroll', 'driver_commission', 'insurance', 'taxes_and_fees', 'rent_and_utilities', 'professional_fees', 'bank_fees', 'software_and_subscriptions', 'marketing', 'other');

-- CreateTable
CREATE TABLE "accounting_entries" (
    "id" UUID NOT NULL,
    "type" "AccountingEntryType" NOT NULL,
    "category" "AccountingEntryCategory" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'MXN',
    "description" TEXT NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "payment_method" "PaymentMethod",
    "receipt_url" TEXT,
    "vehicle_id" UUID,
    "driver_id" UUID,
    "recorded_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "accounting_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "accounting_entries_type_idx" ON "accounting_entries"("type");

-- CreateIndex
CREATE INDEX "accounting_entries_category_idx" ON "accounting_entries"("category");

-- CreateIndex
CREATE INDEX "accounting_entries_occurred_at_idx" ON "accounting_entries"("occurred_at");

-- CreateIndex
CREATE INDEX "accounting_entries_vehicle_id_idx" ON "accounting_entries"("vehicle_id");

-- CreateIndex
CREATE INDEX "accounting_entries_driver_id_idx" ON "accounting_entries"("driver_id");

-- AddForeignKey
ALTER TABLE "accounting_entries" ADD CONSTRAINT "accounting_entries_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accounting_entries" ADD CONSTRAINT "accounting_entries_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accounting_entries" ADD CONSTRAINT "accounting_entries_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
