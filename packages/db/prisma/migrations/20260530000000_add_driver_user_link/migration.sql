-- AlterTable: link users to drivers (one-to-one, Fase 2)
ALTER TABLE "users" ADD COLUMN "driver_id" UUID;

-- UniqueConstraint
ALTER TABLE "users" ADD CONSTRAINT "users_driver_id_key" UNIQUE("driver_id");

-- Index
CREATE INDEX "users_driver_id_idx" ON "users"("driver_id");

-- ForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_driver_id_fkey"
  FOREIGN KEY ("driver_id") REFERENCES "drivers"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
