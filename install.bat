@echo off
setlocal EnableDelayedExpansion
chcp 65001 >nul 2>&1

title WBO-MOSI v3 :: Installer

set "ROOT=%~dp0"
cd /d "%ROOT%"

echo.
echo   ============================================================
echo    WBO-MOSI v3  ::  ONE-CLICK INSTALLER
echo   ============================================================
echo.

:: ---------------------------------------------------------------------------
:: 1. Administrator elevation
::    Patches target Program Files, which needs an elevated token. If the
::    current session is not elevated, relaunch this same file through UAC.
:: ---------------------------------------------------------------------------

net session >nul 2>&1
if not "%errorlevel%"=="0" (
    echo   [*] Requesting administrator privileges...
    powershell -NoProfile -ExecutionPolicy Bypass -Command ^
        "Start-Process -FilePath '%~f0' -Verb RunAs" >nul 2>&1
    if errorlevel 1 (
        echo   [!] Elevation refused. The engine can still run, but patching
        echo       Program Files will fail. Re-run as Administrator.
        echo.
        pause
    )
    exit /b
)

echo   [+] Running elevated.

:: ---------------------------------------------------------------------------
:: 2. Node.js presence
:: ---------------------------------------------------------------------------

where node >nul 2>&1
if errorlevel 1 (
    echo.
    echo   [!] Node.js not found on PATH.
    echo       Install the LTS build from https://nodejs.org and run this again.
    echo.
    pause
    exit /b 1
)

for /f "delims=" %%v in ('node -v') do set "NODEV=%%v"
echo   [+] Node.js %NODEV%

:: ---------------------------------------------------------------------------
:: 3. Dependencies
:: ---------------------------------------------------------------------------

if exist "%ROOT%node_modules\express" (
    echo   [+] Dependencies already present.
) else (
    echo   [*] Installing dependencies...
    call npm install --no-audit --no-fund
    if errorlevel 1 (
        echo   [!] npm install failed. Check the network and try again.
        pause
        exit /b 1
    )
    echo   [+] Dependencies installed.
)

:: ---------------------------------------------------------------------------
:: 4. Launch
:: ---------------------------------------------------------------------------

if exist "%ROOT%data\port.txt" del /q "%ROOT%data\port.txt" >nul 2>&1

echo   [*] Starting engine...
start "WBO-MOSI v3 Engine" /min cmd /c "node server.js"

:: Wait for the port file, which the server writes once it has bound.
set "PORT="
for /l %%i in (1,1,20) do (
    if not defined PORT (
        timeout /t 1 /nobreak >nul
        if exist "%ROOT%data\port.txt" (
            set /p PORT=<"%ROOT%data\port.txt"
        )
    )
)

if not defined PORT set "PORT=7321"

echo   [+] Engine online at http://127.0.0.1:%PORT%
echo.
echo   [*] Opening dashboard...
start "" "http://127.0.0.1:%PORT%"

echo.
echo   ============================================================
echo    Ready. Press any key to close this window.
echo    The engine keeps running in its own window.
echo   ============================================================
echo.
pause >nul
endlocal
