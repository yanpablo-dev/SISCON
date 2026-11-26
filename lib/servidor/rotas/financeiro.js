/* SISCON — rotas da API: composição da taxa, cobranças, pagamento de despesas, conciliação e pagamentos parciais (trecho de server.js sem alterar a lógica) */
'use strict';
const Calc = require('../../calc');
const { hoje } = require('../config');
const { db, salvar, novoId, auditar } = require('../banco');
const { Erro, enviarJSON, lerCorpo } = require('../http-util');
const { req_, centavos, dataISO, doCondo, lancamentoConciliado } = require('../validacoes');
const { previaLote, emitirLote, registrarPagamento, estornarPagamento } = require('../regras');
const { NAO_TRATADO: _NT } = require('../http-util');

module.exports = async function rotas_financeiro(ctx) {
  const { req, res, url, metodo, partes, rid, responder, u, exigir } = ctx; // eslint-disable-line no-unused-vars
  // ---- composição da taxa e regras de multa/juros
  if (partes[0] === 'condominios' && partes[2] === 'composicao' && metodo === 'PUT') {
    exigir('composicao');
    const c = db.condominios.find(x => x.id === partes[1]); if (!c) throw new Erro(404, 'Condomínio não encontrado.');
    const b = await lerCorpo(req);
    if (!Array.isArray(b.composicao)) throw new Erro(400, 'Composição inválida.');
    // valida tudo antes de alterar qualquer coisa
    b.composicao.forEach(i => { req_(i.nome, 'o nome do item'); if (!['fixo', 'percentual', 'fracao'].includes(i.tipo)) throw new Erro(400, 'Tipo de item inválido.'); if (!(Number(i.valor) >= 0)) throw new Erro(400, 'Valor inválido em ' + i.nome + '.'); });
    const m = b.config ? Number(b.config.multa) : c.config.multa, j = b.config ? Number(b.config.jurosMes) : c.config.jurosMes;
    if (!(m >= 0 && m <= 2)) throw new Erro(400, 'A multa por atraso em condomínio é limitada a 2% (Código Civil, art. 1.336 §1º).');
    if (!(j >= 0 && j <= 10)) throw new Erro(400, 'Juros inválidos.');
    c.composicao = b.composicao.map((i, k) => ({ id: i.id || 'it' + k + Date.now().toString(36), nome: String(i.nome), tipo: i.tipo, valor: i.tipo === 'percentual' ? Number(i.valor) : Math.round(Number(i.valor)), ativo: !!i.ativo, ordinaria: !!i.ordinaria }));
    c.config = Object.assign({}, c.config, { multa: m, jurosMes: j, rateio: (b.config && b.config.rateio) || c.config.rateio || 'fixo' });
    c.taxaPadrao = Calc.composicaoUnidade(c.composicao, null, db.unidades.filter(x => x.condoId === c.id).length || c.unidadesQtd).total;
    auditar(u, 'composicao', 'condominios', c.id, 'Composição da taxa atualizada'); salvar();
    return responder(200, c);
  }

  // ---- cobranças
  if (partes[0] === 'cobrancas' && metodo !== 'GET') {
    exigir('cobrancas');
    const b = await lerCorpo(req);
    if (partes[1] === 'previa') return enviarJSON(res, 200, previaLote(b));
    if (partes[1] === 'lote') return responder(201, emitirLote(u, b));
    if (partes[1] === 'enviar') {
      const ids = new Set(b.ids || []); let n = 0;
      db.cobrancas.forEach(c => { if (ids.has(c.id) && !c.enviada && c.status === 'emitida') { c.enviada = true; c.historico.push({ data: hoje(), acao: 'Disponibilizada (' + (b.canal || 'impressão/exportação') + ') — envio externo não realizado pelo sistema', usuario: u.nome }); n++; } });
      auditar(u, 'disponibilizar', 'cobrancas', '', n + ' cobranças'); salvar();
      return responder(200, { atualizadas: n });
    }
    const cob = db.cobrancas.find(c => c.id === partes[1]); if (!cob) throw new Erro(404, 'Cobrança não encontrada.');
    if (partes[2] === 'pagamento') return responder(200, registrarPagamento(u, cob, b));
    if (partes[2] === 'estorno') return responder(200, estornarPagamento(u, cob, b.pagamentoId, b.motivo));
    if (partes[2] === 'cancelar') {
      req_(b.motivo, 'o motivo do cancelamento');
      if (cob.pagamentos.some(p => !p.estornado)) throw new Erro(400, 'Estorne os pagamentos antes de cancelar a cobrança.');
      cob.status = 'cancelada'; cob.historico.push({ data: hoje(), acao: 'Cancelada: ' + b.motivo, usuario: u.nome });
      auditar(u, 'cancelar', 'cobrancas', cob.id, b.motivo); salvar();
      return responder(200, cob);
    }
    if (partes[2] === 'desconto') {
      centavos(b.desconto, 'desconto'); if (b.desconto > cob.valor) throw new Erro(400, 'Desconto maior que o valor da cobrança.');
      if (cob.pagamentos.some(p => !p.estornado)) throw new Erro(400, 'Não é possível alterar o desconto após pagamentos.');
      cob.desconto = b.desconto; cob.historico.push({ data: hoje(), acao: `Desconto ajustado para R$ ${(b.desconto / 100).toFixed(2).replace('.', ',')}${b.motivo ? ': ' + b.motivo : ''}`, usuario: u.nome });
      salvar(); return responder(200, cob);
    }
  }

  // ---- despesas: pagar
  if (partes[0] === 'despesas' && partes[2] === 'pagar' && metodo === 'POST') {
    exigir('despesas');
    const d = db.despesas.find(x => x.id === partes[1]); if (!d) throw new Erro(404, 'Despesa não encontrada.');
    if (d.status !== 'pendente') throw new Erro(400, 'Somente despesas pendentes podem ser pagas.');
    const b = await lerCorpo(req); dataISO(b.data, 'data de pagamento'); doCondo('contas', b.contaId, d.condoId);
    if (b.data > hoje()) throw new Erro(400, 'A data do pagamento não pode ser futura.');
    // pagamento parcial: a parte paga vira um lançamento "paga" vinculado; a despesa original fica pendente com o saldo
    if (b.valor !== undefined && b.valor !== d.valor) {
      centavos(b.valor, 'valor pago'); if (!b.valor) throw new Erro(400, 'Informe o valor pago.');
      if (b.valor > d.valor) throw new Erro(400, 'O valor pago é maior que o saldo da despesa.');
      const parte = Object.assign({}, d, { id: novoId('d'), valor: b.valor, status: 'paga', pagamento: b.data, contaId: b.contaId, recorrencia: 'Não recorrente', proximaGerada: false, parcialDe: d.id, anexos: b.comprovante ? [b.comprovante] : [], descricao: d.descricao + ' (pagamento parcial)', criadoEm: hoje(), criadoPor: u.nome });
      delete parte.parciais; delete parte.valorOriginal; delete parte.geradaDe;
      d.valorOriginal = d.valorOriginal || d.valor; d.valor -= b.valor; d.parciais = (d.parciais || []).concat([parte.id]);
      db.despesas.push(parte);
      auditar(u, 'pagamento-parcial', 'despesas', d.id, `${d.descricao}: pago ${b.valor}, saldo ${d.valor}`, [{ campo: 'valor', de: String(d.valor + b.valor), para: String(d.valor) }]);
      salvar(); return responder(200, d);
    }
    d.status = 'paga'; d.pagamento = b.data; d.contaId = b.contaId; if (b.comprovante) d.anexos = (d.anexos || []).concat([b.comprovante]);
    // recorrência: gera a próxima conta automaticamente (uma única vez)
    if (d.recorrencia === 'Mensal' && !d.proximaGerada) {
      const prox = Object.assign({}, d, { id: novoId('d'), valor: d.valorOriginal || d.valor, competencia: Calc.addMeses(d.competencia, 1), vencimento: Calc.addMeses(d.vencimento.slice(0, 7), 1) + d.vencimento.slice(7), pagamento: '', status: 'pendente', anexos: [], nf: '', proximaGerada: false, geradaDe: d.id });
      delete prox.parciais; delete prox.valorOriginal;
      const dd = Number(prox.vencimento.slice(8)); if (dd > 28) prox.vencimento = prox.vencimento.slice(0, 8) + '28';
      if (!db.despesas.some(x => x.geradaDe === d.id)) db.despesas.push(prox);
      d.proximaGerada = true;
    }
    auditar(u, 'pagar', 'despesas', d.id, d.descricao); salvar();
    return responder(200, d);
  }
  if (partes[0] === 'receitas' && partes[2] === 'receber' && metodo === 'POST') {
    exigir('receitas');
    const r = db.receitas.find(x => x.id === partes[1]); if (!r) throw new Erro(404, 'Receita não encontrada.');
    if (r.status !== 'prevista') throw new Erro(400, 'Somente receitas previstas podem ser marcadas como recebidas.');
    const b = await lerCorpo(req); dataISO(b.data, 'data de recebimento'); doCondo('contas', b.contaId, r.condoId);
    if (b.data > hoje()) throw new Erro(400, 'A data do recebimento não pode ser futura.');
    if (b.valor !== undefined && b.valor !== r.valor) {
      centavos(b.valor, 'valor recebido'); if (!b.valor) throw new Erro(400, 'Informe o valor recebido.');
      if (b.valor > r.valor) throw new Erro(400, 'O valor recebido é maior que o saldo previsto.');
      const parte = Object.assign({}, r, { id: novoId('r'), valor: b.valor, status: 'recebida', recebimento: b.data, contaId: b.contaId, parcialDe: r.id, anexos: [], descricao: r.descricao + ' (recebimento parcial)', criadoEm: hoje(), criadoPor: u.nome });
      delete parte.parciais; delete parte.valorOriginal;
      r.valorOriginal = r.valorOriginal || r.valor; r.valor -= b.valor; r.parciais = (r.parciais || []).concat([parte.id]);
      db.receitas.push(parte);
      auditar(u, 'recebimento-parcial', 'receitas', r.id, `${r.descricao}: recebido ${b.valor}, saldo ${r.valor}`, [{ campo: 'valor', de: String(r.valor + b.valor), para: String(r.valor) }]);
      salvar(); return responder(200, r);
    }
    r.status = 'recebida'; r.recebimento = b.data; r.contaId = b.contaId;
    auditar(u, 'receber', 'receitas', r.id, r.descricao); salvar();
    return responder(200, r);
  }

  // ---- conciliação bancária
  if (partes[0] === 'extrato' && metodo === 'POST' && ['importar', 'conciliar', 'desfazer', 'lancar'].includes(partes[1] === 'importar' ? 'importar' : partes[2])) {
    exigir('extrato');
    const b = await lerCorpo(req);
    if (partes[1] === 'importar') {
      const conta = db.contas.find(c => c.id === b.contaId); if (!conta) throw new Erro(400, 'Conta inválida.');
      let novos = 0, repetidos = 0;
      for (const l of b.linhas || []) {
        dataISO(l.data, 'data (linha do extrato)'); if (!Number.isInteger(l.valor) || !l.valor) continue;
        const chave = l.data + '|' + l.valor + '|' + String(l.descricao || '').trim();
        if (db.extrato.some(e => e.contaId === conta.id && e.data + '|' + e.valor + '|' + e.descricao === chave)) { repetidos++; continue; }
        db.extrato.push({ id: novoId('ex'), condoId: conta.condoId, contaId: conta.id, data: l.data, descricao: String(l.descricao || '').trim(), valor: l.valor, conciliado: null, importadoEm: hoje() });
        novos++;
      }
      auditar(u, 'importar-extrato', 'extrato', conta.id, `${novos} linhas`); salvar();
      return responder(200, { novos, repetidos });
    }
    const ex = db.extrato.find(e => e.id === partes[1]); if (!ex) throw new Erro(404, 'Movimentação não encontrada.');
    if (partes[2] === 'conciliar') {
      if (ex.conciliado) throw new Erro(400, 'Movimentação já conciliada.');
      const col = b.tipo === 'receita' ? 'receitas' : b.tipo === 'despesa' ? 'despesas' : null; if (!col) throw new Erro(400, 'Tipo inválido.');
      const l = db[col].find(x => x.id === b.id && x.condoId === ex.condoId); if (!l) throw new Erro(400, 'Lançamento não encontrado.');
      const realizado = b.tipo === 'receita' ? l.status === 'recebida' : l.status === 'paga';
      if (!realizado) throw new Erro(400, 'Só é possível conciliar lançamentos efetivamente ' + (b.tipo === 'receita' ? 'recebidos.' : 'pagos.'));
      if ((b.tipo === 'receita') !== (ex.valor > 0)) throw new Erro(400, 'Entradas só conciliam com receitas e saídas com despesas.');
      if (Math.abs(ex.valor) !== l.valor) throw new Erro(400, 'Os valores não correspondem.');
      if (l.contaId && l.contaId !== ex.contaId) throw new Erro(400, 'O lançamento pertence a outra conta bancária.');
      if (lancamentoConciliado(b.tipo, l.id)) throw new Erro(400, 'Este lançamento já está conciliado com outra movimentação.');
      ex.conciliado = { tipo: b.tipo, id: l.id, por: u.nome, em: hoje() };
      auditar(u, 'conciliar', 'extrato', ex.id, l.descricao); salvar();
      return responder(200, ex);
    }
    if (partes[2] === 'desfazer') { ex.conciliado = null; auditar(u, 'desfazer-conciliacao', 'extrato', ex.id, ''); salvar(); return responder(200, ex); }
    if (partes[2] === 'lancar') {
      if (ex.conciliado) throw new Erro(400, 'Movimentação já conciliada.');
      req_(b.descricao, 'a descrição'); req_(b.categoria, 'a categoria');
      let l;
      if (ex.valor < 0) { l = { id: novoId('d'), condoId: ex.condoId, descricao: b.descricao, fornecedor: b.fornecedor || '', categoria: b.categoria, nf: '', valor: -ex.valor, competencia: Calc.mesDe(ex.data), vencimento: ex.data, pagamento: ex.data, contaId: ex.contaId, recorrencia: 'Não recorrente', status: 'paga', anexos: [], obs: 'Criada a partir do extrato' }; db.despesas.push(l); ex.conciliado = { tipo: 'despesa', id: l.id, por: u.nome, em: hoje() }; }
      else { l = { id: novoId('r'), condoId: ex.condoId, descricao: b.descricao, categoria: b.categoria, unidadeId: b.unidadeId || '', valor: ex.valor, competencia: Calc.mesDe(ex.data), recebimento: ex.data, forma: 'Crédito em conta', contaId: ex.contaId, status: 'recebida', origem: null, obs: 'Criada a partir do extrato', anexos: [] }; db.receitas.push(l); ex.conciliado = { tipo: 'receita', id: l.id, por: u.nome, em: hoje() }; }
      auditar(u, 'lancar-extrato', 'extrato', ex.id, b.descricao); salvar();
      return responder(201, ex);
    }
  }

  // ---- desfazer pagamento/recebimento parcial: devolve o valor à conta original e cancela a parte (histórico mantido)
  if (['despesas', 'receitas'].includes(partes[0]) && partes[2] === 'desfazer-parcial' && metodo === 'POST') {
    const col = partes[0]; exigir(col);
    const parte = db[col].find(x => x.id === partes[1]); if (!parte || !parte.parcialDe) throw new Erro(404, 'Lançamento parcial não encontrado.');
    if (parte.status === 'cancelada') throw new Erro(400, 'Este lançamento parcial já foi desfeito.');
    if (lancamentoConciliado(col === 'receitas' ? 'receita' : 'despesa', parte.id)) throw new Erro(400, 'Desfaça a conciliação antes.');
    const orig = db[col].find(x => x.id === parte.parcialDe);
    if (!orig || !['pendente', 'prevista'].includes(orig.status)) throw new Erro(400, 'O lançamento original já foi quitado ou cancelado. Reabra-o antes de desfazer a parte paga.');
    orig.valor += parte.valor; parte.status = 'cancelada'; parte.canceladoEm = hoje(); parte.canceladoPor = u.nome;
    auditar(u, 'desfazer-parcial', col, orig.id, `${orig.descricao}: +${parte.valor} devolvido ao saldo`, [{ campo: 'valor', de: String(orig.valor - parte.valor), para: String(orig.valor) }]);
    salvar(); return responder(200, orig);
  }

  return _NT;
};
