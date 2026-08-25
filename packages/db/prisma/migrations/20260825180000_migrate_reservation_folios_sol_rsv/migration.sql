-- Operational reservations use SOL while pending and RSV after confirmation.
-- Public reservation requests live in their own table and are intentionally
-- not touched by this migration.

DO $$
BEGIN
  IF EXISTS (
    WITH changes AS (
      SELECT
        r."id",
        CASE
          WHEN r."confirmed_at" IS NOT NULL THEN 'RSV-' || SUBSTRING(r."folio" FROM 5)
          ELSE 'SOL-' || SUBSTRING(r."folio" FROM 5)
        END AS new_folio
      FROM "reservations" r
      WHERE r."folio" LIKE 'DIV-%'
    )
    SELECT 1
    FROM changes c
    JOIN "reservations" existing
      ON existing."folio" = c.new_folio
     AND existing."id" <> c."id"
  ) THEN
    RAISE EXCEPTION 'Reservation folio migration aborted: a SOL/RSV target folio already exists';
  END IF;

  IF EXISTS (
    WITH changes AS (
      SELECT
        CASE
          WHEN r."confirmed_at" IS NOT NULL THEN 'RSV-' || SUBSTRING(r."folio" FROM 5)
          ELSE 'SOL-' || SUBSTRING(r."folio" FROM 5)
        END AS new_folio
      FROM "reservations" r
      WHERE r."folio" LIKE 'DIV-%'
    )
    SELECT 1 FROM changes GROUP BY new_folio HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Reservation folio migration aborted: multiple DIV folios map to the same target';
  END IF;
END $$;

WITH changes AS MATERIALIZED (
  SELECT
    r."id",
    r."folio" AS old_folio,
    CASE
      WHEN r."confirmed_at" IS NOT NULL THEN 'RSV-' || SUBSTRING(r."folio" FROM 5)
      ELSE 'SOL-' || SUBSTRING(r."folio" FROM 5)
    END AS new_folio
  FROM "reservations" r
  WHERE r."folio" LIKE 'DIV-%'
),
updated AS (
  UPDATE "reservations" r
  SET "folio" = c.new_folio,
      "updated_at" = CURRENT_TIMESTAMP
  FROM changes c
  WHERE r."id" = c."id"
  RETURNING r."id"
)
INSERT INTO "audit_logs" (
  "id", "action", "resource", "resource_id", "payload", "timestamp"
)
SELECT
  gen_random_uuid(),
  'UPDATE'::"AuditAction",
  'reservation',
  c."id"::text,
  jsonb_build_object(
    'event', 'reservation_folio_migrated',
    'previousFolio', c.old_folio,
    'newFolio', c.new_folio,
    'migration', '20260825180000_migrate_reservation_folios_sol_rsv'
  ),
  CURRENT_TIMESTAMP
FROM changes c
JOIN updated u ON u."id" = c."id";
