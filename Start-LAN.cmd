@echo off
chcp 65001 >nul
pushd "%~dp0"
if exist "server\node-win-x64\bin\node.exe" (
 "server\node-win-x64\bin\node.exe" "server\lan.cjs"
) else (
 if not exist node_modules\ws\index.js call npm ci --ignore-scripts
 if not exist node_modules\ws\index.js goto failed
 node setup.cjs && node server\lan.cjs
)
:failed
popd
pause
