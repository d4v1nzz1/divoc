CREATE TYPE "ClientTutorialStatus" AS ENUM ('presented', 'in_progress', 'completed', 'skipped');

CREATE TABLE "client_tutorial_progress" (
  "user_id" UUID NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "status" "ClientTutorialStatus" NOT NULL DEFAULT 'presented',
  "step" INTEGER NOT NULL DEFAULT 0,
  "revision" INTEGER NOT NULL DEFAULT 0,
  "presented_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMP(3),
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "client_tutorial_progress_pkey" PRIMARY KEY ("user_id"),
  CONSTRAINT "client_tutorial_progress_step_check" CHECK ("step" BETWEEN 0 AND 6),
  CONSTRAINT "client_tutorial_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
