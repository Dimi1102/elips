require('dotenv').config();

const express = require('express');
const path = require('path');
const fs = require('fs');
const https = require('https');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const multer = require('multer');

const db = require('./db');

if (typeof db !== "undefined" && db && typeof db.execute === "function") {
  globalThis.db = db;
  globalThis.__elipsDb = db;
} else if (typeof turso !== "undefined" && turso && typeof turso.execute === "function") {
  globalThis.db = turso;
  globalThis.__elipsDb = turso;
} else if (typeof client !== "undefined" && client && typeof client.execute === "function") {
  globalThis.db = client;
  globalThis.__elipsDb = client;
}
const storage = require('./storage');

const app = express();

// === ELIPS_DB_API_PATCH_V3 (CommonJS + db.prepare) ===
const __elipsCrypto = require("crypto");
const __elipsDb = require("./db");

function __elipsHashPw(password, salt = __elipsCrypto.randomBytes(16).toString("hex")) {
  const derived = __elipsCrypto.scryptSync(String(password || ""), salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function __elipsVerifyPw(password, storedHash) {
  if (!storedHash || !password) return false;
  const raw = String(storedHash);
  if (raw.includes(":")) {
    const [salt, expected] = raw.split(":");
    if (!salt || !expected) return false;
    const a = __elipsCrypto.scryptSync(String(password), salt, 64);
    const b = Buffer.from(expected, "hex");
    if (a.length !== b.length) return false;
    return __elipsCrypto.timingSafeEqual(a, b);
  }
  return __elipsCrypto.createHash("sha256").update(String(password)).digest("hex") === raw;
}

function __elipsSign(payload) {
  const secret = process.env.JWT_SECRET || "elips-dev-secret-change-me";
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = __elipsCrypto.createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function __elipsVerifyToken(token) {
  if (!token) return null;
  const secret = process.env.JWT_SECRET || "elips-dev-secret-change-me";
  const parts = String(token).split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = __elipsCrypto.createHmac("sha256", secret).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !__elipsCrypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (p.exp && Date.now() > p.exp) return null;
    return p;
  } catch {
    return null;
  }
}

function __elipsReadSession(req) {
  const c = req.headers?.cookie || "";
  const m = c.match(/(?:^|;\s*)elips_session=([^;]+)/);
  return m ? __elipsVerifyToken(decodeURIComponent(m[1])) : null;
}

function __elipsSetCookie(res, uid, username) {
  const tok = __elipsSign({ uid, username, exp: Date.now() + 1209600000 });
  const sec = process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
  res.setHeader(
    "Set-Cookie",
    `elips_session=${encodeURIComponent(tok)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=1209600${sec ? "; Secure" : ""}`
  );
}

async function __elipsEnsureTables() {
  await __elipsDb.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      email TEXT,
      password_hash TEXT NOT NULL,
      recovery_hash TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS entries (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT DEFAULT '',
      content TEXT NOT NULL,
      mood TEXT DEFAULT '',
      entry_date TEXT DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);
  for (const sql of [
    "ALTER TABLE users ADD COLUMN email TEXT",
    "ALTER TABLE users ADD COLUMN recovery_hash TEXT",
    "ALTER TABLE users ADD COLUMN created_at TEXT DEFAULT CURRENT_TIMESTAMP",
    "ALTER TABLE entries ADD COLUMN title TEXT DEFAULT ''",
    "ALTER TABLE entries ADD COLUMN mood TEXT DEFAULT ''",
    "ALTER TABLE entries ADD COLUMN entry_date TEXT DEFAULT ''",
    "ALTER TABLE entries ADD COLUMN updated_at TEXT DEFAULT CURRENT_TIMESTAMP"
  ]) {
    try { await __elipsDb.exec(sql); } catch {}
  }
}

function __elipsAttachV3(targetApp) {
  if (!targetApp || targetApp.__elipsV3) return;
  targetApp.__elipsV3 = true;

  targetApp.get("/api/turso-health", async (_req, res) => {
    try {
      await __elipsEnsureTables();
      const u = await __elipsDb.prepare("SELECT COUNT(*) AS c FROM users").get();
      const e = await __elipsDb.prepare("SELECT COUNT(*) AS c FROM entries").get();
      res.json({
        ok: true,
        kind: __elipsDb.kind || "unknown",
        hasUrl: Boolean(process.env.TURSO_DATABASE_URL),
        hasToken: Boolean(process.env.TURSO_AUTH_TOKEN),
        users: Number(u?.c || 0),
        entries: Number(e?.c || 0)
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: err?.message || String(err) });
    }
  });

  targetApp.post("/api/auth/register", async (req, res) => {
    try {
      await __elipsEnsureTables();
      const username = String(req.body?.username || "").trim().toLowerCase();
      const email = String(req.body?.email || "").trim().toLowerCase();
      const password = String(req.body?.password || "");
      const recovery = String(req.body?.recovery || req.body?.recoveryKey || "").trim();
      if (!username || password.length < 4) {
        return res.status(400).json({ ok: false, error: "Username & password min 4 karakter wajib diisi" });
      }
      const existing = await __elipsDb
        .prepare("SELECT id FROM users WHERE username = ? OR (? != '' AND email = ?) LIMIT 1")
        .get(username, email, email);
      if (existing) return res.status(409).json({ ok: false, error: "Username atau email sudah terdaftar" });

      const id = `usr_${__elipsCrypto.randomUUID()}`;
      const createdAt = new Date().toISOString();
      await __elipsDb
        .prepare("INSERT INTO users (id, username, email, password_hash, recovery_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)")
        .run(id, username, email || null, __elipsHashPw(password), recovery ? __elipsHashPw(recovery) : null, createdAt);

      __elipsSetCookie(res, id, username);
      res.json({ ok: true, user: { id, username, email: email || null, created_at: createdAt } });
    } catch (err) {
      res.status(500).json({ ok: false, error: err?.message || "Gagal daftar" });
    }
  });

  targetApp.post("/api/auth/login", async (req, res) => {
    try {
      await __elipsEnsureTables();
      const iden = String(req.body?.username || req.body?.email || "").trim().toLowerCase();
      const password = String(req.body?.password || "");
      const row = await __elipsDb
        .prepare("SELECT id, username, email, password_hash, created_at FROM users WHERE username = ? OR email = ? LIMIT 1")
        .get(iden, iden);
      if (!row || !__elipsVerifyPw(password, row.password_hash)) {
        return res.status(401).json({ ok: false, error: "Akun atau password salah" });
      }
      __elipsSetCookie(res, row.id, row.username);
      res.json({ ok: true, user: { id: row.id, username: row.username, email: row.email, created_at: row.created_at } });
    } catch (err) {
      res.status(500).json({ ok: false, error: err?.message || "Gagal login" });
    }
  });

  targetApp.post("/api/auth/verify-password", async (req, res) => {
    try {
      await __elipsEnsureTables();
      const password = String(req.body?.password || "");
      const session = __elipsReadSession(req);
      const username = String(req.body?.username || session?.username || "").trim().toLowerCase();
      if (!password) return res.status(400).json({ ok: false, error: "Password wajib diisi" });

      const row = session?.uid
        ? await __elipsDb.prepare("SELECT id, username, password_hash FROM users WHERE id = ? LIMIT 1").get(session.uid)
        : await __elipsDb.prepare("SELECT id, username, password_hash FROM users WHERE username = ? LIMIT 1").get(username);
      if (!row || !__elipsVerifyPw(password, row.password_hash)) {
        return res.status(401).json({ ok: false, error: "Password tidak cocok" });
      }
      res.json({ ok: true, verified: true, username: row.username });
    } catch (err) {
      res.status(500).json({ ok: false, error: err?.message || "Gagal verifikasi" });
    }
  });

  targetApp.get("/api/entries", async (req, res) => {
    try {
      await __elipsEnsureTables();
      const session = __elipsReadSession(req);
      if (!session?.uid) return res.status(401).json({ ok: false, error: "Sesi belum login" });
      const rows = await __elipsDb
        .prepare("SELECT id, user_id, title, content, mood, entry_date, created_at, updated_at FROM entries WHERE user_id = ? ORDER BY created_at DESC")
        .all(session.uid);
      res.json({ ok: true, entries: rows });
    } catch (err) {
      res.status(500).json({ ok: false, error: err?.message || "Gagal memuat cerita" });
    }
  });

  targetApp.post("/api/entries", async (req, res) => {
    try {
      await __elipsEnsureTables();
      const session = __elipsReadSession(req);
      let userId = session?.uid || "";
      const username = String(req.body?.username || session?.username || "tamu_elips").trim().toLowerCase() || "tamu_elips";

      if (!userId) {
        const existingUser = await __elipsDb.prepare("SELECT id FROM users WHERE username = ? LIMIT 1").get(username);
        if (existingUser?.id) {
          userId = existingUser.id;
        } else {
          userId = `usr_${__elipsCrypto.randomUUID()}`;
          await __elipsDb
            .prepare("INSERT INTO users (id, username, email, password_hash, recovery_hash, created_at) VALUES (?, ?, NULL, ?, NULL, ?)")
            .run(userId, username, __elipsHashPw(__elipsCrypto.randomBytes(12).toString("hex")), new Date().toISOString());
        }
      }

      const id = String(req.body?.id || `ent_${__elipsCrypto.randomUUID()}`);
      const title = String(req.body?.title || "Cerita Tanpa Judul").trim();
      const content = String(req.body?.content || "").trim();
      const mood = String(req.body?.mood || "").trim();
      const entryDate = String(req.body?.entry_date || req.body?.date || new Date().toISOString().slice(0, 10));
      const now = new Date().toISOString();
      if (!content) return res.status(400).json({ ok: false, error: "Isi cerita kosong" });

      await __elipsDb.prepare(`
        INSERT INTO entries (id, user_id, title, content, mood, entry_date, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          content = excluded.content,
          mood = excluded.mood,
          entry_date = excluded.entry_date,
          updated_at = excluded.updated_at
      `).run(id, userId, title, content, mood, entryDate, now, now);

      res.json({ ok: true, entry: { id, user_id: userId, title, content, mood, entry_date: entryDate, created_at: now } });
    } catch (err) {
      res.status(500).json({ ok: false, error: err?.message || "Gagal simpan ke Turso" });
    }
  });
}

if (typeof app !== "undefined" && app && typeof app.post === "function") {
  __elipsAttachV3(app);
}
// === END ELIPS_DB_API_PATCH_V3 ===
