/* SISCON — Boletos e cobranças, detalhe da cobrança e inadimplência */
'use strict';

const TIPOS_COB = ['Taxa condominial', 'Taxa extra', 'Rateio de despesa', 'Multa regimental', 'Outra'];
const stCob = c => D.sit[c.id].status;

function tabelaCobrancas(chave, lista, semUnidade) {
  return tabela(chave, [
    { l: 'Código', v: c => `<a href="#/cobranca/${c.id}" class="forte">${esc(c.codigo)}</a>`, s: c => c.codigo },
    ...(semUnidade ? [] : [{ l: 'Unidade', v: c => `<a href="#/unidade/${c.unidadeId}">${esc(nomeU(D.uMap[c.unidadeId]))}</a><div class="muted peq">${esc((D.uMap[c.unidadeId] || {}).responsavel || '')}</div>`, s: c => nomeU(D.uMap[c.unidadeId]) }]),
    { l: 'Competência', v: c => compTxt(c.competencia) + `<div class="muted peq">${esc(c.tipo)}</div>`, s: c => c.competencia },
    { l: 'Vencimento', v: c => dt(c.vencimento), s: c => c.vencimento },
    { l: 'Valor', c: 'dir', v: c => brl(c.valor - (c.desconto || 0)), s: c => c.valor },
    { l: 'Atualizado', c: 'dir', v: c => { const s = D.sit[c.id]; return s.saldo > 0 ? `<b class="num ${s.status === 'vencida' ? 'vermelho-t' : ''}">${brl(s.saldo)}</b>` : '<span class="muted">—</span>'; }, s: c => D.sit[c.id].saldo },
    { l: 'Status', v: c => badge(stCob(c)) + (D.sit[c.id].diasAtraso ? `<div class="muted peq">${D.sit[c.id].diasAtraso} dias</div>` : ''), s: c => stCob(c) },
    { l: '', c: 'dir', v: c => `<div class="linha-acoes">${pode('cobrancas') && D.sit[c.id].saldo > 0 && stCob(c) !== 'cancelada' ? `<button class="btn verde peq" data-act="pagarCob" data-id="${c.id}">Receber</button>` : ''}<a class="btn fantasma peq" href="#/cobranca/${c.id}" title="Detalhes">${ic('olho', 15)}</a></div>` },
  ], lista, { ordem: semUnidade ? 1 : 2, desc: true, vazio: 'Nenhuma cobrança encontrada', vazioIc: 'boleto', vazioSub: 'Gere cobranças em lote na página Boletos e cobranças.' });
}

// ---------------------------------------------------------------- demonstrativo (PDF via impressão)
function demonstrativoHtml(c, previa) {
  const u = D.uMap[c.unidadeId] || {}; const r = responsavelU(u) || {};
  const s = previa ? null : D.sit[c.id];
  return `<div class="pb"><h1>Demonstrativo de cobrança${previa ? ' — PRÉVIA' : ''}</h1>
  <div class="box grid"><div><span class="muted">Unidade</span><br><b>${esc(nomeU(u))}</b></div><div><span class="muted">Responsável</span><br><b>${esc(r.nome || u.responsavel || '—')}</b></div>
  <div><span class="muted">Competência</span><br><b>${compLongo(c.competencia)}</b> · ${esc(c.tipo)}</div><div><span class="muted">Vencimento</span><br><b>${dt(c.vencimento)}</b></div></div>
  <table><tr><th>Descrição</th><th class="dir">Valor</th></tr>${(c.itens || []).map(i => `<tr><td>${esc(i.nome)}</td><td class="dir">${brl(i.valor)}</td></tr>`).join('')}
  ${c.desconto ? `<tr><td>Desconto</td><td class="dir">− ${brl(c.desconto)}</td></tr>` : ''}<tr class="tot"><td>Total a pagar até o vencimento</td><td class="dir">${brl(c.valor - (c.desconto || 0))}</td></tr>
  ${s && s.saldo > 0 && s.status === 'vencida' ? `<tr><td>Multa e juros até ${dt(hoje())}</td><td class="dir">${brl(s.multa + s.juros + s.encargosResiduais)}</td></tr><tr class="tot"><td>Valor atualizado</td><td class="dir">${brl(s.saldo)}</td></tr>` : ''}</table>
  <p class="muted">Após o vencimento: multa de ${pct(D.cfg.multa, 1)} e juros de ${pct(D.cfg.jurosMes, 1)} ao mês, pro rata dia.</p>
  <div class="box"><span class="muted">Código de identificação</span><div class="codigo">${esc(c.codigo || 'a definir na emissão')}</div>
  <p class="muted" style="margin:8px 0 0">${S.d.integracoes.pagamentos.configurado ? 'Linha digitável e QR Code Pix fornecidos pelo provedor de pagamentos.' : 'Linha digitável e QR Code Pix serão exibidos aqui após a configuração da integração com o provedor de pagamentos. Este demonstrativo não é um boleto bancário registrado.'}</p></div></div>`;
}
ACOES.imprimirCob = el => { const c = D.cobrancas.find(x => x.id === el.dataset.id); imprimir('Demonstrativo ' + c.codigo, demonstrativoHtml(c)); };

