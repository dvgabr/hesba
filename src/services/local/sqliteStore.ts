import * as SQLite from 'expo-sqlite';

import { LOCAL_COLLECTIONS, type LocalCollection } from './collections';
import { assignOrders } from './rowOrder';

/**
 * SQLite persistence for the local store.
 *
 * Every collection is a table with one row per record: `rid` (the record id,
 * made unique if a damaged file repeats one), `ord` (position in the array) and
 * `json` (the record). A save compares each changed collection with what is on
 * disk and writes only the rows that differ, all inside one transaction, so a
 * crash or a full disk leaves either the old state or the new one, never a mix.
 * A row that cannot be parsed is left exactly where it is and is not loaded.
 */
const DATABASE_NAME = 'hesba.db';
const SCHEMA_VERSION = '1';

export type Rows = Record<LocalCollection, unknown[]>;

/**
 * Rows per statement. A restore or a list import used to send one round trip per
 * row, which on a real device is thousands of awaits inside the transaction;
 * one statement carries up to this many rows instead. 100 rows x 3 parameters
 * stays far below SQLite's bound-variable limit.
 */
const ROWS_PER_STATEMENT = 100;

interface StatementRunner {
  runAsync: (sql: string, params: (string | number)[]) => Promise<unknown>;
}

function chunked<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

/** Inserts the given rows with as few statements as the row count allows. */
async function insertRows(
  txn: StatementRunner,
  collection: LocalCollection,
  rows: readonly { rid: string; ord: number; json: string }[],
  verb: 'INSERT' | 'INSERT OR REPLACE',
): Promise<void> {
  for (const chunk of chunked(rows, ROWS_PER_STATEMENT)) {
    const values = chunk.map(() => '(?, ?, ?)').join(', ');
    const params: (string | number)[] = [];
    for (const row of chunk) params.push(row.rid, row.ord, row.json);
    await txn.runAsync(`${verb} INTO ${collection} (rid, ord, json) VALUES ${values}`, params);
  }
}

interface DiskRow {
  ord: number;
  json: string;
}

export interface LoadedRows {
  rows: Partial<Record<LocalCollection, unknown[]>>;
  /** Rows that exist on disk but could not be parsed, by collection. */
  unreadable: Partial<Record<LocalCollection, string[]>>;
}

export class SqliteStore {
  private constructor(private readonly db: SQLite.SQLiteDatabase) {}

  /** What each table holds right now, as far as this process knows. */
  private disk = new Map<LocalCollection, Map<string, DiskRow>>();
  /** Row ids whose JSON would not parse. They are never rewritten or deleted by a save. */
  private bad = new Map<LocalCollection, Set<string>>();

  static async open(): Promise<SqliteStore> {
    const db = await SQLite.openDatabaseAsync(DATABASE_NAME);
    await SqliteStore.applyPragmas(db);
    const tables = LOCAL_COLLECTIONS.map(
      (collection) =>
        `CREATE TABLE IF NOT EXISTS ${collection} (rid TEXT PRIMARY KEY NOT NULL, ord REAL NOT NULL, json TEXT NOT NULL);`,
    ).join('\n');
    await db.execAsync(
      `${tables}\nCREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);`,
    );
    return new SqliteStore(db);
  }

