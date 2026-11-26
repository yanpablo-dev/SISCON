/* SISCON — Visão analítica (gráficos financeiros + central de inteligência) e Auditoria (central de atividades).
   Regra: dado efetivo, estimativa e sugestão aparecem sempre identificados. */
'use strict';

const SELO = { efetivo: ['Dado efetivo', 'verde'], estimativa: ['Estimativa', 'laranja'], sugestao: ['Sugestão', 'azul'], indice: ['Índice calculado', 'azul'] };
const selo = t => `<span class="selo selo-${t}">${SELO[t][0]}</span>`;

/* arrecadação: valor emitido (cobranças com vencimento no mês) x recebido de cobranças (pagamentos no mês) */
function serieArrecadacao(meses) {
  return meses.map(m => {
    const emit = D.cobrancas.filter(c => !['cancelada', 'rascunho'].includes(c.status) && Calc.mesDe(c.vencimento) === m);
    let receb = 0; D.cobrancas.forEach(c => (c.pagamentos || []).forEach(p => { if (!p.estornado && Calc.mesDe(p.data) === m) receb += p.valor; }));
    const emitido = soma(emit, c => D.sit[c.id].liquido);
    const pagasNoPrazo = soma(emit, c => soma((c.pagamentos || []).filter(p => !p.estornado && p.data <= c.vencimento), p => p.valor));
    return { mes: m, emitido, recebido: receb, noPrazo: emitido ? Math.min(100, pagasNoPrazo / emitido * 100) : null };
  });
}
/* despesas pagas depois do vencimento no período (sinal de multa/juros evitáveis) */
const pagasEmAtraso = (de, ate) => D.despesas.filter(x => x.status === 'paga' && x.pagamento && x.vencimento && x.pagamento > x.vencimento && x.competencia >= de && x.competencia <= ate);

