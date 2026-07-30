-- CreateEnum
CREATE TYPE "PassengerDocumentType" AS ENUM ('ine', 'passport', 'drivers_license', 'visa', 'other');

-- AlterTable
ALTER TABLE "passengers" ADD COLUMN     "active" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "cost_center" TEXT,
ADD COLUMN     "department" TEXT,
ADD COLUMN     "document_number" TEXT,
ADD COLUMN     "document_type" "PassengerDocumentType",
ADD COLUMN     "emergency_contact_name" TEXT,
ADD COLUMN     "emergency_contact_phone" TEXT,
ADD COLUMN     "nationality" TEXT,
ADD COLUMN     "position" TEXT;

-- CreateIndex
CREATE INDEX "passengers_active_idx" ON "passengers"("active");
