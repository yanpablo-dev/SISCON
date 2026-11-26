@echo off
chcp 65001 >nul
title SISCON - Demonstracao
cd /d "%~dp0.."
rem Abre o SISCON com o condominio ficticio (pasta demo\dados), na porta 3100.
rem O banco real em data\ nao e usado.
set "NODE=node"
if exist "runtime\node.exe" set "NODE=runtime\node.exe"
if not exist "demo\dados\siscon-db.json" "%NODE%" demo\gerar-demo.js
set SISCON_DADOS=demo\dados
set SISCON_HOJE=2026-11-20
set PORT=3100
echo Acesse http://localhost:3100  -  login: admin@siscon.local  /  senha: demo1234
"%NODE%" server.js
pause