// ---------------------------------------------------------------- pagamento / estorno / cancelamento
ACOES.pagarCob = el => {
  const c = D.cobrancas.find(x => x.id === el.dataset.id);
  if (!D.contas.length) return toast('Cadastre uma conta bancária em Financeiro › Contas bancárias antes de registrar recebimentos.', 'erro');
  const m = formModal({
    titulo: 'Registrar pagamento', sub: `${esc(c.codigo)} · unidade ${esc(nomeU(D.uMap[c.unidadeId]))} · ${compTxt(c.competencia)}`, ok: 'Registrar pagamento',
    campos: [{ k: 'data', l: 'Data do pagamento', t: 'date', req: true }, { k: 'valor', l: 'Valor pago (R$)', t: 'moeda', req: true, ajuda: 'Valores menores que o devido ficam registrados como pagamento parcial.' },
      { k: 'forma', l: 'Forma', t: 'select', ops: ['Boleto', 'Pix', 'Transferência', 'Dinheiro', 'Cartão'], req: true, vazio: false }, { k: 'contaId', l: 'Conta de crédito', t: 'select', ops: contasOps(), req: true },
      { k: 'comprovante', l: 'Comprovante', t: 'arquivo', full: true }, { k: 'obs', l: 'Observações', t: 'textarea', full: true }],
    valores: { data: hoje(), valor: D.sit[c.id].saldo, forma: 'Pix', contaId: contaPadrao() },
    extra: '<div class="aviso mt" id="pg-calc"></div>',
    salvar: async (v, rid) => { await api('POST', `/cobrancas/${c.id}/pagamento`, { data: v.data, valor: v.valor, forma: v.forma, contaId: v.contaId, obs: v.obs, comprovante: v.comprovante ? v.comprovante[0] : null }, rid); await recarregar(); render(); toast('Pagamento registrado. Status, saldo e relatórios atualizados.', 'ok'); },
  });
  const calc = () => {
    const d = $('#fc-data', m).value; if (!d) return;
    const s = Calc.situacao(Object.assign({}, c, { status: 'emitida' }), D.cfg, d);
    $('#pg-calc', m).innerHTML = `${ic('info', 16)}<span>Devido em ${dt(d)}: principal ${brl(s.principalAberto)}${s.multa + s.juros + s.encargosResiduais ? ` + multa ${brl(s.multa)} + juros ${brl(s.juros + s.encargosResiduais)}` : ''} = <b>${brl(s.saldo)}</b>. Pagamentos quitam primeiro os encargos.</span>`;
    return s.saldo;
  };
  $('#fc-data', m).addEventListener('change', () => { const v = calc(); if (v != null) $('#fc-valor', m).value = centsTxt(v); });
  calc();
};
ACOES.estornarPg = async el => {
  const motivo = await confirmar({ titulo: 'Estornar pagamento', texto: 'O pagamento será marcado como estornado, as receitas geradas serão canceladas e a cobrança volta a ficar em aberto. O histórico é preservado.', ok: 'Estornar', perigo: true, motivo: 'Motivo do estorno' });
  if (!motivo) return; executar(() => api('POST', `/cobrancas/${el.dataset.c}/estorno`, { pagamentoId: el.dataset.p, motivo }), 'Pagamento estornado.');
};
ACOES.cancelarCob = async el => {
  const motivo = await confirmar({ titulo: 'Cancelar cobrança', texto: 'A cobrança ficará com status cancelada (não é excluída). Cobranças com pagamentos precisam ter os pagamentos estornados antes.', ok: 'Cancelar cobrança', perigo: true, motivo: 'Motivo do cancelamento' });
  if (!motivo) return; executar(() => api('POST', `/cobrancas/${el.dataset.id}/cancelar`, { motivo }), 'Cobrança cancelada.');
};
ACOES.descontoCob = el => { const c = D.cobrancas.find(x => x.id === el.dataset.id); formModal({ titulo: 'Ajustar desconto', sub: 'Valor original ' + brl(c.valor), campos: [{ k: 'desconto', l: 'Desconto (R$)', t: 'moeda', zero: true }, { k: 'motivo', l: 'Motivo', req: true, full: true }], valores: { desconto: c.desconto || 0 }, salvar: async (v, rid) => { await api('POST', `/cobrancas/${c.id}/desconto`, v, rid); await recarregar(); render(); toast('Desconto atualizado.', 'ok'); } }); };

