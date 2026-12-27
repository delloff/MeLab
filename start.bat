@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

rem --- режим hidden: без браузера и без pause при ошибке (запуск из start-hidden.vbs) ---
set "MELAB_ARGS="
if /i "%~1"=="hidden" set "MELAB_ARGS=--no-browser"

rem --- ищем Python: portable в папке MeLab, затем PYTHON_EXE, PATH, лаунчер py ---
set "PY="
set "PYARGS="
if exist "%~dp0python\python.exe" set "PY=%~dp0python\python.exe"

rem --- твой Python на флешке: убери rem в строке ниже и укажи свой путь ---
rem set "PYTHON_EXE=E:\Python312\python.exe"
if not defined PY if defined PYTHON_EXE if exist "%PYTHON_EXE%" set "PY=%PYTHON_EXE%"

if not defined PY (
    where python >nul 2>nul && set "PY=python"
)
if not defined PY (
    where py >nul 2>nul && (
        set "PY=py"
        set "PYARGS=-3"
    )
)

if not defined PY (
    echo.
    echo  Python не найден. Два варианта:
    echo   1. Скопируй свой portable Python в папку MeLab\python\
    echo      так, чтобы существовал файл MeLab\python\python.exe
    echo   2. Или открой start.bat в VSCode: в строке
    echo      rem set "PYTHON_EXE=..." убери rem и укажи путь к python.exe
    echo.
    pause
    exit /b
)

:run
"%PY%" %PYARGS% server.py %MELAB_ARGS%
if "%errorlevel%"=="42" goto run
if errorlevel 1 if not defined MELAB_ARGS pause
endlocal