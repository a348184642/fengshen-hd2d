@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================
echo   《封神榜：伏魔三太子》HD-2D 局域网手机试玩服务器
echo   手机与电脑连同一个 WiFi 后，用手机浏览器
echo   直接输入下面显示的 http://192.168.x.x:8098/ 地址
echo   若弹出 Windows 防火墙提示，请点“允许访问”
echo ============================================
where node >nul 2>nul
if %errorlevel%==0 (
  node serve.cjs 8098
) else (
  echo 未检测到 Node.js，尝试内置 PowerShell 服务器...
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1" -Port 8098
)
pause
