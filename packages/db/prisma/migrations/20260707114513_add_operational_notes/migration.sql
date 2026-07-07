-- CreateEnum
CREATE TYPE "OperationalNoteSeverity" AS ENUM ('info', 'warning', 'urgent');

-- CreateTable
CREATE TABLE "operational_notes" (
    "id" UUID NOT NULL,
    "message" TEXT NOT NULL,
    "severity" "OperationalNoteSeverity" NOT NULL DEFAULT 'info',
    "reservation_id" UUID,
    "created_by_id" UUID,
    "resolved_at" TIMESTAMP(3),
    "resolved_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "operational_notes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "operational_notes_resolved_at_idx" ON "operational_notes"("resolved_at");

-- CreateIndex
CREATE INDEX "operational_notes_reservation_id_idx" ON "operational_notes"("reservation_id");

-- CreateIndex
CREATE INDEX "operational_notes_created_at_idx" ON "operational_notes"("created_at");

-- AddForeignKey
ALTER TABLE "operational_notes" ADD CONSTRAINT "operational_notes_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operational_notes" ADD CONSTRAINT "operational_notes_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operational_notes" ADD CONSTRAINT "operational_notes_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
