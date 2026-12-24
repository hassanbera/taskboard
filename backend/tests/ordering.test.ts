import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';

let boardId = '',
  columns: string[] = [];
beforeAll(async () => {
  const board = (await request(app).post('/api/boards').send({ name: 'Sıralama' }).expect(201)).body
    .data;
  boardId = board.id;
  columns = board.columns.map((column: { id: string }) => column.id);
});
afterAll(async () => {
  await prisma.board.delete({ where: { id: boardId } });
  await prisma.$disconnect();
});
const add = async (title: string, columnId: string) =>
  (await request(app).post('/api/cards').send({ title, columnId }).expect(201)).body.data
    .id as string;
const move = (id: string, columnId: string, position?: number) =>
  request(app)
    .patch('/api/cards/' + id + '/move')
    .send({ columnId, position });
async function titles(columnId: string) {
  const cards = await prisma.card.findMany({ where: { columnId }, orderBy: { position: 'asc' } });
  expect(cards.map((card) => card.position)).toEqual(cards.map((_, index) => index));
  return cards.map((card) => card.title);
}
const clear = () => prisma.card.deleteMany({ where: { column: { boardId } } });

describe('Card order', () => {
  it('appends new cards and places a moved card at the requested index', async () => {
    const [a, , c] = [
      await add('A', columns[0]!),
      await add('B', columns[0]!),
      await add('C', columns[0]!),
    ];
    await add('X', columns[1]!);
    await add('Y', columns[1]!);
    expect(await titles(columns[0]!)).toEqual(['A', 'B', 'C']);
    await move(c!, columns[0]!, 0).expect(200);
    expect(await titles(columns[0]!)).toEqual(['C', 'A', 'B']);
    await move(a!, columns[1]!, 1).expect(200);
    expect(await titles(columns[0]!)).toEqual(['C', 'B']);
    expect(await titles(columns[1]!)).toEqual(['X', 'A', 'Y']);
    await move(c!, columns[1]!).expect(200);
    expect(await titles(columns[1]!)).toEqual(['X', 'A', 'Y', 'C']);
    await move(c!, columns[1]!, 99).expect(200);
    expect(await titles(columns[1]!)).toEqual(['X', 'A', 'Y', 'C']);
    await move(c!, columns[1]!, -1).expect(400);
    await clear();
  });
  it('keeps every card and a gapless order under twenty simultaneous moves', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 20; i++) ids.push(await add('K' + i, columns[i % 2]!));
    const replies = await Promise.all(ids.map((id, i) => move(id, columns[2]!, i % 5)));
    expect(replies.every((reply) => reply.status === 200)).toBe(true);
    expect(await titles(columns[0]!)).toEqual([]);
    expect(await titles(columns[1]!)).toEqual([]);
    expect((await titles(columns[2]!)).sort()).toEqual(ids.map((_, i) => 'K' + i).sort());
    await clear();
  });
  it('gives simultaneous new cards distinct positions', async () => {
    await Promise.all(Array.from({ length: 10 }, (_, i) => add('N' + i, columns[0]!)));
    expect(await titles(columns[0]!)).toHaveLength(10);
    await clear();
  });
  it('refuses a second card in the same slot at the database level', async () => {
    await add('Tek', columns[0]!);
    await expect(
      prisma.card.create({ data: { title: 'Kopya', columnId: columns[0]!, position: 0 } }),
    ).rejects.toThrow();
    await clear();
  });
});