function centralInteligencia(n) {
  const mes = mesAtual(); const ini = Calc.addMeses(mes, -(n - 1)); const h = hoje();
  const fl = fluxoCaixa(1, 3); const prox = fl[1]; const k = kpis(); const I = inadimplencia();
  const itens = [];
  const add = (tipo, nivel, icone, titulo, texto, link) => itens.push({ tipo, nivel, icone, titulo, texto, link });
  // previsões (estimativas)
  if (prox) {
    add('estimativa', '', 'tendencia', `Previsão de receitas em ${compLongo(prox.mes).toLowerCase()}`, `${brl(prox.recP)} a receber${prox.estimado ? ' — inclui estimativa pela taxa padrão × unidades' : ' em cobranças já emitidas e receitas previstas'}.`, 'fluxo');
    add('estimativa', '', 'carteira', `Projeção de despesas em ${compLongo(prox.mes).toLowerCase()}`, `${brl(prox.desP)} — ${prox.estimado ? 'complementada pela média de despesas dos últimos 3 meses' : 'despesas pendentes já lançadas'}.`, 'fluxo');
    const fim = fl[fl.length - 1];
    add('estimativa', fim.fim >= 0 ? 'verde' : 'vermelho', 'banco', `Saldo projetado em ${compLongo(fim.mes).toLowerCase()}`, `${brl(fim.fim)} se as cobranças forem pagas e as despesas previstas se confirmarem.`, 'fluxo');
  }
  // dados efetivos
  const aum = podeLer('despesas') && typeof aumentosIncomuns === 'function' ? aumentosIncomuns(mes).concat(aumentosIncomuns(Calc.addMeses(mes, -1)).map(a => Object.assign(a, { anterior: true }))) : [];
  aum.slice(0, 4).forEach(a => add('efetivo', 'vermelho', 'alerta', `Despesa fora do padrão: ${a.categoria}`, `${brl(a.atual)} em ${compTxt(a.anterior ? Calc.addMeses(mes, -1) : mes)}, +${pct(a.pct)} sobre a média de ${brl(a.media)} dos 3 meses anteriores.`, 'lancamentos'));
  const despVenc = D.despesas.filter(x => x.status === 'pendente' && x.vencimento <= Calc.addDias(h, 7));
  if (despVenc.length) add('efetivo', despVenc.some(x => x.vencimento < h) ? 'vermelho' : 'laranja', 'relogio', `${despVenc.length} conta(s) a pagar vencida(s) ou vencendo em 7 dias`, `Total ${brl(soma(despVenc, x => x.valor))}${despVenc.some(x => x.vencimento < h) ? ` · ${despVenc.filter(x => x.vencimento < h).length} já vencida(s)` : ''}.`, 'financeiro');
  const ctrV = D.contratos.filter(c => ['avencer', 'vencido'].includes(situacaoContrato(c)));
  if (ctrV.length) add('efetivo', 'laranja', 'contrato', `${ctrV.length} contrato(s) no prazo de aviso ou vencido(s)`, ctrV.slice(0, 3).map(c => `${c.objeto} (${dt(c.fim)})`).join(' · '), 'fornecedores');
  if (I.unidades.length) add('efetivo', 'vermelho', 'boleto', `Cobranças em atraso: ${I.unidades.length} unidade(s)`, `${brl(I.total)} atualizado (${brl(I.original)} de principal) · ${pct(I.pct)} de inadimplência${I.faixas.mais90.u.size ? ` · ${I.faixas.mais90.u.size} acima de 90 dias` : ''}.`, 'inadimplencia');
  else if (D.cobrancas.length) add('efetivo', 'verde', 'check', 'Nenhuma cobrança em atraso', 'Todas as cobranças vencidas foram quitadas.', 'boletos');
  // sugestões baseadas nos dados
  const desp = D.despesas.filter(x => x.status !== 'cancelada' && x.competencia >= ini && x.competencia <= mes);
  const tot = soma(desp, x => x.valor);
  if (tot) {
    const porCat = {}; desp.forEach(x => { porCat[x.categoria || 'Outros'] = (porCat[x.categoria || 'Outros'] || 0) + x.valor; });
    const [cat, v] = Object.entries(porCat).sort((a, b) => b[1] - a[1])[0];
    if (v / tot >= .35) add('sugestao', '', 'alvo', `Concentração em ${cat}`, `${pct(v / tot * 100, 0)} das despesas do período (${brl(v)}). Revisar contratos e cotar fornecedores desta categoria tem o maior potencial de economia.`, 'fornecedores');
  }
  const atrasadas = pagasEmAtraso(ini, mes);
  if (atrasadas.length) add('sugestao', '', 'calendario', `${atrasadas.length} despesa(s) paga(s) após o vencimento`, `Somam ${brl(soma(atrasadas, x => x.valor))} no período. Agendar os pagamentos evita multa e juros de fornecedores.`, 'lancamentos');
  const renov = D.contratos.filter(c => c.status === 'Ativo' && c.renovacaoAutomatica && c.fim && c.fim <= Calc.addDias(h, 90));
  if (renov.length) add('sugestao', '', 'contrato', `${renov.length} contrato(s) com renovação automática em até 90 dias`, `Renegociar antes da renovação: ${renov.slice(0, 2).map(c => c.objeto).join(', ')}${renov.length > 2 ? '…' : ''}.`, 'fornecedores');
  aum.slice(0, 1).forEach(a => add('sugestao', '', 'busca', `Investigar o aumento em ${a.categoria}`, 'Confira notas fiscais, consumo e reajustes do mês antes do fechamento.', 'lancamentos'));
  if (k.saldo > 0 && D.contas.length) { const media = soma(serieMensal(3, Calc.addMeses(mes, -1)), s => s.despesas) / 3; if (media && k.saldo / media < 1) add('sugestao', '', 'banco', 'Reserva de caixa abaixo de 1 mês de despesas', `O saldo atual cobre ${(k.saldo / media).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mês de despesas. Avalie formar fundo de reserva.`, 'fluxo'); }
  return itens;
}

