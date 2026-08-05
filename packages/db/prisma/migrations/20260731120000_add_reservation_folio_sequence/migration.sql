-- A database-backed counter keeps reservation folios consecutive when
-- multiple API instances create services at the same time.
CREATE TABLE "folio_sequences" (
    "key" TEXT NOT NULL,
    "last_value" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "folio_sequences_pkey" PRIMARY KEY ("key")
);

-- Continue from the total number of folios already created. Existing folios
-- keep their value; only newly-created reservations use the new format.
INSERT INTO "folio_sequences" ("key", "last_value")
SELECT
    'reservation',
    GREATEST(
        COUNT(*)::INTEGER,
        COALESCE(MAX(
            CASE
                WHEN "folio" ~ '^DIV-[0-9]{6}-[0-9]{6}$'
                THEN RIGHT("folio", 6)::INTEGER
            END
        ), 0)
    )
FROM "reservations";
