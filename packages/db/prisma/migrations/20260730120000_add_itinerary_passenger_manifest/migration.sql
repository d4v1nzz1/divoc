CREATE TABLE "itinerary_passengers" (
    "id" UUID NOT NULL,
    "itinerary_id" UUID NOT NULL,
    "passenger_id" UUID,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "sequence" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "itinerary_passengers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "reservation_passengers" (
    "reservation_id" UUID NOT NULL,
    "itinerary_passenger_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "reservation_passengers_pkey" PRIMARY KEY ("reservation_id","itinerary_passenger_id")
);

CREATE UNIQUE INDEX "itinerary_passengers_itinerary_id_sequence_key"
ON "itinerary_passengers"("itinerary_id", "sequence");
CREATE INDEX "itinerary_passengers_itinerary_id_idx" ON "itinerary_passengers"("itinerary_id");
CREATE INDEX "itinerary_passengers_passenger_id_idx" ON "itinerary_passengers"("passenger_id");
CREATE INDEX "reservation_passengers_itinerary_passenger_id_idx"
ON "reservation_passengers"("itinerary_passenger_id");

ALTER TABLE "itinerary_passengers"
ADD CONSTRAINT "itinerary_passengers_itinerary_id_fkey"
FOREIGN KEY ("itinerary_id") REFERENCES "itineraries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "itinerary_passengers"
ADD CONSTRAINT "itinerary_passengers_passenger_id_fkey"
FOREIGN KEY ("passenger_id") REFERENCES "passengers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "reservation_passengers"
ADD CONSTRAINT "reservation_passengers_reservation_id_fkey"
FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "reservation_passengers"
ADD CONSTRAINT "reservation_passengers_itinerary_passenger_id_fkey"
FOREIGN KEY ("itinerary_passenger_id") REFERENCES "itinerary_passengers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill one identifiable roster member per reservation. Exact snapshots are
-- shared within an itinerary; extra unnamed occupants intentionally remain
-- absent so the API reports the historical manifest as incomplete.
INSERT INTO "itinerary_passengers"
  ("id", "itinerary_id", "passenger_id", "name", "phone", "email", "sequence", "updated_at")
SELECT gen_random_uuid(), grouped.itinerary_id, grouped.passenger_id, grouped.passenger_name,
       grouped.passenger_phone, grouped.passenger_email,
       ROW_NUMBER() OVER (PARTITION BY grouped.itinerary_id ORDER BY grouped.first_sequence)::INTEGER,
       CURRENT_TIMESTAMP
FROM (
  SELECT itinerary_id, passenger_id, passenger_name, passenger_phone, passenger_email,
         MIN(itinerary_sequence) AS first_sequence
  FROM reservations
  GROUP BY itinerary_id, passenger_id, passenger_name, passenger_phone, passenger_email
) grouped;

INSERT INTO "reservation_passengers" ("reservation_id", "itinerary_passenger_id")
SELECT r.id, ip.id
FROM reservations r
JOIN itinerary_passengers ip
  ON ip.itinerary_id = r.itinerary_id
 AND ip.name = r.passenger_name
 AND ip."passenger_id" IS NOT DISTINCT FROM r.passenger_id
 AND ip.phone IS NOT DISTINCT FROM r.passenger_phone
 AND ip.email IS NOT DISTINCT FROM r.passenger_email;
