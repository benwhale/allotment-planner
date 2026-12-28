/** The database of the service in memory, for tests. */
import { readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { Database, Statement } from './service';

interface Prepared extends Statement {
  run(): { results: never[] };
}

export function memoryDatabase(): Database {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));

  const prepare = (sql: string, values: unknown[] = []): Prepared => {
    const run = () => ({ results: db.prepare(sql).all(...(values as SQLInputValue[])) as never[] });
    return { bind: (...next) => prepare(sql, next), all: async () => run(), run };
  };
  return {
    prepare,
    async batch(statements) {
      db.exec('BEGIN');
      try {
        const results = statements.map((s) => (s as Prepared).run());
        db.exec('COMMIT');
        return results;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
  };
}
