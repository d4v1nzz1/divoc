-- AlterTable
ALTER TABLE "drivers" ADD COLUMN     "last_lat" DECIMAL(10,7),
ADD COLUMN     "last_lng" DECIMAL(10,7),
ADD COLUMN     "last_location_at" TIMESTAMP(3);
