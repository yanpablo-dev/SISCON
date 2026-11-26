/* SISCON — servidor: http-util (extraído de server.js sem alterar a lógica) */
'use strict';
const fs = require('fs');
const path = require('path');

// ---------------------------------------------------------------- Utilidades HTTP
class Erro extends Error { constructor(status, msg) { super(msg); this.status = status; } }
function enviarJSON(res, status, obj) {
  const corpo = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(corpo);
}
function lerCorpo(req, limite = 8 * 1024 * 1024) {
  return new Promise((ok, falha) => {
    let tam = 0; const partes = [];
    req.on('data', c => { tam += c.length; if (tam > limite) { falha(new Erro(413, 'Arquivo ou requisição muito grande.')); req.destroy(); } else partes.push(c); });
    req.on('end', () => { if (!partes.length) return ok({}); try { ok(JSON.parse(Buffer.concat(partes).toString('utf8'))); } catch (e) { falha(new Erro(400, 'JSON inválido.')); } });
    req.on('error', falha);
  });
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };
function servirArquivo(res, arquivo) {
  fs.readFile(arquivo, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('Não encontrado'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(arquivo)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}

// Idempotência: o navegador envia X-Request-Id; a mesma operação repetida devolve a mesma resposta
const respostas = new Map();
function lembrar(id, status, corpo) { if (!id) return; respostas.set(id, { status, corpo, ts: Date.now() }); if (respostas.size > 2000) { const k = respostas.keys().next().value; respostas.delete(k); } }
/* devolvido por um grupo de rotas quando a requisição não é dele */
const NAO_TRATADO = Symbol('nao-tratado');

module.exports = { Erro, enviarJSON, lerCorpo, MIME, servirArquivo, respostas, lembrar, NAO_TRATADO };
