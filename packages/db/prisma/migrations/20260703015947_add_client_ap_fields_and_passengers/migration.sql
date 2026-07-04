-- AlterTable
ALTER TABLE "clients" ADD COLUMN     "ap_contact_area" TEXT,
ADD COLUMN     "ap_contact_email" TEXT,
ADD COLUMN     "ap_contact_name" TEXT,
ADD COLUMN     "ap_contact_phone" TEXT,
ADD COLUMN     "ap_contact_role" TEXT,
ADD COLUMN     "ap_notes" TEXT,
ADD COLUMN     "invoice_authorizer" TEXT,
ADD COLUMN     "invoice_payer" TEXT,
ADD COLUMN     "invoice_recipient" TEXT,
ADD COLUMN     "reception_days" INTEGER;

-- AlterTable
ALTER TABLE "reservations" ADD COLUMN     "passenger_id" UUID;

-- CreateTable
CREATE TABLE "passengers" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "client_id" UUID,
    "frequent" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "passengers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "passengers_client_id_idx" ON "passengers"("client_id");

-- CreateIndex
CREATE INDEX "passengers_name_idx" ON "passengers"("name");

-- CreateIndex
CREATE INDEX "passengers_frequent_idx" ON "passengers"("frequent");

-- CreateIndex
CREATE INDEX "reservations_passenger_id_idx" ON "reservations"("passenger_id");

-- AddForeignKey
ALTER TABLE "passengers" ADD CONSTRAINT "passengers_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_passenger_id_fkey" FOREIGN KEY ("passenger_id") REFERENCES "passengers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
