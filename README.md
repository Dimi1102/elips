# ElipS

ElipS adalah aplikasi journaling sederhana dengan akun username/password, My Diary, Daily Journal, Mood Tracker, kalender, dan recap aktivitas mingguan.

## Persyaratan
- Node.js 20 atau lebih baru
- npm

## Menjalankan secara lokal
1. Buka folder proyek di VS Code.
2. Jalankan `npm install` di terminal.
3. Salin `.env.example` menjadi `.env`.
4. Isi `JWT_SECRET` dengan string acak minimal 32 karakter. Jangan unggah `.env` ke GitHub.
5. Jalankan `npm start`.
6. Buka `http://localhost:3000`.

## Catatan deploy
Aplikasi membutuhkan server Node.js dan database persisten. GitHub Pages saja tidak dapat menjalankan backend. Untuk deploy, gunakan host Node.js dan atur `JWT_SECRET`, `NODE_ENV=production`, serta `DB_PATH` ke disk persisten. Untuk penggunaan besar atau multi-instance, gunakan PostgreSQL terkelola dan migrasikan skema database.

## Catatan fitur
Recap mingguan saat ini adalah statistik jumlah tulisan, perkiraan jumlah kata, dan jumlah hari menulis; bukan diagnosis atau analisis psikologis. Musik membuka hasil pencarian Spotify/YouTube, bukan memutar audio langsung di dalam aplikasi. Karena akun hanya menggunakan username/password tanpa email/nomor telepon, fitur pemulihan password belum tersedia.

## Deploy ke Render (publik)
ElipS butuh server Node yang selalu hidup + **disk persisten** (untuk database SQLite dan foto upload). Di Render, disk persisten hanya tersedia di paket **berbayar (Starter ke atas)**; paket gratis tidak mendukungnya, jadi data akan hilang setiap restart/redeploy.

1. Buat akun di https://render.com lalu hubungkan akun GitHub.
2. Push folder `ElipS` ini ke sebuah repo GitHub (langkah git di bawah).
3. Di Render pilih **New > Blueprint**, lalu pilih repo tersebut. Render membaca `render.yaml` dan otomatis menyiapkan service, environment, dan disk `/var/data`.
4. Klik **Apply** dan tunggu build selesai. ElipS live di `https://<nama-service>.onrender.com`.
5. (Opsional) Tambahkan domain sendiri lewat **Settings > Custom Domain**.
6. Data (DB + upload) tersimpan di disk `/var/data`, jadi tetap ada saat restart/redeploy.

Variabel penting yang diatur blueprint: `JWT_SECRET` (dibuat acak otomatis, minimal 32 karakter), `NODE_ENV=production`, `DB_PATH=/var/data/elips.sqlite`, `UPLOAD_DIR=/var/data/uploads`.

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
