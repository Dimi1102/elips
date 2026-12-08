# Buka-Elips.ps1
# Menyalakan server ElipS (kalau belum jalan) lalu membuka http://localhost:3000 otomatis.

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

# Ambil port dari .env (kalau ada), default 3000 seperti di server.js
$port = 3000
$envFile = Join-Path $root ".env"
if (Test-Path $envFile) {
    $m = Select-String -Path $envFile -Pattern '^\s*PORT\s*=\s*(\d+)' | Select-Object -First 1
    if ($m) { $port = [int]$m.Matches[0].Groups[1].Value }
}
$url = "http://localhost:$port"

function Test-Port([int]$p) {
    try {
        $client = New-Object System.Net.Sockets.TcpClient
        $client.Connect("127.0.0.1", $p)
        $client.Close()
        return $true
    } catch {
        return $false
    }
}

Write-Host ""
Write-Host "  ElipS - ruang pribadimu" -ForegroundColor Magenta
Write-Host "  -----------------------" -ForegroundColor DarkGray

if (Test-Port $port) {
    Write-Host "  Server sudah jalan di port $port." -ForegroundColor Green
} else {
    Write-Host "  Menyalakan server..." -ForegroundColor Cyan
    Start-Process -FilePath "node.exe" -ArgumentList "server.js" -WorkingDirectory $root -WindowStyle Minimized

    $ready = $false
    for ($i = 0; $i -lt 40; $i++) {
        Start-Sleep -Milliseconds 500
        if (Test-Port $port) { $ready = $true; break }
    }

    if (-not $ready) {
        Write-Host "  Server tidak merespons. Coba jalankan 'node server.js' manual untuk lihat errornya." -ForegroundColor Red
        Read-Host "  Tekan Enter untuk keluar"
        exit 1
    }

    Write-Host "  Server siap." -ForegroundColor Green
}

Start-Process $url
Write-Host "  Membuka $url" -ForegroundColor Green
Write-Host ""
Start-Sleep -Seconds 2