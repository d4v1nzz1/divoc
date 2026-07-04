-- DropForeignKey
ALTER TABLE "fuel_logs" DROP CONSTRAINT "fuel_logs_vehicle_id_fkey";

-- DropForeignKey
ALTER TABLE "services" DROP CONSTRAINT "services_reservation_id_fkey";

-- DropForeignKey
ALTER TABLE "vehicle_expenses" DROP CONSTRAINT "vehicle_expenses_vehicle_id_fkey";

-- AddForeignKey
ALTER TABLE "vehicle_expenses" ADD CONSTRAINT "vehicle_expenses_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fuel_logs" ADD CONSTRAINT "fuel_logs_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "services" ADD CONSTRAINT "services_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
