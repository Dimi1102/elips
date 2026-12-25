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
// === ELIPS_BIND_GLOBAL_DB ===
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
// === ELIPS_ATTACH_ROUTES_CALL ===
if (typeof app !== "undefined" && app) {
  globalThis.app = app;
  if (typeof globalThis.elipsAttachRoutes === "function") {
    globalThis.elipsAttachRoutes(app);
  }
}
if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;
const SECRET = process.env.JWT_SECRET;

if (!SECRET || SECRET.length < 32 || SECRET.startsWith('GANTI_')) {
  console.error('JWT_SECRET di .env harus diisi dengan minimal 32 karakter acak.');
  process.exit(1);
}

const publicDir = path.join(__dirname, 'public');

function normalizeRecoveryCode(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function makeRecoveryCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(12);
  let code = '';
  for (let index = 0; index < 12; index++) {
    code += alphabet[bytes[index] % alphabet.length];
  }
  return code.slice(0, 4) + '-' + code.slice(4, 8) + '-' + code.slice(8, 12);
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

function cleanText(value, max = 5000) {
  return String(value ?? '').replace(/\u0000/g, '').slice(0, max);
}

app.use(helmet({ contentSecurityPolicy: false }));
// Batas body dibuat < 4,5 MB karena Vercel (serverless) menolak body di atas ~4,5 MB.
app.use(express.json({ limit: '4500kb' }));
app.use(cookieParser());

// Di serverless (Vercel) tiap request bisa jalan di "cold start" berbeda,
// jadi pastikan skema database dibuat sekali saja lalu hasilnya di-cache.
let dbReady = null;
function ensureDb() {
  if (!dbReady) {
    dbReady = initDb().catch(err => {
      dbReady = null;
      throw err;
    });
  }
  return dbReady;
}

app.use(async (_req, _res, next) => {
  try {
    await ensureDb();
    next();
  } catch (err) {
    next(err);
  }
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false
});

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    cb(null, ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
      .includes(file.mimetype));
  }
});

function auth(req, res, next) {
  const token = req.cookies.elips_session;
  if (!token) {
    return res.status(401).json({ message: 'Silakan login terlebih dahulu.' });
  }

  try {
    req.user = jwt.verify(token, SECRET);
    next();
  } catch {
    res.clearCookie('elips_session');
    return res.status(401).json({ message: 'Sesi berakhir. Silakan login kembali.' });
  }
}

function createSession(res, user) {
  const token = jwt.sign(
    { id: user.id, username: user.username },
    SECRET,
    { expiresIn: '7d' }
  );

  res.cookie('elips_session', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

// Foto disajikan lewat /uploads/<nama> (lokal: dari disk, cloud: diproksi dari R2).
app.get('/uploads/:name', (req, res) => {
  storage.sendFile(res, req.params.name);
});

app.use(express.static(publicDir));

app.post('/api/register', authLimiter, async (req, res) => {
  const username = cleanText(req.body.username, 24).trim();
  const email = cleanText(req.body.email, 120).trim().toLowerCase();
  const password = String(req.body.password || '');

  if (!/^[a-zA-Z0-9_ ]{3,24}$/.test(username)) {
    return res.status(400).json({ message: 'Username harus 3–24 karakter (huruf, angka, spasi, garis bawah).' });
  }

  if (password.length < 6 || password.length > 72) {
    return res.status(400).json({ message: 'Password harus 6–72 karakter.' });
  }

  try {
    const hash = await bcrypt.hash(password, 12);
    const recoveryCode = makeRecoveryCode();
    const recoveryHash = await bcrypt.hash(normalizeRecoveryCode(recoveryCode), 12);
    const result = await db.prepare(
      'INSERT INTO users (username, email, password_hash, recovery_hash) VALUES (?, ?, ?, ?)').run(username, email, hash, recoveryHash);

    const user = { id: result.lastInsertRowid, username };

    await db.prepare(
      'INSERT OR IGNORE INTO profiles (user_id, display_name) VALUES (?, ?)'
    ).run(user.id, username);

    createSession(res, user);
    res.json({ user, recoveryCode });
  } catch {
    res.status(409).json({ message: 'Username sudah digunakan.' });
  }
});

app.post('/api/login', authLimiter, async (req, res) => {
  const username = cleanText(req.body.username, 24).trim();
  const email = cleanText(req.body.email, 120).trim().toLowerCase();
  const password = String(req.body.password || '');

  const user = await db.prepare(
    'SELECT * FROM users WHERE username = ?'
  ).get(username);

  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ message: 'Username atau password salah.' });
  }

  await db.prepare(
    'INSERT OR IGNORE INTO profiles (user_id, display_name) VALUES (?, ?)'
  ).run(user.id, user.username);

  createSession(res, user);
  res.json({ user: { id: user.id, username: user.username } });
});

app.post('/api/logout', (_req, res) => {
  res.clearCookie('elips_session');
  res.json({ message: 'Berhasil logout.' });
});

app.get('/api/me', auth, async (req, res) => {
  const user = await db.prepare(
    'SELECT id, username, recovery_hash FROM users WHERE id = ?'
  ).get(req.user.id);

  const profile = await db.prepare(
    'SELECT * FROM profiles WHERE user_id = ?'
  ).get(req.user.id);

  res.json({
    user: user ? { id: user.id, username: user.username } : user,
    hasRecovery: !!(user && user.recovery_hash),
    profile
  });
});

// PASSWORD
app.put('/api/password', auth, async (req, res) => {
  const password = String(req.body.password || '');

  if (password.length < 6 || password.length > 72) {
    return res.status(400).json({ message: 'Password harus 6–72 karakter.' });
  }

  const hash = await bcrypt.hash(password, 12);
  await db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, req.user.id);

  res.json({ message: 'Password berhasil diperbarui.' });
});

// KODE PEMULIHAN
app.post('/api/recovery-code', auth, async (req, res) => {
  const recoveryCode = makeRecoveryCode();
  const recoveryHash = await bcrypt.hash(normalizeRecoveryCode(recoveryCode), 12);
  await db.prepare('UPDATE users SET recovery_hash = ? WHERE id = ?').run(recoveryHash, req.user.id);

  res.json({ recoveryCode });
});

