CREATE TABLE "reservation_route_plans" (
    "id" UUID NOT NULL,
    "reservation_id" UUID NOT NULL,
    "source" VARCHAR(20) NOT NULL,
    "label" VARCHAR(80) NOT NULL,
    "waypoints" JSONB NOT NULL,
    "updated_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reservation_route_plans_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "reservation_route_plans_source_check" CHECK ("source" IN ('suggested', 'custom')),
    CONSTRAINT "reservation_route_plans_waypoints_check" CHECK (jsonb_typeof("waypoints") = 'array')
);

CREATE UNIQUE INDEX "reservation_route_plans_reservation_id_key"
    ON "reservation_route_plans"("reservation_id");

CREATE INDEX "reservation_route_plans_updated_by_id_idx"
    ON "reservation_route_plans"("updated_by_id");

ALTER TABLE "reservation_route_plans"
    ADD CONSTRAINT "reservation_route_plans_reservation_id_fkey"
    FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "reservation_route_plans"
    ADD CONSTRAINT "reservation_route_plans_updated_by_id_fkey"
    FOREIGN KEY ("updated_by_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
