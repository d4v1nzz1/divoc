CREATE TABLE "trip_location_points" (
    "id" UUID NOT NULL,
    "reservation_id" UUID NOT NULL,
    "driver_id" UUID NOT NULL,
    "lat" DECIMAL(10,7) NOT NULL,
    "lng" DECIMAL(10,7) NOT NULL,
    "reported_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trip_location_points_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "trip_location_points_reservation_id_reported_at_idx"
    ON "trip_location_points"("reservation_id", "reported_at");

CREATE INDEX "trip_location_points_driver_id_reported_at_idx"
    ON "trip_location_points"("driver_id", "reported_at");

ALTER TABLE "trip_location_points"
    ADD CONSTRAINT "trip_location_points_reservation_id_fkey"
    FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "trip_location_points"
    ADD CONSTRAINT "trip_location_points_driver_id_fkey"
    FOREIGN KEY ("driver_id") REFERENCES "drivers"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
