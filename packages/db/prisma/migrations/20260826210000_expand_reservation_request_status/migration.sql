-- PostgreSQL requires newly-added values of an existing enum to be committed
-- before a later transaction can store them. Keep this expansion separate
-- from the SOL/RSV schema and data backfill migration that follows it.
ALTER TYPE "ReservationRequestStatus" ADD VALUE IF NOT EXISTS 'in_design';
ALTER TYPE "ReservationRequestStatus" ADD VALUE IF NOT EXISTS 'quote_sent';
ALTER TYPE "ReservationRequestStatus" ADD VALUE IF NOT EXISTS 'quote_approved';
ALTER TYPE "ReservationRequestStatus" ADD VALUE IF NOT EXISTS 'cancelled';
