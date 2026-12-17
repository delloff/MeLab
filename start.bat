@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

rem --- 1) portable Python внутри папки MeLab (рекомендуется) ---
if exist "%~dp0python\python.exe" (
    "%~dp0python\python.exe" server.py
    goto :done
)

rem --- 2) твой Python на флешке: убери rem в строке ниже и укажи свой путь ---
rem set "PYTHON_EXE=E:\Python312\python.exe"
if defined PYTHON_EXE if exist "%PYTHON_EXE%" (
    "%PYTHON_EXE%" server.py
    goto :done
)

rem --- 3) Python, доступный в PATH ---
where python >nul 2>nul && (
    python server.py
    goto :done
)

rem --- 4) лаунчер py ---
where py >nul 2>nul && (
    py -3 server.py
    goto :done
)

echo.
echo  Python не найден. Два варианта:
echo   1. Скопируй свой portable Python в папку MeLab\python\
echo      так, чтобы существовал файл MeLab\python\python.exe
echo   2. Или открой start.bat в VSCode: в строке
echo      rem set "PYTHON_EXE=..." убери rem и укажи путь к python.exe
echo.
pause
exit /b

:done
if errorlevel 1 pause
endlocal