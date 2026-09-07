CREATE TABLE "vehicle_photos" (
    "id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "mime_type" VARCHAR(30) NOT NULL,
    "original_name" VARCHAR(255),
    "data" BYTEA NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vehicle_photos_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "vehicle_photos_vehicle_id_sort_order_idx"
    ON "vehicle_photos"("vehicle_id", "sort_order");

ALTER TABLE "vehicle_photos"
    ADD CONSTRAINT "vehicle_photos_vehicle_id_fkey"
    FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
