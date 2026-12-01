/* SISCON — roteador da API: sessão e encaminhamento para os grupos de rotas */
'use strict';
const crypto = require('crypto');
const Seed = require('../seed');
const { SESSAO_HORAS, DEMO_ONLINE, agoraISO } = require('./config');
const { db, salvar, auditar } = require('./banco');
const { pode, publicoUsuario } = require('./perfis');
const { sessoes, tentativas, usuarioDaReq } = require('./sessoes');
const { Erro, enviarJSON, lerCorpo, respostas, lembrar, NAO_TRATADO } = require('./http-util');
const { dadosPara } = require('./regras');
const GRUPOS = [require('./rotas/conta'), require('./rotas/financeiro'), require('./rotas/gestao'), require('./rotas/sistema'), require('./rotas/crud')];

async function api(req, res, url) {
  const metodo = req.method;
  const partes = url.pathname.replace(/^\/api\//, '').split('/').filter(Boolean);
  const rid = req.headers['x-request-id'];
  if (rid && metodo !== 'GET' && respostas.has(rid)) { const r = respostas.get(rid); return enviarJSON(res, r.status, r.corpo); }
  const responder = (status, corpo) => { if (metodo !== 'GET') lembrar(rid, status, corpo); enviarJSON(res, status, corpo); };

  // ---- login / sessão
  if (partes[0] === 'login' && metodo === 'POST') {
    const ip = req.socket.remoteAddress; const t = tentativas.get(ip) || { n: 0, ate: 0 };
    if (t.ate > Date.now()) throw new Erro(429, 'Muitas tentativas. Aguarde 1 minuto.');
    const b = await lerCorpo(req);
    const u = db.usuarios.find(x => x.email.toLowerCase() === String(b.email || '').trim().toLowerCase() && x.ativo);
    const ok = u && crypto.timingSafeEqual(Buffer.from(Seed.hashSenha(String(b.senha || ''), u.salt).hash, 'hex'), Buffer.from(u.hash, 'hex'));
    if (!ok) { t.n++; if (t.n >= 5) { t.ate = Date.now() + 60000; t.n = 0; } tentativas.set(ip, t); throw new Erro(401, 'E-mail ou senha incorretos.'); }
    tentativas.delete(ip);
    const token = crypto.randomBytes(32).toString('hex');
    sessoes.set(token, { userId: u.id, expira: Date.now() + SESSAO_HORAS * 3600000 });
    auditar(u, 'login', 'usuarios', u.id, ip);
    res.setHeader('Set-Cookie', `siscon=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSAO_HORAS * 3600}`);
    return enviarJSON(res, 200, publicoUsuario(u));
  }
  // ---- "esqueceu a senha": registra o pedido para o administrador (o envio por e-mail depende da integração de e-mail)
  // a resposta é sempre a mesma, para não revelar quais e-mails estão cadastrados
  if (partes[0] === 'senha' && partes[1] === 'esqueci' && metodo === 'POST') {
    const ip = req.socket.remoteAddress; const chave = 'esq:' + ip; const t = tentativas.get(chave) || { n: 0, ate: 0 };
    if (t.ate > Date.now()) throw new Erro(429, 'Muitos pedidos seguidos. Aguarde alguns minutos.');
    t.n++; if (t.n >= 5) { t.ate = Date.now() + 10 * 60000; t.n = 0; } tentativas.set(chave, t);
    const b = await lerCorpo(req);
    const email = String(b.email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Erro(400, 'Informe um e-mail válido.');
    const alvo = db.usuarios.find(x => x.email.toLowerCase() === email && x.ativo);
    if (alvo) { alvo.pedidoSenha = { em: agoraISO(), ip }; auditar(alvo, 'pedido-senha', 'usuarios', alvo.id, 'Pediu redefinição de senha pela tela de login'); salvar(); }
    return enviarJSON(res, 200, { ok: true });
  }
  if (partes[0] === 'logout') {
    const m = (req.headers.cookie || '').match(/siscon=([a-f0-9]{64})/); if (m) sessoes.delete(m[1]);
    res.setHeader('Set-Cookie', 'siscon=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
    return enviarJSON(res, 200, { ok: true });
  }
  const u = usuarioDaReq(req);
  if (!u) throw new Erro(401, 'Sessão expirada. Faça login novamente.');
  if (partes[0] === 'me') return enviarJSON(res, 200, publicoUsuario(u));
  if (partes[0] === 'dados' && metodo === 'GET') return enviarJSON(res, 200, dadosPara(u));

  const exigir = col => { if (!pode(u, 'escrever', col)) throw new Erro(403, 'Seu perfil não tem permissão para esta operação.'); };

  if (DEMO_ONLINE && metodo !== 'GET' && (['senha', 'usuarios', 'anexos', 'certificados', 'importar'].includes(partes[0]) || partes[2] === 'certificado'))
    throw new Erro(403, 'Na demonstração online esta operação está desativada.');

  const ctx = { req, res, url, metodo, partes, rid, responder, u, exigir };
  for (const grupo of GRUPOS) if ((await grupo(ctx)) !== NAO_TRATADO) return;
  throw new Erro(404, 'Rota não encontrada.');
}

module.exports = { api };