// ---------------------------------------------------------------- detalhe da cobrança
PAGINAS.cobranca = rota => {
  const c = D.cobrancas.find(x => x.id === rota[1]);
  if (!c) return estadoVazio('Cobrança não encontrada', '', 'boleto', '<a class="btn" href="#/boletos">Voltar</a>');
  const s = D.sit[c.id]; const u = D.uMap[c.unidadeId]; const r = responsavelU(u) || {};
  const ativa = s.status !== 'cancelada';
  return `<button class="voltar" data-act="ir" data-h="boletos">${ic('esq', 16)} Boletos e cobranças</button>
  ${cabecalho('Cobrança ' + esc(c.codigo), `${esc(c.tipo)} · ${compLongo(c.competencia)}`, `Unidade <a href="#/unidade/${u.id}">${esc(nomeU(u))}</a> · ${esc(r.nome || u.responsavel || 'sem responsável')}`,
    `${badge(s.status)}<button class="btn leve" data-act="imprimirCob" data-id="${c.id}">${ic('imprimir', 16)} Demonstrativo PDF</button>${pode('cobrancas') && ativa ? `${s.pago === 0 ? `<button class="btn leve" data-act="descontoCob" data-id="${c.id}">Desconto</button><button class="btn leve" data-act="cancelarCob" data-id="${c.id}">Cancelar</button>` : ''}${s.saldo > 0 ? `<button class="btn verde" data-act="pagarCob" data-id="${c.id}">${ic('dinheiro', 16)} Registrar pagamento</button>` : ''}` : ''}`)}
  <div class="grade g4">
    <div class="card kpi"><div class="rotulo">Valor original</div><div class="valor num">${brl(c.valor)}</div><div class="sub">${c.desconto ? 'desconto de ' + brl(c.desconto) : 'sem desconto'}</div></div>
    <div class="card kpi"><div class="rotulo">Juros e multa</div><div class="valor num ${s.multa + s.juros ? 'vermelho-t' : ''}">${brl(s.multa + s.juros + s.encargosResiduais)}</div><div class="sub">${s.diasAtraso ? s.diasAtraso + ' dias de atraso' : 'calculados até hoje'}</div></div>
    <div class="card kpi"><div class="rotulo">Total pago</div><div class="valor num verde-t">${brl(s.pago)}</div><div class="sub">${(c.pagamentos || []).filter(p => !p.estornado).length} pagamento(s)</div></div>
    <div class="card kpi"><div class="rotulo">Valor atualizado</div><div class="valor num">${brl(s.saldo)}</div><div class="sub">vencimento ${dt(c.vencimento)}</div></div>
  </div>
  <div class="grade g2 mt">
    <div class="card"><div class="card-cab"><h3>Composição</h3></div><table class="composicao"><tbody>${(c.itens || []).map(i => `<tr><td>${esc(i.nome)}</td><td class="dir num">${brl(i.valor)}</td></tr>`).join('')}${c.desconto ? `<tr><td>Desconto</td><td class="dir num">− ${brl(c.desconto)}</td></tr>` : ''}<tr class="destaque"><td>Total</td><td class="dir num">${brl(c.valor - (c.desconto || 0))}</td></tr></tbody></table>
      <dl class="dl mt"><dt>Código de identificação</dt><dd><code>${esc(c.codigo)}</code></dd><dt>Disponibilizada</dt><dd>${c.enviada ? 'Sim' : 'Ainda não'}</dd><dt>Registro bancário / Pix</dt><dd>${S.d.integracoes.pagamentos.configurado ? 'Integração ativa' : '<span class="badge laranja">Integração não configurada</span>'}</dd></dl></div>
    <div class="card"><div class="card-cab"><h3>Histórico</h3></div><div class="linha-tempo">${(c.historico || []).slice().reverse().map(h => `<div>${esc(h.acao)}<small>${dt(h.data)} · ${esc(h.usuario || '')}</small></div>`).join('')}</div></div>
  </div>
  <div class="card mt"><div class="card-cab"><h3>Pagamentos</h3></div>
    ${tabela('cob-pg', [{ l: 'Data', v: p => dt(p.data) }, { l: 'Forma', v: p => esc(p.forma) }, { l: 'Principal', c: 'dir', v: p => brl(p.principal) }, { l: 'Encargos', c: 'dir', v: p => brl(p.encargos) }, { l: 'Total', c: 'dir', v: p => `<b>${brl(p.valor)}</b>` }, { l: 'Comprovante', v: p => p.comprovante ? `<a href="${p.comprovante.url}">${ic('clipe', 14)} ${esc(p.comprovante.nome)}</a>` : '—' }, { l: 'Registrado por', v: p => esc(p.registradoPor || '') },
      { l: '', c: 'dir', v: p => p.estornado ? badge('cancelada', 'Estornado') : pode('cobrancas') ? `<button class="btn fantasma peq" data-act="estornarPg" data-c="${c.id}" data-p="${p.id}">Estornar</button>` : '' }], c.pagamentos || [], { semPaginacao: true, vazio: 'Nenhum pagamento registrado', vazioIc: 'dinheiro' })}
  </div>`;
};