  /**
   * WAL keeps readers and the writer apart; FULL syncs on every commit so a
   * saved purchase survives a battery pull, not only an app crash.
   *
   * `synchronous` refuses to change while a transaction is open. On device this
   * runs once, before any write. A store reopened over the same file while a
   * write is still committing (a test simulating an app restart) can land in
   * that window, so it waits for the writer instead of leaving durability at
   * the default.
   */
  private static async applyPragmas(db: SQLite.SQLiteDatabase): Promise<void> {
    await db.execAsync('PRAGMA journal_mode = WAL;');
    for (let attempt = 0; ; attempt += 1) {
      try {
        await db.execAsync('PRAGMA synchronous = FULL;');
        return;
      } catch (error) {
        if (attempt >= 4) throw error;
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
    }
  }

  async getMeta(key: string): Promise<string | null> {
    const row = await this.db.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', [key]);
    return row?.value ?? null;
  }

  async setMeta(key: string, value: string): Promise<void> {
    await this.db.runAsync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', [key, value]);
  }

  async hasSchema(): Promise<boolean> {
    return (await this.getMeta('schema')) !== null;
  }

  /** Reads every collection, in array order, and remembers what is on disk. */
  async loadAll(): Promise<LoadedRows> {
    const rows: Partial<Record<LocalCollection, unknown[]>> = {};
    const unreadable: Partial<Record<LocalCollection, string[]>> = {};
    this.disk = new Map();
    this.bad = new Map();

    for (const collection of LOCAL_COLLECTIONS) {
      const stored = await this.db.getAllAsync<{ rid: string; ord: number; json: string }>(
        `SELECT rid, ord, json FROM ${collection} ORDER BY ord, rid`,
      );
      const known = new Map<string, DiskRow>();
      const parsed: unknown[] = [];
      for (const row of stored) {
        known.set(row.rid, { ord: row.ord, json: row.json });
        try {
          parsed.push(JSON.parse(row.json));
        } catch {
          (unreadable[collection] ??= []).push(row.rid);
          let set = this.bad.get(collection);
          if (!set) this.bad.set(collection, (set = new Set()));
          set.add(row.rid);
        }
      }
      this.disk.set(collection, known);
      rows[collection] = parsed;
    }
    return { rows, unreadable };
  }

  /** Row ids, made unique even when a damaged file repeats an id. */
  private static rowIds(records: readonly unknown[]): string[] {
    const seen = new Map<string, number>();
    return records.map((record, index) => {
      const raw = (record as { id?: unknown } | null)?.id;
      const base = typeof raw === 'string' && raw.length > 0 ? raw : `row-${index}`;
      const count = seen.get(base) ?? 0;
      seen.set(base, count + 1);
      return count === 0 ? base : `${base}#${count}`;
    });
  }

  /**
   * Makes the given collections on disk equal to `rows`, in one transaction.
   * Rejects, leaving the disk and this object's bookkeeping untouched, if any
   * statement fails.
   */
  async save(
    collections: readonly LocalCollection[],
    rows: Rows,
    extra?: (txn: SQLite.SQLiteDatabase) => Promise<void>,
  ): Promise<{ written: number }> {
    type Plan = {
      collection: LocalCollection;
      upserts: { rid: string; ord: number; json: string }[];
      deletes: string[];
      rewrite: boolean;
      next: Map<string, DiskRow>;
    };
    const plans: Plan[] = [];

    for (const collection of collections) {
      const records = rows[collection];
      const previous = this.disk.get(collection) ?? new Map<string, DiskRow>();
      const ids = SqliteStore.rowIds(records);
      const jsons = records.map((record) => JSON.stringify(record));
      const prevOrds = new Map([...previous].map(([rid, row]) => [rid, row.ord]));
      const { ords } = assignOrders(ids, prevOrds);
      const bad = this.bad.get(collection);

      const next = new Map<string, DiskRow>();
      const upserts: Plan['upserts'] = [];
      ids.forEach((rid, index) => {
        const row = { ord: ords[index]!, json: jsons[index]! };
        next.set(rid, row);
        const old = previous.get(rid);
        if (!old || old.ord !== row.ord || old.json !== row.json) upserts.push({ rid, ...row });
      });
      const deletes = [...previous.keys()].filter((rid) => !next.has(rid) && !bad?.has(rid));
      // A restore replaces nearly everything: clearing the table is cheaper
      // than row-by-row deletes. A wholesale clear would also erase unreadable
      // rows, so it is only used when there are none.
      const rewrite = deletes.length > 200 && !bad?.size;
      plans.push({ collection, upserts, deletes, rewrite, next });
    }

    let written = 0;
    await this.db.withExclusiveTransactionAsync(async (txn) => {
      for (const plan of plans) {
        const { collection } = plan;
        if (plan.rewrite) {
          await txn.runAsync(`DELETE FROM ${collection}`, []);
          const all = [...plan.next].map(([rid, row]) => ({ rid, ...row }));
          await insertRows(txn, collection, all, 'INSERT');
          written += all.length;
          continue;
        }
        for (const chunk of chunked(plan.deletes, ROWS_PER_STATEMENT)) {
          await txn.runAsync(
            `DELETE FROM ${collection} WHERE rid IN (${chunk.map(() => '?').join(', ')})`,
            chunk,
          );
          written += chunk.length;
        }
        await insertRows(txn, collection, plan.upserts, 'INSERT OR REPLACE');
        written += plan.upserts.length;
      }
      if (extra) await extra(txn as unknown as SQLite.SQLiteDatabase);
    });

    // Only after the commit does the bookkeeping move.
    for (const plan of plans) this.disk.set(plan.collection, plan.next);
    return { written };
  }

  /** Counts rows on disk, for verifying a migration. */
  async count(collection: LocalCollection): Promise<number> {
    const row = await this.db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${collection}`);
    return row?.n ?? 0;
  }

  /** Removes rows that could not be parsed (the user chose to discard them). */
  async deleteRows(collection: LocalCollection, rids: readonly string[]): Promise<void> {
    if (rids.length === 0) return;
    await this.db.withExclusiveTransactionAsync(async (txn) => {
      for (const rid of rids) await txn.runAsync(`DELETE FROM ${collection} WHERE rid = ?`, [rid]);
    });
    const known = this.disk.get(collection);
    for (const rid of rids) known?.delete(rid);
    this.bad.get(collection)?.clear();
  }

  markSchema(): Promise<void> {
    return this.setMeta('schema', SCHEMA_VERSION);
  }
}
