-- Reservation events are append-only and use a PostgreSQL enum.
ALTER TYPE "ReservationEventType" ADD VALUE IF NOT EXISTS 'advance_payment_recorded';
ALTER TYPE "ReservationEventType" ADD VALUE IF NOT EXISTS 'advance_requirement_overridden';