// ---------------------------------------------------------------- geração em lote (Configurar → Revisar → Emitir → Enviar)
function loteNovo() {
  const comp = Calc.addMeses(mesAtual(), 1);
  return { etapa: 1, cfg: { competencia: comp, tipo: 'Taxa condominial', vencimento: comp + '-' + String(D.condo.diaVencimento || 10).padStart(2, '0'), usarComposicao: true, valorFixo: 0, extras: [], desconto: 0, unidadeIds: D.unidades.filter(u => u.status !== 'Vazia' || true).map(u => u.id) }, previa: null, resultado: null };
}
function lerConfigLote() {
  const L = S.ui.lote; const c = L.cfg;
  c.competencia = $('#lt-comp').value; c.tipo = $('#lt-tipo').value; c.vencimento = $('#lt-venc').value;
  c.usarComposicao = $('#lt-modo').value === 'comp'; c.valorFixo = parseMoeda($('#lt-fixo').value); c.desconto = parseMoeda($('#lt-desc').value);
  c.extras = $$('.lt-extra').map(r => ({ nome: $('.lt-en', r).value.trim(), valor: parseMoeda($('.lt-ev', r).value) })).filter(e => e.nome && e.valor > 0);
  c.unidadeIds = $$('.lt-u:checked').map(x => x.value);
}
ACOES.loteRevisar = async el => {
  lerConfigLote(); const L = S.ui.lote;
  if (!L.cfg.competencia || !L.cfg.vencimento) return toast('Informe competência e vencimento.', 'erro');
  if (!L.cfg.unidadeIds.length) return toast('Selecione ao menos uma unidade.', 'erro');
  if (!L.cfg.usarComposicao && !L.cfg.valorFixo) return toast('Informe o valor da cobrança.', 'erro');
  el.disabled = true;
  try { L.previa = await api('POST', '/cobrancas/previa', Object.assign({ condoId: S.condoId }, L.cfg)); L.etapa = 2; L.autorizar = false; render(); }
  catch (e) { toast(e.message, 'erro'); el.disabled = false; }
};
ACOES.loteEtapa = el => { const L = S.ui.lote; const e = +el.dataset.e; if (e < L.etapa && !L.resultado) { L.etapa = e; render(); } };
ACOES.loteAvancar = () => {
  const L = S.ui.lote;
  if (L.previa.duplicadas) { L.autorizar = $('#lt-aut') && $('#lt-aut').checked; L.justificativa = $('#lt-just') ? $('#lt-just').value.trim() : ''; if (L.autorizar && !L.justificativa) return toast('Informe a justificativa para repetir cobranças.', 'erro'); }
  L.etapa = 3; render();
};
ACOES.loteEmitir = async el => {
  const L = S.ui.lote;
  const r = await executar(() => api('POST', '/cobrancas/lote', Object.assign({ condoId: S.condoId, permitirDuplicadas: !!L.autorizar, justificativa: L.justificativa }, L.cfg), L.rid || (L.rid = uuid())), null, el).catch(() => null);
  if (!r) return; L.resultado = r; L.etapa = 4; render(); toast(`${r.criadas} cobrança(s) emitida(s)${r.ignoradas ? `, ${r.ignoradas} duplicada(s) ignorada(s)` : ''}.`, 'ok');
};
ACOES.lotePrevia = () => { const L = S.ui.lote; imprimir('Prévia de cobranças', L.previa.linhas.slice(0, 3).map(l => demonstrativoHtml({ unidadeId: l.unidadeId, competencia: L.cfg.competencia, tipo: L.cfg.tipo, vencimento: L.cfg.vencimento, itens: l.itens, valor: l.valor, desconto: l.desconto }, true)).join('')); };
const loteCobs = () => D.cobrancas.filter(c => (S.ui.lote.resultado.ids || []).includes(c.id));
ACOES.loteImprimir = () => imprimir('Demonstrativos ' + compTxt(S.ui.lote.cfg.competencia), loteCobs().map(c => demonstrativoHtml(c)).join(''));
ACOES.loteCSV = () => baixarCSV('cobrancas-' + S.ui.lote.cfg.competencia, ['Código', 'Unidade', 'Responsável', 'E-mail', 'Telefone', 'Competência', 'Vencimento', 'Valor (R$)'], loteCobs().map(c => { const u = D.uMap[c.unidadeId]; const r = responsavelU(u) || {}; return [c.codigo, nomeU(u), r.nome || '', r.email || '', r.telefone || '', compTxt(c.competencia), dt(c.vencimento), csvValor(c.valor - c.desconto)]; }));
ACOES.loteDisponibilizar = async el => {
  if (!await confirmar({ titulo: 'Marcar como disponibilizadas', texto: 'Confirme que os demonstrativos foram entregues aos moradores (impressos, por e-mail enviado fora do sistema etc.). O SISCON não realiza o envio por si só enquanto as integrações não estiverem configuradas.', ok: 'Confirmar' })) return;
  await executar(() => api('POST', '/cobrancas/enviar', { ids: S.ui.lote.resultado.ids, canal: 'entrega manual' }), 'Cobranças marcadas como disponibilizadas.', el).catch(() => { });
};
ACOES.loteNovo = () => { S.ui.lote = loteNovo(); render(); };
ACOES.ltTodos = el => { const b = el.dataset.b; $$('.lt-u').forEach(x => { if (b === '*' || x.dataset.b === b) x.checked = el.dataset.v === '1'; }); contarSel(); };
ACOES.ltAddExtra = () => { $('#lt-extras').insertAdjacentHTML('beforeend', linhaExtra({ nome: '', valor: 0 })); aplicarMascaras($('#lt-extras')); };
ACOES.ltDelExtra = el => el.closest('.lt-extra').remove();
const linhaExtra = e => `<div class="lt-extra" style="display:flex;gap:8px;margin-top:6px"><input class="lt-en" placeholder="Ex.: Rateio de obra" value="${esc(e.nome)}" style="flex:1;padding:8px 10px;border:1px solid var(--borda);border-radius:9px"><input class="lt-ev" data-mask="moeda" value="${centsTxt(e.valor)}" style="width:120px;padding:8px 10px;border:1px solid var(--borda);border-radius:9px;text-align:right"><button class="btn fantasma peq" data-act="ltDelExtra">${ic('x', 15)}</button></div>`;
function contarSel() { const n = $$('.lt-u:checked').length; const el = $('#lt-n'); if (el) el.textContent = n + ' de ' + D.unidades.length + ' selecionada(s)'; }

