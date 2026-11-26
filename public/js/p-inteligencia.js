/* SISCON — SISCON Inteligência: análises automáticas (calculadas dos registros) e assistente de IA (somente leitura) */
'use strict';

const IA = { conversa: [], enviando: false };
const LIMITE_AUMENTO = 30; // % acima da média dos 3 meses anteriores
const MINIMO_AUMENTO = 20000; // R$ 200,00 de diferença mínima para não sinalizar valores irrelevantes

/* aumentos incomuns: despesas da categoria no mês × média dos 3 meses anteriores (competência) */
function aumentosIncomuns(comp) {
  const desp = D.despesas.filter(x => x.status !== 'cancelada');
  const ant = [1, 2, 3].map(i => Calc.addMeses(comp, -i));
  const cats = [...new Set(desp.filter(x => x.competencia === comp).map(x => x.categoria))];
  return cats.map(c => {
    const atual = soma(desp.filter(x => x.categoria === c && x.competencia === comp), x => x.valor);
    const hist = ant.map(m => soma(desp.filter(x => x.categoria === c && x.competencia === m), x => x.valor));
    const mesesComDado = hist.filter(v => v > 0).length;
    const media = Math.round(soma(hist) / 3);
    return { categoria: c, atual, hist, media, mesesComDado, dif: atual - media, pct: media ? (atual - media) / media * 100 : null };
  }).filter(r => r.mesesComDado >= 2 && r.pct != null && r.pct >= LIMITE_AUMENTO && r.dif >= MINIMO_AUMENTO).sort((a, b) => b.dif - a.dif);
}

/* pendências prioritárias: ordenadas por gravidade (vermelho → laranja) e data */
function pendenciasPrioritarias() {
  const h = hoje(); const p = [];
  const add = (nivel, grupo, titulo, detalhe, data, link) => p.push({ nivel, grupo, titulo, detalhe, data: data || h, link });
  if (podeLer('despesas')) D.despesas.filter(x => x.status === 'pendente' && x.vencimento <= Calc.addDias(h, 5)).forEach(x => add(x.vencimento < h ? 'vermelho' : 'laranja', 'Contas a pagar', x.descricao, `${brl(x.valor)} · vence ${dt(x.vencimento)}`, x.vencimento, 'financeiro'));
  if (podeLer('cobrancas')) inadimplencia().unidades.filter(u => u.dias > 90).forEach(u => add('vermelho', 'Inadimplência', 'Unidade ' + nomeU(u.u) + ' com débito há mais de 90 dias', `${brl(u.atualizado)} atualizado · ${u.dias} dias`, u.maisAntigo, 'inadimplencia'));
  D.ocorrencias.filter(o => ocAtrasada(o) || (ocAberta(o) && o.prioridade === 'Alta')).forEach(o => add(ocAtrasada(o) ? 'vermelho' : 'laranja', 'Ocorrências', o.titulo, `${o.prioridade} · prazo ${dt(o.prazo)}${ocAtrasada(o) ? ' (vencido)' : ''}`, o.prazo || o.abertura, 'ocorrencias/' + o.id));
  D.ordens.filter(osAtrasada).forEach(o => add('vermelho', 'Manutenção', `${o.codigo} ${o.titulo}`, 'prazo ' + dt(o.prazo), o.prazo, 'manutencao'));
  D.planos.filter(x => planoAtivo(x) && x.proximaData < h).forEach(x => add('vermelho', 'Manutenção', 'Preventiva atrasada: ' + x.titulo, nomeEq(x.equipamentoId) + ' · prevista ' + dt(x.proximaData), x.proximaData, 'manutencao'));
  D.contratos.forEach(c => { const s = situacaoContrato(c); if (s === 'vencido' || s === 'avencer') add(s === 'vencido' ? 'vermelho' : 'laranja', 'Contratos', c.objeto, (s === 'vencido' ? 'vencido em ' : 'vence em ') + dt(c.fim) + ' · ' + nomeForn(c.fornecedorId), c.fim, 'fornecedores'); if (c.status === 'Em aprovação') add('laranja', 'Aprovações', 'Contrato aguardando aprovação: ' + c.objeto, brl(c.valor) + ' · ' + nomeForn(c.fornecedorId), c.criadoEm, 'fornecedores'); });
  D.documentos.forEach(d => { const s = situacaoDoc(d); if (s === 'vencido' || s === 'avencer') add(s === 'vencido' ? 'vermelho' : 'laranja', 'Documentos', d.titulo, (s === 'vencido' ? 'vencido em ' : 'vence em ') + dt(d.validade), d.validade, 'documentos'); });
  const ord = { vermelho: 0, laranja: 1 };
  return p.sort((a, b) => ord[a.nivel] - ord[b.nivel] || a.data.localeCompare(b.data));
}

