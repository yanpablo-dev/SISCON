@echo off
chcp 65001 >nul
title SISCON - Testes automaticos
cd /d "%~dp0"
rem Roda os testes num servidor descartavel (pasta temporaria). O banco real em data\ nao e usado.
set "NODE=node"
if exist "runtime\node.exe" set "NODE=runtime\node.exe"
"%NODE%" --test tests\calc.test.js tests\api.test.js
if errorlevel 1 (
  echo.
  echo ATENCAO: algum teste falhou.
) else (
  echo.
  echo Todos os testes passaram.
)
pause