function paginaLote() {
  if (!S.ui.lote || S.ui.lote.condo !== S.condoId) { S.ui.lote = loteNovo(); S.ui.lote.condo = S.condoId; }
  const L = S.ui.lote; const c = L.cfg;
  if (!pode('cobrancas')) return `<div class="card">${estadoVazio('Sem permissão', 'Seu perfil não pode emitir cobranças.', 'escudo')}</div>`;
  if (!D.unidades.length) return `<div class="card">${estadoVazio('Nenhuma unidade cadastrada', 'Cadastre as unidades antes de gerar cobranças.', 'casa', '<a class="btn" href="#/unidades">Cadastrar unidades</a>')}</div>`;
  const etapas = ['Configurar', 'Revisar', 'Emitir', 'Enviar'];
  const cab = `<div class="etapas">${etapas.map((e, i) => `<button class="etapa ${i + 1 < L.etapa ? 'feita' : i + 1 === L.etapa ? 'atual' : ''}" data-act="loteEtapa" data-e="${i + 1}">${i + 1} ${e}${i + 1 < L.etapa ? ' ✓' : ''}</button>`).join('')}</div>`;
  const resumo = p => `<div class="grade g3"><div class="resumo-box"><small>Boletos</small><b>${p.quantidade}</b></div><div class="resumo-box"><small>Vencimento</small><b>${dt(c.vencimento).slice(0, 5)}</b></div><div class="resumo-box"><small>Total</small><b>${brl0(p.total)}</b></div></div>`;
  let corpo = '';
  if (L.etapa === 1) {
    const blocos = [...new Set(D.unidades.map(u => u.bloco || ''))];
    const totalU = D.unidades.length;
    corpo = `<div class="form-grade g3c">
      <div class="campo"><label>Competência</label><input type="month" id="lt-comp" value="${c.competencia}"></div>
      <div class="campo"><label>Tipo de cobrança</label><select id="lt-tipo">${TIPOS_COB.map(t => `<option ${t === c.tipo ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="campo"><label>Data de vencimento</label><input type="date" id="lt-venc" value="${c.vencimento}"></div>
      <div class="campo"><label>Valor da taxa</label><select id="lt-modo"><option value="comp" ${c.usarComposicao ? 'selected' : ''}>Composição do condomínio</option><option value="fixo" ${!c.usarComposicao ? 'selected' : ''}>Valor fixo informado</option></select><span class="ajuda">Composição atual: ${brl(Calc.composicaoUnidade(D.condo.composicao, null, totalU).total)} por unidade padrão.</span></div>
      <div class="campo"><label>Valor fixo por unidade (R$)</label><input id="lt-fixo" data-mask="moeda" value="${centsTxt(c.valorFixo)}"><span class="ajuda">Usado apenas no modo “valor fixo”.</span></div>
      <div class="campo"><label>Desconto por unidade (R$)</label><input id="lt-desc" data-mask="moeda" value="${centsTxt(c.desconto)}"></div></div>
      <div class="campo mt"><label>Taxas extras <span class="opc">(opcional)</span></label><div id="lt-extras">${c.extras.map(linhaExtra).join('')}</div><div><button class="btn leve peq mt" data-act="ltAddExtra">${ic('mais', 14)} Adicionar taxa extra</button></div></div>
      <div class="campo mt"><label>Unidades</label><div class="filtros" style="margin:0"><button class="btn leve peq" data-act="ltTodos" data-b="*" data-v="1">Todas</button><button class="btn leve peq" data-act="ltTodos" data-b="*" data-v="0">Nenhuma</button>${blocos.length > 1 ? blocos.map(b => `<button class="btn leve peq" data-act="ltTodos" data-b="${esc(b)}" data-v="1">+ Bloco ${esc(b)}</button>`).join('') : ''}<span class="muted peq" id="lt-n"></span></div>
        <div class="lista-unid">${D.unidades.map(u => `<label><input type="checkbox" class="lt-u" value="${u.id}" data-b="${esc(u.bloco || '')}" ${c.unidadeIds.includes(u.id) ? 'checked' : ''} onchange="contarSel()"> ${esc(nomeU(u))}</label>`).join('')}</div></div>
      <div class="acoes mt" style="justify-content:flex-end"><button class="btn" data-act="loteRevisar">Revisar cobranças ${ic('dir', 16)}</button></div>`;
  } else if (L.etapa === 2) {
    const p = L.previa;
    corpo = `${resumo(p)}
      ${p.duplicadas ? `<div class="aviso laranja mt">${ic('alerta', 16)}<div><b>${p.duplicadas} unidade(s) já possuem ${esc(c.tipo)} em ${compLongo(c.competencia)}.</b> Elas serão ignoradas para evitar cobrança em duplicidade.
        <label class="check mt"><input type="checkbox" id="lt-aut" ${L.autorizar ? 'checked' : ''}> Autorizo emitir novamente para essas unidades (operação válida, ex.: segunda cobrança justificada)</label>
        <div class="campo mt"><input id="lt-just" placeholder="Justificativa obrigatória se autorizar" value="${esc(L.justificativa || '')}"></div></div></div>` : `<div class="aviso verde mt">${ic('check', 16)}<span>Nenhuma duplicidade encontrada para ${compLongo(c.competencia)}.</span></div>`}
      <div class="mt">${tabela('lt-prev', [{ l: 'Unidade', v: l => `<b>${esc(l.unidade)}</b>` }, { l: 'Itens', v: l => `<span class="muted peq">${l.itens.map(i => esc(i.nome) + ' ' + brl(i.valor)).join(' + ')}</span>` }, { l: 'Desconto', c: 'dir', v: l => l.desconto ? brl(l.desconto) : '—' }, { l: 'Valor', c: 'dir', v: l => `<b>${brl(l.valor - l.desconto)}</b>` }, { l: '', v: l => l.duplicada ? `<span class="badge laranja">Já existe (${esc(l.duplicada)})</span>` : '' }], p.linhas, { pagina: 10 })}</div>
      <div class="acoes mt" style="justify-content:space-between"><button class="btn leve" data-act="loteEtapa" data-e="1">${ic('esq', 16)} Voltar</button><button class="btn" data-act="loteAvancar">Continuar para emissão ${ic('dir', 16)}</button></div>`;
  } else if (L.etapa === 3) {
    const p = L.previa; const qtd = L.autorizar ? p.linhas.length : p.quantidade;
    const tot = L.autorizar ? soma(p.linhas, l => l.valor - l.desconto) : p.total;
    corpo = `${resumo({ quantidade: qtd, total: tot })}
      <p class="muted" style="margin:16px 0">As cobranças serão registradas no SISCON com código de identificação próprio. ${S.d.integracoes.pagamentos.configurado ? 'O boleto registrado com código Pix será gerado pelo provedor de pagamentos.' : '<b>Registro bancário e código Pix dependem da integração com um provedor de pagamentos, ainda não configurada.</b>'}</p>
      ${qtd ? '' : `<div class="aviso vermelho">${ic('alerta', 16)}<span>Não há cobranças a emitir: todas as unidades já possuem esta cobrança.</span></div>`}
      <div class="acoes mt"><button class="btn" data-act="loteEmitir" ${qtd ? '' : 'disabled'}>Emitir ${qtd} boleto${qtd === 1 ? '' : 's'}</button><button class="btn sec" data-act="lotePrevia">Pré-visualizar</button><button class="btn fantasma" data-act="loteEtapa" data-e="2">Voltar</button></div>`;
  } else {
    const r = L.resultado; const cobs = loteCobs(); const integ = S.d.integracoes;
    corpo = `${resumo({ quantidade: r.criadas, total: soma(cobs, x => x.valor - x.desconto) })}
      <div class="aviso verde mt">${ic('check', 16)}<span>${r.criadas} cobrança(s) emitida(s) no sistema${r.ignoradas ? ` · ${r.ignoradas} ignorada(s) por duplicidade` : ''}.</span></div>
      <h3 class="mt" style="font-size:15px">Envio aos moradores</h3>
      <div class="grade g2 mt">${[['email', 'E-mail'], ['whatsapp', 'WhatsApp'], ['appMorador', 'App do morador'], ['pagamentos', 'Registro bancário / Pix']].map(([k, l]) => `<div class="resumo-box" style="display:flex;justify-content:space-between;align-items:center;gap:10px"><div><b style="font-size:14px">${l}</b><small>${esc(integ[k].descricao)}</small></div>${integ[k].configurado ? badge('paga', 'Configurado') : badge('pendente', 'Não configurado')}</div>`).join('')}</div>
      <p class="muted peq">Sem as integrações, nada é enviado automaticamente. Gere os demonstrativos em PDF ou exporte a planilha para envio pelos canais da administração e, depois, registre a entrega.</p>
      <div class="acoes mt"><button class="btn leve" data-act="loteImprimir">${ic('imprimir', 16)} Demonstrativos em PDF</button><button class="btn leve" data-act="loteCSV">${ic('baixar', 16)} Exportar planilha</button>
        ${cobs.some(x => !x.enviada) ? `<button class="btn" data-act="loteDisponibilizar">${ic('check', 16)} Registrar entrega</button>` : badge('paga', 'Entrega registrada')}<button class="btn fantasma" data-act="loteNovo">Nova geração</button></div>`;
  }
  return `<div class="card"><div class="card-cab"><h3>Geração de boletos · ${compLongo(c.competencia)}</h3></div>${cab}${corpo}</div>`;
}

PAGINAS.boletos = () => {
  const aba = fv('bl-aba', 'lista');
  let corpo;
  if (aba === 'gerar') corpo = paginaLote();
  else {
    const st = fv('bl-st'), comp = fv('bl-comp'), tipo = fv('bl-tipo'), q = fv('bl-q').toLowerCase();
    const lista = D.cobrancas.filter(c => { const u = D.uMap[c.unidadeId]; return (!st || stCob(c) === st) && (!comp || c.competencia === comp) && (!tipo || c.tipo === tipo) && (!q || (c.codigo + ' ' + nomeU(u) + ' ' + (u ? u.responsavel : '')).toLowerCase().includes(q)); });
    const porSt = s => D.cobrancas.filter(c => stCob(c) === s);
    corpo = `<div class="grade g4">
      <div class="card kpi"><div class="rotulo">Em aberto</div><div class="valor num">${brl(soma(D.cobrancas, c => ['cancelada', 'rascunho'].includes(stCob(c)) ? 0 : D.sit[c.id].saldo))}</div><div class="sub">${D.cobrancas.filter(c => D.sit[c.id].saldo > 0 && stCob(c) !== 'cancelada').length} cobrança(s)</div></div>
      <div class="card kpi"><div class="rotulo">Vencidas</div><div class="valor num vermelho-t">${brl(soma(porSt('vencida'), c => D.sit[c.id].saldo))}</div><div class="sub">${porSt('vencida').length} cobrança(s)</div></div>
      <div class="card kpi"><div class="rotulo">Recebido no mês</div><div class="valor num verde-t">${brl(soma(D.cobrancas.flatMap(c => c.pagamentos || []).filter(p => !p.estornado && Calc.mesDe(p.data) === mesAtual()), p => p.valor))}</div><div class="sub">pagamentos de cobranças</div></div>
      <div class="card kpi"><div class="rotulo">Emitidas</div><div class="valor">${D.cobrancas.filter(c => c.status !== 'cancelada').length}</div><div class="sub">no total</div></div></div>
      <div class="card mt"><div class="filtros"><input type="search" data-f="bl-q" data-t="bl" placeholder="Buscar código, unidade ou responsável" value="${esc(fv('bl-q'))}">
        ${sel('bl-st', [['', 'Todos os status'], ['emitida', 'Emitida'], ['pendente', 'Pendente'], ['parcial', 'Parcialmente paga'], ['vencida', 'Vencida'], ['paga', 'Paga'], ['cancelada', 'Cancelada']], '', 'Status')}${sel('bl-tipo', [['', 'Todos os tipos'], ...TIPOS_COB], '', 'Tipo')}<input type="month" data-f="bl-comp" value="${esc(comp)}" title="Competência"></div>
      ${tabelaCobrancas('bl', lista)}</div>`;
  }
  return { depois: contarSel, html: `${cabecalho('Módulo financeiro', 'Boletos e cobranças', 'Taxas definidas uma vez, cobranças geradas em lote sem duplicidade.', `<button class="btn leve" data-act="exportarCobs">${ic('baixar', 16)} Exportar</button>${pode('cobrancas') ? `<button class="btn" data-act="aba" data-g="bl-aba" data-v="gerar">${ic('mais', 16)} Gerar em lote</button>` : ''}`)}
  ${!S.d.integracoes.pagamentos.configurado ? `<div class="aviso laranja" style="margin-bottom:16px">${ic('info', 16)}<span>Integração bancária não configurada: as cobranças são controladas no SISCON, mas boletos registrados, Pix e baixa automática exigem um provedor de pagamentos (veja Configurações › Integrações).</span></div>` : ''}
  ${abas('bl-aba', [['lista', 'Cobranças'], ['gerar', 'Gerar em lote']], 'lista')}${corpo}` };
};
ACOES.exportarCobs = () => baixarCSV('cobrancas', ['Código', 'Unidade', 'Competência', 'Tipo', 'Vencimento', 'Valor (R$)', 'Desconto (R$)', 'Pago (R$)', 'Saldo atualizado (R$)', 'Status'], D.cobrancas.map(c => { const s = D.sit[c.id]; return [c.codigo, nomeU(D.uMap[c.unidadeId]), compTxt(c.competencia), c.tipo, dt(c.vencimento), csvValor(c.valor), csvValor(c.desconto), csvValor(s.pago), csvValor(s.saldo), BADGE[s.status][0]]; }));

// ================================================================ INADIMPLÊNCIA
function mensagemCobranca(p) {
  const nome = (p.resp && p.resp.nome || p.u.responsavel || '').split(' ')[0] || 'morador(a)';
  return `Olá, ${nome}. Aqui é da administração do ${D.condo.nome}. Identificamos pendência(s) em aberto referente(s) à unidade ${nomeU(p.u)}. Por gentileza, entre em contato com a administração para mais detalhes e regularização. Caso o pagamento já tenha sido efetuado, por favor desconsidere esta mensagem. Obrigado.`;
}
ACOES.inadDetalhe = el => {
  const p = inadimplencia().unidades.find(x => x.u.id === el.dataset.id); if (!p) return;
  const r = p.resp || {}; const msg = mensagemCobranca(p); const fone = somenteDigitos(r.telefone);
  abrirModal({
    titulo: 'Unidade ' + nomeU(p.u), sub: `${esc(r.nome || p.u.responsavel || 'Sem responsável')} · ${esc([r.telefone, r.email].filter(Boolean).join(' · ') || 'sem contato cadastrado')}`, largura: 'largo',
    corpo: `<div class="grade g4"><div class="resumo-box"><small>Cobranças</small><b>${p.cobs.length}</b></div><div class="resumo-box"><small>Valor original</small><b style="font-size:18px">${brl(p.original)}</b></div><div class="resumo-box"><small>Juros e multas</small><b style="font-size:18px">${brl(p.encargos)}</b></div><div class="resumo-box"><small>Atualizado</small><b style="font-size:18px" class="vermelho-t">${brl(p.atualizado)}</b></div></div>
      <div class="tabela-wrap mt"><table><thead><tr><th>Código</th><th>Competência</th><th>Vencimento</th><th class="dir">Atraso</th><th class="dir">Atualizado</th></tr></thead><tbody>${p.cobs.map(c => `<tr><td><a href="#/cobranca/${c.id}">${esc(c.codigo)}</a></td><td>${compTxt(c.competencia)}</td><td>${dt(c.vencimento)}</td><td class="dir">${D.sit[c.id].diasAtraso} dias</td><td class="dir">${brl(D.sit[c.id].saldo)}</td></tr>`).join('')}</tbody></table></div>
      <h3 class="mt" style="font-size:15px">Lembrete de cobrança</h3><p class="muted peq">Mensagem discreta, sem valores. ${S.d.integracoes.email.configurado || S.d.integracoes.whatsapp.configurado ? '' : 'Nenhum serviço de envio configurado: copie a mensagem ou abra o canal — o envio é feito por você.'}</p>
      <textarea id="in-msg" style="width:100%;min-height:96px;padding:10px;border:1px solid var(--borda);border-radius:9px">${esc(msg)}</textarea>
      <div class="acoes mt"><button class="btn leve peq" id="in-copiar">${ic('copiar', 14)} Copiar</button>${r.email ? `<button class="btn leve peq" id="in-mail">${ic('email', 14)} Abrir e-mail</button>` : ''}${fone ? `<button class="btn leve peq" id="in-wa">${ic('whats', 14)} Abrir WhatsApp</button>` : ''}</div>
      <h3 class="mt" style="font-size:15px">Histórico de contatos e acordos</h3>
      ${p.contatos.length ? `<div class="linha-tempo mt">${p.contatos.map(c => `<div><b>${esc(c.tipo)}</b> · ${esc(c.canal || '')} — ${esc(c.descricao)}${c.dataPromessa ? ` <span class="badge laranja semponto">promessa para ${dt(c.dataPromessa)}</span>` : ''}${c.valor ? ` · ${brl(c.valor)}` : ''}<small>${dt(c.data)} · ${esc(c.usuario || '')}</small></div>`).join('')}</div>` : '<p class="muted">Nenhum contato registrado.</p>'}`,
    rodape: pode('contatos') ? `<button class="btn leve" data-act="registrarContato" data-id="${p.u.id}" data-t="Contato">Registrar contato</button><button class="btn leve" data-act="registrarContato" data-id="${p.u.id}" data-t="Promessa de pagamento">Promessa de pagamento</button><button class="btn" data-act="registrarContato" data-id="${p.u.id}" data-t="Acordo">Registrar acordo</button>` : '',
    aoAbrir: m => {
      $('#in-copiar', m).onclick = () => copiar($('#in-msg', m).value);
      if ($('#in-mail', m)) $('#in-mail', m).onclick = () => { window.location.href = `mailto:${encodeURIComponent(r.email)}?subject=${encodeURIComponent('Administração ' + D.condo.nome)}&body=${encodeURIComponent($('#in-msg', m).value)}`; toast('Cliente de e-mail aberto. O envio é feito por você.', 'info'); };
      if ($('#in-wa', m)) $('#in-wa', m).onclick = () => { window.open(`https://wa.me/${fone.length <= 11 ? '55' + fone : fone}?text=${encodeURIComponent($('#in-msg', m).value)}`, '_blank', 'noopener'); toast('WhatsApp aberto. Confirme o envio por lá.', 'info'); };
    },
  });
};
ACOES.registrarContato = el => {
  const tipo = el.dataset.t; const uid = el.dataset.id;
  formModal({
    titulo: tipo, sub: 'Unidade ' + esc(nomeU(D.uMap[uid])),
    campos: [{ k: 'data', l: 'Data', t: 'date', req: true }, { k: 'canal', l: 'Canal', t: 'select', ops: ['Telefone', 'WhatsApp', 'E-mail', 'Presencial', 'Carta'], vazio: false },
      ...(tipo === 'Promessa de pagamento' ? [{ k: 'dataPromessa', l: 'Data prometida', t: 'date', req: true }] : []), ...(tipo === 'Acordo' ? [{ k: 'valor', l: 'Valor do acordo (R$)', t: 'moeda', zero: true }, { k: 'parcelas', l: 'Parcelas', t: 'number', min: 1 }] : []),
      { k: 'descricao', l: 'Descrição', t: 'textarea', req: true, full: true }],
    valores: { data: hoje() },
    salvar: async (v, rid) => { await api('POST', '/contatos', Object.assign(v, { condoId: S.condoId, unidadeId: uid, tipo, usuario: S.user.nome }), rid); await recarregar(); render(); toast(tipo + ' registrado.', 'ok'); },
  });
};
ACOES.inadFaixa = el => { S.f['in-fx'] = S.f['in-fx'] === el.dataset.f ? '' : el.dataset.f; resetPag('inad'); render(); };
ACOES.inadRelatorio = () => { S.f['rel-sel'] = 'inadimplencia'; ir('relatorios'); };

