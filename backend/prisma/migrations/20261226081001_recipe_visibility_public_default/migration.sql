-- AlterTable
ALTER TABLE "Recipe" ALTER COLUMN "visibility" SET DEFAULT 'public';

-- CreateIndex
CREATE INDEX "Recipe_visibility_updatedAt_idx" ON "Recipe"("visibility", "updatedAt");
