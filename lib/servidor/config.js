/* SISCON — servidor: config (extraído de server.js sem alterar a lógica) */
'use strict';
const fs = require('fs');
const path = require('path');
const Certificado = require('../certificado');

const RAIZ = path.join(__dirname, '..', '..'); // pasta do SISCON
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = process.env.SISCON_DADOS ? path.resolve(process.env.SISCON_DADOS) : path.join(RAIZ, 'data'); // pasta alternativa só para testes
const DB_FILE = path.join(DATA_DIR, 'siscon-db.json');
const UPLOAD_DIR = path.join(DATA_DIR, 'anexos');
Certificado.iniciar(DATA_DIR);
const PUBLIC_DIR = path.join(RAIZ, 'public');
const SESSAO_HORAS = 12;
// demonstração pública na internet: bloqueia senhas, usuários, anexos e certificados
const DEMO_ONLINE = process.env.SISCON_DEMO_ONLINE === '1';

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

function hoje() {
  if (process.env.SISCON_HOJE) return process.env.SISCON_HOJE;
  const d = new Date(); const z = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
function agoraISO() { return new Date().toISOString(); }

module.exports = { DEMO_ONLINE, PORT, HOST, DATA_DIR, DB_FILE, UPLOAD_DIR, PUBLIC_DIR, SESSAO_HORAS, hoje, agoraISO };
