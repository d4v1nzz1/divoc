ALTER TYPE "ReservationEventType" ADD VALUE 'direct_payment_method_set';

ALTER TABLE "service_quote_lines"
ADD COLUMN "payment_method" "PaymentMethod";

UPDATE "service_quote_lines" AS line
SET "payment_method" = reservation."authorized_payment_method"
FROM "reservations" AS reservation
WHERE line."reservation_id" = reservation."id"
  AND reservation."payment_type" = 'direct'
  AND reservation."authorized_payment_method" IS NOT NULL;