PAGINAS.inadimplencia = () => {
  const I = inadimplencia(); const fx = fv('in-fx'); const q = fv('in-q').toLowerCase();
  const ini = mesAtual() + '-01';
  const rec = recuperado(ini, hoje());
  const acima = d => soma(I.unidades.flatMap(p => p.cobs).filter(c => D.sit[c.id].diasAtraso > d), c => D.sit[c.id].saldo);
  const lista = I.unidades.filter(p => (!fx || p.cobs.some(c => Calc.faixaAtraso(D.sit[c.id].diasAtraso) === fx)) && (!q || (nomeU(p.u) + ' ' + (p.resp ? p.resp.nome : '')).toLowerCase().includes(q)));
  return `${cabecalho('Módulo financeiro', 'Inadimplência e recuperação de débitos', 'Débitos vencidos por faixa de atraso, histórico de contatos e lembretes de cobrança.', `<button class="btn leve" data-act="inadRelatorio">${ic('relatorio', 16)} Gerar relatório</button>`)}
  <div class="grade g4">
    <div class="card kpi">${chipInfo('inad')}<div class="rotulo"><span class="ico vermelho">${ic('alerta', 16)}</span>Total em atraso</div><div class="valor num vermelho-t">${brl(I.total)}</div><div class="sub">original ${brl(I.original)} + encargos</div></div>
    <div class="card kpi"><div class="rotulo"><span class="ico laranja">${ic('casa', 16)}</span>Unidades inadimplentes</div><div class="valor">${I.unidades.length} <span class="muted" style="font-size:15px">· ${pct(I.pct)}</span></div><div class="sub">de ${D.unidades.length} unidades</div></div>
    <div class="card kpi"><div class="rotulo"><span class="ico">${ic('relogio', 16)}</span>Vencidos há mais de</div><div class="peq" style="margin-top:10px;display:grid;gap:4px"><div>30 dias: <b>${brl(acima(30))}</b></div><div>60 dias: <b>${brl(acima(60))}</b></div><div>90 dias: <b class="vermelho-t">${brl(acima(90))}</b></div></div></div>
    <div class="card kpi"><div class="rotulo"><span class="ico verde">${ic('tendencia', 16)}</span>Recuperado no mês</div><div class="valor num verde-t">${brl(rec)}</div><div class="sub">pagamentos após o vencimento</div></div>
  </div>
  <div class="card mt"><div class="card-cab"><div><h3>Débitos por faixa de atraso</h3><p>Clique em uma faixa para filtrar as unidades</p></div></div>
    <div class="tabela-wrap"><table><thead><tr><th>Faixa de atraso</th><th class="dir">Unidades</th><th class="dir">Cobranças</th><th class="dir">Valor total</th><th class="dir">Ações</th></tr></thead><tbody>
    ${Object.entries(I.faixas).map(([k, f]) => `<tr class="clicavel ${fx === k ? 'destaque' : ''}" data-act="inadFaixa" data-f="${k}"><td><b>${f.l}</b></td><td class="dir">${f.u.size}</td><td class="dir">${f.n}</td><td class="dir num forte">${brl(f.v)}</td><td class="dir"><span class="btn fantasma peq">${fx === k ? 'Limpar filtro' : 'Ver unidades'}</span></td></tr>`).join('')}
    <tr class="total"><td>Total</td><td class="dir">${I.unidades.length}</td><td class="dir">${soma(Object.values(I.faixas), f => f.n)}</td><td class="dir num">${brl(I.total)}</td><td></td></tr></tbody></table></div></div>
  <div class="card mt"><div class="card-cab"><div><h3>Unidades com débitos${fx ? ' · ' + I.faixas[fx].l : ''}</h3></div></div>
    <div class="filtros"><input type="search" data-f="in-q" data-t="inad" placeholder="Buscar unidade ou responsável" value="${esc(fv('in-q'))}"></div>
    ${tabela('inad', [
      { l: 'Unidade', v: p => `<b class="forte">${esc(nomeU(p.u))}</b>`, s: p => nomeU(p.u) },
      { l: 'Responsável', v: p => `${esc(p.resp ? p.resp.nome : p.u.responsavel || '—')}<div class="muted peq">${esc(p.resp ? [p.resp.telefone, p.resp.email].filter(Boolean).join(' · ') : '')}</div>` },
      { l: 'Cobranças', c: 'dir', v: p => p.cobs.length, s: p => p.cobs.length },
      { l: 'Original', c: 'dir', v: p => brl(p.original), s: p => p.original }, { l: 'Juros e multas', c: 'dir', v: p => brl(p.encargos), s: p => p.encargos },
      { l: 'Atualizado', c: 'dir', v: p => `<b class="vermelho-t">${brl(p.atualizado)}</b>`, s: p => p.atualizado },
      { l: 'Mais antigo', v: p => dt(p.maisAntigo) + `<div class="muted peq">${p.dias} dias</div>`, s: p => p.dias },
      { l: 'Acordos', v: p => p.contatos.length ? `<span class="badge azul semponto">${p.contatos.length} registro(s)</span>` : '—' },
      { l: '', c: 'dir', v: p => `<button class="btn sec peq" data-act="inadDetalhe" data-id="${p.u.id}">Detalhes e lembrete</button>` },
    ], lista, { ordem: 6, desc: true, vazio: 'Nenhuma unidade inadimplente', vazioSub: 'Unidades com cobranças vencidas e não quitadas aparecerão aqui.', vazioIc: 'check' })}</div>`;
};
