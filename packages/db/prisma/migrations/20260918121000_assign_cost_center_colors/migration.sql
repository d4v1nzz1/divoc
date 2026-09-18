WITH ranked AS (
  SELECT
    "id",
    row_number() OVER (PARTITION BY "client_id" ORDER BY "code", "id") AS position
  FROM "cost_centers"
)
UPDATE "cost_centers" cc
SET "color" = CASE ((ranked.position - 1) % 6)
  WHEN 0 THEN '#17324D'
  WHEN 1 THEN '#047857'
  WHEN 2 THEN '#1D4ED8'
  WHEN 3 THEN '#B45309'
  WHEN 4 THEN '#7C3AED'
  ELSE '#BE123C'
END
FROM ranked
WHERE ranked."id" = cc."id";
