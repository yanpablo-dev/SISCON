/* SISCON — servidor: banco (extraído de server.js sem alterar a lógica) */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Seed = require('../seed');
const { DATA_DIR, DB_FILE, hoje, agoraISO } = require('./config');
const { COLECOES } = require('./perfis');

// ---------------------------------------------------------------- Banco (JSON)
const db = {}; // objeto único compartilhado por todos os módulos (nunca é substituído)
const VERSAO_BANCO = 2;
function carregar() {
  if (fs.existsSync(DB_FILE)) {
    Object.assign(db, JSON.parse(fs.readFileSync(DB_FILE, 'utf8')));
    migrar();
    return;
  }
  Object.assign(db, Seed.vazio(Seed.usuariosPadrao()));
  salvar();
  console.log('Banco de dados criado (vazio). Primeiro acesso: admin@siscon.local / admin123');
}
/* Migração segura: copia o banco antes de alterar e apenas ACRESCENTA estruturas (nenhum registro é apagado) */
function migrar() {
  const faltando = COLECOES.concat(['usuarios', 'auditoria']).filter(c => !Array.isArray(db[c]));
  if ((db.versao || 1) >= VERSAO_BANCO && !faltando.length) return;
  const copia = DB_FILE + '.antes-v' + VERSAO_BANCO;
  if (!fs.existsSync(copia)) fs.copyFileSync(DB_FILE, copia);
  faltando.forEach(c => { db[c] = []; });
  db.versao = VERSAO_BANCO;
  salvar();
  console.log(`Banco atualizado para a versão ${VERSAO_BANCO} (cópia anterior em ${path.basename(copia)}).`);
}

// ---------------------------------------------------------------- Backups automáticos (diários, últimos 30)
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
function backupDiario() {
  try {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const arq = path.join(BACKUP_DIR, `siscon-db-${hoje()}.json`);
    if (!fs.existsSync(arq)) fs.copyFileSync(DB_FILE, arq);
    const todos = fs.readdirSync(BACKUP_DIR).filter(f => /^siscon-db-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
    todos.slice(0, Math.max(0, todos.length - 30)).forEach(f => fs.unlinkSync(path.join(BACKUP_DIR, f)));
  } catch (e) { console.error('Falha no backup automático:', e.message); }
}
function salvar() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_FILE);
}
function novoId(prefixo) { return prefixo + '-' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'); }

// ---------------------------------------------------------------- Auditoria
/* campos: [{campo, de, para}] — histórico de alterações campo a campo */
function auditar(u, acao, colecao, registroId, resumo, campos) {
  const reg = registroId && Array.isArray(db[colecao]) ? db[colecao].find(x => x.id === registroId) : null;
  const e = { id: novoId('aud'), ts: agoraISO(), usuario: u ? u.nome : 'sistema', acao, colecao, registroId, resumo, condoId: reg ? (colecao === 'condominios' ? reg.id : reg.condoId) : undefined };
  if (campos && campos.length) e.campos = campos;
  db.auditoria.push(e);
  if (db.auditoria.length > 20000) db.auditoria.splice(0, db.auditoria.length - 20000);
}
const IGNORAR_DIFF = ['anexos', 'logo', 'historico', 'comentarios', 'propostas', 'composicao', 'arquivo', 'execucoes'];
function diferencas(antes, depois) {
  const out = [];
  const curto = v => v == null ? '' : typeof v === 'object' ? JSON.stringify(v).slice(0, 120) : String(v).slice(0, 120);
  for (const k of Object.keys(depois)) {
    if (IGNORAR_DIFF.includes(k) || ['id', 'condoId'].includes(k)) continue;
    if (curto(antes[k]) !== curto(depois[k])) out.push({ campo: k, de: curto(antes[k]), para: curto(depois[k]) });
  }
  return out;
}

module.exports = { db, VERSAO_BANCO, carregar, migrar, BACKUP_DIR, backupDiario, salvar, novoId, auditar, IGNORAR_DIFF, diferencas };