function resumoFinanceiro(comp) {
  const fin = podeLer('receitas') && podeLer('despesas'); if (!fin) return null;
  const s = serieMensal(2, comp); const [ant, at] = s;
  const prev = previsaoSaldo();
  return { comp, rec: at.receitas, des: at.despesas, res: at.receitas - at.despesas, recAnt: ant.receitas, desAnt: ant.despesas, saldo: saldoCaixa(), prev, semDados: !at.receitas && !at.despesas, emAndamento: comp === mesAtual(), topCat: porCategoria(D.despesas.filter(x => x.status !== 'cancelada'), comp).slice(0, 5) };
}
const varTxt = (a, b) => b ? `${a >= b ? '▲' : '▼'} ${pct(Math.abs((a - b) / b * 100))} vs. mês anterior` : 'sem base no mês anterior';

ACOES.iaReuniao = () => {
  const comp = fv('ia-mes', mesAtual()); const r = resumoFinanceiro(comp); const pend = pendenciasPrioritarias(); const aum = podeLer('despesas') ? aumentosIncomuns(comp) : [];
  const ctr = D.contratos.filter(c => ['avencer', 'vencido'].includes(situacaoContrato(c)));
  const ocAb = D.ocorrencias.filter(ocAberta);
  imprimir('Resumo para reunião administrativa', `<h1>Resumo para reunião administrativa</h1><p class="muted">Referência: ${compLongo(comp)}${r && r.emAndamento ? ' (mês em andamento)' : ''} · dados registrados no SISCON até ${dt(hoje())}</p>
    ${r ? `<h2>1. Situação financeira</h2>${r.semDados ? '<p>Não há receitas recebidas nem despesas lançadas nesta competência.</p>' : `<table><tr><th>Indicador</th><th class="dir">Valor</th></tr><tr><td>Receitas recebidas</td><td class="dir">${brl(r.rec)}</td></tr><tr><td>Despesas lançadas</td><td class="dir">${brl(r.des)}</td></tr><tr class="tot"><td>Resultado</td><td class="dir">${brl(r.res)}</td></tr><tr><td>Saldo em caixa hoje</td><td class="dir">${brl(r.saldo)}</td></tr><tr><td>Previsão de saldo ao fim de ${compLongo(r.prev.mes)}${r.prev.estimado ? ' (com estimativa)' : ''}</td><td class="dir">${brl(r.prev.fim)}</td></tr></table>`}
      ${r.topCat.length ? `<p><b>Maiores despesas:</b> ${r.topCat.map(([c, v]) => esc(c) + ' ' + brl(v)).join('; ')}.</p>` : ''}` : ''}
    ${podeLer('cobrancas') ? (I => `<h2>2. Inadimplência</h2><p>${I.unidades.length} unidade(s) inadimplente(s) (${pct(I.pct)}), total atualizado de ${brl(I.total)}.</p>`)(inadimplencia()) : ''}
    ${aum.length ? `<h2>3. Aumentos incomuns de gastos</h2><table><tr><th>Categoria</th><th class="dir">No mês</th><th class="dir">Média 3 meses</th><th class="dir">Variação</th></tr>${aum.map(a => `<tr><td>${esc(a.categoria)}</td><td class="dir">${brl(a.atual)}</td><td class="dir">${brl(a.media)}</td><td class="dir">+${pct(a.pct)}</td></tr>`).join('')}</table>` : ''}
    <h2>4. Pendências prioritárias</h2>${pend.length ? `<table><tr><th>Área</th><th>Pendência</th><th>Detalhe</th></tr>${pend.slice(0, 25).map(x => `<tr><td>${esc(x.grupo)}</td><td>${esc(x.titulo)}</td><td>${esc(x.detalhe)}</td></tr>`).join('')}</table>` : '<p>Nenhuma pendência prioritária registrada.</p>'}
    <h2>5. Contratos</h2>${ctr.length ? `<ul>${ctr.map(c => `<li>${esc(c.objeto)} — ${esc(nomeForn(c.fornecedorId))} — ${situacaoContrato(c) === 'vencido' ? 'vencido em' : 'vence em'} ${dt(c.fim)}</li>`).join('')}</ul>` : '<p>Nenhum contrato vencido ou próximo do vencimento.</p>'}
    <h2>6. Operação</h2><p>${ocAb.length} ocorrência(s) em aberto (${ocAb.filter(ocAtrasada).length} atrasada(s)); ${D.ordens.filter(osAberta).length} ordem(ns) de serviço em aberto.</p>
    <p class="muted">Documento gerado automaticamente a partir dos registros do sistema, sem uso de IA. Os valores refletem apenas o que foi lançado no SISCON.</p>`);
};

