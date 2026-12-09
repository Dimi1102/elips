# ElipS

ElipS adalah aplikasi journaling sederhana dengan akun username/password, My Diary, Daily Journal, Mood Tracker, kalender, dan recap aktivitas mingguan.

## Persyaratan
- Node.js 22 atau lebih baru
- npm

## Menjalankan secara lokal
1. Buka folder proyek di VS Code.
2. Jalankan `npm install` di terminal.
3. Salin `.env.example` menjadi `.env`.
4. Isi `JWT_SECRET` dengan string acak minimal 32 karakter. Jangan unggah `.env` ke GitHub.
5. Jalankan `npm start`.
6. Buka `http://localhost:3000`.

## Catatan deploy
Aplikasi membutuhkan server Node.js. GitHub Pages saja tidak dapat menjalankan backend. Secara default ElipS menyimpan data di file SQLite lokal dan foto di disk — tapi di hosting gratis berbasis serverless (mis. Vercel) disk tidak persisten, jadi datanya akan hilang saat restart/redeploy.

Agar bisa jalan **gratis total tanpa disk persisten**, ElipS mendukung dua layanan cloud gratis:
- **Database** → [Turso](https://turso.tech) (libSQL). Aktif kalau `TURSO_DATABASE_URL` diisi.
- **Foto** → [Cloudflare R2](https://developers.cloudflare.com/r2/) (penyimpanan objek, gratis 10 GB). Aktif kalau `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` diisi.

Kalau kedua-duanya kosong, ElipS otomatis memakai penyimpanan lokal (SQLite file + folder `public/uploads`) — cocok untuk development di komputer sendiri.

## Catatan fitur
Recap mingguan saat ini adalah statistik jumlah tulisan, perkiraan jumlah kata, dan jumlah hari menulis; bukan diagnosis atau analisis psikologis. Musik membuka hasil pencarian Spotify/YouTube, bukan memutar audio langsung di dalam aplikasi. Karena akun hanya menggunakan username/password tanpa email/nomor telepon, fitur pemulihan password belum tersedia.

## Deploy gratis (tanpa kartu) — Vercel (serverless, permanen)
Host yang dipakai: **Vercel** — paket Hobby gratis permanen dan **tidak meminta kartu**. Karena Vercel berbasis serverless (tanpa disk tetap), data wajib disimpan di cloud: database di **Turso**, foto di **Cloudflare R2**.

Kode sudah disesuaikan untuk serverless:
- `api/index.js` = titik masuk fungsi serverless yang meneruskan semua request ke Express di `server.js`.
- `vercel.json` = mengarahkan semua rute ke fungsi tersebut + menyertakan folder `public`.
- Upload foto dibatasi **3 MB** (batas body serverless Vercel ±4,5 MB).
- Skema database dibuat sekali per instance lewat `ensureDb()` (aman untuk cold start).

### 1. Siapkan database Turso
1. Daftar gratis di https://turso.tech lalu install CLI-nya (atau pakai dashboard web).
2. Buat database, contoh: `turso db create elips`.
3. Ambil URL koneksi: `turso db show elips --url` → nilai ini untuk `TURSO_DATABASE_URL` (format `libsql://...`).
4. Buat token: `turso db tokens create elips` → nilai ini untuk `TURSO_AUTH_TOKEN`.

### 2. Siapkan penyimpanan foto Cloudflare R2
1. Daftar gratis di https://dash.cloudflare.com lalu buka menu **R2**.
2. Buat bucket, contoh `elips-photos`.
3. Catat **endpoint S3** bucket (format `https://<account-id>.r2.cloudflarestorage.com`) → `R2_ENDPOINT`, dan nama bucket → `R2_BUCKET`.
4. Buat **R2 API Token** dengan izin Object Read & Write → simpan **Access Key ID** ke `R2_ACCESS_KEY_ID` dan **Secret Access Key** ke `R2_SECRET_ACCESS_KEY`.

### 3. Deploy ke Vercel (gratis, tanpa kartu)
1. Push repo ini ke GitHub (lihat bagian bawah).
2. Buka https://vercel.com → **Sign up / Log in with GitHub** (tidak diminta kartu).
3. **Add New… → Project** → **Import Git Repository** → pilih repo `elips`.
4. **Framework Preset**: pilih **Other** (biarkan Build/Output Command kosong; Vercel otomatis mendeteksi `api/` dan `vercel.json`). Root Directory: `ElipS` kalau repo berisi folder `ElipS`.
5. Buka **Environment Variables**, tambahkan (untuk Production + Preview):
   - `JWT_SECRET` = string acak ≥32 karakter
   - `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`
   - `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`
   - `NODE_ENV` = `production`
6. Klik **Deploy**. Setelah selesai, ElipS live di `https://<nama>.vercel.app` — permanen, tanpa kartu.

Catatan: pada paket gratis, fungsi serverless "tidur" saat tidak ada trafik; kunjungan pertama setelah lama menganggur terasa sedikit lambat (cold start). Data tetap aman di Turso (database) dan R2 (foto).

### Push ke GitHub
```
cd ElipS
git init
git add .
git commit -m "ElipS siap deploy"
git branch -M main
git remote add origin https://github.com/<username>/<nama-repo>.git
git push -u origin main
```
