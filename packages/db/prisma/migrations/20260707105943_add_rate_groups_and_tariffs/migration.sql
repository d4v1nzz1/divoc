-- CreateEnum
CREATE TYPE "RateVehicleClass" AS ENUM ('sedan', 'suv', 'suv_premium', 'van_11', 'van_14', 'van_20');

-- CreateEnum
CREATE TYPE "RateServiceType" AS ENUM ('local_cd_juarez', 'local_el_paso', 'cruce_regular', 'cruce_express', 'waiting_hour', 'disposicion_8h', 'disposicion_12h', 'disposicion_waiting_hour');

-- AlterTable
ALTER TABLE "clients" ADD COLUMN     "rate_group_id" UUID;

-- CreateTable
CREATE TABLE "rate_groups" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rate_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tariff_rates" (
    "id" UUID NOT NULL,
    "rate_group_id" UUID NOT NULL,
    "vehicle_class" "RateVehicleClass" NOT NULL,
    "service_type" "RateServiceType" NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'MXN',
    "amount" DECIMAL(12,2) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tariff_rates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "rate_groups_name_key" ON "rate_groups"("name");

-- CreateIndex
CREATE INDEX "tariff_rates_rate_group_id_idx" ON "tariff_rates"("rate_group_id");

-- CreateIndex
CREATE UNIQUE INDEX "tariff_rates_rate_group_id_vehicle_class_service_type_curre_key" ON "tariff_rates"("rate_group_id", "vehicle_class", "service_type", "currency");

-- CreateIndex
CREATE INDEX "clients_rate_group_id_idx" ON "clients"("rate_group_id");

-- AddForeignKey
ALTER TABLE "clients" ADD CONSTRAINT "clients_rate_group_id_fkey" FOREIGN KEY ("rate_group_id") REFERENCES "rate_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tariff_rates" ADD CONSTRAINT "tariff_rates_rate_group_id_fkey" FOREIGN KEY ("rate_group_id") REFERENCES "rate_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
