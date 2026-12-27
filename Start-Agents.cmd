@echo off
cd /d "%~dp0"
where py >nul 2>&1
if errorlevel 1 (
 python agents.py
) else (
 py -3 agents.py
)
if errorlevel 1 echo Check that Python 3 is installed and port 18764 is available.
pause
