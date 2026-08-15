@echo off
title Task Manager - Backend Server
echo.
echo  ============================================
echo   Task Manager - Starting Backend Server
echo  ============================================
echo.
echo  Frontend: http://127.0.0.1:8000/
echo  Sign In:  http://127.0.0.1:8000/signin.html
echo  Register: http://127.0.0.1:8000/register.html
echo  API Docs: http://127.0.0.1:8000/docs
echo.
echo  Press Ctrl+C to stop the server.
echo  ============================================
echo.

cd /d "%~dp0backend"
call venv\Scripts\activate.bat
uvicorn main:app --host 127.0.0.1 --port 8000 --reload

pause
