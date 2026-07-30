-- CreateEnum
CREATE TYPE "PaymentType" AS ENUM ('cxc', 'direct', 'courtesy');

-- AlterTable
ALTER TABLE "reservations" ADD COLUMN     "payment_type" "PaymentType" NOT NULL DEFAULT 'cxc';
ALTER TABLE "reservations" ADD COLUMN     "disposition_hours" INTEGER;
ALTER TABLE "reservations" ADD COLUMN     "waiting_hours" DECIMAL(4,2);

-- Backfill payment_type from the legacy boolean before dropping it — no courtesy
-- trips existed before this migration, so the boolean maps cleanly to cxc/direct.
UPDATE "reservations" SET "payment_type" = 'direct' WHERE "direct_payment" = true;

-- AlterTable
ALTER TABLE "reservations" DROP COLUMN "direct_payment";
