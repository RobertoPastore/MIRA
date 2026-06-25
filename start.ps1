# Avvio rapido di MIRA: MySQL (Docker) + backend + frontend + browser.
# Uso:  powershell -ExecutionPolicy Bypass -File .\start.ps1
# Stop:  powershell -ExecutionPolicy Bypass -File .\stop.ps1

$ErrorActionPreference = "SilentlyContinue"
$ROOT = Split-Path -Parent $MyInvocation.MyCommand.Path
$VENV = Join-Path $ROOT ".venv\Scripts\python.exe"
$LOG  = Join-Path $ROOT "logs"
New-Item -ItemType Directory -Path $LOG -Force | Out-Null

# 1) MySQL via Docker (riusa il container se esiste, altrimenti lo crea).
$container = "mira-mysql"
if (-not (docker ps --format '{{.Names}}' | Select-String -Quiet $container)) {
    if (docker ps -a --format '{{.Names}}' | Select-String -Quiet $container) {
        docker start $container | Out-Null
    } else {
        docker run -d --name $container -p 3306:3306 `
            -e MYSQL_ROOT_PASSWORD=rootpwd -e MYSQL_DATABASE=mira `
            -e MYSQL_USER=mira -e MYSQL_PASSWORD=changeme `
            mysql:8 --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci | Out-Null
    }
}

# 2) Backend (uvicorn, no --reload per avvio piu rapido e stabile).
$be = Start-Process -FilePath $VENV `
    -ArgumentList @("-m","uvicorn","app.main:app","--host","127.0.0.1","--port","8000") `
    -WorkingDirectory (Join-Path $ROOT "backend") `
    -RedirectStandardOutput "$LOG\backend.out.log" `
    -RedirectStandardError  "$LOG\backend.err.log" `
    -PassThru -WindowStyle Hidden
$be.Id | Out-File "$LOG\backend.pid" -Encoding ascii

# 3) Frontend (vite).
$fe = Start-Process -FilePath "npm.cmd" -ArgumentList @("run","dev") `
    -WorkingDirectory (Join-Path $ROOT "frontend") `
    -RedirectStandardOutput "$LOG\frontend.out.log" `
    -RedirectStandardError  "$LOG\frontend.err.log" `
    -PassThru -WindowStyle Hidden
$fe.Id | Out-File "$LOG\frontend.pid" -Encoding ascii

# 4) Attendi readiness minima e apri il browser.
$okBE = $false; $okFE = $false
$end = (Get-Date).AddSeconds(30)
while ((Get-Date) -lt $end -and -not ($okBE -and $okFE)) {
    try { if (-not $okBE) { (Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8000/ -TimeoutSec 2).StatusCode | Out-Null; $okBE = $true } } catch {}
    try { if (-not $okFE) { (Invoke-WebRequest -UseBasicParsing http://localhost:5173/ -TimeoutSec 2).StatusCode | Out-Null; $okFE = $true } } catch {}
    Start-Sleep -Milliseconds 800
}

Start-Process "http://localhost:5173"
Write-Host "Backend  : http://127.0.0.1:8000  ($($be.Id))  $(@{ $true='OK'; $false='pending' }[$okBE])"
Write-Host "Frontend : http://localhost:5173   ($($fe.Id))  $(@{ $true='OK'; $false='pending' }[$okFE])"
Write-Host "Log dir  : $LOG"
