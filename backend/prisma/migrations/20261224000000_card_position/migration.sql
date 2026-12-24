-- Cards keep an explicit order inside their column. Existing cards keep the order they
-- were shown in (creation time).
ALTER TABLE "Card" ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;

UPDATE "Card" AS c
SET "position" = ranked.position
FROM (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY "columnId" ORDER BY "createdAt", id) - 1 AS position
  FROM "Card"
) AS ranked
WHERE c.id = ranked.id;

ALTER TABLE "Card" ALTER COLUMN "position" DROP DEFAULT;

DROP INDEX "Card_columnId_createdAt_idx";

-- Deferred, so a move can renumber a whole column in one statement and is checked at commit.
ALTER TABLE "Card" ADD CONSTRAINT "Card_columnId_position_key"
  UNIQUE ("columnId", "position") DEFERRABLE INITIALLY DEFERRED;
