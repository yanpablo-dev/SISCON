/* SISCON — rotas da API: SISCON Inteligência, backups automáticos e importação de planilhas (trecho de server.js sem alterar a lógica) */
'use strict';
const fs = require('fs');
const path = require('path');
const Integracoes = require('../../integracoes');
const { db, BACKUP_DIR, salvar, auditar } = require('../banco');
const { PERFIS } = require('../perfis');
const { Erro, enviarJSON, lerCorpo } = require('../http-util');
const { condoExiste, PROTEGIDOS } = require('../validacoes');
const { novoRegistro, IMPORTAVEIS } = require('../regras');
const { limiteIA, contextoIA } = require('../ia');
const { NAO_TRATADO: _NT } = require('../http-util');

module.exports = async function rotas_sistema(ctx) {
  const { req, res, url, metodo, partes, rid, responder, u, exigir } = ctx; // eslint-disable-line no-unused-vars
  // ---- SISCON Inteligência (somente leitura; nunca executa operações)
  if (partes[0] === 'ia') {
    if (!PERFIS[u.perfil].ia) throw new Erro(403, 'Seu perfil não tem acesso ao SISCON Inteligência.');
    const condoId = url.searchParams.get('condoId') || (metodo === 'POST' ? null : '');
    if (partes[1] === 'contexto' && metodo === 'GET') { condoExiste(condoId); return enviarJSON(res, 200, contextoIA(u, condoId)); }
    if (partes[1] === 'perguntar' && metodo === 'POST') {
      const b = await lerCorpo(req); condoExiste(b.condoId);
      const pergunta = String(b.pergunta || '').trim().slice(0, 2000); if (!pergunta) throw new Erro(400, 'Escreva a pergunta.');
      const lim = limiteIA.get(u.id) || []; const agora = Date.now(); const recentes = lim.filter(t => agora - t < 60000);
      if (recentes.length >= 10) throw new Erro(429, 'Muitas perguntas em sequência. Aguarde um minuto.');
      limiteIA.set(u.id, recentes.concat([agora]));
      const hist = (Array.isArray(b.historico) ? b.historico : []).slice(-6).map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '').slice(0, 4000) })).filter(m => m.content);
      const r = await Integracoes.ia.perguntar({ contexto: contextoIA(u, b.condoId), pergunta, historico: hist });
      auditar(u, 'consulta-ia', 'condominios', b.condoId, pergunta.slice(0, 160));
      salvar();
      return enviarJSON(res, 200, r);
    }
  }

  // ---- backups automáticos (somente administrador)
  if (partes[0] === 'backups' && metodo === 'GET') {
    exigir('usuarios');
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const lista = fs.readdirSync(BACKUP_DIR).filter(f => /^siscon-db-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().reverse();
    if (!partes[1]) return enviarJSON(res, 200, lista.map(f => ({ nome: f, tamanho: fs.statSync(path.join(BACKUP_DIR, f)).size })));
    if (!lista.includes(partes[1])) throw new Erro(404, 'Backup não encontrado.');
    const dados = JSON.parse(fs.readFileSync(path.join(BACKUP_DIR, partes[1]), 'utf8'));
    dados.usuarios = (dados.usuarios || []).map(x => Object.assign({}, x, { hash: undefined, salt: undefined }));
    auditar(u, 'baixar-backup', 'usuarios', '', partes[1]); salvar();
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="${partes[1]}"` });
    return res.end(JSON.stringify(dados, null, 1));
  }

  // ---- importação em lote de planilhas (simular = só valida, nada é gravado)
  if (partes[0] === 'importar' && metodo === 'POST') {
    const alvo = partes[1];
    if (!IMPORTAVEIS.includes(alvo)) throw new Erro(400, 'Tipo de importação inválido.');
    exigir(alvo);
    const b = await lerCorpo(req, 20 * 1024 * 1024);
    condoExiste(b.condoId);
    const regs = Array.isArray(b.registros) ? b.registros : [];
    if (!regs.length) throw new Erro(400, 'Nenhum registro para importar.');
    if (regs.length > 5000) throw new Erro(400, 'Importe no máximo 5.000 linhas por vez.');
    const criados = [], erros = [];
    regs.forEach((r, i) => {
      try {
        const limpo = Object.assign({}, r); PROTEGIDOS.forEach(k => delete limpo[k]); delete limpo._linha;
        const x = novoRegistro(u, alvo, Object.assign(limpo, { condoId: b.condoId }));
        x.importado = true; db[alvo].push(x); criados.push(x);   // entra já para detectar duplicidade entre linhas
      } catch (e) { erros.push({ linha: r._linha || i + 1, erro: e.message }); }
    });
    if (b.simular || (erros.length && !b.ignorarErros)) {
      const ids = new Set(criados.map(x => x.id)); db[alvo] = db[alvo].filter(x => !ids.has(x.id));
      return enviarJSON(res, 200, { simulado: true, validos: criados.length, erros });
    }
    auditar(u, 'importar', alvo, '', `${criados.length} registro(s) importado(s) de planilha`); salvar();
    return responder(201, { importados: criados.length, erros });
  }

  return _NT;
};
