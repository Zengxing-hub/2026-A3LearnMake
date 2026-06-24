@echo off
chcp 65001 >nul
echo ============================================
echo   LearnMate 一键启动
echo ============================================
echo.

set ROOT=%~dp0

echo [1/2] 启动后端 (http://localhost:8000)...
start "LearnMate-Backend" cmd /c "cd /d %ROOT%backend && call venv\Scripts\activate.bat && python main.py"

echo [2/2] 启动前端 (http://localhost:5173)...
start "LearnMate-Frontend" cmd /c "cd /d %ROOT%frontend && npm run dev"

echo.
echo ============================================
echo   启动完成！
echo   后端: http://localhost:8000
echo   前端: http://localhost:5173
echo ============================================
echo.
echo 按任意键打开前端页面...
pause >nul
start http://localhost:5173
