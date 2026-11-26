/* SISCON — Orçamento anual por categoria e comparação previsto x realizado */
'use strict';

const anoOrc = () => +fv('or-ano', hoje().slice(0, 4));
const tipoOrc = () => fv('or-tipo', 'despesa');
/* mês de corte da comparação: ano corrente → mês atual; anos passados → dezembro; futuros → nenhum */
const corteOrc = ano => { const a = +hoje().slice(0, 4); return ano < a ? 12 : ano > a ? 0 : +hoje().slice(5, 7); };
const corDesvio = (r, tipo) => r.pct == null ? '' : tipo === 'despesa' ? (r.pct > 10 ? 'vermelho-t' : r.pct > 0 ? 'laranja-t' : 'verde-t') : (r.pct < -10 ? 'vermelho-t' : r.pct < 0 ? 'laranja-t' : 'verde-t');

ACOES.orcAno = el => { S.f['or-ano'] = String(anoOrc() + +el.dataset.d); render(); };
ACOES.orcDistribuir = el => {
  const tr = el.closest('tr'); const anual = parseMoeda($('.or-anual', tr).value);
  if (!anual) return toast('Informe o valor anual da categoria.', 'erro');
  const base = Math.floor(anual / 12), resto = anual - base * 12;
  $$('.or-mes', tr).forEach((inp, i) => { inp.value = centsTxt(base + (i < resto ? 1 : 0)); });
  somarLinhaOrc(tr);
};
ACOES.orcCopiar = () => {
  const ano = anoOrc(), tipo = tipoOrc();
  const cats = tipo === 'despesa' ? catDespesa() : catReceita();
  $$('#or-grade tbody tr[data-cat]').forEach(tr => {
    const cat = tr.dataset.cat;
    $$('.or-mes', tr).forEach((inp, i) => { inp.value = centsTxt(realizadoMes(tipo, cat, (ano - 1) + '-' + String(i + 1).padStart(2, '0'))); });
    somarLinhaOrc(tr);
  });
  toast(`Valores realizados em ${ano - 1} copiados para ${cats.length} categoria(s). Revise e salve.`, 'info');
};
function somarLinhaOrc(tr) { const t = soma($$('.or-mes', tr).map(i => parseMoeda(i.value))); $('.or-total', tr).textContent = brl(t); }
ACOES.orcSalvar = el => {
  const linhas = $$('#or-grade tbody tr[data-cat]').map(tr => ({ categoria: tr.dataset.cat, valores: $$('.or-mes', tr).map(i => parseMoeda(i.value)) }));
  if (linhas.some(l => l.valores.some(v => v < 0))) return toast('Valores negativos não são permitidos.', 'erro');
  executar(() => api('PUT', '/orcamento/ano', { condoId: S.condoId, ano: anoOrc(), tipo: tipoOrc(), linhas }), 'Orçamento salvo.', el).then(() => { S.f['or-aba'] = 'comparativo'; render(); }).catch(() => { });
};

