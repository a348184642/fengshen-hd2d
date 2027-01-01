@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================
echo   《封神榜：伏魔三太子》HD-2D 网页重制试玩版
echo   正在启动本地服务器 http://localhost:8099 ...
echo ============================================
where node >nul 2>nul
if %errorlevel%==0 (
  start "" http://localhost:8099
  node serve.cjs 8099
) else (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1" -Port 8099
)
pause
