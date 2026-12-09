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
Aplikasi membutuhkan server Node.js. GitHub Pages saja tidak dapat menjalankan backend. Secara default ElipS menyimpan data di file SQLite lokal dan foto di disk — tapi di paket hosting gratis (mis. Render free) disk tidak persisten, jadi datanya akan hilang saat restart/redeploy.

Agar bisa jalan **gratis total tanpa disk persisten**, ElipS mendukung dua layanan cloud gratis:
- **Database** → [Turso](https://turso.tech) (libSQL). Aktif kalau `TURSO_DATABASE_URL` diisi.
- **Foto** → [Cloudflare R2](https://developers.cloudflare.com/r2/) (penyimpanan objek, gratis 10 GB). Aktif kalau `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` diisi.

Kalau kedua-duanya kosong, ElipS otomatis memakai penyimpanan lokal (SQLite file + folder `public/uploads`) — cocok untuk development di komputer sendiri.

## Catatan fitur
Recap mingguan saat ini adalah statistik jumlah tulisan, perkiraan jumlah kata, dan jumlah hari menulis; bukan diagnosis atau analisis psikologis. Musik membuka hasil pencarian Spotify/YouTube, bukan memutar audio langsung di dalam aplikasi. Karena akun hanya menggunakan username/password tanpa email/nomor telepon, fitur pemulihan password belum tersedia.

## Deploy gratis (tanpa kartu)
ElipS butuh server Node yang selalu hidup. Supaya tetap **gratis total**, data disimpan di cloud: database di Turso, foto di Cloudflare R2. Host yang dipakai: **Back4App Containers** (paket gratis, tanpa kartu, langsung build `Dockerfile` kita).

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

### 3. Deploy ke Back4App Containers (gratis, tanpa kartu)
Repo ini sudah punya `Dockerfile`, jadi Back4App tinggal build dari GitHub.
1. Buat akun gratis di https://www.back4app.com (tidak diminta kartu).
2. **Build new app** → pilih **Containers as a Service (CaaS)** → beri nama, mis. `elips`.
3. Hubungkan **GitHub** → pilih repo `elips` → branch `main`. Back4App akan build `Dockerfile`.
4. Buka tab **Environment Variables / Settings** dan tambahkan:
   - `JWT_SECRET` (string acak ≥32 karakter)
   - `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`
   - `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`
   - Port: **3000** (sesuai `EXPOSE 3000` di Dockerfile)
5. Klik **Deploy**. Setelah build selesai, ElipS live di URL yang diberikan Back4App.

Catatan: container gratis Back4App berjalan dengan resource terbatas dan bisa berhenti saat lama tidak ada trafik; akan menyala lagi otomatis saat dibuka (kunjungan pertama terasa lambat). Data tetap aman di Turso (database) dan R2 (foto).

### Alternatif lain (kalau perlu)
- **Render** — paket gratis tetap gratis, tapi saat ini meminta verifikasi kartu (hold sementara, bukan biaya). Blueprint di `render.yaml` sudah siap.
- **Vercel/Netlify** — gratis tanpa kartu, tapi berbasis serverless sehingga kode perlu disesuaikan.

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
