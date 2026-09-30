-- AlterEnum
ALTER TYPE "ReservationEventType" ADD VALUE 'service_manually_regularized';

-- AlterTable
ALTER TABLE "reservations" ADD COLUMN     "manually_regularized_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "services" ADD COLUMN     "commission_base" DECIMAL(12,2),
ADD COLUMN     "commission_driver_id" UUID,
ADD COLUMN     "commission_driver_name" TEXT,
ADD COLUMN     "commission_percent" DECIMAL(5,2);

-- CreateTable
CREATE TABLE "reservation_regularizations" (
    "id" UUID NOT NULL,
    "reservation_id" UUID NOT NULL,
    "idempotency_key" UUID NOT NULL,
    "payload_hash" TEXT NOT NULL,
    "actor_id" UUID NOT NULL,
    "actor_name" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "notes" TEXT NOT NULL,
    "before" JSONB NOT NULL,
    "after" JSONB NOT NULL,
    "proposal" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reservation_regularizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "regularization_evidence" (
    "id" UUID NOT NULL,
    "regularization_id" UUID,
    "actor_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "content" BYTEA NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "regularization_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "regularization_collections" (
    "id" UUID NOT NULL,
    "reservation_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "payload_hash" TEXT NOT NULL,
    "result" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "regularization_collections_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "reservation_regularizations_reservation_id_key" ON "reservation_regularizations"("reservation_id");

-- CreateIndex
CREATE UNIQUE INDEX "reservation_regularizations_idempotency_key_key" ON "reservation_regularizations"("idempotency_key");

-- CreateIndex
CREATE INDEX "regularization_evidence_regularization_id_idx" ON "regularization_evidence"("regularization_id");

-- AddForeignKey
ALTER TABLE "reservation_regularizations" ADD CONSTRAINT "reservation_regularizations_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "regularization_evidence" ADD CONSTRAINT "regularization_evidence_regularization_id_fkey" FOREIGN KEY ("regularization_id") REFERENCES "reservation_regularizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX reservations_manual_regularized_idx ON reservations(manually_regularized_at);
ALTER TABLE services ADD CONSTRAINT commission_values_valid CHECK (commission_percent IS NULL OR (commission_percent BETWEEN 0 AND 100 AND commission_base >= 0));
ALTER TABLE regularization_evidence ADD CONSTRAINT evidence_size_valid CHECK (size > 0 AND size <= 10485760 AND octet_length(content) = size);

-- A stale ordinary mutation must not overwrite the newly confirmed history.
CREATE FUNCTION protect_regularized_reservation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('divoc.regularization_write', true) = 'on' THEN RETURN NEW; END IF;
  IF OLD.manually_regularized_at IS DISTINCT FROM NEW.manually_regularized_at OR
    (OLD.manually_regularized_at IS NOT NULL AND
      (to_jsonb(NEW) - ARRAY['updated_at','internal_notes','passenger_token_expires_at']) IS DISTINCT FROM
      (to_jsonb(OLD) - ARRAY['updated_at','internal_notes','passenger_token_expires_at'])) THEN
    RAISE EXCEPTION 'REGULARIZATION_LOCKED';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER protect_regularized_reservation BEFORE UPDATE ON reservations FOR EACH ROW EXECUTE FUNCTION protect_regularized_reservation();

CREATE FUNCTION protect_regularized_manifest() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target_id uuid; marked timestamptz;
BEGIN
  IF current_setting('divoc.regularization_write', true) = 'on' THEN RETURN COALESCE(NEW, OLD); END IF;
  target_id := COALESCE(NEW.reservation_id, OLD.reservation_id);
  SELECT manually_regularized_at INTO marked FROM reservations WHERE id = target_id FOR UPDATE;
  IF marked IS NOT NULL THEN RAISE EXCEPTION 'REGULARIZATION_LOCKED'; END IF;
  RETURN COALESCE(NEW, OLD);
END $$;
CREATE TRIGGER protect_regularized_manifest BEFORE INSERT OR UPDATE OR DELETE ON reservation_passengers FOR EACH ROW EXECUTE FUNCTION protect_regularized_manifest();
CREATE TRIGGER protect_regularized_stops BEFORE INSERT OR UPDATE OR DELETE ON reservation_stops FOR EACH ROW EXECUTE FUNCTION protect_regularized_manifest();

CREATE FUNCTION protect_regularization_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'REGULARIZATION_LOCKED: immutable history'; END $$;
CREATE TRIGGER protect_regularization_history BEFORE UPDATE OR DELETE ON reservation_regularizations FOR EACH ROW EXECUTE FUNCTION protect_regularization_history();
CREATE FUNCTION protect_regularization_evidence() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.regularization_id IS NOT NULL THEN RAISE EXCEPTION 'REGULARIZATION_LOCKED: immutable evidence'; END IF;
  RETURN COALESCE(NEW, OLD);
END $$;
CREATE TRIGGER protect_regularization_evidence BEFORE UPDATE OR DELETE ON regularization_evidence FOR EACH ROW EXECUTE FUNCTION protect_regularization_evidence();
