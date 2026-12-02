@echo off
setlocal EnableExtensions
chcp 65001 >nul
title Reviewlab - Khoi dong he thong

set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"
set "BE_DIR=%ROOT%\AI-review-BE"
set "BE_WORKER=%BE_DIR%\services\worker"
set "FE_DIR=%ROOT%\AI-review-FE"
set "VENV_DIR=%BE_WORKER%\.venv"
set "WORKER_PY=%APPDATA%\uv\python\cpython-3.12.12-windows-x86_64-none\python.exe"
if not exist "%WORKER_PY%" set "WORKER_PY=%VENV_DIR%\Scripts\python.exe"

echo ========================================================
echo   REVIEWLAB (AI REVIEW) - KHOI DONG MOI TRUONG LOCAL
echo ========================================================
echo.

if not exist "%VENV_DIR%\Lib\site-packages" (
  echo [LOI] Khong tim thay Python venv tai:
  echo       "%VENV_DIR%"
  echo       Hay chay: cd /d "%BE_WORKER%" ^&^& uv sync --frozen --link-mode copy
  pause
  exit /b 1
)

if not exist "%WORKER_PY%" (
  echo [LOI] Khong tim thay Python executable tai:
  echo       "%WORKER_PY%"
  pause
  exit /b 1
)

if not exist "%BE_WORKER%\.env" (
  echo [LOI] Thieu file "%BE_WORKER%\.env"
  echo       Hay copy tu .env.example va dien SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.
  pause
  exit /b 1
)

if not exist "%FE_DIR%\.env.local" (
  echo [CANH BAO] Chua thay "%FE_DIR%\.env.local" ^(FE co the thieu bien moi truong^).
  echo.
)

:: 1. Supabase Local (Docker)
echo [1/4] Kiem tra Supabase Local (cong 54321)...
netstat -ano | findstr /R /C:":54321 .*LISTENING" >nul 2>&1
if %errorlevel%==0 (
  echo       Supabase dang chay san tai http://127.0.0.1:54321
) else (
  docker info >nul 2>&1
  if %errorlevel%==0 (
    echo       Dang khoi dong Supabase local...
    pushd "%BE_DIR%"
    call corepack pnpm dlx supabase@2.119.0 start --exclude vector,logflare
    popd
  ) else (
    echo       [BO QUA] Docker Desktop chua chay, khong khoi dong Supabase.
    echo                ^(Che do LOCAL_P1_MODE=1 van chay duoc, nhung /login can Supabase.^)
  )
)
echo.

:: 2. Backend Worker API (nap --env-file .env)
set "VIRTUAL_ENV=%VENV_DIR%"
set "PYTHONPATH=%BE_WORKER%\src;%VENV_DIR%\Lib\site-packages"
echo [2/4] Khoi dong Backend Worker API (cong 8000, nap .env)...
netstat -ano | findstr /R /C:":8000 .*LISTENING" >nul 2>&1
if %errorlevel%==0 (
  echo       [LUU Y] Cong 8000 dang co tien trinh chay san. Bo qua mo cua so moi.
  echo               Neu truoc do quen nap .env, hay chay stop-reviewlab.bat roi chay lai.
) else (
  start "Reviewlab - Worker API (8000)" /D "%BE_WORKER%" cmd /k ""%WORKER_PY%" -m uvicorn worker.main:app --reload --host 127.0.0.1 --port 8000 --env-file .env"
)
echo.

:: 3. Backend Job Runner (crawl + extract + video)
echo [3/4] Khoi dong Backend Job Runner (crawl, video)...
powershell -NoProfile -Command "if (Get-CimInstance Win32_Process | Where-Object { $_.Name -like 'python*' -and $_.CommandLine -match 'worker\.runner' }) { exit 0 } else { exit 1 }" >nul 2>&1
if %errorlevel%==0 (
  echo       Job Runner dang chay san. Bo qua mo cua so moi.
) else (
  start "Reviewlab - Job Runner (crawl,video)" /D "%BE_WORKER%" cmd /k ""%WORKER_PY%" -m worker.runner --types crawl,video"
)
echo.

:: 4. Frontend Next.js
echo [4/4] Khoi dong Frontend Next.js (cong 3000)...
netstat -ano | findstr /R /C:":3000 .*LISTENING" >nul 2>&1
if %errorlevel%==0 (
  echo       Frontend dang chay san tai http://127.0.0.1:3000
) else (
  start "Reviewlab - Frontend (3000)" /D "%FE_DIR%" cmd /k corepack pnpm dev --hostname 127.0.0.1
)
echo.

echo ========================================================
echo   DA KHOI DONG XONG!
echo   - Frontend : http://127.0.0.1:3000
echo   - Worker   : http://127.0.0.1:8000  (Docs: /docs)
echo   - Supabase : http://127.0.0.1:54323 (Studio)
echo.
echo   De dung toan bo server, chay: stop-reviewlab.bat
echo ========================================================
echo.
pause
endlocal
