@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
python -I -X utf8 -c "import fastapi,uvicorn,pydantic,PIL" >nul 2>&1
if errorlevel 1 (
  echo 请先安装 Python 3.10 或更高版本，并在本目录运行 python -m pip install -r server/requirements.txt
  pause
  exit /b 1
)
python -I -B -X utf8 server/launch.py
if errorlevel 1 pause
