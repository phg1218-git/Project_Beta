ALTER TABLE "Order" ADD COLUMN "buyerName" TEXT, ADD COLUMN "buyerPhone" TEXT;
UPDATE "Order" AS o SET "buyerName" = u."name", "buyerPhone" = u."phone"
FROM "User" AS u WHERE o."userId" = u."id";