PAGINAS.analitica = () => {
  const n = +fv('an-per', '6'); const mes = mesAtual();
  const meses = mesesAte(n); const ini = meses[0];
  const serie = serieMensal(n); const resultado = serie.map(s => s.receitas - s.despesas);
  const saldos = meses.map(m => m === mes ? saldoCaixa() : saldoCaixa(fimMes(m)));
  const flx = fluxoCaixa(n, 3); const iAtual = flx.findIndex(l => l.atual);
  const proj = flx.filter(l => l.futuro);
  const hc = historicoCobrancas(n); const nU = D.unidades.length || 1;
  const arr = serieArrecadacao(meses);
  const I = inadimplencia();
  const noPer = comp => comp && comp >= ini && comp <= mes;
  const porCat = {}; D.despesas.filter(x => x.status !== 'cancelada' && noPer(x.competencia)).forEach(x => { porCat[x.categoria || 'Outros'] = (porCat[x.categoria || 'Outros'] || 0) + x.valor; });
  let cats = Object.entries(porCat).sort((a, b) => b[1] - a[1]);
  if (cats.length > 7) cats = cats.slice(0, 6).concat([['Demais categorias', soma(cats.slice(6), c => c[1])]]);
  const cobs = D.cobrancas.filter(c => !['cancelada', 'rascunho'].includes(D.sit[c.id].status) && noPer(Calc.mesDe(c.vencimento)));
  const grupoCob = [['Pagas', ['paga'], COR.verde], ['A vencer', ['pendente', 'emitida'], COR.azul], ['Pagas parcialmente', ['parcial'], COR.ciano], ['Vencidas', ['vencida'], COR.vermelho]]
    .map(([nome, sts, cor]) => { const l = cobs.filter(c => sts.includes(D.sit[c.id].status)); return { nome, cor, valor: soma(l, c => D.sit[c.id].liquido), extra: l.length + ' cobrança' + (l.length === 1 ? '' : 's') }; });
  // comparativo entre meses
  const m1 = fv('an-m1', Calc.addMeses(mes, -1)), m2 = fv('an-m2', mes);
  const catsCmp = [...new Set(D.despesas.filter(x => x.status !== 'cancelada' && [m1, m2].includes(x.competencia)).map(x => x.categoria || 'Outros'))];
  const vCat = (cat, m) => soma(D.despesas.filter(x => x.status !== 'cancelada' && (x.categoria || 'Outros') === cat && x.competencia === m), x => x.valor);
  const linhasCmp = catsCmp.map(c => ({ c, a: vCat(c, m1), b: vCat(c, m2) })).sort((x, y) => Math.abs(y.b - y.a) - Math.abs(x.b - x.a));
  const [sm1] = serieMensal(1, m1), [sm2] = serieMensal(1, m2);
  const totRes = soma(resultado);
  const arrTot = soma(arr, a => a.emitido), recTot = soma(arr, a => a.recebido);
  const intel = centralInteligencia(n);
  const saude = saudeFinanceira();
  const filtroIn = fv('an-in', '');
  const visIn = intel.filter(x => !filtroIn || x.tipo === filtroIn);

  return `${cabecalho('Visão geral', 'Visão analítica', 'Gráficos financeiros e inteligência calculados dos lançamentos. Dados efetivos, estimativas e sugestões aparecem identificados.', segmentado('an-per', [['3', '3 meses'], ['6', '6 meses'], ['12', '12 meses']], '6'))}
  <div class="grade g4 kpis">
    ${cardIndicador({ rotulo: 'Receitas no período', icone: 'dinheiro', cor: 'verde', valor: soma(serie, s => s.receitas), sub: 'recebidas, por competência', serie: serie.map(s => s.receitas) })}
    ${cardIndicador({ rotulo: 'Despesas no período', icone: 'carteira', cor: 'laranja', valor: soma(serie, s => s.despesas), sub: 'lançadas, exceto canceladas', serie: serie.map(s => s.despesas) })}
    ${cardIndicador({ rotulo: 'Resultado no período', icone: 'tendencia', cor: totRes >= 0 ? 'ciano' : 'vermelho', valor: totRes, sub: `média de ${brl(Math.round(totRes / n))} por mês`, serie: resultado })}
    ${cardIndicador({ rotulo: 'Taxa de arrecadação', icone: 'boleto', valor: arrTot ? Math.round(recTot / arrTot * 1000) / 10 : 0, fmt: 'pct', sub: arrTot ? `${brl(recTot)} recebidos de ${brl(arrTot)} emitidos` : 'sem cobranças no período', serie: arr.map(a => a.emitido ? a.recebido / a.emitido * 100 : 0) })}
  </div>

  <div class="secao-tit">Receitas, despesas e saldo</div>
  <div class="grade g-2-1">
    <div class="card"><div class="card-cab"><div><h3>Receitas x despesas ${selo('efetivo')}</h3><p>Regime de competência · linha = resultado do mês</p></div>
      <div class="legenda"><span><i style="background:${COR.azul}"></i>Receitas</span><span><i style="background:${COR.azul2}"></i>Despesas</span><span><i style="background:${COR.ciano}"></i>Resultado</span></div></div>
      ${grafBarras({ rotulos: serie.map(s => compTxt(s.mes)), series: [{ nome: 'Receitas', cor: COR.azul, valores: serie.map(s => s.receitas) }, { nome: 'Despesas', cor: COR.azul2, valores: serie.map(s => s.despesas) }], linha: { nome: 'Resultado', cor: COR.ciano, valores: resultado } })}</div>
    <div class="card"><div class="card-cab"><div><h3>Situação das cobranças</h3><p>Vencimento no período · valor emitido</p></div></div>
      ${cobs.length ? grafRosca({ itens: grupoCob, centro: String(cobs.length), rotuloCentro: cobs.length === 1 ? 'cobrança' : 'cobranças' }) : estadoVazio('Sem cobranças no período', 'Gere as cobranças em Boletos e cobranças.', 'boleto')}</div>
  </div>
  <div class="grade g2 mt">
    <div class="card"><div class="card-cab"><div><h3>Evolução do saldo mensal ${selo('efetivo')}</h3><p>Saldo de todas as contas no fim de cada mês</p></div></div>
      ${D.contas.length ? grafLinha({ rotulos: meses.map(compTxt), series: [{ nome: 'Saldo', cor: COR.azul, valores: saldos, area: true }], altura: 230 }) : estadoVazio('Nenhuma conta bancária', 'Cadastre as contas em Financeiro.', 'banco')}</div>
    <div class="card"><div class="card-cab"><div><h3>Fluxo de caixa projetado ${selo('estimativa')}</h3><p>Realizado até hoje e projeção dos próximos 3 meses (tracejado)</p></div><a class="btn fantasma peq" href="#/fluxo">Detalhar</a></div>
      ${D.contas.length ? grafLinha({ rotulos: flx.map(l => compTxt(l.mes)), series: [{ nome: 'Saldo final', cor: COR.ciano, valores: flx.map(l => l.fim), area: true }], tracejarDesde: iAtual >= 0 ? iAtual : null, marcarHoje: iAtual >= 0 ? iAtual : null, altura: 200 }) : ''}
      ${proj.length ? `<div class="tabela-wrap"><table class="tabela-comp"><thead><tr><th>Mês</th><th class="dir">Entradas previstas</th><th class="dir">Saídas previstas</th><th class="dir">Saldo final</th></tr></thead><tbody>${proj.map(l => `<tr><td class="nowrap">${compTxt(l.mes)}${l.estimado ? ' <span class="selo selo-est selo-mini" title="Inclui estimativa pela taxa padrão e média de despesas">est.</span>' : ''}</td><td class="dir num verde-t">${brl(l.recP)}</td><td class="dir num vermelho-t">${brl(l.desP)}</td><td class="dir num forte">${brl(l.fim)}</td></tr>`).join('')}</tbody></table></div>` : ''}</div>
  </div>

  <div class="secao-tit">Despesas, inadimplência e arrecadação</div>
  <div class="grade g2">
    <div class="card"><div class="card-cab"><div><h3>Distribuição de despesas por categoria</h3><p>Lançadas no período (exceto canceladas)</p></div><a class="btn fantasma peq" href="#/lancamentos">Ver despesas</a></div>
      ${cats.length ? grafRosca({ itens: cats.map(([nome, valor], i) => ({ nome, valor, cor: COR_SERIE[i % COR_SERIE.length] })) }) : estadoVazio('Sem despesas no período', 'As despesas lançadas aparecem agrupadas por categoria.', 'pizza')}</div>
    <div class="card"><div class="card-cab"><div><h3>Indicador de inadimplência</h3><p>% de unidades com débito vencido no fim de cada mês</p></div><a class="btn fantasma peq" href="#/inadimplencia">Detalhar</a></div>
      <div class="mini-stats"><div><small>Hoje</small><b class="num ${I.pct ? 'vermelho-t' : 'verde-t'}">${pct(I.pct)}</b></div><div><small>Valor atualizado</small><b class="num">${brl(I.total)}</b></div><div><small>Unidades</small><b class="num">${I.unidades.length} de ${D.unidades.length}</b></div></div>
      ${D.cobrancas.length ? grafLinha({ rotulos: hc.map(x => compTxt(x.mes)), series: [{ nome: 'Inadimplência', cor: COR.vermelho, valores: hc.map(x => Math.round(x.unidades.size / nU * 1000) / 10), area: true }], fmt: v => pct(v), eixo: v => pct(v, 0), altura: 170 }) : estadoVazio('Sem cobranças', 'A inadimplência aparece após emitir cobranças.', 'boleto')}
      <div class="faixas">${Object.values(I.faixas).map(f => `<div><small>${f.l}</small><b class="num">${f.u.size}</b><span>${brl0(f.v)}</span></div>`).join('')}</div></div>
  </div>
  <div class="grade g2 mt">
    <div class="card"><div class="card-cab"><div><h3>Evolução da arrecadação ${selo('efetivo')}</h3><p>Emitido (vencimento no mês) x recebido de cobranças (data do pagamento)</p></div>
      <div class="legenda"><span><i style="background:${COR.azul2}"></i>Emitido</span><span><i style="background:${COR.verde}"></i>Recebido</span></div></div>
      ${grafBarras({ rotulos: arr.map(a => compTxt(a.mes)), series: [{ nome: 'Emitido', cor: COR.azul2, valores: arr.map(a => a.emitido) }, { nome: 'Recebido', cor: COR.verde, valores: arr.map(a => a.recebido) }], altura: 220 })}
      <div class="legenda" style="margin-top:8px">${arr.filter(a => a.noPrazo != null).slice(-3).map(a => `<span>${compTxt(a.mes)}: <b>${pct(a.noPrazo, 0)}</b> pago até o vencimento</span>`).join('') || '<span class="muted">Sem cobranças emitidas no período.</span>'}</div></div>
    <div class="card"><div class="card-cab"><div><h3>Comparativo entre meses</h3><p>Despesas por categoria</p></div>
      <div class="acoes"><input type="month" data-f="an-m1" value="${esc(m1)}" aria-label="Primeiro mês"><span class="muted">x</span><input type="month" data-f="an-m2" value="${esc(m2)}" aria-label="Segundo mês"></div></div>
      <div class="mini-stats"><div><small>Receitas</small><b class="num">${brl0(sm1.receitas)} → ${brl0(sm2.receitas)}</b>${tendencia(sm2.receitas, sm1.receitas)}</div><div><small>Despesas</small><b class="num">${brl0(sm1.despesas)} → ${brl0(sm2.despesas)}</b>${tendencia(sm2.despesas, sm1.despesas, true)}</div></div>
      ${linhasCmp.length ? `<div class="tabela-wrap"><table class="tabela-comp"><thead><tr><th>Categoria</th><th class="dir">${compTxt(m1)}</th><th class="dir">${compTxt(m2)}</th><th class="dir">Diferença</th></tr></thead><tbody>${linhasCmp.slice(0, 8).map(l => `<tr><td>${esc(l.c)}</td><td class="dir num">${brl(l.a)}</td><td class="dir num">${brl(l.b)}</td><td class="dir num ${l.b > l.a ? 'vermelho-t' : l.b < l.a ? 'verde-t' : ''}">${l.b - l.a > 0 ? '+' : ''}${brl(l.b - l.a)}</td></tr>`).join('')}</tbody></table></div>` : estadoVazio('Sem despesas nos meses escolhidos', 'Escolha outros meses para comparar.', 'grafico')}</div>
  </div>

  <div class="secao-tit">Central de inteligência financeira<span class="secao-acao">${segmentado('an-in', [['', 'Tudo'], ['efetivo', 'Dados efetivos'], ['estimativa', 'Estimativas'], ['sugestao', 'Sugestões']], '')}</span></div>
  <div class="aviso" style="margin-bottom:16px">${ic('escudo', 16)}<span>Análises calculadas pelo SISCON a partir dos registros, sem IA. <b>Estimativas</b> são projeções e podem não se confirmar; <b>sugestões</b> indicam onde olhar, não decisões. Confira os números nas telas de origem.</span></div>
  <div class="grade g-2-1">
    <div class="insights">${visIn.length ? visIn.map(x => `<div class="insight ${x.nivel}" ${x.link && paginaPermitida(x.link) ? `data-act="ir" data-h="${x.link}" role="link" tabindex="0"` : ''}><span class="in-ic">${ic(x.icone, 18)}</span><div><div class="in-topo">${selo(x.tipo)}</div><b>${esc(x.titulo)}</b><p>${esc(x.texto)}</p></div></div>`).join('') : estadoVazio('Nada a destacar', 'Não há análises deste tipo para o período.', 'check')}</div>
    <div class="card"><div class="card-cab"><div><h3>Saúde financeira ${selo('indice')}</h3><p>Componentes do índice</p></div>${chipInfo('saude')}</div>
      ${saude ? medidorSaude(saude, 120) + (saude.comp.length ? `<div class="saude-lista">${saude.comp.map(c => `<div><div class="topo-b"><span>${esc(c.nome)} <small>peso ${c.peso}</small></span><b class="num">${Math.round(c.nota * 100)}%</b></div><div class="trilho"><div style="width:${Math.round(c.nota * 100)}%"></div></div><small>${esc(c.det)}</small></div>`).join('')}</div>` : '') : estadoVazio('Sem acesso', 'Seu perfil não vê receitas e despesas.', 'escudo')}</div>
  </div>`;
};