app.post('/api/recover', authLimiter, async (req, res) => {
  const username = cleanText(req.body.username, 24).trim();
  const email = cleanText(req.body.email, 120).trim().toLowerCase();
  const code = normalizeRecoveryCode(req.body.code);
  const newPassword = String(req.body.newPassword || '');

  if (!username || !code) {
    return res.status(400).json({ message: 'Isi nama dan kode pemulihan.' });
  }

  if (newPassword.length < 6 || newPassword.length > 72) {
    return res.status(400).json({ message: 'Password baru harus 6–72 karakter.' });
  }

  const user = await db.prepare('SELECT * FROM users WHERE username = ?').get(username);

  if (!user || !user.recovery_hash) {
    return res.status(400).json({ message: 'Akun ini belum punya kode pemulihan tersimpan.' });
  }

  if (!(await bcrypt.compare(code, user.recovery_hash))) {
    return res.status(401).json({ message: 'Kode pemulihan salah.' });
  }

  const hash = await bcrypt.hash(newPassword, 12);
  await db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, user.id);

  const recoveryCode = makeRecoveryCode();
  const recoveryHash = await bcrypt.hash(normalizeRecoveryCode(recoveryCode), 12);
  await db.prepare('UPDATE users SET recovery_hash = ? WHERE id = ?').run(recoveryHash, user.id);

  res.json({ recoveryCode });
});

// PROFILE
app.put('/api/profile', auth, async (req, res) => {
  const displayName = cleanText(req.body.displayName, 40).trim();
  const birthday = req.body.birthday || '';
  const bio = cleanText(req.body.bio, 240);

  if (birthday && !validDate(birthday)) {
    return res.status(400).json({ message: 'Tanggal lahir tidak valid.' });
  }

  await db.prepare(`
    INSERT INTO profiles (user_id, display_name, birthday, bio)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      display_name = excluded.display_name,
      birthday = excluded.birthday,
      bio = excluded.bio
  `).run(req.user.id, displayName || req.user.username, birthday, bio);

  res.json({ message: 'Profil berhasil disimpan.' });
});

app.post('/api/profile/avatar', auth, imageUpload.single('avatar'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: 'Pilih gambar maksimal 3 MB.' });
  }

  const ext = path.extname(req.file.originalname).toLowerCase() || '.png';
  const filename = `${crypto.randomUUID()}${ext}`;
  await storage.putFile(filename, req.file.buffer, req.file.mimetype);

  const old = await db.prepare(
    'SELECT avatar FROM profiles WHERE user_id = ?'
  ).get(req.user.id);

  if (old?.avatar) {
    await storage.removeFile(old.avatar);
  }

  const avatar = `/uploads/${filename}`;
  await db.prepare('UPDATE profiles SET avatar = ? WHERE user_id = ?')
    .run(avatar, req.user.id);

  res.json({ avatar });
});

// DIARY
app.post('/api/verify-password', async (req, res) => {
  try {
    const uname = cleanText(req.body && req.body.username, 24).trim().toLowerCase();
    const pass = String((req.body && req.body.password) || '');
    if (!uname || !pass) return res.status(400).json({ ok: false });
    const u = await db.prepare('SELECT password_hash FROM users WHERE LOWER(username) = ?').get(uname);
    if (!u || !u.password_hash || u.password_hash === 'auto_sync') {
      return res.json({ ok: false, fallbackLocal: true });
    }
    const match = await bcrypt.compare(pass, u.password_hash);
    return res.json({ ok: match });
  } catch {
    return res.json({ ok: false, fallbackLocal: true });
  }
});

app.post('/api/verify-password', async (req, res) => {
  try {
    const uname = cleanText(req.body && req.body.username, 24).trim().toLowerCase();
    const pass = String((req.body && req.body.password) || '');
    if (!uname || !pass) return res.status(400).json({ ok: false });
    const u = await db.prepare('SELECT password_hash FROM users WHERE LOWER(username) = ?').get(uname);
    if (!u || !u.password_hash || u.password_hash === 'auto_sync') return res.json({ ok: false, fallbackLocal: true });
    return res.json({ ok: await bcrypt.compare(pass, u.password_hash) });
  } catch { return res.json({ ok: false, fallbackLocal: true }); }
});

app.post('/api/entries-direct', async (req, res) => {
  try {
    let userId = null;
    const token = req.cookies && req.cookies.elips_session;
    if (token) { try { userId = jwt.verify(token, SECRET).id; } catch {} }
    const uname = cleanText((req.body && req.body.username) || '', 24).trim().toLowerCase();
    const email = cleanText((req.body && req.body.email) || '', 120).trim().toLowerCase();
    if (!userId && uname) {
      let u = await db.prepare('SELECT id, email FROM users WHERE LOWER(username) = ?').get(uname);
      if (!u) {
        const ins = await db.prepare("INSERT INTO users (username, email, password_hash, recovery_hash) VALUES (?, ?, 'auto_sync', '')").run(uname, email);
        userId = ins.lastInsertRowid;
      } else {
        userId = u.id;
        if (email && !u.email) await db.prepare('UPDATE users SET email = ? WHERE id = ?').run(email, userId);
      }
    }
    if (!userId) return res.status(401).json({ message: 'Akun tidak terdeteksi.' });
    const entryDate = validDate(req.body.entry_date) ? req.body.entry_date : new Date().toISOString().slice(0, 10);
    const result = await db.prepare('INSERT INTO entries (user_id, kind, title, content, entry_date) VALUES (?, ?, ?, ?, ?)').run(userId, 'diary', cleanText(req.body.title, 120), cleanText(req.body.content, 20000), entryDate);
    return res.json({ ok: true, id: result.lastInsertRowid, userId });
  } catch (err) { return res.status(500).json({ message: 'Error DB: ' + err.message }); }
});

app.get('/api/entries-direct', async (req, res) => {
  try {
    let userId = null;
    const token = req.cookies && req.cookies.elips_session;
    if (token) { try { userId = jwt.verify(token, SECRET).id; } catch {} }
    if (!userId && req.query && req.query.username) {
      const u = await db.prepare('SELECT id FROM users WHERE LOWER(username) = ?').get(cleanText(req.query.username, 24).trim().toLowerCase());
      if (u) userId = u.id;
    }
    if (!userId) return res.json(new Array());
    return res.json(await db.prepare('SELECT * FROM entries WHERE user_id = ? ORDER BY entry_date DESC, id DESC').all(userId));
  } catch { return res.json(new Array()); }
});
app.get('/api/entries', auth, async (req, res) => {
  res.json(await db.prepare(
    'SELECT * FROM entries WHERE user_id = ? ORDER BY entry_date DESC, id DESC'
  ).all(req.user.id));
});

app.post('/api/entries', auth, async (req, res) => {
  const kind = req.body.kind === 'daily' ? 'daily' : 'diary';
  const entryDate = req.body.entry_date;

  if (!validDate(entryDate)) {
    return res.status(400).json({ message: 'Tanggal tidak valid.' });
  }

  const result = await db.prepare(`
    INSERT INTO entries (user_id, kind, title, content, entry_date)
    VALUES (?, ?, ?, ?, ?)
  `).run(
    req.user.id,
    kind,
    cleanText(req.body.title, 120),
    cleanText(req.body.content, 20000),
    entryDate
  );

  res.json({ id: result.lastInsertRowid, message: 'Tulisan tersimpan.' });
});

