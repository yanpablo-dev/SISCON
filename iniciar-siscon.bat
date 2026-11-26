@echo off
chcp 65001 >nul
title SISCON - Servidor local
cd /d "%~dp0"

rem --openssl-legacy-provider: aceita certificados A1 antigos (criptografia RC2)
rem Porta usada na rede interna (os funcionarios acessam http://IP-DESTE-PC:3000)
set PORT=3000

rem ---- Integracoes (deixe em branco ate contratar os servicos) ----
rem set SISCON_PAGAMENTOS_PROVEDOR=
rem set SISCON_PAGAMENTOS_TOKEN=
rem set SISCON_SMTP_HOST=
rem set SISCON_SMTP_USUARIO=
rem set SISCON_SMTP_SENHA=
rem set SISCON_WHATSAPP_TOKEN=
rem set SISCON_PAGAMENTOS_WEBHOOK_SEGREDO=

rem ---- SISCON Inteligencia (chave da API da Anthropic / Claude) ----
rem set SISCON_IA_CHAVE=
rem set SISCON_IA_MODELO=claude-opus-5-5

if exist "runtime\node.exe" (
  "runtime\node.exe" --openssl-legacy-provider server.js
) else (
  node --openssl-legacy-provider server.js
)
echo.
echo O servidor foi encerrado.
pause
