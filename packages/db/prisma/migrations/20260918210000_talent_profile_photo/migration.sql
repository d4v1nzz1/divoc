-- Talento owns photos for linked personnel. Keep unlinked driver photos until
-- an account is assigned; no access accounts or credentials are invented.
ALTER TABLE "users" ADD COLUMN "profile_photo" TEXT;

UPDATE "users" AS u
SET "profile_photo" = d."profile_photo"
FROM "drivers" AS d
WHERE u."driver_id" = d."id";

-- A linked driver's legacy value must not resurrect a removed Talento photo.
UPDATE "drivers" AS d
SET "profile_photo" = NULL
WHERE EXISTS (SELECT 1 FROM "users" AS u WHERE u."driver_id" = d."id");
