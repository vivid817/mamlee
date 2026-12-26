-- AlterTable
ALTER TABLE "Recipe" ADD COLUMN     "caloriesPerServing" INTEGER,
ADD COLUMN     "caloriesTotal" INTEGER;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "autoEstimatedCalories" INTEGER NOT NULL DEFAULT 0;
