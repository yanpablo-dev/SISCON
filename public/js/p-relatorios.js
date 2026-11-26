/* SISCON — Relatórios (pré-visualização, CSV/Excel, PDF e impressão) */
'use strict';

function mesesEntre(de, ate) { const r = []; let m = de; while (m <= ate && r.length < 60) { r.push(m); m = Calc.addMeses(m, 1); } return r; }
const pctTxt = (v, t) => t ? (v / t * 100).toFixed(1).replace('.', ',') + '%' : '—';

/* cada relatório devolve seções { titulo, cab, linhas, total, dinheiro: [índices de colunas monetárias] } com valores brutos */
const RELATORIOS = {
  balancete: { t: 'Balancete mensal', d: 'Receitas, despesas, saldo inicial e final, comparação entre meses.', ic: 'grafico', fin: true, gerar(de, ate) {
    const meses = mesesEntre(de, ate);
    const linhas = meses.map(m => { const ini = saldoCaixa(fimMes(Calc.addMeses(m, -1))); const rec = soma(D.receitas.filter(r => r.status === 'recebida' && Calc.mesDe(r.recebimento) === m), r => r.valor); const des = soma(D.despesas.filter(x => x.status === 'paga' && Calc.mesDe(x.pagamento) === m), x => x.valor); return [compLongo(m), ini, rec, des, rec - des, ini + rec - des]; });
    const cr = {}, cd = {};
    D.receitas.filter(r => r.status === 'recebida' && Calc.mesDe(r.recebimento) >= de && Calc.mesDe(r.recebimento) <= ate).forEach(r => { cr[r.categoria] = (cr[r.categoria] || 0) + r.valor; });
    D.despesas.filter(x => x.status === 'paga' && Calc.mesDe(x.pagamento) >= de && Calc.mesDe(x.pagamento) <= ate).forEach(x => { cd[x.categoria] = (cd[x.categoria] || 0) + x.valor; });
    const tr = soma(Object.values(cr)), td = soma(Object.values(cd));
    return [
      { titulo: 'Movimento mensal (regime de caixa)', cab: ['Mês', 'Saldo inicial', 'Receitas', 'Despesas', 'Resultado', 'Saldo final'], dinheiro: [1, 2, 3, 4, 5], linhas, total: linhas.length ? ['Período', linhas[0][1], soma(linhas, l => l[2]), soma(linhas, l => l[3]), soma(linhas, l => l[4]), linhas[linhas.length - 1][5]] : null },
      { titulo: 'Receitas por categoria', cab: ['Categoria', 'Valor', '%'], dinheiro: [1], linhas: Object.entries(cr).sort((a, b) => b[1] - a[1]).map(([c, v]) => [c, v, pctTxt(v, tr)]), total: ['Total', tr, '100%'] },
      { titulo: 'Despesas por categoria', cab: ['Categoria', 'Valor', '%'], dinheiro: [1], linhas: Object.entries(cd).sort((a, b) => b[1] - a[1]).map(([c, v]) => [c, v, pctTxt(v, td)]), total: ['Total', td, '100%'] },
    ];
  } },
  inadimplencia: { t: 'Inadimplência por unidade', d: 'Débitos por unidade, faixas de atraso, acordos e total em aberto.', ic: 'alerta', fin: true, gerar() {
    const I = inadimplencia();
    return [
      { titulo: 'Faixas de atraso (posição em ' + dt(hoje()) + ')', cab: ['Faixa', 'Unidades', 'Cobranças', 'Valor atualizado'], dinheiro: [3], linhas: Object.values(I.faixas).map(f => [f.l, f.u.size, f.n, f.v]), total: ['Total', I.unidades.length, soma(Object.values(I.faixas), f => f.n), I.total] },
      { titulo: 'Débitos por unidade', cab: ['Unidade', 'Responsável', 'Cobranças', 'Original', 'Juros e multas', 'Atualizado', 'Vencimento mais antigo', 'Contatos/acordos'], dinheiro: [3, 4, 5], linhas: I.unidades.map(p => [nomeU(p.u), p.resp ? p.resp.nome : p.u.responsavel || '', p.cobs.length, p.original, p.encargos, p.atualizado, dt(p.maisAntigo), p.contatos.map(c => c.tipo + ' ' + dt(c.data)).join(' | ')]), total: ['Total', '', soma(I.unidades, p => p.cobs.length), I.original, soma(I.unidades, p => p.encargos), I.total, '', ''] },
    ];
  } },
  fluxo: { t: 'Fluxo de caixa', d: 'Entradas, saídas, saldos e previsões.', ic: 'tendencia', fin: true, gerar(de, ate) {
    const atual = mesAtual(); const atras = Math.max(1, mesesEntre(de, atual).length); const frente = ate > atual ? mesesEntre(Calc.addMeses(atual, 1), ate).length : 0;
    const l = fluxoCaixa(atras, frente).filter(x => x.mes >= de && x.mes <= ate);
    return [{ titulo: 'Fluxo de caixa', cab: ['Mês', 'Saldo inicial', 'Entradas realizadas', 'Saídas realizadas', 'Entradas previstas', 'Saídas previstas', 'Saldo final', 'Observação'], dinheiro: [1, 2, 3, 4, 5, 6], linhas: l.map(x => [compLongo(x.mes), x.ini, x.recR, x.desR, x.recP, x.desP, x.fim, x.estimado ? 'estimado' : x.futuro ? 'previsto' : 'realizado']) }];
  } },
  ocorrencias: { t: 'Relatório de ocorrências', d: 'Por categoria e período: quantidade, atrasos, tempo de atendimento e reincidência.', ic: 'ferramenta', cat: () => CAT_OC, gerar(de, ate, cat) {
    const l = D.ocorrencias.filter(o => Calc.mesDe(o.abertura) >= de && Calc.mesDe(o.abertura) <= ate && (!cat || o.categoria === cat));
    const linhas = CAT_OC.filter(c => !cat || c === cat).map(c => { const os = l.filter(o => o.categoria === c); const res = os.filter(o => o.conclusao); const locais = {}; os.forEach(o => { const k = (o.local || '').toLowerCase(); locais[k] = (locais[k] || 0) + 1; }); return [c, os.length, os.filter(ocAberta).length, res.length, res.length ? (soma(res, o => Calc.dias(o.abertura, o.conclusao)) / res.length).toFixed(1).replace('.', ',') : '—', Object.values(locais).filter(n => n > 1).length]; }).filter(x => x[1] > 0);
    return [{ titulo: 'Ocorrências por categoria', cab: ['Categoria', 'Total', 'Em aberto', 'Resolvidas', 'Tempo médio (dias)', 'Locais reincidentes'], linhas, total: ['Total', l.length, l.filter(ocAberta).length, l.filter(o => o.conclusao).length, '', ''] },
      { titulo: 'Lista de ocorrências', cab: ['Abertura', 'Título', 'Categoria', 'Local', 'Responsável', 'Status'], linhas: l.sort((a, b) => a.abertura.localeCompare(b.abertura)).map(o => [dt(o.abertura), o.titulo, o.categoria, o.local || '', o.responsavel || '', o.status]) }];
  } },
  despesas: { t: 'Despesas por categoria', d: 'Valores, percentuais e comparação mensal.', ic: 'pizza', fin: true, cat: () => catDespesa(), gerar(de, ate, cat) { return matrizCategoria(D.despesas.filter(x => x.status !== 'cancelada'), de, ate, cat, catDespesa(), 'Despesas por categoria (competência)'); } },
  receitas: { t: 'Receitas por categoria', d: 'Taxas condominiais, multas e juros, receitas extras.', ic: 'dinheiro', fin: true, cat: () => catReceita(), gerar(de, ate, cat) { return matrizCategoria(D.receitas.filter(r => r.status === 'recebida'), de, ate, cat, catReceita(), 'Receitas recebidas por categoria (competência)'); } },
  moradores: { t: 'Moradores e unidades', d: 'Cadastros, ocupação e situação das unidades.', ic: 'pessoas', gerar() {
    const st = {}; D.unidades.forEach(u => { st[u.status] = (st[u.status] || 0) + 1; });
    const fin = podeLer('cobrancas');
    return [{ titulo: 'Ocupação', cab: ['Situação', 'Unidades', '%'], linhas: Object.entries(st).map(([s, n]) => [s, n, pctTxt(n, D.unidades.length)]), total: ['Total', D.unidades.length, '100%'] },
      { titulo: 'Moradores por vínculo', cab: ['Vínculo', 'Ativos', 'Inativos', 'Com acesso ao app'], linhas: ['Proprietário', 'Inquilino', 'Dependente'].map(v => [v, D.moradores.filter(m => m.vinculo === v && m.status === 'Ativo').length, D.moradores.filter(m => m.vinculo === v && m.status !== 'Ativo').length, D.moradores.filter(m => m.vinculo === v && m.app).length]) },
      { titulo: 'Unidades', cab: ['Unidade', 'Tipo', 'Responsável', 'Moradores ativos', 'Status', ...(fin ? ['Situação financeira'] : [])], linhas: D.unidades.map(u => [nomeU(u), u.tipo, u.responsavel || '', (D.morPorU[u.id] || []).filter(m => m.status === 'Ativo').length, u.status, ...(fin ? [D.cobrancas.some(c => c.unidadeId === u.id && D.sit[c.id].status === 'vencida') ? 'Inadimplente' : 'Em dia'] : [])]) }];
  } },
  orcamento: { t: 'Orçamento previsto x realizado', d: 'Comparação por categoria e mês entre o orçamento anual e os valores realizados.', ic: 'alvo', fin: true, req: 'orcamento', gerar(de, ate) {
    const anos = [...new Set(mesesEntre(de, ate).map(m => +m.slice(0, 4)))];
    return anos.flatMap(ano => ['despesa', 'receita'].map(tipo => {
      const meses = mesesEntre(de, ate).filter(m => +m.slice(0, 4) === ano).map(m => +m.slice(5) - 1);
      const l = orcadoVsRealizado(ano, tipo).map(r => { const p = soma(meses.map(i => r.prevMes[i])), re = soma(meses.map(i => r.realMes[i])); return [r.categoria, p, re, re - p, p ? pctTxt(re - p, p) : '—']; }).filter(x => x[1] || x[2]);
      return { titulo: `${tipo === 'despesa' ? 'Despesas' : 'Receitas'} ${ano} (${compTxt(ano + '-' + String(meses[0] + 1).padStart(2, '0'))} a ${compTxt(ano + '-' + String(meses[meses.length - 1] + 1).padStart(2, '0'))})`, cab: ['Categoria', 'Orçado', 'Realizado', 'Desvio', 'Desvio %'], dinheiro: [1, 2, 3], linhas: l, total: ['Total', soma(l, x => x[1]), soma(l, x => x[2]), soma(l, x => x[3]), ''] };
    }));
  } },
  manutencao: { t: 'Relatório de manutenção', d: 'Ordens de serviço, custos por equipamento e preventivas executadas.', ic: 'martelo', req: 'ordens', gerar(de, ate) {
    const noPer = d => d && Calc.mesDe(d) >= de && Calc.mesDe(d) <= ate;
    const os = D.ordens.filter(o => noPer(o.abertura) || noPer(o.conclusao));
    const linhasEq = D.equipamentos.map(e => { const l = os.filter(o => o.equipamentoId === e.id); const c = l.filter(o => o.status === 'Concluída' && noPer(o.conclusao)); const pe = D.planos.filter(p => p.equipamentoId === e.id).flatMap(p => (p.execucoes || []).filter(x => noPer(x.data))); return [e.nome, e.tipo, l.length, c.length, l.filter(o => o.tipo === 'Corretiva').length, pe.length, soma(c, o => o.custo || 0)]; }).filter(x => x[2] || x[5]);
    const sem = os.filter(o => !o.equipamentoId);
    if (sem.length) linhasEq.push(['(sem equipamento)', '', sem.length, sem.filter(o => o.status === 'Concluída').length, sem.filter(o => o.tipo === 'Corretiva').length, 0, soma(sem.filter(o => o.status === 'Concluída' && noPer(o.conclusao)), o => o.custo || 0)]);
    return [{ titulo: 'Por equipamento', cab: ['Equipamento', 'Tipo', 'Ordens', 'Concluídas', 'Corretivas', 'Preventivas executadas', 'Custo'], dinheiro: [6], linhas: linhasEq, total: ['Total', '', soma(linhasEq, x => x[2]), soma(linhasEq, x => x[3]), soma(linhasEq, x => x[4]), soma(linhasEq, x => x[5]), soma(linhasEq, x => x[6])] },
      { titulo: 'Ordens de serviço', cab: ['Código', 'Abertura', 'Serviço', 'Tipo', 'Equipamento', 'Fornecedor', 'Status', 'Conclusão', 'Custo'], dinheiro: [8], linhas: os.sort((a, b) => a.abertura.localeCompare(b.abertura)).map(o => [o.codigo, dt(o.abertura), o.titulo, o.tipo, nomeEq(o.equipamentoId), (D.fornMap[o.fornecedorId] || {}).nome || '', o.status, dt(o.conclusao), o.custo || 0]) },
      { titulo: 'Preventivas programadas (próximos 90 dias)', cab: ['Data', 'Manutenção', 'Equipamento', 'Situação'], linhas: D.planos.filter(p => planoAtivo(p) && p.proximaData <= Calc.addDias(hoje(), 90)).sort((a, b) => a.proximaData.localeCompare(b.proximaData)).map(p => [dt(p.proximaData), p.titulo, nomeEq(p.equipamentoId), p.proximaData < hoje() ? 'Atrasada' : 'Programada']) }];
  } },
  contratos: { t: 'Relatório de contratos', d: 'Contratos ativos, vigência, valores e pagamentos por fornecedor.', ic: 'contrato', req: 'contratos', gerar(de, ate) {
    const fin = podeLer('despesas');
    const pagos = c => soma(D.despesas.filter(x => x.contratoId === c.id && x.status === 'paga' && Calc.mesDe(x.pagamento) >= de && Calc.mesDe(x.pagamento) <= ate), x => x.valor);
    const l = D.contratos.filter(c => c.status !== 'Rejeitado').sort((a, b) => (a.fim || '9999').localeCompare(b.fim || '9999'));
    const sit = c => { const s = situacaoContrato(c); return s === 'vencido' ? 'Vencido' : s === 'avencer' ? 'A vencer' : c.status; };
    return [{ titulo: 'Contratos', cab: ['Objeto', 'Fornecedor', 'Situação', 'Valor', 'Periodicidade', 'Início', 'Fim', 'Renovação automática', ...(fin ? ['Pago no período'] : [])], dinheiro: fin ? [3, 8] : [3], linhas: l.map(c => [c.objeto, nomeForn(c.fornecedorId), sit(c), c.valor || 0, c.periodicidade || '', dt(c.inicio), c.fim ? dt(c.fim) : 'indeterminado', c.renovacaoAutomatica ? 'sim' : 'não', ...(fin ? [pagos(c)] : [])]) },
      ...(fin ? [{ titulo: 'Pagamentos por fornecedor no período', cab: ['Fornecedor', 'Pagamentos', 'Total pago'], dinheiro: [2], linhas: D.fornecedores.map(f => { const p = despesasDoForn(f).filter(x => x.status === 'paga' && Calc.mesDe(x.pagamento) >= de && Calc.mesDe(x.pagamento) <= ate); return [f.nome, p.length, soma(p, x => x.valor)]; }).filter(x => x[1]).sort((a, b) => b[2] - a[2]) }] : [])];
  } },
  pagamentos: { t: 'Relatório de pagamentos', d: 'Cobranças emitidas, pagas e pendências.', ic: 'boleto', fin: true, gerar(de, ate) {
    const cobs = D.cobrancas.filter(c => c.competencia >= de && c.competencia <= ate && c.status !== 'cancelada');
    const linhas = mesesEntre(de, ate).map(m => { const cs = cobs.filter(c => c.competencia === m); const pagas = cs.filter(c => D.sit[c.id].status === 'paga'); return [compLongo(m), cs.length, soma(cs, c => c.valor - c.desconto), pagas.length, soma(cs, c => D.sit[c.id].pago), cs.length - pagas.length, soma(cs, c => D.sit[c.id].saldo)]; });
    return [{ titulo: 'Resumo por competência', cab: ['Competência', 'Emitidas', 'Valor emitido', 'Pagas', 'Valor recebido', 'Pendentes', 'Saldo atualizado'], dinheiro: [2, 4, 6], linhas, total: ['Total', soma(linhas, l => l[1]), soma(linhas, l => l[2]), soma(linhas, l => l[3]), soma(linhas, l => l[4]), soma(linhas, l => l[5]), soma(linhas, l => l[6])] },
      { titulo: 'Cobranças pendentes', cab: ['Código', 'Unidade', 'Competência', 'Vencimento', 'Saldo atualizado', 'Status'], dinheiro: [4], linhas: cobs.filter(c => D.sit[c.id].saldo > 0).map(c => [c.codigo, nomeU(D.uMap[c.unidadeId]), compTxt(c.competencia), dt(c.vencimento), D.sit[c.id].saldo, BADGE[D.sit[c.id].status][0]]) }];
  } },
};
function matrizCategoria(lista, de, ate, cat, cats, titulo) {
  const meses = mesesEntre(de, ate); const l = lista.filter(x => x.competencia >= de && x.competencia <= ate && (!cat || x.categoria === cat));
  const usadas = [...new Set(cats.concat(l.map(x => x.categoria)))].filter(c => (!cat || c === cat) && l.some(x => x.categoria === c));
  const total = soma(l, x => x.valor);
  const linhas = usadas.map(c => { const vs = meses.map(m => soma(l.filter(x => x.categoria === c && x.competencia === m), x => x.valor)); const t = soma(vs); return [c, ...vs, t, pctTxt(t, total)]; }).sort((a, b) => b[meses.length + 1] - a[meses.length + 1]);
  const din = meses.map((_, i) => i + 1).concat([meses.length + 1]);
  return [{ titulo, cab: ['Categoria', ...meses.map(compTxt), 'Total', '%'], dinheiro: din, linhas, total: ['Total', ...meses.map(m => soma(l.filter(x => x.competencia === m), x => x.valor)), total, '100%'] }];
}