ACOES.iaSugestao = el => { const t = $('#ia-perg'); if (t) { t.value = el.dataset.q; t.focus(); } };
ACOES.iaLimpar = () => { IA.conversa = []; render(); };
ACOES.iaDados = async () => {
  try {
    const ctx = await api('GET', '/ia/contexto?condoId=' + encodeURIComponent(S.condoId));
    abrirModal({ titulo: 'Dados que seriam enviados à IA', sub: 'Resumo gerado pelo servidor conforme as permissões do seu perfil. Sem CPF, e-mail, telefone ou nomes de moradores.', largura: 'largo', corpo: `<pre style="max-height:60vh;overflow:auto;background:var(--fundo);padding:12px;border-radius:8px;font-size:12px;white-space:pre-wrap">${esc(JSON.stringify(ctx, null, 2))}</pre>` });
  } catch (e) { toast(e.message, 'erro'); }
};
ACOES.iaEnviar = async () => {
  const t = $('#ia-perg'); const q = t.value.trim(); if (!q || IA.enviando) return;
  IA.conversa.push({ role: 'user', content: q }); IA.enviando = true; IA.rascunho = ''; render();
  try {
    const r = await api('POST', '/ia/perguntar', { condoId: S.condoId, pergunta: q, historico: IA.conversa.slice(0, -1).slice(-6) });
    IA.conversa.push({ role: 'assistant', content: r.resposta + (r.truncada ? '\n\n(Resposta interrompida por limite de tamanho.)' : ''), modelo: r.modelo });
  } catch (e) { IA.conversa.push({ role: 'erro', content: e.message }); }
  IA.enviando = false; render();
  const box = $('#ia-chat'); if (box) box.scrollTop = box.scrollHeight;
};
/* formatação mínima e segura do texto da IA (negrito, listas e quebras de linha) */
const fmtIA = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^#{1,4}\s*(.+)$/gm, '<b>$1</b>').replace(/^\s*[-*•]\s+/gm, '• ').replace(/\n/g, '<br>');

