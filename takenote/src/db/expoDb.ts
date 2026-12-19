import type { SQLiteDatabase } from 'expo-sqlite';

import type { BindValue, Db } from './db';

// One Db per connection: the write queue only works if every caller shares it.
const instances = new WeakMap<SQLiteDatabase, Db>();

export function expoDb(sqlite: SQLiteDatabase): Db {
  let db = instances.get(sqlite);
  if (!db) {
    db = create(sqlite);
    instances.set(sqlite, db);
  }
  return db;
}

function create(sqlite: SQLiteDatabase): Db {
  // Unqueued access, handed to a transaction's task. A transaction inside one just joins it.
  const conn: Db = {
    exec: (sql) => sqlite.execAsync(sql),
    run: async (sql, params: BindValue[] = []) => {
      await sqlite.runAsync(sql, params);
    },
    all: (sql, params: BindValue[] = []) => sqlite.getAllAsync(sql, params),
    first: (sql, params: BindValue[] = []) => sqlite.getFirstAsync(sql, params),
    transaction: (task) => task(conn),
  };

  // Transactions run on this connection rather than withExclusiveTransactionAsync, which opens a
  // second connection without PRAGMA foreign_keys and so skips FK checks. Running every operation
  // one at a time keeps an unrelated write (e.g. a checkbox tap) from landing inside a
  // transaction and being rolled back with it.
  let tail: Promise<unknown> = Promise.resolve();
  const serial = <T>(op: () => Promise<T>): Promise<T> => {
    const result = tail.then(op);
    tail = result.catch(() => undefined);
    return result;
  };

  return {
    exec: (sql) => serial(() => conn.exec(sql)),
    run: (sql, params) => serial(() => conn.run(sql, params)),
    all: (sql, params) => serial(() => conn.all(sql, params)),
    first: (sql, params) => serial(() => conn.first(sql, params)),
    transaction: (task) =>
      serial(async () => {
        await sqlite.execAsync('BEGIN');
        try {
          await task(conn);
          await sqlite.execAsync('COMMIT');
        } catch (e) {
          await sqlite.execAsync('ROLLBACK');
          throw e;
        }
      }),
  };
}
