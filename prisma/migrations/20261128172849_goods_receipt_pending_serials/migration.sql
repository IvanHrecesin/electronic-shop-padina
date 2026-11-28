-- AlterTable
ALTER TABLE "GoodsReceiptItem" ADD COLUMN     "pendingSerials" TEXT[] DEFAULT ARRAY[]::TEXT[];
