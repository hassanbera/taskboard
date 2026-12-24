import { prisma } from '../../config/database.js';
import type { Prisma } from '../../generated/prisma/client.js';
const columns = {
  orderBy: { position: 'asc' as const },
  include: { cards: { orderBy: { position: 'asc' as const } } },
};
// Every change to card order on a board runs behind that board's row lock, so two requests
// never renumber the same column from the same snapshot.
const lockBoard = (tx: Prisma.TransactionClient, boardId: string) =>
  tx.$queryRaw`SELECT id FROM "Board" WHERE id = ${boardId}::uuid FOR UPDATE`;
const cardIds = async (tx: Prisma.TransactionClient, columnId: string) =>
  (
    await tx.card.findMany({
      where: { columnId },
      orderBy: { position: 'asc' },
      select: { id: true },
    })
  ).map((card) => card.id);
const renumber = (tx: Prisma.TransactionClient, columnId: string, ids: string[]) =>
  tx.$executeRaw`
    UPDATE "Card" AS c
    SET "columnId" = ${columnId}::uuid, "position" = ordered.position - 1
    FROM unnest(${ids}::uuid[]) WITH ORDINALITY AS ordered(id, position)
    WHERE c.id = ordered.id`;
export const taskboardRepository = {
  list: () =>
    prisma.board.findMany({
      orderBy: { createdAt: 'asc' },
      include: { _count: { select: { columns: true } } },
    }),
  get: (id: string) => prisma.board.findUnique({ where: { id }, include: { columns } }),
  create: (name: string, description: string) =>
    prisma.board.create({
      data: {
        name,
        description,
        columns: {
          create: [
            { name: 'Yapılacak', position: 0 },
            { name: 'Devam ediyor', position: 1 },
            { name: 'Tamamlandı', position: 2 },
          ],
        },
      },
      include: { columns },
    }),
  addColumn: (boardId: string, name: string) =>
    prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Board" WHERE id = ${boardId}::uuid FOR UPDATE`;
      const max = await tx.column.aggregate({ where: { boardId }, _max: { position: true } });
      return tx.column.create({ data: { boardId, name, position: (max._max.position ?? -1) + 1 } });
    }),
  column: (id: string) => prisma.column.findUnique({ where: { id } }),
  card: (id: string) => prisma.card.findUnique({ where: { id }, include: { column: true } }),
  createCard: (boardId: string, data: Omit<Prisma.CardUncheckedCreateInput, 'position'>) =>
    prisma.$transaction(async (tx) => {
      await lockBoard(tx, boardId);
      const last = await tx.card.aggregate({
        where: { columnId: data.columnId },
        _max: { position: true },
      });
      return tx.card.create({ data: { ...data, position: (last._max.position ?? -1) + 1 } });
    }),
  updateCard: (id: string, data: Prisma.CardUncheckedUpdateInput) =>
    prisma.card.update({ where: { id }, data }),
  // Returns null when the card was deleted or left the board before the lock was taken.
  moveCard: (boardId: string, id: string, columnId: string, index?: number) =>
    prisma.$transaction(async (tx) => {
      await lockBoard(tx, boardId);
      const card = await tx.card.findUnique({ where: { id }, include: { column: true } });
      if (!card || card.column.boardId !== boardId) return null;
      const target = (await cardIds(tx, columnId)).filter((other) => other !== id);
      target.splice(Math.min(index ?? target.length, target.length), 0, id);
      await renumber(tx, columnId, target);
      if (card.columnId !== columnId)
        await renumber(
          tx,
          card.columnId,
          (await cardIds(tx, card.columnId)).filter((other) => other !== id),
        );
      return tx.card.findUniqueOrThrow({ where: { id } });
    }),
  deleteCard: (id: string) => prisma.card.delete({ where: { id } }),
};
