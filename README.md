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

Agar bisa jalan **gratis total tanpa disk persisten**, ElipS memakai:
- **Database** → [Turso](https://turso.tech) (libSQL). Aktif kalau `TURSO_DATABASE_URL` diisi.
- **Foto** → otomatis ikut tersimpan di database Turso (tabel `files`) saat mode cloud, jadi **tidak perlu layanan tambahan dan tidak butuh kartu**. Cloudflare R2 tetap didukung sebagai opsi kalau `R2_*` diisi, tapi R2 kini mewajibkan kartu, jadi biasanya cukup pakai database.

Kalau `TURSO_DATABASE_URL` kosong, ElipS memakai penyimpanan lokal (file SQLite + folder `public/uploads`) — cocok untuk development di komputer sendiri.

## Catatan fitur
Recap mingguan saat ini adalah statistik jumlah tulisan, perkiraan jumlah kata, dan jumlah hari menulis; bukan diagnosis atau analisis psikologis. Musik membuka hasil pencarian Spotify/YouTube, bukan memutar audio langsung di dalam aplikasi. Karena akun hanya menggunakan username/password tanpa email/nomor telepon, fitur pemulihan password belum tersedia.

## Deploy gratis (tanpa kartu) — Vercel (serverless, permanen)
Host yang dipakai: **Vercel** — paket Hobby gratis permanen dan **tidak meminta kartu**. Karena Vercel berbasis serverless (tanpa disk tetap), data disimpan di cloud: database **dan** foto di **Turso** (satu layanan, tanpa kartu, tanpa akun tambahan).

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

### 2. Foto — tidak perlu setup apa-apa
Saat `TURSO_DATABASE_URL` terisi, foto otomatis disimpan di tabel `files` di database Turso. Tidak perlu bikin bucket atau akun storage tambahan, dan **tidak butuh kartu**.
(Alternatif opsional: kalau punya kartu dan mau pakai Cloudflare R2, isi `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` — nanti R2 yang dipakai.)

### 3. Deploy ke Vercel (gratis, tanpa kartu)
1. Push repo ini ke GitHub (lihat bagian bawah).
2. Buka https://vercel.com → **Sign up / Log in with GitHub** (tidak diminta kartu).
3. **Add New… → Project** → **Import Git Repository** → pilih repo `elips`.
4. **Framework Preset**: pilih **Other** (biarkan Build/Output Command kosong; Vercel otomatis mendeteksi `api/` dan `vercel.json`). Root Directory: `ElipS` kalau repo berisi folder `ElipS`.
5. Buka **Environment Variables**, tambahkan (untuk Production + Preview):
   - `JWT_SECRET` = string acak ≥32 karakter
   - `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` (dari langkah 1, atau otomatis lewat integrasi Turso Vercel)
   - `NODE_ENV` = `production`
6. Klik **Deploy**. Setelah selesai, ElipS live di `https://<nama>.vercel.app` — permanen, tanpa kartu.

Catatan: pada paket gratis, fungsi serverless "tidur" saat tidak ada trafik; kunjungan pertama setelah lama menganggur terasa sedikit lambat (cold start). Database dan foto tetap aman di Turso.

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
