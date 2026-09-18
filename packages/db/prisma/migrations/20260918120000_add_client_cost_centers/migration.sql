CREATE TABLE "cost_centers" (
  "id" UUID NOT NULL,
  "client_id" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "color" TEXT NOT NULL DEFAULT '#17324D',
  "active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "cost_centers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "cost_centers_client_id_code_key" ON "cost_centers"("client_id", "code");
CREATE INDEX "cost_centers_client_id_idx" ON "cost_centers"("client_id");
CREATE INDEX "cost_centers_active_idx" ON "cost_centers"("active");

ALTER TABLE "cost_centers"
  ADD CONSTRAINT "cost_centers_client_id_fkey"
  FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "passengers" ADD COLUMN "cost_center_id" UUID;
CREATE INDEX "passengers_cost_center_id_idx" ON "passengers"("cost_center_id");
ALTER TABLE "passengers"
  ADD CONSTRAINT "passengers_cost_center_id_fkey"
  FOREIGN KEY ("cost_center_id") REFERENCES "cost_centers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

WITH source AS (
  SELECT DISTINCT ON ("client_id", split_part(trim("cost_center"), ' ', 1))
    "client_id",
    split_part(trim("cost_center"), ' ', 1) AS code,
    CASE
      WHEN position(' ' in trim("cost_center")) > 0
        THEN substr(trim("cost_center"), position(' ' in trim("cost_center")) + 1)
      ELSE trim("cost_center")
    END AS name
  FROM "passengers"
  WHERE "client_id" IS NOT NULL AND nullif(trim("cost_center"), '') IS NOT NULL
  ORDER BY "client_id", split_part(trim("cost_center"), ' ', 1), "created_at"
)
INSERT INTO "cost_centers" ("id", "client_id", "code", "name", "updated_at")
SELECT gen_random_uuid(), "client_id", code, name, CURRENT_TIMESTAMP
FROM source;

UPDATE "passengers" p
SET "cost_center_id" = cc."id"
FROM "cost_centers" cc
WHERE cc."client_id" = p."client_id"
  AND cc."code" = split_part(trim(p."cost_center"), ' ', 1)
  AND nullif(trim(p."cost_center"), '') IS NOT NULL;