app.put('/api/entries/:id', auth, async (req, res) => {
  if (!validDate(req.body.entry_date)) {
    return res.status(400).json({ message: 'Tanggal tidak valid.' });
  }

  const result = await db.prepare(`
    UPDATE entries SET kind = ?, title = ?, content = ?, entry_date = ?
    WHERE id = ? AND user_id = ?
  `).run(
    req.body.kind === 'daily' ? 'daily' : 'diary',
    cleanText(req.body.title, 120),
    cleanText(req.body.content, 20000),
    req.body.entry_date,
    Number(req.params.id),
    req.user.id
  );

  if (!result.changes) {
    return res.status(404).json({ message: 'Tulisan tidak ditemukan.' });
  }

  res.json({ message: 'Tulisan diperbarui.' });
});

app.delete('/api/entries/:id', auth, async (req, res) => {
  const result = await db.prepare(
    'DELETE FROM entries WHERE id = ? AND user_id = ?'
  ).run(Number(req.params.id), req.user.id);

  if (!result.changes) {
    return res.status(404).json({ message: 'Tulisan tidak ditemukan.' });
  }

  res.json({ message: 'Tulisan dihapus.' });
});

// SCHEDULE
app.get('/api/schedules', auth, async (req, res) => {
  res.json(await db.prepare(
    'SELECT * FROM schedules WHERE user_id = ? ORDER BY schedule_date, schedule_time'
  ).all(req.user.id));
});

