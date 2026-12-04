-- AlterTable
ALTER TABLE "Slide" ADD COLUMN     "data" JSONB,
ADD COLUMN     "isRegenerating" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "layout" TEXT NOT NULL DEFAULT 'bullets',
ADD COLUMN     "regenerateError" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
