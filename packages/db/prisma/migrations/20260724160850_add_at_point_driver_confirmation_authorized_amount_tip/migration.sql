-- AlterEnum
ALTER TYPE "OperationalStatus" ADD VALUE 'at_point';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ReservationEventType" ADD VALUE 'driver_trip_confirmed';
ALTER TYPE "ReservationEventType" ADD VALUE 'authorized_amount_set';

-- AlterTable
ALTER TABLE "clients" ADD COLUMN     "tip_allowed" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "reservations" ADD COLUMN     "authorized_amount" DECIMAL(10,2),
ADD COLUMN     "authorized_at" TIMESTAMP(3),
ADD COLUMN     "authorized_by_id" UUID,
ADD COLUMN     "driver_confirmed_at" TIMESTAMP(3);

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_authorized_by_id_fkey" FOREIGN KEY ("authorized_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
