/** Helpers that look at the test SQLite database (see jest.sqlite-shim.js). */
type RawDb = {
  prepare: (sql: string) => { all: (...p: unknown[]) => Record<string, unknown>[]; get: (...p: unknown[]) => Record<string, unknown> | undefined };
};

const DB_NAME = 'hesba.db';

function raw(): RawDb | undefined {
  return (globalThis as unknown as { __hesbaSqlite?: Map<string, RawDb> }).__hesbaSqlite?.get(DB_NAME);
}

export function dbRows(table: string): Record<string, unknown>[] {
  return raw()?.prepare(`SELECT rid, ord, json FROM ${table} ORDER BY ord`).all() ?? [];
}

export function dbCount(table: string): number {
  return Number(raw()?.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()?.n ?? 0);
}

export function dbMeta(key: string): string | null {
  const row = raw()?.prepare('SELECT value FROM kv WHERE key = ?').get(key);
  return (row?.value as string | undefined) ?? null;
}

export function dbIds(table: string): string[] {
  return dbRows(table).map((row) => JSON.parse(row.json as string).id as string);
}

/** Forgets the database, as if the app had just been installed. */
export function resetSqlite(): void {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  (require('expo-sqlite') as { __resetAll: () => void }).__resetAll();
}

/** Makes SQL writes matching `when` throw until called again with null. */
export function failWrites(when: ((sql: string, params: unknown[]) => boolean) | null): void {
  (globalThis as unknown as { __hesbaSqliteFail?: unknown }).__hesbaSqliteFail = when ?? undefined;
}
