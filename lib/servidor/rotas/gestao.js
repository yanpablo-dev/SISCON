/* SISCON — rotas da API: histórico, contratos, cotações, ordens de serviço, planos de manutenção e orçamento (trecho de server.js sem alterar a lógica) */
'use strict';
const Calc = require('../../calc');
const { hoje, agoraISO } = require('../config');
const { db, salvar, novoId, auditar } = require('../banco');
const { COLECOES, pode, podeAprovar } = require('../perfis');
const { Erro, enviarJSON, lerCorpo } = require('../http-util');
const { req_, centavos, dataISO, condoExiste, VALIDAR } = require('../validacoes');
const { NAO_TRATADO: _NT } = require('../http-util');

module.exports = async function rotas_gestao(ctx) {
  const { req, res, url, metodo, partes, rid, responder, u, exigir } = ctx; // eslint-disable-line no-unused-vars
  // ---- histórico de alterações de um registro (para quem pode ver o módulo)
  if (partes[0] === 'historico' && metodo === 'GET') {
    const col = partes[1]; if (!COLECOES.includes(col) || !pode(u, 'ler', col)) throw new Erro(403, 'Sem permissão para ver este histórico.');
    const ids = new Set([partes[2]]); (db[col] || []).forEach(x => { if (x.parcialDe === partes[2] || x.geradaDe === partes[2]) ids.add(x.id); });
    return enviarJSON(res, 200, db.auditoria.filter(a => a.colecao === col && ids.has(a.registroId)).slice().reverse());
  }

  // ---- contratos: aprovação, encerramento e cancelamento
  if (partes[0] === 'contratos' && partes[1] && ['aprovar', 'status'].includes(partes[2]) && metodo === 'POST') {
    const c = db.contratos.find(x => x.id === partes[1]); if (!c) throw new Erro(404, 'Contrato não encontrado.');
    const b = await lerCorpo(req);
    if (partes[2] === 'aprovar') {
      if (!podeAprovar(u)) throw new Erro(403, 'Somente síndico ou administrador aprovam contratações.');
      if (c.status !== 'Em aprovação') throw new Erro(400, 'Este contrato não está aguardando aprovação.');
      if (b.decisao === 'rejeitar') req_(b.obs, 'o motivo da rejeição');
      c.status = b.decisao === 'rejeitar' ? 'Rejeitado' : 'Ativo';
      c.aprovacao = { decisao: b.decisao === 'rejeitar' ? 'rejeitado' : 'aprovado', por: u.nome, em: agoraISO(), obs: String(b.obs || '') };
      c.historico.push({ data: hoje(), acao: (b.decisao === 'rejeitar' ? 'Rejeitado' : 'Aprovado') + (b.obs ? ': ' + b.obs : ''), usuario: u.nome });
      auditar(u, b.decisao === 'rejeitar' ? 'rejeitar' : 'aprovar', 'contratos', c.id, c.objeto); salvar();
      return responder(200, c);
    }
    exigir('contratos');
    if (!['Encerrado', 'Cancelado'].includes(b.status)) throw new Erro(400, 'Status inválido.');
    if (c.status !== 'Ativo' && b.status === 'Encerrado') throw new Erro(400, 'Somente contratos ativos podem ser encerrados.');
    req_(b.motivo, 'o motivo');
    c.status = b.status; c.historico.push({ data: hoje(), acao: b.status + ': ' + b.motivo, usuario: u.nome });
    auditar(u, b.status === 'Encerrado' ? 'encerrar' : 'cancelar', 'contratos', c.id, b.motivo); salvar();
    return responder(200, c);
  }

  // ---- cotações: aprovação da proposta escolhida
  if (partes[0] === 'cotacoes' && partes[1] && partes[2] === 'aprovar' && metodo === 'POST') {
    const c = db.cotacoes.find(x => x.id === partes[1]); if (!c) throw new Erro(404, 'Cotação não encontrada.');
    const b = await lerCorpo(req);
    if (b.decisao === 'cancelar') {
      exigir('cotacoes'); if (c.status !== 'Em cotação') throw new Erro(400, 'Somente cotações em andamento podem ser canceladas.'); req_(b.obs, 'o motivo');
      c.status = 'Cancelada'; c.aprovacao = { decisao: 'cancelada', por: u.nome, em: agoraISO(), obs: b.obs };
      auditar(u, 'cancelar', 'cotacoes', c.id, b.obs); salvar(); return responder(200, c);
    }
    if (!podeAprovar(u)) throw new Erro(403, 'Somente síndico ou administrador aprovam contratações.');
    if (c.status !== 'Em cotação') throw new Erro(400, 'Esta cotação já foi decidida.');
    if (b.decisao === 'rejeitar') { req_(b.obs, 'o motivo'); c.status = 'Rejeitada'; c.aprovacao = { decisao: 'rejeitada', por: u.nome, em: agoraISO(), obs: b.obs }; }
    else {
      if (c.propostas.length < 1) throw new Erro(400, 'Registre ao menos uma proposta antes de aprovar.');
      const p = c.propostas.find(x => x.id === b.propostaId); if (!p) throw new Erro(400, 'Selecione a proposta aprovada.');
      const menor = Math.min(...c.propostas.map(x => x.valor));
      if (p.valor > menor && !String(b.obs || '').trim()) throw new Erro(400, 'A proposta escolhida não é a de menor valor: informe a justificativa.');
      c.status = 'Aprovada'; c.escolhida = p.id; c.aprovacao = { decisao: 'aprovada', por: u.nome, em: agoraISO(), obs: String(b.obs || '') };
    }
    auditar(u, c.status === 'Aprovada' ? 'aprovar' : 'rejeitar', 'cotacoes', c.id, c.titulo); salvar();
    return responder(200, c);
  }

  // ---- ordens de serviço: mudança de status e conclusão (com lançamento opcional da despesa)
  if (partes[0] === 'ordens' && partes[1] && ['status', 'concluir'].includes(partes[2]) && metodo === 'POST') {
    exigir('ordens');
    const o = db.ordens.find(x => x.id === partes[1]); if (!o) throw new Erro(404, 'Ordem de serviço não encontrada.');
    const b = await lerCorpo(req);
    if (['Concluída', 'Cancelada'].includes(o.status)) throw new Erro(400, 'Ordem de serviço já encerrada.');
    if (partes[2] === 'status') {
      if (!['Aberta', 'Em execução', 'Aguardando fornecedor', 'Cancelada'].includes(b.status)) throw new Erro(400, 'Status inválido.');
      if (b.status === 'Cancelada') req_(b.motivo, 'o motivo do cancelamento');
      o.status = b.status; o.historico.push({ data: hoje(), acao: 'Status: ' + b.status + (b.motivo ? ' — ' + b.motivo : ''), usuario: u.nome });
      auditar(u, 'status', 'ordens', o.id, o.codigo + ' ' + b.status); salvar(); return responder(200, o);
    }
    dataISO(b.conclusao, 'data de conclusão'); if (b.conclusao > hoje()) throw new Erro(400, 'A data de conclusão não pode ser futura.');
    centavos(b.custo || 0, 'custo'); req_(b.servico, 'a descrição do serviço realizado');
    if (b.gerarDespesa) {
      if (!pode(u, 'escrever', 'despesas')) throw new Erro(403, 'Seu perfil não lança despesas. Conclua sem gerar despesa e peça ao financeiro para lançá-la.');
      if (!b.custo) throw new Erro(400, 'Informe o custo para gerar a despesa.'); req_(b.categoria, 'a categoria da despesa'); dataISO(b.vencimento, 'vencimento da despesa');
    }
    o.status = 'Concluída'; o.conclusao = b.conclusao; o.custo = b.custo || 0; o.servico = String(b.servico).slice(0, 2000);
    if (b.anexo) o.anexos = (o.anexos || []).concat([b.anexo]);
    o.historico.push({ data: hoje(), acao: 'Concluída' + (o.custo ? ` — custo R$ ${(o.custo / 100).toFixed(2).replace('.', ',')}` : ''), usuario: u.nome });
    if (b.gerarDespesa) {
      const forn = db.fornecedores.find(f => f.id === o.fornecedorId);
      const d = { id: novoId('d'), condoId: o.condoId, descricao: `${o.codigo} · ${o.titulo}`, fornecedor: forn ? forn.nome : '', fornecedorId: o.fornecedorId || '', equipamentoId: o.equipamentoId || '', ordemId: o.id, categoria: b.categoria, nf: b.nf || '', valor: o.custo, competencia: Calc.mesDe(b.conclusao), vencimento: b.vencimento, pagamento: '', contaId: '', recorrencia: 'Não recorrente', status: 'pendente', anexos: b.anexo ? [b.anexo] : [], obs: 'Gerada pela ordem de serviço ' + o.codigo, criadoEm: hoje(), criadoPor: u.nome };
      VALIDAR.despesas(d); db.despesas.push(d); o.despesaId = d.id;
      auditar(u, 'criar', 'despesas', d.id, d.descricao);
    }
    // ordem preventiva: avança o plano de manutenção
    const pl = o.planoId && db.planos.find(p => p.id === o.planoId);
    if (pl) { pl.execucoes.push({ data: b.conclusao, ordemId: o.id, usuario: u.nome }); pl.ultimaExecucao = b.conclusao; pl.proximaData = Calc.addMeses(b.conclusao.slice(0, 7), pl.periodicidadeMeses) + '-' + String(Math.min(28, +b.conclusao.slice(8))).padStart(2, '0'); }
    auditar(u, 'concluir', 'ordens', o.id, o.codigo + ' ' + o.titulo); salvar();
    return responder(200, o);
  }

  // ---- planos de manutenção: registrar execução sem ordem de serviço
  if (partes[0] === 'planos' && partes[1] && partes[2] === 'executar' && metodo === 'POST') {
    exigir('planos');
    const pl = db.planos.find(x => x.id === partes[1]); if (!pl) throw new Erro(404, 'Plano não encontrado.');
    const b = await lerCorpo(req); dataISO(b.data, 'data da execução'); if (b.data > hoje()) throw new Erro(400, 'A data não pode ser futura.');
    pl.execucoes.push({ data: b.data, obs: String(b.obs || '').slice(0, 500), usuario: u.nome }); pl.ultimaExecucao = b.data;
    pl.proximaData = Calc.addMeses(b.data.slice(0, 7), pl.periodicidadeMeses) + '-' + String(Math.min(28, +b.data.slice(8))).padStart(2, '0');
    auditar(u, 'executar', 'planos', pl.id, pl.titulo + ' em ' + b.data); salvar();
    return responder(200, pl);
  }

  // ---- orçamento anual: grava todas as linhas de um ano e tipo de uma vez
  // ---- plano de contas: carrega um modelo inteiro de uma vez (só quando o condomínio ainda não tem contas)
  if (partes[0] === 'planoContas' && partes[1] === 'modelo' && metodo === 'POST') {
    exigir('planoContas');
    const b = await lerCorpo(req); condoExiste(b.condoId);
    if (db.planoContas.some(c => c.condoId === b.condoId)) throw new Erro(409, 'Este condomínio já tem plano de contas. Exclua as contas antes de carregar o modelo.');
    const contas = (Array.isArray(b.contas) ? b.contas : []).slice(0, 500);
    if (!contas.length) throw new Erro(400, 'Modelo vazio.');
    const novas = [];
    const original = db.planoContas;
    try {
      contas.slice().sort((p, q) => p.codigo.split('.').length - q.codigo.split('.').length).forEach(c => {
        const x = { id: novoId('pla'), condoId: b.condoId, codigo: c.codigo, nome: c.nome, tipo: c.tipo, natureza: c.natureza, categoria: c.categoria || '', ativo: true };
        VALIDAR.planoContas(x); db.planoContas.push(x); novas.push(x);
      });
    } catch (e) { db.planoContas = original.filter(x => !novas.includes(x)); throw e; }
    auditar(u, 'criar', 'planoContas', novas[0].id, 'Plano de contas padrão carregado (' + novas.length + ' contas)'); salvar();
    return responder(201, { ok: true, contas: novas.length });
  }
  if (partes[0] === 'orcamento' && partes[1] === 'ano' && metodo === 'PUT') {
    exigir('orcamento');
    const b = await lerCorpo(req); condoExiste(b.condoId);
    const ano = Number(b.ano); if (!(ano >= 2000 && ano <= 2100)) throw new Erro(400, 'Ano inválido.');
    if (!['despesa', 'receita'].includes(b.tipo)) throw new Erro(400, 'Tipo inválido.');
    const linhas = Array.isArray(b.linhas) ? b.linhas : [];
    const vistos = new Set();
    linhas.forEach(l => { req_(l.categoria, 'a categoria'); if (vistos.has(l.categoria)) throw new Erro(400, 'Categoria repetida: ' + l.categoria); vistos.add(l.categoria); if (!Array.isArray(l.valores) || l.valores.length !== 12) throw new Erro(400, 'Informe os 12 meses de ' + l.categoria + '.'); l.valores.forEach(v => centavos(v, l.categoria)); });
    const antes = db.orcamento.filter(o => o.condoId === b.condoId && o.ano === ano && o.tipo === b.tipo);
    const totalAntes = antes.reduce((s, o) => s + o.valores.reduce((a, v) => a + v, 0), 0);
    db.orcamento = db.orcamento.filter(o => !(o.condoId === b.condoId && o.ano === ano && o.tipo === b.tipo));
    linhas.filter(l => l.valores.some(v => v > 0)).forEach(l => db.orcamento.push({ id: novoId('orc'), condoId: b.condoId, ano, tipo: b.tipo, categoria: String(l.categoria), valores: l.valores, atualizadoEm: hoje(), atualizadoPor: u.nome }));
    const totalDepois = linhas.reduce((s, l) => s + l.valores.reduce((a, v) => a + v, 0), 0);
    db.auditoria.push({ id: novoId('aud'), ts: agoraISO(), usuario: u.nome, acao: 'orcamento', colecao: 'orcamento', registroId: `${ano}-${b.tipo}`, resumo: `Orçamento ${ano} (${b.tipo}s) atualizado`, condoId: b.condoId, campos: [{ campo: 'total anual', de: String(totalAntes), para: String(totalDepois) }] });
    salvar(); return responder(200, { ok: true, linhas: db.orcamento.filter(o => o.condoId === b.condoId && o.ano === ano && o.tipo === b.tipo).length });
  }

  return _NT;
};
