@echo off
chcp 65001 >nul
title SISCON - Criar usuario e senha
cd /d "%~dp0"
if exist "runtime\node.exe" (
  "runtime\node.exe" lib\criar-usuario.js
) else (
  node lib\criar-usuario.js
)
pause
