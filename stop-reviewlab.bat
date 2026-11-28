@echo off
setlocal EnableExtensions
chcp 65001 >nul
title Reviewlab - Dung he thong

echo ========================================================
echo   REVIEWLAB - DUNG CAC SERVER LOCAL (FE / WORKER / RUNNER)
echo ========================================================
echo.

echo Dang dung Frontend (3000), Worker API (8000) va Job Runner...
powershell -NoProfile -Command ^
  "$ports = @(3000, 8000);" ^
  "$pids = Get-NetTCPConnection -LocalPort $ports -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique;" ^
  "$runnerPids = Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'worker\.runner|uvicorn\s+worker\.main' } | Select-Object -ExpandProperty ProcessId;" ^
  "$all = @($pids) + @($runnerPids) | Where-Object { $_ } | Select-Object -Unique;" ^
  "foreach ($id in $all) { try { Stop-Process -Id $id -Force -ErrorAction Stop; Write-Host ('Da dung PID ' + $id) } catch {} }"

taskkill /FI "WINDOWTITLE eq Reviewlab -*" /T /F >nul 2>&1

echo.
echo Da dung xong Frontend, Worker API va Job Runner.
echo (Supabase Docker duoc giu nguyen; neu muon dung luon, chay: cd AI-review-BE ^&^& corepack pnpm dlx supabase@2.119.0 stop)
echo.
pause
endlocal
