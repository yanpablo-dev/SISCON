/* SISCON — servidor: sessoes (extraído de server.js sem alterar a lógica) */
'use strict';
const { db } = require('./banco');

// ---------------------------------------------------------------- Sessões
const sessoes = new Map(); // token -> { userId, expira }
const tentativas = new Map(); // ip -> { n, ate }
function usuarioDaReq(req) {
  const cookie = req.headers.cookie || '';
  const m = cookie.match(/(?:^|;\s*)siscon=([a-f0-9]{64})/);
  if (!m) return null;
  const s = sessoes.get(m[1]);
  if (!s || s.expira < Date.now()) { sessoes.delete(m[1]); return null; }
  const u = db.usuarios.find(x => x.id === s.userId && x.ativo);
  return u || null;
}

module.exports = { sessoes, tentativas, usuarioDaReq };
