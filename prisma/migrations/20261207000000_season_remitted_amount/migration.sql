ALTER TABLE "OrderSeason" ADD COLUMN "remittedAmount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "OrderItem" ADD COLUMN "productNameSnapshot" TEXT;
UPDATE "OrderItem" AS item SET "productNameSnapshot" = product."name"
FROM "Product" AS product WHERE item."productId" = product."id";
