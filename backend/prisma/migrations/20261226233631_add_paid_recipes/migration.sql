-- AlterTable
ALTER TABLE "Recipe" ADD COLUMN     "priceTier" TEXT NOT NULL DEFAULT 'free';

-- CreateTable
CREATE TABLE "Purchase" (
    "id" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "recipeId" TEXT NOT NULL,
    "priceTier" TEXT NOT NULL,
    "priceCents" INTEGER NOT NULL,
    "sellerOwedCents" INTEGER NOT NULL,
    "platformFeeCents" INTEGER NOT NULL,
    "appleTransactionId" TEXT NOT NULL,
    "payoutStatus" TEXT NOT NULL DEFAULT 'owed',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Purchase_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Purchase_appleTransactionId_key" ON "Purchase"("appleTransactionId");

-- CreateIndex
CREATE INDEX "Purchase_sellerId_payoutStatus_idx" ON "Purchase"("sellerId", "payoutStatus");

-- CreateIndex
CREATE INDEX "Purchase_recipeId_idx" ON "Purchase"("recipeId");

-- CreateIndex
CREATE UNIQUE INDEX "Purchase_buyerId_recipeId_key" ON "Purchase"("buyerId", "recipeId");

-- CreateIndex
CREATE INDEX "Recipe_priceTier_updatedAt_idx" ON "Recipe"("priceTier", "updatedAt");

-- AddForeignKey
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "Recipe"("id") ON DELETE CASCADE ON UPDATE CASCADE;