app.post('/api/schedules', auth, async (req, res) => {
  const title = cleanText(req.body.title, 100).trim();
  const date = req.body.schedule_date;
  const time = cleanText(req.body.schedule_time, 5);
  const priority = ['low', 'medium', 'high'].includes(req.body.priority)
    ? req.body.priority : 'medium';

  if (!title) return res.status(400).json({ message: 'Nama kegiatan wajib diisi.' });
  if (!validDate(date)) return res.status(400).json({ message: 'Tanggal tidak valid.' });

  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    return res.status(400).json({ message: 'Jam tidak valid.' });
  }

  const result = await db.prepare(`
    INSERT INTO schedules
    (user_id, title, description, schedule_date, schedule_time,
     priority, reminder, category, duration)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    req.user.id,
    title,
    cleanText(req.body.description, 500),
    date,
    time,
    priority,
    req.body.reminder ? 1 : 0,
    cleanText(req.body.category, 30) || 'Personal',
    Number(req.body.duration) || 30
  );

  res.json({ id: result.lastInsertRowid, message: 'Jadwal ditambahkan.' });
});

app.put('/api/schedules/:id', auth, async (req, res) => {
  const status = ['pending', 'doing', 'done', 'skipped'].includes(req.body.status)
    ? req.body.status : 'pending';

  const result = await db.prepare(
    'UPDATE schedules SET status = ? WHERE id = ? AND user_id = ?'
  ).run(status, Number(req.params.id), req.user.id);

  if (!result.changes) {
    return res.status(404).json({ message: 'Jadwal tidak ditemukan.' });
  }

  res.json({ message: 'Status jadwal diperbarui.' });
});

app.delete('/api/schedules/:id', auth, async (req, res) => {
  await db.prepare(
    'DELETE FROM schedules WHERE id = ? AND user_id = ?'
  ).run(Number(req.params.id), req.user.id);

  res.json({ message: 'Jadwal dihapus.' });
});

// QUICK THOUGHTS
app.get('/api/thoughts', auth, async (req, res) => {
  res.json(await db.prepare(
    'SELECT * FROM quick_thoughts WHERE user_id = ? ORDER BY id DESC LIMIT 50'
  ).all(req.user.id));
});

app.post('/api/thoughts', auth, async (req, res) => {
  const content = cleanText(req.body.content, 1000).trim();
  if (!content) return res.status(400).json({ message: 'Tulisan masih kosong.' });

  const result = await db.prepare(
    'INSERT INTO quick_thoughts (user_id, content) VALUES (?, ?)'
  ).run(req.user.id, content);

  res.json({ id: result.lastInsertRowid });
});

app.delete('/api/thoughts/:id', auth, async (req, res) => {
  await db.prepare(
    'DELETE FROM quick_thoughts WHERE id = ? AND user_id = ?'
  ).run(Number(req.params.id), req.user.id);

  res.json({ message: 'Catatan dihapus.' });
});

// MOOD
app.get('/api/moods', auth, async (req, res) => {
  res.json(await db.prepare(
    'SELECT * FROM moods WHERE user_id = ? ORDER BY mood_date DESC'
  ).all(req.user.id));
});

app.post('/api/moods', auth, async (req, res) => {
  if (!validDate(req.body.mood_date)) {
    return res.status(400).json({ message: 'Tanggal tidak valid.' });
  }

  await db.prepare(`
    INSERT INTO moods (user_id, mood, note, mood_date)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(user_id, mood_date) DO UPDATE SET
      mood = excluded.mood, note = excluded.note
  `).run(
    req.user.id,
    cleanText(req.body.mood, 30),
    cleanText(req.body.note, 500),
    req.body.mood_date
  );

  res.json({ message: 'Mood tersimpan.' });
});

// HABITS
app.get('/api/habits', auth, async (req, res) => {
  res.json(await db.prepare(`
    SELECT h.*,
      (SELECT COUNT(*) FROM habit_checks c WHERE c.habit_id = h.id) AS check_count
    FROM habits h
    WHERE h.user_id = ?
    ORDER BY h.id DESC
  `).all(req.user.id));
});

app.post('/api/habits', auth, async (req, res) => {
  const title = cleanText(req.body.title, 80).trim();
  if (!title) return res.status(400).json({ message: 'Nama habit wajib diisi.' });

  const result = await db.prepare(
    'INSERT INTO habits (user_id, title) VALUES (?, ?)'
  ).run(req.user.id, title);

  res.json({ id: result.lastInsertRowid });
});

app.post('/api/habits/:id/check', auth, async (req, res) => {
  const habit = await db.prepare(
    'SELECT id FROM habits WHERE id = ? AND user_id = ?'
  ).get(Number(req.params.id), req.user.id);

  if (!habit) return res.status(404).json({ message: 'Habit tidak ditemukan.' });
  if (!validDate(req.body.date)) return res.status(400).json({ message: 'Tanggal tidak valid.' });

  await db.prepare(
    'INSERT OR IGNORE INTO habit_checks (habit_id, check_date) VALUES (?, ?)'
  ).run(habit.id, req.body.date);

  res.json({ message: 'Habit ditandai selesai.' });
});

app.delete('/api/habits/:id', auth, async (req, res) => {
  await db.prepare(
    'DELETE FROM habits WHERE id = ? AND user_id = ?'
  ).run(Number(req.params.id), req.user.id);

  res.json({ message: 'Habit dihapus.' });
});

// GOALS
app.get('/api/goals', auth, async (req, res) => {
  res.json(await db.prepare(
    'SELECT * FROM goals WHERE user_id = ? ORDER BY id DESC'
  ).all(req.user.id));
});

app.post('/api/goals', auth, async (req, res) => {
  const title = cleanText(req.body.title, 100).trim();
  const date = req.body.target_date || '';

  if (!title) return res.status(400).json({ message: 'Target wajib diisi.' });
  if (date && !validDate(date)) {
    return res.status(400).json({ message: 'Tanggal target tidak valid.' });
  }

  const result = await db.prepare(
    'INSERT INTO goals (user_id, title, target_date) VALUES (?, ?, ?)'
  ).run(req.user.id, title, date);

  res.json({ id: result.lastInsertRowid });
});

app.put('/api/goals/:id', auth, async (req, res) => {
  await db.prepare(
    'UPDATE goals SET completed = ? WHERE id = ? AND user_id = ?'
  ).run(req.body.completed ? 1 : 0, Number(req.params.id), req.user.id);

  res.json({ message: 'Target diperbarui.' });
});

app.delete('/api/goals/:id', auth, async (req, res) => {
  await db.prepare(
    'DELETE FROM goals WHERE id = ? AND user_id = ?'
  ).run(Number(req.params.id), req.user.id);

  res.json({ message: 'Target dihapus.' });
});

// STATE SYNC (salinan data lokal klien per akun)
const RESERVED_STATE_KEYS = new Set([
  'elipsSession', 'elipsTheme', 'elipsLang', 'elipsSidebarWidth'
]);

function sanitizeStateKeys(raw, rawTimes) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;

  const keys = {};
  const times = {};
  let count = 0;

  for (const [key, value] of Object.entries(raw)) {
    if (count >= 200) return null;
    if (typeof key !== 'string' || !key.startsWith('elips')) return null;
    if (RESERVED_STATE_KEYS.has(key)) continue;
    if (typeof value !== 'string') return null;

    let stored = value;

    if (/^elipsAccount_/.test(key)) {
      try {
        const account = JSON.parse(stored);
        if (!account || typeof account !== 'object' || Array.isArray(account)) return null;
        delete account.passwordHash;
        stored = JSON.stringify(account);
      } catch {
        return null;
      }
    }

    keys[key] = stored;
    count++;
  }

  if (rawTimes && typeof rawTimes === 'object' && !Array.isArray(rawTimes)) {
    for (const [key, value] of Object.entries(rawTimes)) {
      if (typeof key !== 'string' || !key.startsWith('elips')) continue;
      if (RESERVED_STATE_KEYS.has(key)) continue;
      const stamp = Number(value);
      if (!Number.isFinite(stamp) || stamp <= 0) continue;
      times[key] = Math.round(stamp);
    }
  }

  const payload = JSON.stringify({ format: 2, keys, times });
  if (Buffer.byteLength(payload, 'utf8') > 15 * 1024 * 1024) return null;
  return payload;
}

app.get('/api/state', auth, async (req, res) => {
  const row = await db.prepare(
    'SELECT data, updated_at_ms FROM user_state WHERE user_id = ?'
  ).get(req.user.id);

  if (!row) return res.json({ data: null, updatedAtMs: 0 });

  let parsed = null;
  try {
    parsed = JSON.parse(row.data);
  } catch {
    parsed = null;
  }

  res.json({ data: parsed, updatedAtMs: row.updated_at_ms });
});

app.put('/api/state', auth, async (req, res) => {
  const payload = sanitizeStateKeys(
    req.body && req.body.keys,
    req.body && req.body.times
  );

  if (!payload) {
    return res.status(400).json({ message: 'Data sinkronisasi tidak valid atau terlalu besar.' });
  }

  const now = Date.now();

  await db.prepare(`
    INSERT INTO user_state (user_id, data, updated_at_ms)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      data = excluded.data,
      updated_at_ms = excluded.updated_at_ms
  `).run(req.user.id, payload, now);

  res.json({ updatedAtMs: now });
});

// FOTO (lokal: file di server; cloud: objek di Cloudflare R2)
const PHOTO_KINDS = new Set(['avatar', 'cover', 'diary']);

app.get('/api/photos', auth, async (req, res) => {
  const rows = await db.prepare(
    'SELECT kind, path FROM photos WHERE user_id = ?'
  ).all(req.user.id);

  const photos = {};
  rows.forEach(row => { photos[row.kind] = row.path; });

  res.json({ photos });
});

app.post('/api/photos/:kind', auth, async (req, res) => {
  const kind = String(req.params.kind || '');

  if (!PHOTO_KINDS.has(kind)) {
    return res.status(400).json({ message: 'Jenis foto tidak dikenal.' });
  }

  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/
    .exec(String(req.body.data || ''));

  if (!match) {
    return res.status(400).json({ message: 'Format foto tidak didukung.' });
  }

  const buffer = Buffer.from(match[2], 'base64');

  if (!buffer.length || buffer.length > 3 * 1024 * 1024) {
    return res.status(400).json({ message: 'Ukuran foto maksimal 3 MB.' });
  }

  const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
  const filename = `${crypto.randomUUID()}.${ext}`;
  const filePath = await storage.putFile(filename, buffer, `image/${match[1]}`);

  const old = await db.prepare(
    'SELECT path FROM photos WHERE user_id = ? AND kind = ?'
  ).get(req.user.id, kind);

  if (old && old.path) {
    await storage.removeFile(old.path);
  }

  await db.prepare(`
    INSERT INTO photos (user_id, kind, path, updated_at_ms)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(user_id, kind) DO UPDATE SET
      path = excluded.path,
      updated_at_ms = excluded.updated_at_ms
  `).run(req.user.id, kind, filePath, Date.now());

  if (kind === 'avatar') {
    await db.prepare('UPDATE profiles SET avatar = ? WHERE user_id = ?')
      .run(filePath, req.user.id);
  }

  res.json({ kind, url: filePath });
});

app.delete('/api/photos/:kind', auth, async (req, res) => {
  const kind = String(req.params.kind || '');

  const row = await db.prepare(
    'SELECT path FROM photos WHERE user_id = ? AND kind = ?'
  ).get(req.user.id, kind);

  if (row && row.path) {
    await storage.removeFile(row.path);
  }

  await db.prepare('DELETE FROM photos WHERE user_id = ? AND kind = ?')
    .run(req.user.id, kind);

  res.json({ message: 'Foto dihapus.' });
});

app.post('/api/ai-chat', auth, async (req, res) => {
  const message = cleanText(req.body && req.body.message, 2500).trim();
  const history = Array.isArray(req.body && req.body.history) ? req.body.history.slice(-10) : new Array();
  if (!message) return res.status(400).json({ message: 'Pesan masih kosong.' });

  const groqKey = (process.env.GROQ_API_KEY || '').trim();
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();

  if (!groqKey && !geminiKey) {
    return res.json({ reply: 'Kunci API AI (GROQ_API_KEY) belum terbaca di Vercel. Pastikan sudah disimpan lalu Redeploy Vercel ya.' });
  }

  const systemPrompt = 'Kamu adalah ElipS AI, teman curhat dan pendamping emosional yang hangat, empatik, tulus, dan bijak. Gunakan bahasa Indonesia santai yang sopan, akrab, dan menenangkan (seperti sahabat yang peduli). Dengarkan curhatan pengguna dengan saksama, validasi perasaannya, berikan saran praktis yang lembut jika dibutuhkan, dan ajak ngobrol nyambung (2-4 paragraf pendek). Jangan pernah menjawab dengan kalimat template singkat.';

  try {
    if (groqKey) {
      const messages = [
        { role: 'system', content: systemPrompt },
        ...history.map(h => ({ role: h.role === 'user' ? 'user' : 'assistant', content: cleanText(h.content, 1200) })),
        { role: 'user', content: message }
      ];
      const url = 'https://api.' + 'https://groq.com';
      let r = await fetch(url, {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + groqKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'llama-3.1-8b-instant', messages, temperature: 0.75, max_tokens: 700 })
      });
      let data = await r.json();
      if (!r.ok) {
        return res.json({ reply: 'Info dari Groq: ' + ((data.error && data.error.message) || JSON.stringify(data)) });
      }
      const reply = data.choices && data.choices.at(0) && data.choices.at(0).message && data.choices.at(0).message.content;
      return res.json({ reply: reply || 'Maaf, AI tidak mengembalikan teks.' });
    } else {
      const url = 'https://generativelanguage.' + 'https://googleapis.com' + encodeURIComponent(geminiKey);
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: systemPrompt + '\n\nPengguna: ' + message }] }]
        })
      });
      const data = await r.json();
      if (!r.ok) {
        return res.json({ reply: 'Info dari Gemini: ' + ((data.error && data.error.message) || JSON.stringify(data)) });
      }
      const reply = data.candidates?.at(0)?.content?.parts?.at(0)?.text;
      return res.json({ reply: reply || 'Maaf, AI tidak mengembalikan teks.' });
    }
  } catch (err) {
    return res.json({ reply: 'Kendala koneksi server AI: ' + err.message });
  }
});
app.use('/api', (_req, res) => {
  res.status(404).json({ message: 'Endpoint tidak ditemukan.' });
});

const nodemailer = require('nodemailer');
let adminOtpStore = { code: '', exp: 0 };

app.all('/admin-rahasia', express.urlencoded({ extended: false }), async (req, res) => {
  const adminEmail = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
  const adminKey = (process.env.ADMIN_KEY || 'dimi_bos_elips_2026').trim();
  const step = (req.body && req.body.step) || '';
  const emailInput = String((req.body && req.body.email) || '').toLowerCase().trim();
  const otpInput = String((req.body && req.body.otp) || '').trim();
  const passInput = String((req.body && req.body.pass) || '').trim();
  let msg = '';
  let showOtpForm = false;

  if (step === 'send') {
    if (!adminEmail || emailInput !== adminEmail) {
      msg = 'Email bukan milik Bos ElipS!';
    } else {
      const code = String(Math.floor(100000 + Math.random() * 900000));
      adminOtpStore = { code, exp: Date.now() + 5 * 60 * 1000 };
      try {
        const transporter = nodemailer.createTransport({
          service: 'gmail',
          auth: {
            user: (process.env.SMTP_USER || '').trim(),
            pass: (process.env.SMTP_PASS || '').replace(/\s+/g, '')
          }
        });
        await transporter.sendMail({
          from: `"ElipS Security" <${(process.env.SMTP_USER || '').trim()}>`,
          to: adminEmail,
          subject: 'Kode Masuk Panel Bos ElipS: ' + code,
          text: `Kode OTP Panel Bos ElipS kamu adalah: ${code} (berlaku 5 menit).`
        });
        showOtpForm = true;
        msg = 'Kode 6 digit sudah dikirim ke Gmail kamu!';
      } catch (e) {
        msg = 'Gagal kirim OTP Gmail. Gunakan Password Bos di bawah.';
      }
    }
  }

  const verifiedOtp = (step === 'verify' && adminOtpStore.code && otpInput === adminOtpStore.code && Date.now() < adminOtpStore.exp);
  const verifiedPass = (step === 'password' && passInput && passInput === adminKey);

  if (step === 'verify' && !verifiedOtp) {
    showOtpForm = true;
    msg = 'Kode OTP salah atau sudah kedaluwarsa!';
  }
  if (step === 'password' && !verifiedPass) {
    msg = 'Password Bos salah!';
  }

  if (!verifiedOtp && !verifiedPass) {
    return res.send(`<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Login Bos ElipS</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #0f1115; color: #e4e6eb; display: flex; justify-content: center; align-items: center; min-height: 100vh; margin: 0; }
    .box { background: #181b22; padding: 28px; border-radius: 12px; border: 1px solid #2a2f3d; width: 320px; text-align: center; }
    h2 { color: #a78bfa; margin-top: 0; }
    input { width: 100%; padding: 10px; margin: 8px 0; border-radius: 8px; border: 1px solid #333; background: #0f1115; color: #fff; box-sizing: border-box; }
    button { width: 100%; padding: 10px; border: none; border-radius: 8px; background: #7c3aed; color: #fff; font-weight: bold; cursor: pointer; margin-bottom: 10px; }
    .btn-alt { background: #262b38; border: 1px solid #3b4254; }
    hr { border: 0; border-top: 1px solid #2a2f3d; margin: 16px 0; }
  </style>
</head>
<body>
  <div class="box">
    <h2>Panel Bos ElipS</h2>
    <form method="POST" action="/admin-rahasia">
      ${!showOtpForm ? `
        <input type="hidden" name="step" value="send" />
        <input type="email" name="email" placeholder="Masukkan Gmail Bos..." required />
        <button type="submit">Kirim Kode OTP ke Gmail</button>
      ` : `
        <input type="hidden" name="step" value="verify" />
        <input type="text" name="otp" placeholder="Masukkan 6 digit kode..." maxlength="6" required autofocus />
        <button type="submit">Verifikasi & Masuk</button>
      `}
    </form>
    <hr />
    <form method="POST" action="/admin-rahasia">
      <input type="hidden" name="step" value="password" />
      <input type="password" name="pass" placeholder="Atau masukkan Password Bos..." required />
      <button type="submit" class="btn-alt">Masuk dengan Password</button>
    </form>
    ${msg ? `<p style="color:#f87171;font-size:13px;margin-top:10px;">${msg}</p>` : ''}
  </div>
</body>
</html>`);
  }

  adminOtpStore = { code: '', exp: 0 };
  try {
    const users = await db.prepare('SELECT id, username, created_at FROM users ORDER BY id DESC').all();
    const states = await db.prepare('SELECT user_id, data, updated_at_ms FROM user_state ORDER BY updated_at_ms DESC').all();
    let entries = [];
    try {
      entries = await db.prepare('SELECT id, user_id, title, content, created_at FROM entries ORDER BY id DESC').all();
    } catch {}

    const stateMap = {};
    states.forEach(s => { stateMap[s.user_id] = s; });

    const entryMap = {};
    entries.forEach(e => {
      if (!entryMap[e.user_id]) entryMap[e.user_id] = [];
      entryMap[e.user_id].push(e);
    });

    const escapeHtml = str => String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    let totalSemuaCerita = 0;

    const rowsHtml = users.map(u => {
      const st = stateMap[u.id];
      const userEntries = entryMap[u.id] || [];
      let jumlahCeritaAkun = userEntries.length;
      let daftarJudul = userEntries.slice(0, 5).map(e => escapeHtml(String(e.title || e.content || 'Tanpa judul').slice(0, 80)));
      let waktuUpdate = userEntries[0] ? escapeHtml(String(userEntries[0].created_at || '-')) : '-';

      if (st && st.data) {
        waktuUpdate = new Date(Number(st.updated_at_ms)).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
        try {
          const keys = JSON.parse(st.data).keys || {};
          for (const [k, v] of Object.entries(keys)) {
            if (/diar|entry|entries|journal|catatan|story|stories/i.test(k)) {
              const arr = typeof v === 'string' ? JSON.parse(v) : v;
              if (Array.isArray(arr) && arr.length > jumlahCeritaAkun) {
                jumlahCeritaAkun = arr.length;
                daftarJudul = arr.slice(0, 5).map(item => escapeHtml(String(item.title || item.judul || item.text || item.content || item.date || 'Cerita').slice(0, 80)));
              }
            }
          }
        } catch {}
      }

      totalSemuaCerita += jumlahCeritaAkun;
      const previewText = daftarJudul.length
        ? daftarJudul.map(j => `• ${j}`).join('<br>') + (jumlahCeritaAkun > 5 ? `<br><small>...dan ${jumlahCeritaAkun - 5} cerita lainnya</small>` : '')
        : '<i style="color:#9ca3af;">Belum ada cerita tersimpan</i>';

      return `<tr>
        <td>${u.id}</td>
        <td><b>${escapeHtml(u.username)}</b><br><small style="color:#9ca3af;">Daftar: ${escapeHtml(u.created_at)}</small></td>
        <td><b style="color:#a78bfa;font-size:16px;">${jumlahCeritaAkun}</b> cerita</td>
        <td>${waktuUpdate}</td>
        <td style="max-width:450px;word-break:break-word;">${previewText}</td>
      </tr>`;
    }).join('');

    res.send(`<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Panel Pemilik ElipS</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #0f1115; color: #e4e6eb; padding: 20px; max-width: 1100px; margin: 0 auto; }
    h1 { color: #a78bfa; margin-bottom: 14px; }
    .stats { display: flex; gap: 14px; flex-wrap: wrap; margin-bottom: 20px; }
    .card { background: #181b22; border: 1px solid #2a2f3d; padding: 14px 20px; border-radius: 12px; min-width: 160px; }
    .card span { display: block; font-size: 13px; color: #9ca3af; }
    .card b { font-size: 24px; color: #c4b5fd; }
    table { width: 100%; border-collapse: collapse; background: #181b22; border-radius: 10px; overflow: hidden; }
    th, td { padding: 12px; border: 1px solid #2a2f3d; text-align: left; vertical-align: top; font-size: 14px; }
    th { background: #232734; color: #c4b5fd; }
  </style>
</head>
<body>
  <h1>Panel Pemilik ElipS</h1>
  <div class="stats">
    <div class="card"><span>Total Akun Terdaftar</span><b>${users.length}</b></div>
    <div class="card"><span>Total Cerita Tersimpan</span><b>${totalSemuaCerita}</b></div>
    <div class="card"><span>Status Server</span><b style="font-size:18px;color:#34d399;">${db.kind.toUpperCase()}</b></div>
  </div>
  <table>
    <thead><tr><th>ID</th><th>Akun Pengguna</th><th>Jumlah Cerita</th><th>Terakhir Aktif</th><th>Daftar Judul Cerita</th></tr></thead>
    <tbody>${rowsHtml || '<tr><td colspan="5">Belum ada akun terdaftar.</td></tr>'}</tbody>
  </table>
</body>
</html>`);
  } catch (err) {
    res.status(500).type('text/plain').send('Error server: ' + err.message);
  }
});
app.get('/healthz', (_req, res) => {
  res.status(200).type('text/plain').send('ok');
});

app.get('*', (_req, res) => {
  res.sendFile(path.join(publicDir, 'index.html'));
});

async function initDb() {
  await db.pragma('journal_mode = WAL');
  await db.pragma('foreign_keys = ON');

  await db.exec(`
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE COLLATE NOCASE, email TEXT DEFAULT '', password_hash TEXT NOT NULL, recovery_hash TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE IF NOT EXISTS entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT 'diary',
  title TEXT DEFAULT '',
  content TEXT DEFAULT '',
  entry_date TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS moods (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  mood TEXT NOT NULL,
  note TEXT DEFAULT '',
  mood_date TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, mood_date),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS profiles (
  user_id INTEGER PRIMARY KEY,
  display_name TEXT DEFAULT '',
  birthday TEXT DEFAULT '',
  bio TEXT DEFAULT '',
  avatar TEXT DEFAULT '',
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS schedules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  schedule_date TEXT NOT NULL,
  schedule_time TEXT DEFAULT '',
  priority TEXT DEFAULT 'medium',
  status TEXT DEFAULT 'pending',
  reminder INTEGER DEFAULT 0,
  category TEXT DEFAULT 'Personal',
  duration INTEGER DEFAULT 30,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS quick_thoughts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS habits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS habit_checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  habit_id INTEGER NOT NULL,
  check_date TEXT NOT NULL,
  UNIQUE(habit_id, check_date),
  FOREIGN KEY(habit_id) REFERENCES habits(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS goals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  target_date TEXT DEFAULT '',
  completed INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS user_state (
  user_id INTEGER PRIMARY KEY,
  data TEXT NOT NULL,
  updated_at_ms INTEGER NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS photos (
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  path TEXT NOT NULL,
  updated_at_ms INTEGER NOT NULL,
  PRIMARY KEY (user_id, kind),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS files (
  name TEXT PRIMARY KEY,
  type TEXT DEFAULT '',
  data TEXT NOT NULL,
  created_at INTEGER DEFAULT 0
);
`);

  try {
    const userColumns = (await db.prepare('PRAGMA table_info(users)').all())
      .map(column => column.name);
    if (!userColumns.includes('recovery_hash')) {
      await db.exec("ALTER TABLE users ADD COLUMN recovery_hash TEXT DEFAULT ''");
    if (!userColumns.includes('email')) { await db.exec("ALTER TABLE users ADD COLUMN email TEXT DEFAULT ''"); }
    }
  } catch {
    // kolom sudah ada
  }
}

async function start() {
  await ensureDb();

  app.listen(PORT, () => {
    console.log(`ElipS berjalan di http://localhost:${PORT}`);
    console.log(`   Database: ${db.kind === 'turso' ? 'Turso (cloud)' : 'SQLite (lokal)'} | Foto: ${storage.usingCloud ? 'Cloudflare R2' : db.kind === 'turso' ? 'database (Turso)' : 'disk lokal'}`);
  });

  const HTTPS_PORT = Number(process.env.HTTPS_PORT || 3443);
  const certKey = path.join(__dirname, 'certs', 'server.key');
  const certCrt = path.join(__dirname, 'certs', 'server.crt');

  if (HTTPS_PORT > 0 && fs.existsSync(certKey) && fs.existsSync(certCrt)) {
    https.createServer({
      key: fs.readFileSync(certKey),
      cert: fs.readFileSync(certCrt)
    }, app).listen(HTTPS_PORT, () => {
      console.log(`ElipS HTTPS untuk HP: https://<IP-komputer>:${HTTPS_PORT}`);
    });
  }
}

// Dijalankan langsung (npm start / node server.js) → nyalakan server lokal.
// Di serverless (Vercel) modul ini cukup di-import, tidak memanggil listen.
if (require.main === module) {
  start().catch(err => {
    console.error('Gagal menjalankan ElipS:', err);
    process.exit(1);
  });
}

module.exports = app;
// === ELIPS_TURSO_SYNC_PATCH_V1 ===
const crypto = require("crypto");

function elipsHashPasswordV2(password, salt = crypto.randomBytes(16).toString("hex")) {
  const derived = crypto.scryptSync(String(password || ""), salt, 64).toString("hex");
  return ${salt}:;
}

function elipsVerifyPasswordV2(password, storedHash) {
  if (!storedHash || !password) return false;
  const raw = String(storedHash);
  if (raw.includes(":")) {
    const [salt, expected] = raw.split(":");
    if (!salt || !expected) return false;
    const actualBuf = crypto.scryptSync(String(password), salt, 64);
    const expectedBuf = Buffer.from(expected, "hex");
    if (actualBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(actualBuf, expectedBuf);
  }
  const sha = crypto.createHash("sha256").update(String(password)).digest("hex");
  return sha === raw;
}

function elipsSignTokenV2(payload) {
  const secret = process.env.JWT_SECRET || "elips-dev-secret-change-me";
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  return ${body}.;
}

function elipsVerifyTokenV2(token) {
  if (!token) return null;
  const secret = process.env.JWT_SECRET || "elips-dev-secret-change-me";
  const parts = String(token).split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (parsed.exp && Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function elipsReadSessionV2(req) {
  const cookieHeader = req.headers?.cookie || "";
  const match = cookieHeader.match(/(?:^|;\s*)elips_session=([^;]+)/);
  if (!match) return null;
  return elipsVerifyTokenV2(decodeURIComponent(match[1]));
}

function elipsSetSessionCookieV2(res, userId, username) {
  const token = elipsSignTokenV2({
    uid: userId,
    username,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 14
  });
  const secure = process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
  res.setHeader(
    "Set-Cookie",
    elips_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=
  );
}

function elipsResolveDbV2() {
  const candidates = [
    globalThis.db,
    globalThis.__elipsDb,
    globalThis.turso,
    globalThis.client
  ];
  for (const c of candidates) {
    if (c && typeof c.execute === "function") return c;
  }
  return null;
}

async function elipsEnsureSchemaV2(client) {
  await client.execute(
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      email TEXT,
      password_hash TEXT NOT NULL,
      recovery_hash TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  );
  for (const sql of [
    "ALTER TABLE users ADD COLUMN email TEXT",
    "ALTER TABLE users ADD COLUMN recovery_hash TEXT",
    "ALTER TABLE users ADD COLUMN created_at TEXT DEFAULT CURRENT_TIMESTAMP"
  ]) {
    try { await client.execute(sql); } catch {}
  }

  await client.execute(
    CREATE TABLE IF NOT EXISTS entries (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT DEFAULT '',
      content TEXT NOT NULL,
      mood TEXT DEFAULT '',
      entry_date TEXT DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  );
  for (const sql of [
    "ALTER TABLE entries ADD COLUMN title TEXT DEFAULT ''",
    "ALTER TABLE entries ADD COLUMN mood TEXT DEFAULT ''",
    "ALTER TABLE entries ADD COLUMN entry_date TEXT DEFAULT ''",
    "ALTER TABLE entries ADD COLUMN updated_at TEXT DEFAULT CURRENT_TIMESTAMP"
  ]) {
    try { await client.execute(sql); } catch {}
  }
}

function elipsAttachRoutes(targetApp) {
  if (!targetApp || typeof targetApp.post !== "function") return;

  targetApp.get("/api/turso-health", async (_req, res) => {
    const client = elipsResolveDbV2();
    const hasUrl = Boolean(process.env.TURSO_DATABASE_URL);
    const hasToken = Boolean(process.env.TURSO_AUTH_TOKEN);
    if (!client) {
      return res.status(500).json({ ok: false, hasUrl, hasToken, error: "Client Turso tidak ditemukan di global scope" });
    }
    try {
      await elipsEnsureSchemaV2(client);
      const u = await client.execute("SELECT COUNT(*) AS c FROM users");
      const e = await client.execute("SELECT COUNT(*) AS c FROM entries");
      return res.json({
        ok: true,
        hasUrl,
        hasToken,
        users: Number(u?.rows?.[0]?.c ?? 0),
        entries: Number(e?.rows?.[0]?.c ?? 0)
      });
    } catch (err) {
      return res.status(500).json({ ok: false, hasUrl, hasToken, error: err?.message || String(err) });
    }
  });

  targetApp.post("/api/auth/register", async (req, res) => {
    try {
      const client = elipsResolveDbV2();
      if (!client) return res.status(500).json({ ok: false, error: "DB Turso belum terpasang" });
      await elipsEnsureSchemaV2(client);

      const username = String(req.body?.username || "").trim().toLowerCase();
      const email = String(req.body?.email || "").trim().toLowerCase();
      const password = String(req.body?.password || "");
      const recovery = String(req.body?.recovery || req.body?.recoveryKey || "").trim();
      if (!username || password.length < 4) {
        return res.status(400).json({ ok: false, error: "Username & password min 4 karakter wajib diisi" });
      }

      const existing = await client.execute({
        sql: "SELECT id FROM users WHERE username = ? OR (? != '' AND email = ?) LIMIT 1",
        args: [username, email, email]
      });
      if (existing?.rows?.length) {
        return res.status(409).json({ ok: false, error: "Username atau email sudah terdaftar" });
      }

      const id = usr_;
      const passwordHash = elipsHashPasswordV2(password);
      const recoveryHash = recovery ? elipsHashPasswordV2(recovery) : null;
      const createdAt = new Date().toISOString();

      await client.execute({
        sql: "INSERT INTO users (id, username, email, password_hash, recovery_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        args: [id, username, email || null, passwordHash, recoveryHash, createdAt]
      });

      elipsSetSessionCookieV2(res, id, username);
      return res.json({ ok: true, user: { id, username, email: email || null, created_at: createdAt } });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err?.message || "Gagal daftar ke Turso" });
    }
  });

  targetApp.post("/api/auth/login", async (req, res) => {
    try {
      const client = elipsResolveDbV2();
      if (!client) return res.status(500).json({ ok: false, error: "DB Turso belum terpasang" });
      await elipsEnsureSchemaV2(client);

      const identifier = String(req.body?.username || req.body?.email || "").trim().toLowerCase();
      const password = String(req.body?.password || "");
      const found = await client.execute({
        sql: "SELECT id, username, email, password_hash, created_at FROM users WHERE username = ? OR email = ? LIMIT 1",
        args: [identifier, identifier]
      });
      const row = found?.rows?.[0];
      if (!row || !elipsVerifyPasswordV2(password, row.password_hash)) {
        return res.status(401).json({ ok: false, error: "Akun atau password salah" });
      }

      elipsSetSessionCookieV2(res, row.id, row.username);
      return res.json({ ok: true, user: { id: row.id, username: row.username, email: row.email, created_at: row.created_at } });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err?.message || "Gagal login" });
    }
  });

  targetApp.post("/api/auth/verify-password", async (req, res) => {
    try {
      const client = elipsResolveDbV2();
      if (!client) return res.status(500).json({ ok: false, error: "DB Turso belum terpasang" });
      await elipsEnsureSchemaV2(client);

      const password = String(req.body?.password || "");
      const session = elipsReadSessionV2(req);
      const username = String(req.body?.username || session?.username || "").trim().toLowerCase();
      if (!password) return res.status(400).json({ ok: false, error: "Password wajib diisi" });

      const sql = session?.uid
        ? "SELECT id, username, password_hash FROM users WHERE id = ? LIMIT 1"
        : "SELECT id, username, password_hash FROM users WHERE username = ? LIMIT 1";
      const args = session?.uid ? [session.uid] : [username];
      const q = await client.execute({ sql, args });
      const row = q?.rows?.[0];
      if (!row || !elipsVerifyPasswordV2(password, row.password_hash)) {
        return res.status(401).json({ ok: false, error: "Password tidak cocok" });
      }
      return res.json({ ok: true, verified: true, username: row.username });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err?.message || "Gagal verifikasi password" });
    }
  });

  targetApp.post("/api/entries", async (req, res) => {
    try {
      const client = elipsResolveDbV2();
      if (!client) return res.status(500).json({ ok: false, error: "DB Turso belum terpasang" });
      await elipsEnsureSchemaV2(client);

      const session = elipsReadSessionV2(req);
      let userId = session?.uid || "";
      const username = String(req.body?.username || session?.username || "tamu_elips").trim().toLowerCase() || "tamu_elips";

      if (!userId) {
        const found = await client.execute({
          sql: "SELECT id FROM users WHERE username = ? LIMIT 1",
          args: [username]
        });
        if (found?.rows?.[0]?.id) {
          userId = found.rows[0].id;
        } else {
          userId = usr_;
          await client.execute({
            sql: "INSERT INTO users (id, username, email, password_hash, recovery_hash, created_at) VALUES (?, ?, NULL, ?, NULL, ?)",
            args: [userId, username, elipsHashPasswordV2(crypto.randomBytes(12).toString("hex")), new Date().toISOString()]
          });
        }
      }

      const id = String(req.body?.id || ent_);
      const title = String(req.body?.title || "Cerita Tanpa Judul").trim();
      const content = String(req.body?.content || "").trim();
      const mood = String(req.body?.mood || "").trim();
      const entryDate = String(req.body?.entry_date || req.body?.date || new Date().toISOString().slice(0, 10));
      const now = new Date().toISOString();

      if (!content) return res.status(400).json({ ok: false, error: "Isi cerita kosong" });

      await client.execute({
        sql: INSERT INTO entries (id, user_id, title, content, mood, entry_date, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                content = excluded.content,
                mood = excluded.mood,
                entry_date = excluded.entry_date,
                updated_at = excluded.updated_at,
        args: [id, userId, title, content, mood, entryDate, now, now]
      });

      return res.json({ ok: true, entry: { id, user_id: userId, title, content, mood, entry_date: entryDate, created_at: now } });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err?.message || "Gagal insert entries ke Turso" });
    }
  });
}

if (typeof globalThis.app !== "undefined") elipsAttachRoutes(globalThis.app);
globalThis.elipsAttachRoutes = elipsAttachRoutes;
// === END ELIPS_TURSO_SYNC_PATCH_V2 ===
// === ELIPS_ATTACH_ROUTES_CALL ===
if (typeof app !== "undefined" && app) {
  globalThis.app = app;
  if (typeof globalThis.elipsAttachRoutes === "function" && !app.__elipsRoutesAttached) {
    app.__elipsRoutesAttached = true;
    globalThis.elipsAttachRoutes(app);
  }
}
