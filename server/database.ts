import type { DatabaseSync } from 'node:sqlite';

export type Binding = string | number | null;
export interface DatabaseQuery {
  all<Row>(sql: string, ...bindings: Binding[]): Promise<Row[]>;
  first<Row>(sql: string, ...bindings: Binding[]): Promise<Row | undefined>;
  run(sql: string, ...bindings: Binding[]): Promise<number>;
  script(sql: string): Promise<void>;
}

export interface Database extends DatabaseQuery {
  transaction<T>(work: (transaction: DatabaseQuery) => Promise<T>): Promise<T>;
  close(): void;
}

export function localDatabase(db: DatabaseSync): Database {
  db.exec('PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
  const direct: DatabaseQuery = {
    async all<Row>(sql: string, ...bindings: Binding[]) {
      return db.prepare(sql).all(...bindings) as Row[];
    },
    async first<Row>(sql: string, ...bindings: Binding[]) {
      return db.prepare(sql).get(...bindings) as Row | undefined;
    },
    async run(sql, ...bindings) {
      return Number(db.prepare(sql).run(...bindings).changes);
    },
    async script(sql) {
      db.exec(sql);
    },
  };

  // Every operation must wait if a transaction is using this SQLite connection.
  let tail = Promise.resolve();
  function exclusive<T>(work: () => Promise<T>): Promise<T> {
    const result = tail.then(work);
    tail = result.then(() => undefined, () => undefined);
    return result;
  }

  return {
    all: (sql, ...bindings) => exclusive(() => direct.all(sql, ...bindings)),
    first: (sql, ...bindings) => exclusive(() => direct.first(sql, ...bindings)),
    run: (sql, ...bindings) => exclusive(() => direct.run(sql, ...bindings)),
    script: sql => exclusive(() => direct.script(sql)),
    transaction: work => exclusive(async () => {
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = await work(direct);
        db.exec('COMMIT');
        return result;
      } catch (error) {
        if (db.isTransaction) db.exec('ROLLBACK');
        throw error;
      }
    }),
    close: () => db.close(),
  };
}
