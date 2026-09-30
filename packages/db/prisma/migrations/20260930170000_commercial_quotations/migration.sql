ALTER TABLE "itineraries" ADD COLUMN "commercial_draft" JSONB, ADD COLUMN "commercial_revision" INTEGER NOT NULL DEFAULT 0, ADD COLUMN "quotation_rejection_reason" TEXT;
