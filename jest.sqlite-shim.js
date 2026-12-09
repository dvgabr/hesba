/**
 * Test stand-in for expo-sqlite, backed by Node's built-in SQLite so the tests
 * run real SQL (transactions, constraints, rollback). Databases live on
 * globalThis, so `jest.resetModules()` simulates an app restart over the same
 * file. Needs Node 22.5 or newer.
 */
const { DatabaseSync } = require('node:sqlite');

const registry = (globalThis.__hesbaSqlite ??= new Map());

function wrap(raw) {
  const api = {
    async execAsync(sql) {
      raw.exec(sql);
    },
    async runAsync(sql, params = []) {
      const hook = globalThis.__hesbaSqliteFail;
      if (hook && hook(sql, params)) throw new Error('simulated SQLite failure (disk full)');
      const result = raw.prepare(sql).run(...params);
      return { lastInsertRowId: Number(result.lastInsertRowid), changes: Number(result.changes) };
    },
    async getAllAsync(sql, params = []) {
      return raw.prepare(sql).all(...params).map((row) => ({ ...row }));
    },
    async getFirstAsync(sql, params = []) {
      const row = raw.prepare(sql).get(...params);
      return row ? { ...row } : null;
    },
    async withExclusiveTransactionAsync(task) {
      raw.exec('BEGIN IMMEDIATE');
      try {
        await task(api);
        raw.exec('COMMIT');
      } catch (error) {
        raw.exec('ROLLBACK');
        throw error;
      }
    },
    async closeAsync() {},
  };
  return api;
}

async function openDatabaseAsync(name) {
  if (!registry.has(name)) registry.set(name, new DatabaseSync(':memory:'));
  return wrap(registry.get(name));
}

/** Test helpers: forget every database / make writes fail on demand. */
function __resetAll() {
  registry.clear();
  globalThis.__hesbaSqliteFail = undefined;
}

module.exports = { openDatabaseAsync, __resetAll };
