$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$python = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
$pg = Join-Path $PSScriptRoot '.local\node_modules\@embedded-postgres\windows-x64\native\bin\pg_ctl.exe'
if ((Test-Path $pg) -and (Test-Path '.local\data\PG_VERSION')) {
    & $pg -D .local\data status
    if ($LASTEXITCODE -ne 0) {
        & $pg -D .local\data -l .local\pg.log -o "-h 127.0.0.1 -p 55439" -w start
        if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL could not start. Check .local\pg.log.' }
    }
}
function Test-VivaService([string]$url) {
    try { return (Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200 }
    catch { return $false }
}
if (!(Test-VivaService 'http://127.0.0.1:8000/api/health/')) {
    & $python backend\manage.py migrate --noinput
    if ($LASTEXITCODE -ne 0) { throw 'Database migration failed.' }
    Start-Process -WindowStyle Hidden -FilePath $python -WorkingDirectory "$PSScriptRoot\backend" -ArgumentList 'manage.py runserver 127.0.0.1:8000 --noreload'
}
if (!(Test-VivaService 'http://127.0.0.1:5173/')) {
    Start-Process -WindowStyle Hidden -FilePath 'node.exe' -WorkingDirectory "$PSScriptRoot\frontend" -ArgumentList 'node_modules/vite/bin/vite.js --host 127.0.0.1 --strictPort'
}
foreach ($attempt in 1..15) {
    if ((Test-VivaService 'http://127.0.0.1:8000/api/health/') -and (Test-VivaService 'http://127.0.0.1:5173/')) {
        Write-Output 'VivaPrep is running at http://127.0.0.1:5173/'
        return
    }
    Start-Sleep -Seconds 1
}
throw 'Check API and frontend startup using the commands in README.md.'
