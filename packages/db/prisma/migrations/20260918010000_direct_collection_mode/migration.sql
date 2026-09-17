-- CreateEnum
CREATE TYPE "DirectCollectionMode" AS ENUM ('per_segment', 'at_end');

-- AlterTable
ALTER TABLE "itineraries" ADD COLUMN     "direct_collection_mode" "DirectCollectionMode" NOT NULL DEFAULT 'per_segment';
