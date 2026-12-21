@echo off
cd /d "%~dp0"
node -r dotenv/config -e "const db=require('./db'); (async()=>{ console.log('=== DAFTAR AKUN ==='); console.table(await db.prepare('SELECT id, username, created_at FROM users').all()); console.log('=== CERITA & DATA ==='); console.log(await db.prepare('SELECT user_id, substr(data,1,500) AS isi FROM user_state').all()); })();"
pause
