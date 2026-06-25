# Stop di MIRA: backend + frontend (MySQL container lasciato attivo).
# Uso:  powershell -ExecutionPolicy Bypass -File .\stop.ps1

$ErrorActionPreference = "SilentlyContinue"
$ROOT = Split-Path -Parent $MyInvocation.MyCommand.Path
$LOG  = Join-Path $ROOT "logs"

foreach ($name in @("backend","frontend")) {
    $pidFile = Join-Path $LOG "$name.pid"
    if (Test-Path $pidFile) {
        $pidVal = [int](Get-Content $pidFile -Raw)
        Stop-Process -Id $pidVal -Force
        Remove-Item $pidFile -Force
        Write-Host "Stopped $name (pid $pidVal)"
    }
}
# Per fermare anche MySQL:  docker stop mira-mysql
