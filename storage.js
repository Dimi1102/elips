/* ============================================================
   storage.js — penyimpanan berkas (foto & avatar) ElipS
   Tiga mode, dipilih otomatis sesuai konfigurasi:

   1. Cloudflare R2 (kalau R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID,
      R2_SECRET_ACCESS_KEY terisi) — untuk yang punya kartu.
   2. Database (kalau pakai Turso/cloud tanpa R2) — berkas disimpan
      sebagai base64 di tabel `files`. GRATIS, tanpa kartu, tanpa
      akun tambahan. Ini mode default di Vercel.
   3. Disk lokal (dev di komputer) — ditulis ke ./public/uploads.

   Foto tetap diakses lewat URL "/uploads/<nama>", jadi frontend
   tidak perlu tahu berkas sebenarnya disimpan di mana.
   ============================================================ */

'use strict';

const fs = require('fs');
const path = require('path');
const db = require('./db');

const uploadDir = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.join(__dirname, 'public', 'uploads');

const R2 = {
  endpoint: process.env.R2_ENDPOINT,
  bucket: process.env.R2_BUCKET,
  keyId: process.env.R2_ACCESS_KEY_ID,
  secret: process.env.R2_SECRET_ACCESS_KEY
};

const usingCloud = !!(R2.endpoint && R2.bucket && R2.keyId && R2.secret);
// Pakai DB sebagai penyimpanan kalau cloud (Turso) tapi tidak ada R2.
// Di serverless (Vercel) disk tidak bisa ditulis, jadi DB yang dipakai.
const useDb = !usingCloud && db.kind === 'turso';
let s3 = null;

if (usingCloud) {
  const { S3Client } = require('@aws-sdk/client-s3');
  s3 = new S3Client({
    region: 'auto',
    endpoint: R2.endpoint,
    credentials: { accessKeyId: R2.keyId, secretAccessKey: R2.secret }
  });
} else if (!useDb) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

function baseName(value) {
  return path.basename(String(value || '').replace(/\\/g, '/'));
}

async function putFile(name, buffer, contentType) {
  const key = baseName(name);
  if (!key) throw new Error('Nama berkas tidak valid.');

  if (s3) {
    const { PutObjectCommand } = require('@aws-sdk/client-s3');
    await s3.send(new PutObjectCommand({
      Bucket: R2.bucket,
      Key: key,
      Body: buffer,
      ContentType: contentType || 'application/octet-stream'
    }));
  } else if (useDb) {
    await db.prepare(`
      INSERT INTO files (name, type, data, created_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(name) DO UPDATE SET type = excluded.type, data = excluded.data
    `).run(key, contentType || 'application/octet-stream', buffer.toString('base64'), Date.now());
  } else {
    fs.writeFileSync(path.join(uploadDir, key), buffer);
  }

  return `/uploads/${key}`;
}

async function removeFile(value) {
  const key = baseName(value);
  if (!key) return;

  if (s3) {
    const { DeleteObjectCommand } = require('@aws-sdk/client-s3');
    try {
      await s3.send(new DeleteObjectCommand({ Bucket: R2.bucket, Key: key }));
    } catch {
      // berkas mungkin sudah tidak ada
    }
  } else if (useDb) {
    await db.prepare('DELETE FROM files WHERE name = ?').run(key);
  } else {
    const file = path.join(uploadDir, key);
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }
}

async function sendFile(res, name) {
  const key = baseName(name);
  if (!key) return res.status(404).end();

  if (s3) {
    const { GetObjectCommand } = require('@aws-sdk/client-s3');
    try {
      const out = await s3.send(new GetObjectCommand({ Bucket: R2.bucket, Key: key }));
      res.setHeader('Content-Type', out.ContentType || 'application/octet-stream');
      if (out.ContentLength) res.setHeader('Content-Length', String(out.ContentLength));
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      out.Body.pipe(res);
    } catch {
      res.status(404).end();
    }
  } else if (useDb) {
    const row = await db.prepare('SELECT type, data FROM files WHERE name = ?').get(key);
    if (!row) return res.status(404).end();
    const buffer = Buffer.from(row.data, 'base64');
    res.setHeader('Content-Type', row.type || 'application/octet-stream');
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(buffer);
  } else {
    const file = path.join(uploadDir, key);
    if (!fs.existsSync(file)) return res.status(404).end();
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(file);
  }
}

module.exports = { putFile, removeFile, sendFile, uploadDir, usingCloud };