PAGINAS.inteligencia = () => {
  const comp = fv('ia-mes', mesAtual());
  const cfg = S.d.integracoes.ia;
  const r = resumoFinanceiro(comp);
  const aum = podeLer('despesas') ? aumentosIncomuns(comp) : null;
  const pend = pendenciasPrioritarias();
  const ctr = D.contratos.filter(c => c.status === 'Ativo' && c.fim && c.fim <= Calc.addDias(hoje(), 90)).sort((a, b) => a.fim.localeCompare(b.fim));
  const sugestoes = ['Resuma a situação financeira do condomínio neste mês.', 'Quais despesas aumentaram de forma incomum nos últimos meses?', 'Quais são as pendências mais urgentes desta semana?', 'Quais contratos vencem nos próximos 90 dias?', 'Prepare um resumo para a reunião do conselho.', 'Como está a execução do orçamento deste ano?'];
  const chat = cfg.configurado ? `<div id="ia-chat" style="max-height:440px;overflow:auto;display:grid;gap:10px;margin-bottom:12px">
      ${IA.conversa.length ? IA.conversa.map(m => m.role === 'user' ? `<div style="justify-self:end;max-width:85%;background:var(--azul);color:#fff;padding:10px 12px;border-radius:12px 12px 2px 12px">${esc(m.content)}</div>` : m.role === 'erro' ? `<div class="aviso vermelho">${ic('alerta', 16)}<span>${esc(m.content)}</span></div>` : `<div style="max-width:92%;background:var(--fundo);border:1px solid var(--borda);padding:10px 12px;border-radius:12px 12px 12px 2px;line-height:1.55">${fmtIA(m.content)}<div class="muted peq" style="margin-top:6px">${esc(m.modelo || '')} · confira os números nas telas do sistema</div></div>`).join('') : `<div class="muted peq">Sugestões:</div><div style="display:flex;flex-wrap:wrap;gap:6px">${sugestoes.map(s => `<button class="btn leve peq" data-act="iaSugestao" data-q="${esc(s)}">${esc(s)}</button>`).join('')}</div>`}
      ${IA.enviando ? `<div class="muted peq"><span class="giro"></span> Analisando os dados…</div>` : ''}</div>
    <div class="campo"><textarea id="ia-perg" placeholder="Pergunte sobre receitas, despesas, inadimplência, contratos, manutenção…" style="min-height:70px" ${IA.enviando ? 'disabled' : ''}></textarea></div>
    <div class="acoes mt" style="justify-content:space-between"><div class="acoes"><button class="btn fantasma peq" data-act="iaDados">${ic('olho', 14)} Ver dados enviados</button>${IA.conversa.length ? `<button class="btn fantasma peq" data-act="iaLimpar">Nova conversa</button>` : ''}</div><button class="btn" data-act="iaEnviar" ${IA.enviando ? 'disabled' : ''}>${ic('enviar', 15)} Perguntar</button></div>`
    : `<div class="aviso laranja">${ic('info', 16)}<span><b>Assistente de IA não configurado.</b> Para ativar, o administrador deve informar a chave da API da Anthropic na variável <code>SISCON_IA_CHAVE</code> do arquivo <code>iniciar-siscon.bat</code> e reiniciar o servidor (o computador servidor precisa de acesso à internet). As análises automáticas ao lado funcionam sem essa configuração.</span></div>
      <div class="acoes mt"><button class="btn fantasma peq" data-act="iaDados">${ic('olho', 14)} Ver os dados que seriam enviados</button></div>`;
  return `${cabecalho('Análises', 'SISCON Inteligência', 'Análises dos registros do condomínio e assistente para perguntas da equipe administrativa.', `<input type="month" data-f="ia-mes" value="${esc(comp)}" style="padding:8px 10px;border:1px solid var(--borda);border-radius:10px" aria-label="Mês analisado"><button class="btn leve" data-act="iaReuniao">${ic('imprimir', 16)} Resumo para reunião</button>`)}
  <div class="aviso" style="margin-bottom:16px">${ic('escudo', 16)}<span>Somente leitura: o SISCON Inteligência não paga, não exclui, não aprova e não altera registros. As análises usam apenas os dados que o seu perfil pode ver; quando não houver dados suficientes, isso é informado.</span></div>
  <div class="grade g-3-2"><div style="display:grid;gap:18px;align-content:start">
    ${r ? `<div class="card"><div class="card-cab"><div><h3>Resumo financeiro · ${compLongo(comp)}</h3><p>${r.emAndamento ? 'Mês em andamento · ' : ''}calculado dos lançamentos</p></div></div>
      ${r.semDados ? estadoVazio('Sem dados suficientes', `Não há receitas recebidas nem despesas lançadas em ${compLongo(comp).toLowerCase()}.`, 'info') : `<div class="grade g3"><div class="resumo-box"><small>Receitas recebidas</small><b class="verde-t" style="font-size:18px">${brl(r.rec)}</b><small>${varTxt(r.rec, r.recAnt)}</small></div><div class="resumo-box"><small>Despesas</small><b style="font-size:18px">${brl(r.des)}</b><small>${varTxt(r.des, r.desAnt)}</small></div><div class="resumo-box"><small>Resultado</small><b class="${r.res >= 0 ? 'verde-t' : 'vermelho-t'}" style="font-size:18px">${brl(r.res)}</b><small>saldo em caixa ${brl(r.saldo)}</small></div></div>
      <p class="peq" style="margin:12px 0 0">Previsão de saldo ao fim de ${compLongo(r.prev.mes).toLowerCase()}: <b>${brl(r.prev.fim)}</b>${r.prev.estimado ? ' (inclui estimativa)' : ''}.${r.topCat.length ? ` Maiores despesas: ${r.topCat.slice(0, 3).map(([c, v]) => esc(c) + ' (' + brl0(v) + ')').join(', ')}.` : ''}</p>`}</div>` : ''}
    ${aum ? `<div class="card"><div class="card-cab"><div><h3>Aumentos incomuns de gastos</h3><p>Categorias com despesa ${LIMITE_AUMENTO}% acima da média dos 3 meses anteriores (e diferença de ao menos ${brl(MINIMO_AUMENTO)})</p></div></div>
      ${aum.length ? `<div class="tabela-wrap"><table><thead><tr><th>Categoria</th><th class="dir">${compTxt(comp)}</th><th class="dir">Média anterior</th><th class="dir">Diferença</th><th class="dir">Variação</th></tr></thead><tbody>${aum.map(a => `<tr><td><b>${esc(a.categoria)}</b><div class="muted peq">${a.hist.map((v, i) => compTxt(Calc.addMeses(comp, -(i + 1))) + ' ' + brl0(v)).join(' · ')}</div></td><td class="dir num">${brl(a.atual)}</td><td class="dir num">${brl(a.media)}</td><td class="dir num vermelho-t">+${brl(a.dif)}</td><td class="dir vermelho-t forte">+${pct(a.pct)}</td></tr>`).join('')}</tbody></table></div>` : estadoVazio(D.despesas.length ? 'Nenhum aumento incomum' : 'Sem dados suficientes', D.despesas.length ? 'Nenhuma categoria ultrapassou o limite em ' + compLongo(comp).toLowerCase() + ' (são necessários ao menos 2 meses de histórico na categoria).' : 'Lance despesas de alguns meses para comparar.', 'check')}</div>` : ''}
    <div class="card"><div class="card-cab"><div><h3>Pendências prioritárias</h3><p>${pend.length} item(ns), dos mais urgentes aos menos urgentes</p></div></div>
      ${pend.length ? `<div class="alertas">${pend.slice(0, 12).map(x => `<div class="alerta" data-act="ir" data-h="${x.link}"><div class="ic ${x.nivel}">${ic('alerta', 16)}</div><div style="flex:1"><b>${esc(x.titulo)}</b><small>${esc(x.grupo)} · ${esc(x.detalhe)}</small></div></div>`).join('')}</div>${pend.length > 12 ? `<p class="muted peq">+${pend.length - 12} pendência(s). Veja todas no resumo para reunião.</p>` : ''}` : estadoVazio('Nenhuma pendência prioritária', 'Contas, ocorrências, manutenções, contratos e documentos estão em dia.', 'check')}</div>
    ${podeLer('contratos') ? `<div class="card"><div class="card-cab"><div><h3>Contratos que vencem em até 90 dias</h3></div></div>${ctr.length ? `<div class="alertas">${ctr.map(c => `<div class="alerta" data-act="verContrato" data-id="${c.id}"><div class="ic ${c.fim < hoje() ? 'vermelho' : 'laranja'}">${ic('contrato', 16)}</div><div style="flex:1"><b>${esc(c.objeto)}</b><small>${esc(nomeForn(c.fornecedorId))} · ${brl(c.valor)} ${esc((c.periodicidade || '').toLowerCase())}${c.renovacaoAutomatica ? ' · renovação automática' : ''}</small></div><span class="peq forte">${dt(c.fim)}</span></div>`).join('')}</div>` : estadoVazio('Nenhum contrato vencendo', 'Nenhum contrato ativo termina nos próximos 90 dias.', 'check')}</div>` : ''}
  </div>
  <div class="card" style="align-self:start"><div class="card-cab"><div><h3>${ic('brilho', 17)} Assistente</h3><p>${cfg.configurado ? 'Respostas baseadas nos dados autorizados do sistema · ' + esc(cfg.modelo) : 'Pergunte em linguagem natural sobre os dados do condomínio'}</p></div>${cfg.configurado ? badge('paga', 'Ativo') : badge('pendente', 'Não configurado')}</div>${chat}</div></div>`;
};
document.addEventListener('keydown', e => { if (e.target && e.target.id === 'ia-perg' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); ACOES.iaEnviar(); } });
