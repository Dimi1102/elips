/* ============================================================
   db.js — lapisan database ElipS
   - Lokal (development) : node:sqlite (modul bawaan Node, tanpa compile native)
   - Cloud (production)  : Turso / libSQL, aktif kalau TURSO_DATABASE_URL diisi

   Dua backend dibungkus dengan API async yang sama supaya server.js
   tidak perlu tahu sedang jalan di mana:
     db.prepare(sql).get/all/run(...)  -> Promise
     db.exec(sql)                      -> Promise
     db.pragma(statement)              -> Promise
   ============================================================ */

'use strict';

const fs = require('fs');
const path = require('path');

const TURSO_URL = process.env.TURSO_DATABASE_URL;
const TURSO_TOKEN = process.env.TURSO_AUTH_TOKEN;

function normalizeValue(value) {
  if (typeof value === 'bigint') {
    if (value >= BigInt(Number.MIN_SAFE_INTEGER) && value <= BigInt(Number.MAX_SAFE_INTEGER)) {
      return Number(value);
    }
    return value.toString();
  }
  return value;
}

function normalizeRow(row) {
  const out = {};
  for (const key of Object.keys(row)) out[key] = normalizeValue(row[key]);
  return out;
}

let api;

if (TURSO_URL) {
  const { createClient } = require('@libsql/client');
  const client = createClient({ url: TURSO_URL, authToken: TURSO_TOKEN || undefined });

  api = {
    kind: 'turso',
    async exec(sql) {
      await client.executeMultiple(sql);
    },
    async pragma(statement) {
      try {
        await client.execute(`PRAGMA ${statement}`);
      } catch {
        // PRAGMA tidak selalu didukung di cloud, aman untuk dilewati
      }
    },
    prepare(sql) {
      return {
        async all(...params) {
          const result = await client.execute({ sql, args: params });
          return result.rows.map(normalizeRow);
        },
        async get(...params) {
          const result = await client.execute({ sql, args: params });
          return result.rows.length ? normalizeRow(result.rows[0]) : undefined;
        },
        async run(...params) {
          const result = await client.execute({ sql, args: params });
          return {
            changes: Number(result.rowsAffected || 0),
            lastInsertRowid: Number(result.lastInsertRowid || 0)
          };
        }
      };
    }
  };
} else {
  const { DatabaseSync } = require('node:sqlite');
  const dbFile = process.env.DB_PATH
    ? path.resolve(process.env.DB_PATH)
    : path.join(__dirname, 'data', 'elips.db');

  fs.mkdirSync(path.dirname(dbFile), { recursive: true });

  const raw = new DatabaseSync(dbFile);
  raw.exec('PRAGMA journal_mode = WAL');
  raw.exec('PRAGMA foreign_keys = ON');

  api = {
    kind: 'sqlite',
    async exec(sql) {
      raw.exec(sql);
    },
    async pragma(statement) {
      try {
        raw.exec(`PRAGMA ${statement}`);
      } catch {
        // abaikan
      }
    },
    prepare(sql) {
      const stmt = raw.prepare(sql);
      return {
        async all(...params) {
          return stmt.all(...params);
        },
        async get(...params) {
          return stmt.get(...params);
        },
        async run(...params) {
          const result = stmt.run(...params);
          return {
            changes: Number(result.changes),
            lastInsertRowid: Number(result.lastInsertRowid)
          };
        }
      };
    }
  };
}

module.exports = api;
