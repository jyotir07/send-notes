/**
 * @jest-environment node
 */
import type { SQLiteDatabase } from 'expo-sqlite';
import { DatabaseSync } from 'node:sqlite';

import type { Db } from '@/db/db';
import { expoDb } from '@/db/expoDb';
import { migrate } from '@/db/migrations';
import { insertActivity } from '@/repositories/activities';
import { insertInboxItem, listInbox, moveInboxItemToActivity } from '@/repositories/inbox';

// Stands in for expo-sqlite's async API on a single node:sqlite connection.
function fakeSqlite(sqlite: DatabaseSync): SQLiteDatabase {
  return {
    execAsync: async (sql: string) => {
      sqlite.exec(sql);
    },
    runAsync: async (sql: string, params: []) => sqlite.prepare(sql).run(...params),
    getAllAsync: async (sql: string, params: []) => sqlite.prepare(sql).all(...params),
    getFirstAsync: async (sql: string, params: []) => sqlite.prepare(sql).get(...params) ?? null,
  } as unknown as SQLiteDatabase;
}

let db: Db;

beforeEach(async () => {
  db = expoDb(fakeSqlite(new DatabaseSync(':memory:')));
  await migrate(db);
});

it('returns one shared instance per connection', () => {
  const sqlite = fakeSqlite(new DatabaseSync(':memory:'));
  expect(expoDb(sqlite)).toBe(expoDb(sqlite));
});

it('enforces foreign keys inside a transaction', async () => {
  const thought = await insertInboxItem(db, 'Sunscreen');

  await expect(moveInboxItemToActivity(db, thought.id, 'deleted-activity')).rejects.toThrow(
    /FOREIGN KEY/,
  );
  expect(await listInbox(db)).toHaveLength(1);
});

it('does not roll back a write made while another transaction is open', async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));

  const failing = db.transaction(async (tx) => {
    await insertActivity(tx, { title: 'Rolled back' });
    await gate;
    throw new Error('boom');
  });
  const unrelated = insertActivity(db, { title: 'Kept' });
  release();

  await expect(failing).rejects.toThrow('boom');
  await unrelated;
  const titles = await db.all<{ title: string }>('SELECT title FROM activities');
  expect(titles.map((r) => r.title)).toEqual(['Kept']);
});
