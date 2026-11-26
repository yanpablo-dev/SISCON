/* SISCON — servidor: ia (extraído de server.js sem alterar a lógica) */
'use strict';
const os = require('os');
const Calc = require('../calc');
const { hoje } = require('./config');
const { db } = require('./banco');
const { pode, docVisivel } = require('./perfis');

// ---------------------------------------------------------------- Contexto do SISCON Inteligência
/*
 * Resumo dos dados que o perfil do usuário pode ver, enviado ao serviço de IA (quando configurado).
 * Minimização (LGPD): sem CPF, e-mail, telefone ou nome de moradores — unidades são identificadas pelo número.
 * Valores em reais (número decimal).
 */
const limiteIA = new Map();
function contextoIA(u, condoId) {
  const h = hoje(); const mesAtual = h.slice(0, 7); const ano = +h.slice(0, 4);
  const c = db.condominios.find(x => x.id === condoId);
  const ver = col => pode(u, 'ler', col) ? db[col].filter(x => x.condoId === condoId) : null;
  const r$ = v => Math.round(v) / 100;
  const somaV = l => l.reduce((s, x) => s + x.valor, 0);
  const meses = []; for (let i = 11; i >= 0; i--) meses.push(Calc.addMeses(mesAtual, -i));
  const unid = ver('unidades') || []; const uNome = id => { const x = unid.find(y => y.id === id); return x ? (x.bloco && x.bloco !== 'Único' ? x.bloco + '-' : '') + x.numero : '?'; };
  const forn = ver('fornecedores') || []; const fNome = id => (forn.find(f => f.id === id) || {}).nome || '';
  const ctx = { dataReferencia: h, condominio: c ? { nome: c.nome, unidades: unid.length } : null, observacoes: ['Valores em reais (R$).', 'Competência = mês de referência do lançamento.', 'Seções ausentes não são visíveis ao perfil do usuário ou não possuem registros.'] };
  const rec = ver('receitas'), desp = ver('despesas');
  if (rec && desp) {
    const contas = ver('contas') || [];
    ctx.saldoEmCaixa = r$(contas.reduce((s, x) => s + x.saldoInicial, 0) + somaV(rec.filter(r => r.status === 'recebida')) - somaV(desp.filter(d => d.status === 'paga')));
    ctx.receitasEDespesasPorMes = meses.map(m => ({ mes: m, receitasRecebidas: r$(somaV(rec.filter(r => r.status === 'recebida' && r.competencia === m))), despesas: r$(somaV(desp.filter(d => d.status !== 'cancelada' && d.competencia === m))) }));
    const cats = {}; desp.filter(d => d.status !== 'cancelada' && meses.slice(-6).includes(d.competencia)).forEach(d => { const k = d.categoria; cats[k] = cats[k] || {}; cats[k][d.competencia] = (cats[k][d.competencia] || 0) + d.valor; });
    Object.values(cats).forEach(m => Object.keys(m).forEach(k => { m[k] = r$(m[k]); }));
    ctx.despesasPorCategoriaUltimos6Meses = cats;
    ctx.contasAPagarPendentes = desp.filter(d => d.status === 'pendente').sort((a, b) => a.vencimento.localeCompare(b.vencimento)).slice(0, 40).map(d => ({ descricao: d.descricao, fornecedor: d.fornecedor || fNome(d.fornecedorId), categoria: d.categoria, valor: r$(d.valor), vencimento: d.vencimento, vencida: d.vencimento < h }));
    ctx.receitasPrevistas = rec.filter(r => r.status === 'prevista').slice(0, 30).map(r => ({ descricao: r.descricao, categoria: r.categoria, valor: r$(r.valor), competencia: r.competencia }));
    const pf = {}; desp.filter(d => d.status === 'paga' && d.pagamento >= Calc.addMeses(mesAtual, -11) + '-01').forEach(d => { const k = d.fornecedor || fNome(d.fornecedorId) || '(sem fornecedor)'; pf[k] = (pf[k] || 0) + d.valor; });
    ctx.pagamentosPorFornecedor12Meses = Object.entries(pf).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([f, v]) => ({ fornecedor: f, total: r$(v) }));
  }
  const cobs = ver('cobrancas');
  if (cobs) {
    const cfg = (c && c.config) || {}; const porU = {};
    cobs.forEach(cb => { const s = Calc.situacao(cb, cfg, h); if (s.status !== 'vencida') return; const p = porU[cb.unidadeId] || (porU[cb.unidadeId] = { unidade: uNome(cb.unidadeId), cobrancas: 0, saldoAtualizado: 0, maiorAtrasoDias: 0 }); p.cobrancas++; p.saldoAtualizado += s.saldo; p.maiorAtrasoDias = Math.max(p.maiorAtrasoDias, s.diasAtraso); });
    const l = Object.values(porU).sort((a, b) => b.saldoAtualizado - a.saldoAtualizado);
    ctx.inadimplencia = { unidadesInadimplentes: l.length, percentualUnidades: unid.length ? Math.round(l.length / unid.length * 1000) / 10 : 0, totalAtualizado: r$(l.reduce((s, p) => s + p.saldoAtualizado, 0)), regras: { multaPct: cfg.multa, jurosMesPct: cfg.jurosMes }, porUnidade: l.slice(0, 40).map(p => Object.assign(p, { saldoAtualizado: r$(p.saldoAtualizado) })) };
  }
  const orc = ver('orcamento');
  if (orc && desp) {
    const mesesAno = meses.filter(m => +m.slice(0, 4) === ano);
    ctx.orcamentoAnoAtual = orc.filter(o => o.ano === ano).map(o => { const prev = mesesAno.reduce((s, m) => s + o.valores[+m.slice(5) - 1], 0); const lista = o.tipo === 'despesa' ? desp.filter(d => d.status !== 'cancelada') : (rec || []).filter(r => r.status === 'recebida'); const real = somaV(lista.filter(x => x.categoria === o.categoria && mesesAno.includes(x.competencia))); return { tipo: o.tipo, categoria: o.categoria, previstoAnual: r$(o.valores.reduce((a, v) => a + v, 0)), previstoAteMesAtual: r$(prev), realizadoAteMesAtual: r$(real) }; });
  }
  const ctr = ver('contratos');
  if (ctr) ctx.contratos = ctr.filter(x => ['Ativo', 'Em aprovação'].includes(x.status)).map(x => ({ objeto: x.objeto, fornecedor: fNome(x.fornecedorId), status: x.status, valor: r$(x.valor || 0), periodicidade: x.periodicidade, inicio: x.inicio, fim: x.fim || null, diasParaVencer: x.fim ? Calc.dias(h, x.fim) : null }));
  const oc = ver('ocorrencias');
  if (oc) ctx.ocorrenciasEmAberto = oc.filter(o => ['Aberta', 'Em andamento', 'Aguardando fornecedor'].includes(o.status)).map(o => ({ titulo: o.titulo, categoria: o.categoria, prioridade: o.prioridade, status: o.status, abertura: o.abertura, prazo: o.prazo || null, atrasada: !!(o.prazo && o.prazo < h) }));
  const os = ver('ordens');
  if (os) ctx.ordensDeServicoAbertas = os.filter(o => !['Concluída', 'Cancelada'].includes(o.status)).map(o => ({ codigo: o.codigo, titulo: o.titulo, tipo: o.tipo, status: o.status, prazo: o.prazo || null, atrasada: !!(o.prazo && o.prazo < h) }));
  const pl = ver('planos'), eq = ver('equipamentos');
  if (pl && eq) ctx.manutencoesPreventivasProximos60Dias = pl.filter(p => p.ativo !== false && p.proximaData <= Calc.addDias(h, 60)).map(p => ({ titulo: p.titulo, equipamento: (eq.find(e => e.id === p.equipamentoId) || {}).nome, proximaData: p.proximaData, atrasada: p.proximaData < h }));
  const docs = pode(u, 'ler', 'documentos') ? db.documentos.filter(d => d.condoId === condoId && d.validade && docVisivel(u, d)) : null;
  if (docs) ctx.documentosComValidade = docs.filter(d => d.validade <= Calc.addDias(h, 90)).map(d => ({ titulo: d.titulo, categoria: d.categoria, validade: d.validade, vencido: d.validade < h }));
  return ctx;
}

module.exports = { limiteIA, contextoIA };