function gerarRel() {
  const k = fv('rel-sel'); const R = RELATORIOS[k];
  const de = fv('rel-de', Calc.addMeses(mesAtual(), -5)), ate = fv('rel-ate', mesAtual()), cat = fv('rel-cat');
  return { R, k, de, ate, cat, secoes: R.gerar(de <= ate ? de : ate, ate >= de ? ate : de, cat) };
}
const celula = (s, i, v) => (s.dinheiro || []).includes(i) && typeof v === 'number' ? brl(v) : esc(v);
ACOES.relCSV = () => { const g = gerarRel(); const linhas = []; g.secoes.forEach(s => { linhas.push([s.titulo]); linhas.push(s.cab); s.linhas.forEach(l => linhas.push(l.map((v, i) => (s.dinheiro || []).includes(i) && typeof v === 'number' ? csvValor(v) : v))); if (s.total) linhas.push(s.total.map((v, i) => (s.dinheiro || []).includes(i) && typeof v === 'number' ? csvValor(v) : v)); linhas.push([]); }); baixarCSV(g.k + '-' + g.de + '-a-' + g.ate, [g.R.t + ' · ' + D.condo.nome + ' · ' + compTxt(g.de) + ' a ' + compTxt(g.ate)], linhas); };
ACOES.relXLS = () => { const g = gerarRel(); baixarXLS(g.k + '-' + g.de + '-a-' + g.ate, g.secoes.map(s => ({ titulo: s.titulo, cab: s.cab, linhas: s.linhas.concat(s.total ? [s.total] : []).map(l => l.map((v, i) => (s.dinheiro || []).includes(i) && typeof v === 'number' ? v / 100 : v)) }))); };
ACOES.relPDF = () => { const g = gerarRel(); imprimir(g.R.t, `<h1>${esc(g.R.t)}</h1><p class="muted">Período: ${compLongo(g.de)} a ${compLongo(g.ate)}${g.cat ? ' · Categoria: ' + esc(g.cat) : ''}</p>` + g.secoes.map(s => `<h2>${esc(s.titulo)}</h2>${s.linhas.length ? `<table><tr>${s.cab.map((c, i) => `<th class="${i ? 'dir' : ''}">${esc(c)}</th>`).join('')}</tr>${s.linhas.map(l => `<tr>${l.map((v, i) => `<td class="${i ? 'dir' : ''}">${celula(s, i, v)}</td>`).join('')}</tr>`).join('')}${s.total ? `<tr class="tot">${s.total.map((v, i) => `<td class="${i ? 'dir' : ''}">${celula(s, i, v)}</td>`).join('')}</tr>` : ''}</table>` : '<p class="muted">Sem registros no período.</p>'}`).join('')); };