PAGINAS.orcamento = () => {
  const ano = anoOrc(), tipo = tipoOrc(), aba = pode('orcamento') ? fv('or-aba', 'comparativo') : 'comparativo';
  const corte = corteOrc(ano);
  const linhas = orcadoVsRealizado(ano, tipo, corte);
  const temOrc = D.orcamento.some(o => o.ano === ano && o.tipo === tipo);
  const nomeTipo = tipo === 'despesa' ? 'despesas' : 'receitas';
  let corpo;
  if (aba === 'editar') {
    const cats = [...new Set((tipo === 'despesa' ? catDespesa() : catReceita()).concat(D.orcamento.filter(o => o.ano === ano && o.tipo === tipo).map(o => o.categoria)))];
    const val = cat => (D.orcamento.find(o => o.ano === ano && o.tipo === tipo && o.categoria === cat) || {}).valores || Array(12).fill(0);
    corpo = `<div class="card"><div class="card-cab"><div><h3>Orçamento de ${nomeTipo} ${ano}</h3><p>Valores mensais por categoria. Use “Distribuir” para dividir um valor anual igualmente entre os meses.</p></div>
      <div class="acoes"><button class="btn leve peq" data-act="orcCopiar">${ic('copiar', 14)} Copiar realizado de ${ano - 1}</button><button class="btn peq" data-act="orcSalvar">${ic('check', 14)} Salvar orçamento</button></div></div>
      <div class="tabela-wrap" id="or-grade"><table><thead><tr><th>Categoria</th><th>Valor anual</th>${MESES.map(m => `<th class="dir">${m}</th>`).join('')}<th class="dir">Total</th></tr></thead><tbody>
      ${cats.map(c => { const v = val(c); return `<tr data-cat="${esc(c)}"><td><b>${esc(c)}</b></td><td style="white-space:nowrap"><input class="or-anual" data-mask="moeda" inputmode="numeric" placeholder="0,00" style="width:110px;padding:6px 8px;border:1px solid var(--borda);border-radius:8px"> <button class="btn fantasma peq" data-act="orcDistribuir" title="Dividir por 12">Distribuir</button></td>${v.map(x => `<td><input class="or-mes" data-mask="moeda" inputmode="numeric" value="${centsTxt(x)}" style="width:92px;padding:6px 8px;border:1px solid var(--borda);border-radius:8px;text-align:right"></td>`).join('')}<td class="dir num forte or-total">${brl(soma(v))}</td></tr>`; }).join('')}
      </tbody></table></div><p class="muted peq">As categorias seguem a lista configurada em Configurações › Taxas e categorias. Linhas zeradas não são gravadas.</p></div>`;
  } else {
    const tPrev = soma(linhas, l => l.previsto), tReal = soma(linhas, l => l.realizado), tAnual = soma(linhas, l => l.anual);
    const fora = linhas.filter(l => l.pct != null && (tipo === 'despesa' ? l.pct > 10 : l.pct < -10));
    const semOrc = linhas.filter(l => l.semOrcamento && l.realizado > 0);
    const meses = MESES.map((_, i) => i);
    const serieP = meses.map(i => soma(linhas, l => l.prevMes[i])), serieR = meses.map(i => i < corte ? soma(linhas, l => l.realMes[i]) : 0);
    corpo = `${!temOrc ? `<div class="aviso laranja" style="margin-bottom:16px">${ic('info', 16)}<span>Nenhum orçamento de ${nomeTipo} cadastrado para ${ano}. ${pode('orcamento') ? '<a href="#" data-act="aba" data-g="or-aba" data-v="editar">Cadastrar orçamento</a>' : 'Peça ao financeiro para cadastrar.'} Abaixo aparecem apenas os valores realizados.</span></div>` : ''}
      <div class="grade g4">
        <div class="card kpi"><div class="rotulo"><span class="ico">${ic('alvo', 16)}</span>Orçado no ano</div><div class="valor num">${brl(tAnual)}</div><div class="sub">${nomeTipo} ${ano}</div></div>
        <div class="card kpi"><div class="rotulo"><span class="ico">${ic('calendario', 16)}</span>Orçado até ${corte ? MESES_L[corte - 1].toLowerCase() : '—'}</div><div class="valor num">${brl(tPrev)}</div><div class="sub">período comparado</div></div>
        <div class="card kpi"><div class="rotulo"><span class="ico ${tipo === 'despesa' ? 'laranja' : 'verde'}">${ic('setas', 16)}</span>Realizado no período</div><div class="valor num">${brl(tReal)}</div><div class="sub">${tipo === 'despesa' ? 'despesas lançadas (competência)' : 'receitas recebidas (competência)'}</div></div>
        <div class="card kpi"><div class="rotulo"><span class="ico ${fora.length ? 'vermelho' : 'verde'}">${ic('alerta', 16)}</span>Desvio</div><div class="valor num ${tPrev ? corDesvio({ pct: (tReal - tPrev) / tPrev * 100 }, tipo) : ''}">${tPrev ? pct((tReal - tPrev) / tPrev * 100) : '—'}</div><div class="sub">${fora.length} categoria(s) com desvio acima de 10%</div></div>
      </div>
      <div class="card mt"><div class="card-cab"><div><h3>Orçado x realizado por mês</h3><p>${ano}${corte < 12 && corte > 0 ? ' · realizado até ' + MESES_L[corte - 1].toLowerCase() : ''}</p></div><div class="legenda"><span><i style="background:${COR.azul2}"></i>Orçado</span><span><i style="background:${COR.azul}"></i>Realizado</span></div></div>
        ${grafBarras({ rotulos: MESES, series: [{ nome: 'Orçado', cor: COR.azul2, valores: serieP }, { nome: 'Realizado', cor: COR.azul, valores: serieR }], altura: 240 })}</div>
      <div class="card mt"><div class="card-cab"><div><h3>Comparação por categoria</h3><p>Acumulado de janeiro até ${corte ? MESES_L[corte - 1].toLowerCase() : '—'} de ${ano}</p></div><div class="acoes"><button class="btn leve peq" data-act="orcExportar">${ic('baixar', 14)} Excel</button></div></div>
        ${linhas.length ? `<div class="tabela-wrap"><table><thead><tr><th>Categoria</th><th class="dir">Orçado no período</th><th class="dir">Realizado</th><th class="dir">Desvio</th><th class="dir">%</th><th style="width:22%">Execução</th><th class="dir">Orçado no ano</th></tr></thead><tbody>
        ${linhas.map(l => `<tr><td><b>${esc(l.categoria)}</b>${l.semOrcamento ? ' <span class="badge laranja semponto">sem orçamento</span>' : ''}</td><td class="dir num">${brl(l.previsto)}</td><td class="dir num">${brl(l.realizado)}</td><td class="dir num ${corDesvio(l, tipo)}">${brl(l.desvio)}</td><td class="dir ${corDesvio(l, tipo)}">${l.pct == null ? '—' : pct(l.pct)}</td><td>${l.previsto ? barraH('', pct(l.realizado / l.previsto * 100, 0), l.realizado / l.previsto * 100, l.realizado > l.previsto && tipo === 'despesa' ? COR.vermelho : '') : '<span class="muted peq">—</span>'}</td><td class="dir num">${brl(l.anual)}</td></tr>`).join('')}
        <tr class="total"><td>Total</td><td class="dir num">${brl(tPrev)}</td><td class="dir num">${brl(tReal)}</td><td class="dir num">${brl(tReal - tPrev)}</td><td class="dir">${tPrev ? pct((tReal - tPrev) / tPrev * 100) : '—'}</td><td></td><td class="dir num">${brl(tAnual)}</td></tr></tbody></table></div>` : estadoVazio('Sem dados para ' + ano, 'Cadastre o orçamento ou lance ' + nomeTipo + ' para comparar.', 'alvo')}
        ${semOrc.length ? `<p class="muted peq">${semOrc.length} categoria(s) com valores realizados sem orçamento previsto.</p>` : ''}</div>`;
  }
  return `${cabecalho('Módulo financeiro', 'Orçamento anual', 'Orçamento por categoria e comparação com os valores realizados.', `<div class="acoes"><button class="btn leve peq" data-act="orcAno" data-d="-1">${ic('esq', 15)}</button><b style="font-size:16px;padding:0 6px">${ano}</b><button class="btn leve peq" data-act="orcAno" data-d="1">${ic('dir', 15)}</button></div>${segmentado('or-tipo', [['despesa', 'Despesas'], ['receita', 'Receitas']], 'despesa')}`)}
  ${pode('orcamento') ? abas('or-aba', [['comparativo', 'Previsto x realizado'], ['editar', 'Editar orçamento']], 'comparativo') : ''}${corpo}`;
};
ACOES.orcExportar = () => {
  const ano = anoOrc(), tipo = tipoOrc(); const l = orcadoVsRealizado(ano, tipo, corteOrc(ano));
  baixarXLS(`orcamento-${tipo}s-${ano}`, [{ titulo: `Orçamento de ${tipo}s ${ano} · ${D.condo.nome}`, cab: ['Categoria', 'Orçado no período', 'Realizado', 'Desvio', 'Desvio %', 'Orçado no ano', ...MESES.map(m => 'Orçado ' + m), ...MESES.map(m => 'Realizado ' + m)], linhas: l.map(r => [r.categoria, r.previsto / 100, r.realizado / 100, r.desvio / 100, r.pct == null ? '' : Math.round(r.pct * 10) / 10, r.anual / 100, ...r.prevMes.map(v => v / 100), ...r.realMes.map(v => v / 100)]) }]);
};
document.addEventListener('input', e => { if (e.target.classList && e.target.classList.contains('or-mes')) somarLinhaOrc(e.target.closest('tr')); });
