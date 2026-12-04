import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

export function makeDatabase(path = ':memory:') {
  const sql = new DatabaseSync(path);
  const migrated = sql.prepare("SELECT 1 FROM sqlite_master WHERE name = 'orders'").get();
  if (!migrated) sql.exec(readFileSync(new URL('../migrations/0001.sql', import.meta.url), 'utf8'));

  return {
    prepare(query) {
      const statement = sql.prepare(query);
      const command = (...args) => ({
        first: async () => statement.get(...args) ?? null,
        all: async () => ({ results: statement.all(...args) }),
        run: async () => ({ meta: { changes: statement.run(...args).changes } }),
      });
      return { ...command(), bind: command };
    },
    async batch(commands) {
      sql.exec('BEGIN');
      try {
        const results = [];
        for (const command of commands) results.push(await command.run());
        sql.exec('COMMIT');
        return results;
      } catch (error) {
        sql.exec('ROLLBACK');
        throw error;
      }
    },
    close() { sql.close(); },
  };
}
