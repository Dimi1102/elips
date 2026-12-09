/* ============================================================
   storage.js — penyimpanan berkas (foto & avatar) ElipS
   - Lokal (development) : file ditulis ke ./public/uploads
   - Cloud (production)  : Cloudflare R2 (kompatibel S3), aktif kalau
                           env R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID,
                           R2_SECRET_ACCESS_KEY terisi.

   Foto tetap diakses lewat URL "/uploads/<nama>" — di cloud server
   memproksikan permintaan itu ke R2, jadi tidak ada perubahan di frontend.
   ============================================================ */

'use strict';

const fs = require('fs');
const path = require('path');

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
let s3 = null;

if (usingCloud) {
  const { S3Client } = require('@aws-sdk/client-s3');
  s3 = new S3Client({
    region: 'auto',
    endpoint: R2.endpoint,
    credentials: { accessKeyId: R2.keyId, secretAccessKey: R2.secret }
  });
} else {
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
  } else {
    const file = path.join(uploadDir, key);
    if (!fs.existsSync(file)) return res.status(404).end();
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(file);
  }
}

module.exports = { putFile, removeFile, sendFile, uploadDir, usingCloud };
