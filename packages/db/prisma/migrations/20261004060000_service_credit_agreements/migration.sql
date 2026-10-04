ALTER TABLE "reservations" ADD COLUMN "credit_agreement" JSONB;
ALTER TYPE "ReservationEventType" ADD VALUE 'credit_agreement_changed';
ALTER TYPE "ReservationEventType" ADD VALUE 'completed_at_evidenced';
