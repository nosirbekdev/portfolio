-- DropIndex
DROP INDEX "Experience_status_startedAt_idx";

-- AlterTable
ALTER TABLE "Experience" ADD COLUMN     "isCompleted" BOOLEAN NOT NULL DEFAULT false,
ALTER COLUMN "startedAt" DROP NOT NULL;

-- AlterTable
ALTER TABLE "ProjectTranslation" ALTER COLUMN "summary" SET DATA TYPE VARCHAR(1000);

-- CreateIndex
CREATE INDEX "Experience_status_sortOrder_id_idx" ON "Experience"("status", "sortOrder", "id");