// ------------------------------------------------------------------ Auditoria: central de atividades
PAGINAS.auditoria = () => {
  const grupo = fv('au-g', ''), q = norm(fv('au-q', ''));
  const lista = D.atividades.filter(a => (!grupo || (GRUPO_ATIV[grupo] || []).includes(a.colecao)) && (!q || norm(a.usuario + ' ' + textoAtividade(a)).includes(q)));
  const admin = S.user.perfil === 'admin';
  const porUsuario = {}; D.atividades.forEach(a => { porUsuario[a.usuario] = (porUsuario[a.usuario] || 0) + 1; });
  const cont = g => D.atividades.filter(a => (GRUPO_ATIV[g] || []).includes(a.colecao)).length;
  return `${cabecalho('Operação', 'Auditoria', 'Linha do tempo das operações registradas pelo servidor, limitada aos módulos que o seu perfil pode ver.', admin ? `<button class="btn leve" data-act="irAba" data-h="configuracoes" data-g="cf-aba" data-v="auditoria">${ic('lista', 16)} Histórico completo</button>` : '')}
  <div class="grade g4 kpis">
    ${cardIndicador({ rotulo: 'Operações recentes', icone: 'relogio', valor: D.atividades.length, fmt: 'int', sub: 'últimas registradas' })}
    ${cardIndicador({ rotulo: 'Financeiro', icone: 'carteira', cor: 'verde', valor: cont('financeiro'), fmt: 'int', sub: 'cobranças, receitas, despesas' })}
    ${cardIndicador({ rotulo: 'Contratos', icone: 'contrato', cor: 'laranja', valor: cont('contratos'), fmt: 'int', sub: 'fornecedores, contratos, cotações' })}
    ${cardIndicador({ rotulo: 'Administração', icone: 'predio', cor: 'ciano', valor: cont('administracao'), fmt: 'int', sub: 'cadastros, ocorrências, manutenção' })}
  </div>
  <div class="grade g-2-1 mt">
    <div class="card"><div class="filtros"><input type="search" data-f="au-q" value="${esc(fv('au-q', ''))}" placeholder="Filtrar por usuário ou descrição" aria-label="Filtrar atividades">${segmentado('au-g', [['', 'Tudo'], ['financeiro', 'Financeiro'], ['contratos', 'Contratos'], ['administracao', 'Administração']], '')}</div>
      ${linhaTempo(lista)}</div>
    <div class="card" style="align-self:start"><div class="card-cab"><div><h3>Por usuário</h3><p>Operações no período exibido</p></div></div>
      ${Object.keys(porUsuario).length ? Object.entries(porUsuario).sort((a, b) => b[1] - a[1]).map(([u, n]) => barraH(u, n + ' operação' + (n === 1 ? '' : 'ões'), n / D.atividades.length * 100)).join('') : estadoVazio('Sem operações', 'Nenhuma operação registrada ainda.', 'relogio')}
      <p class="muted peq" style="margin:14px 0 0">${ic('escudo', 13)} Os registros de auditoria são gravados pelo servidor e não podem ser alterados pela interface.</p></div>
  </div>`;
};
