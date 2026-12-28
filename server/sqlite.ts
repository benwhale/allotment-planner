/** The database and the bucket of the service in memory, for tests. */
import { readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { Bucket, Database, Statement } from './service';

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

export function memoryBucket(): Bucket & { files: Map<string, ArrayBuffer> } {
  const files = new Map<string, ArrayBuffer>();
  return {
    files,
    async get(key) {
      const file = files.get(key);
      return file ? { arrayBuffer: async () => file.slice(0) } : null;
    },
    put: async (key, value) => files.set(key, value.slice(0)),
    async delete(keys) {
      for (const key of [keys].flat()) files.delete(key);
    },
    list: async ({ prefix = '' } = {}) => ({
      objects: [...files.keys()]
        .filter((key) => key.startsWith(prefix))
        .slice(0, 1000)
        .map((key) => ({ key })),
    }),
  };
}