PAGINAS.relatorios = () => {
  const disp = Object.entries(RELATORIOS).filter(([, r]) => (!r.fin || podeLer('receitas')) && (!r.req || podeLer(r.req)));
  const k = fv('rel-sel');
  if (!k || !disp.some(([x]) => x === k)) return `${cabecalho('Análises', 'Relatórios', 'Relatórios gerados a partir dos dados registrados, com exportação para PDF e Excel/CSV.')}
    <div class="grade g4">${disp.map(([key, r]) => `<div class="card rel-card" data-act="aba" data-g="rel-sel" data-v="${key}"><div class="ic">${ic(r.ic, 22)}</div><div><h3>${r.t}</h3><p>${r.d}</p></div></div>`).join('')}</div>`;
  const g = gerarRel();
  return `<button class="voltar" data-act="aba" data-g="rel-sel" data-v="">${ic('esq', 16)} Todos os relatórios</button>
  ${cabecalho('Relatórios', esc(g.R.t), esc(D.condo.nome) + ' · ' + g.R.d, `<button class="btn leve" data-act="relXLS">${ic('baixar', 16)} Excel</button><button class="btn leve" data-act="relCSV">${ic('baixar', 16)} CSV</button><button class="btn leve" data-act="relPDF">${ic('imprimir', 16)} PDF / imprimir</button>`)}
  <div class="filtros"><label class="muted peq">De <input type="month" data-f="rel-de" value="${g.de}"></label><label class="muted peq">até <input type="month" data-f="rel-ate" value="${g.ate}"></label>${g.R.cat ? sel('rel-cat', [['', 'Todas as categorias'], ...g.R.cat()], '', 'Categoria') : ''}</div>
  ${g.secoes.map((s, n) => `<div class="card ${n ? 'mt' : ''}"><div class="card-cab"><h3>${esc(s.titulo)}</h3></div>${s.linhas.length ? `<div class="tabela-wrap"><table><thead><tr>${s.cab.map((c, i) => `<th class="${i ? 'dir' : ''}">${esc(c)}</th>`).join('')}</tr></thead><tbody>${s.linhas.map(l => `<tr>${l.map((v, i) => `<td class="${i ? 'dir' : ''}">${celula(s, i, v)}</td>`).join('')}</tr>`).join('')}${s.total ? `<tr class="total">${s.total.map((v, i) => `<td class="${i ? 'dir' : ''}">${celula(s, i, v)}</td>`).join('')}</tr>` : ''}</tbody></table></div>` : estadoVazio('Sem registros no período', 'Ajuste o período ou registre movimentações.', 'relatorio')}</div>`).join('')}`;
};
