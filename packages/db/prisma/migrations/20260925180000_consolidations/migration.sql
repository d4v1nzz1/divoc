-- AlterTable
ALTER TABLE "reservations" ADD COLUMN     "consolidation_id" UUID,
ADD COLUMN     "operation_only" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "services" ADD COLUMN     "consolidation_cost_center" TEXT;

-- AlterTable
ALTER TABLE "service_note_lines" ADD COLUMN     "consolidation_cost_center" TEXT;

-- AlterTable
ALTER TABLE "invoice_lines" ADD COLUMN     "consolidation_cost_center" TEXT;

-- CreateTable
CREATE TABLE "consolidations" (
    "id" UUID NOT NULL,
    "operation_reservation_id" UUID NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "total" DECIMAL(12,2) NOT NULL,
    "financials" JSONB NOT NULL,
    "authorization" JSONB NOT NULL,
    "snapshot" JSONB NOT NULL,
    "idempotency_key" UUID NOT NULL,
    "payload_hash" TEXT NOT NULL,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMP(3),
    "reversed_at" TIMESTAMP(3),

    CONSTRAINT "consolidations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consolidation_participations" (
    "id" UUID NOT NULL,
    "consolidation_id" UUID NOT NULL,
    "reservation_id" UUID NOT NULL,
    "passengers" INTEGER NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "cost_center" TEXT NOT NULL,
    "financials" JSONB NOT NULL,

    CONSTRAINT "consolidation_participations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "consolidations_operation_reservation_id_key" ON "consolidations"("operation_reservation_id");

-- CreateIndex
CREATE UNIQUE INDEX "consolidations_idempotency_key_key" ON "consolidations"("idempotency_key");

-- CreateIndex
CREATE INDEX "consolidation_participations_reservation_id_idx" ON "consolidation_participations"("reservation_id");

-- CreateIndex
CREATE UNIQUE INDEX "consolidation_participations_consolidation_id_reservation_i_key" ON "consolidation_participations"("consolidation_id", "reservation_id");

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_consolidation_id_fkey" FOREIGN KEY ("consolidation_id") REFERENCES "consolidations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consolidations" ADD CONSTRAINT "consolidations_operation_reservation_id_fkey" FOREIGN KEY ("operation_reservation_id") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consolidation_participations" ADD CONSTRAINT "consolidation_participations_consolidation_id_fkey" FOREIGN KEY ("consolidation_id") REFERENCES "consolidations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consolidation_participations" ADD CONSTRAINT "consolidation_participations_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
