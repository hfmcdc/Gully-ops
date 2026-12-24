@echo off
cd /d "%~dp0"
echo Setting up, first run takes a few minutes...
call npm install || goto fail
call npm install --prefix server || goto fail
call npm run build || goto fail
start "GULLY OPS server - keep open" cmd /k node server/index.js
echo.
echo Send your friend the https://....trycloudflare.com link shown below.
call npx --yes cloudflared tunnel --url http://localhost:3001
:fail
pause
