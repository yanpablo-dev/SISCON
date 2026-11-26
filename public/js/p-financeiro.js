/* SISCON — Financeiro, despesas e receitas, fluxo de caixa */
'use strict';

const contasOps = () => D.contas.map(c => [c.id, `${c.nome} · ${c.banco}`]);
const contaPadrao = () => (D.contas[0] || {}).id || '';

// ================================================================ despesas
const camposDespesa = editando => [
  { k: 'descricao', l: 'Descrição da despesa', req: true, full: true },
  ...(D.fornecedores.length ? [{ k: 'fornecedorId', l: 'Fornecedor cadastrado', t: 'select', ops: D.fornecedores.filter(f => f.ativo !== false).map(f => [f.id, f.nome]), vazio: 'Não vinculado' }] : []),
  { k: 'fornecedor', l: D.fornecedores.length ? 'Ou nome do fornecedor' : 'Fornecedor' }, { k: 'categoria', l: 'Categoria', t: 'select', ops: catDespesa(), req: true },
  ...(D.contratos.length ? [{ k: 'contratoId', l: 'Contrato relacionado', t: 'select', ops: D.contratos.filter(c => c.status === 'Ativo').map(c => [c.id, c.objeto]), vazio: 'Nenhum' }] : []),
  ...(D.equipamentos.length ? [{ k: 'equipamentoId', l: 'Equipamento relacionado', t: 'select', ops: D.equipamentos.map(e => [e.id, e.nome]), vazio: 'Nenhum' }] : []),
  { k: 'nf', l: 'Número da nota fiscal' }, { k: 'valor', l: 'Valor (R$)', t: 'moeda', req: true },
  { k: 'competencia', l: 'Competência', t: 'month', req: true }, { k: 'vencimento', l: 'Vencimento', t: 'date', req: true },
  { k: 'recorrencia', l: 'Recorrência', t: 'select', ops: ['Não recorrente', 'Mensal'], vazio: false, ajuda: 'Despesas mensais geram automaticamente a conta do mês seguinte ao serem pagas.' },
  { k: 'contaId', l: 'Conta bancária', t: 'select', ops: contasOps() },
  ...(editando ? [] : [{ k: 'jaPaga', l: 'Esta despesa já foi paga', t: 'check' }, { k: 'pagamento', l: 'Data de pagamento', t: 'date', ajuda: 'Obrigatória se já foi paga.' }]),
  { k: 'anexo', l: 'Anexo (nota fiscal / boleto)', t: 'arquivo', full: true },
  { k: 'obs', l: 'Observações', t: 'textarea', full: true },
];
ACOES.novaDespesa = () => novaDespesaCom({});
/* formulário de despesa com valores pré-preenchidos (usado também por contratos e fornecedores) */
const novaDespesaCom = pre => formModal({
  titulo: 'Cadastrar despesa', largura: 'largo', campos: camposDespesa(false),
  valores: Object.assign({ competencia: mesAtual(), vencimento: hoje(), recorrencia: 'Não recorrente', contaId: contaPadrao() }, pre),
  salvar: async (v, rid) => {
    if (v.jaPaga && !v.pagamento) throw new Error('Informe a data de pagamento.');
    nomeFornecedor(v);
    const corpo = Object.assign({}, v, { condoId: S.condoId, status: v.jaPaga ? 'paga' : 'pendente', anexos: v.anexo || [] });
    if (!v.jaPaga) corpo.pagamento = ''; delete corpo.jaPaga; delete corpo.anexo;
    await api('POST', '/despesas', corpo, rid); await recarregar(); render(); toast('Despesa cadastrada. Indicadores atualizados.', 'ok');
  },
});
ACOES.editarDespesa = el => {
  const d = D.despesas.find(x => x.id === el.dataset.id);
  const campos = camposDespesa(true).filter(c => !((d.parciais || []).length && c.k === 'valor'));
  formModal({ titulo: 'Editar despesa', sub: (d.parciais || []).length ? `Valor original ${brl(d.valorOriginal)} · saldo ${brl(d.valor)} (há pagamentos parciais)` : '', largura: 'largo', campos, valores: d, salvar: async (v, rid) => { nomeFornecedor(v); if (v.anexo) v.anexos = (d.anexos || []).concat(v.anexo); delete v.anexo; await api('PUT', '/despesas/' + d.id, v, rid); await recarregar(); render(); toast('Despesa atualizada.', 'ok'); } });
};
ACOES.pagarDespesa = el => {
  const d = D.despesas.find(x => x.id === el.dataset.id);
  formModal({
    titulo: 'Registrar pagamento', sub: `${esc(d.descricao)} · saldo ${brl(d.valor)} · vence ${dt(d.vencimento)}`, ok: 'Confirmar pagamento',
    campos: [{ k: 'valor', l: 'Valor pago (R$)', t: 'moeda', req: true, ajuda: 'Para pagamento parcial, informe um valor menor: o saldo continua pendente.', validar: x => x > d.valor ? 'Maior que o saldo da despesa.' : '' }, { k: 'data', l: 'Data do pagamento', t: 'date', req: true }, { k: 'contaId', l: 'Conta bancária', t: 'select', ops: contasOps(), req: true }, { k: 'comprovante', l: 'Comprovante', t: 'arquivo', full: true }],
    valores: { valor: d.valor, data: hoje(), contaId: d.contaId || contaPadrao() },
    salvar: async (v, rid) => {
      await api('POST', `/despesas/${d.id}/pagar`, { valor: v.valor, data: v.data, contaId: v.contaId, comprovante: v.comprovante ? v.comprovante[0] : null }, rid); await recarregar(); render();
      toast(v.valor < d.valor ? `Pagamento parcial registrado. Saldo pendente: ${brl(d.valor - v.valor)}.` : 'Pagamento registrado. Saldo em caixa atualizado.' + (d.recorrencia === 'Mensal' ? ' Próxima conta mensal gerada.' : ''), 'ok');
    },
  });
};
function nomeFornecedor(v) { if (v.fornecedorId && D.fornMap[v.fornecedorId]) v.fornecedor = D.fornMap[v.fornecedorId].nome; }
ACOES.desfazerParcial = async el => {
  const col = el.dataset.col; const x = D[col].find(r => r.id === el.dataset.id);
  if (!await confirmar({ titulo: 'Desfazer lançamento parcial', texto: `${brl(x.valor)} volta ao saldo pendente do lançamento original. A parte desfeita fica no histórico como cancelada.`, ok: 'Desfazer' })) return;
  executar(() => api('POST', `/${col}/${x.id}/desfazer-parcial`), 'Lançamento parcial desfeito.');
};
/* histórico de alterações campo a campo (auditoria do servidor) */
const ROTULO_CAMPO = { valor: 'Valor', descricao: 'Descrição', categoria: 'Categoria', vencimento: 'Vencimento', competencia: 'Competência', status: 'Status', pagamento: 'Pagamento', recebimento: 'Recebimento', contaId: 'Conta', fornecedor: 'Fornecedor', fornecedorId: 'Fornecedor (cadastro)', nf: 'Nota fiscal', obs: 'Observações', fim: 'Fim da vigência', inicio: 'Início', objeto: 'Objeto' };
const valorCampo = (c, v) => /^-?\d+$/.test(v) && ['valor', 'custo', 'total anual', 'saldoInicial'].includes(c) ? brl(+v) : /^\d{4}-\d{2}-\d{2}$/.test(v) ? dt(v) : (v || '—');
ACOES.verHistorico = async el => {
  const col = el.dataset.col, id = el.dataset.id;
  let lista; try { lista = await api('GET', `/historico/${col}/${id}`); } catch (e) { return toast(e.message, 'erro'); }
  abrirModal({
    titulo: 'Histórico de alterações', sub: esc(el.dataset.t || ''), largura: 'largo',
    corpo: lista.length ? `<div class="linha-tempo">${lista.map(a => `<div><b>${esc(VERBO[a.acao] || a.acao)}</b>${a.resumo ? ' — ' + esc(a.resumo) : ''}${(a.campos || []).length ? `<div class="peq" style="margin-top:4px">${a.campos.map(c => `${esc(ROTULO_CAMPO[c.campo] || c.campo)}: <span class="muted">${esc(valorCampo(c.campo, c.de))}</span> → <b>${esc(valorCampo(c.campo, c.para))}</b>`).join('<br>')}</div>` : ''}<small>${new Date(a.ts).toLocaleString('pt-BR')} · ${esc(a.usuario)}</small></div>`).join('')}</div>` : estadoVazio('Sem alterações registradas', 'Registros criados antes da versão 2.0 só têm histórico a partir das próximas alterações.', 'relogio'),
  });
};
const btnHist = (col, x, t) => `<button class="btn fantasma peq" data-act="verHistorico" data-col="${col}" data-id="${x.id}" data-t="${esc(t)}" title="Histórico de alterações">${ic('relogio', 15)}</button>`;
ACOES.reabrirDespesa = async el => { const d = D.despesas.find(x => x.id === el.dataset.id); if (!await confirmar({ titulo: 'Desfazer pagamento', texto: `A despesa “${esc(d.descricao)}” voltará a ficar pendente e o saldo em caixa será recalculado.`, ok: 'Desfazer pagamento' })) return; executar(() => api('PUT', '/despesas/' + d.id, { status: 'pendente' }), 'Pagamento desfeito.'); };
ACOES.cancelarDespesa = async el => { const d = D.despesas.find(x => x.id === el.dataset.id); if (!await confirmar({ titulo: 'Cancelar despesa', texto: `Cancelar “${esc(d.descricao)}” (${brl(d.valor)})? O registro é mantido no histórico com status cancelado.`, ok: 'Cancelar despesa', perigo: true })) return; executar(() => api('DELETE', '/despesas/' + d.id), 'Despesa cancelada.'); };

// ================================================================ receitas
const camposReceita = () => [
  { k: 'descricao', l: 'Descrição', req: true, full: true },
  { k: 'categoria', l: 'Categoria', t: 'select', ops: catReceita(), req: true }, { k: 'valor', l: 'Valor (R$)', t: 'moeda', req: true },
  { k: 'unidadeId', l: 'Unidade relacionada', t: 'select', ops: D.unidades.map(u => [u.id, nomeU(u)]), vazio: 'Nenhuma' },
  { k: 'competencia', l: 'Competência', t: 'month', req: true },
  { k: 'status', l: 'Status', t: 'select', ops: [['recebida', 'Recebida'], ['prevista', 'Prevista (a receber)']], req: true, vazio: false },
  { k: 'recebimento', l: 'Data de recebimento', t: 'date', ajuda: 'Obrigatória para receitas recebidas.' },
  { k: 'forma', l: 'Forma de recebimento', t: 'select', ops: ['Pix', 'Boleto', 'Transferência', 'Dinheiro', 'Cartão', 'Crédito em conta'] },
  { k: 'contaId', l: 'Conta bancária', t: 'select', ops: contasOps() },
  { k: 'anexo', l: 'Comprovante', t: 'arquivo', full: true }, { k: 'obs', l: 'Observações', t: 'textarea', full: true },
];
ACOES.novaReceita = () => formModal({
  titulo: 'Lançar receita', largura: 'largo', campos: camposReceita(),
  valores: { competencia: mesAtual(), status: 'recebida', recebimento: hoje(), forma: 'Pix', contaId: contaPadrao() },
  sub: 'Pagamentos de boletos são lançados automaticamente ao registrar o pagamento da cobrança.',
  salvar: async (v, rid) => {
    if (v.status === 'recebida' && (!v.recebimento || !v.contaId)) throw new Error('Informe a data de recebimento e a conta bancária.');
    const corpo = Object.assign({}, v, { condoId: S.condoId, anexos: v.anexo || [] }); delete corpo.anexo;
    await api('POST', '/receitas', corpo, rid); await recarregar(); render(); toast('Receita lançada. Indicadores atualizados.', 'ok');
  },
});
ACOES.editarReceita = el => { const r = D.receitas.find(x => x.id === el.dataset.id); formModal({ titulo: 'Editar receita', largura: 'largo', campos: camposReceita(), valores: r, salvar: async (v, rid) => { if (v.anexo) v.anexos = (r.anexos || []).concat(v.anexo); delete v.anexo; await api('PUT', '/receitas/' + r.id, v, rid); await recarregar(); render(); toast('Receita atualizada.', 'ok'); } }); };
ACOES.receberReceita = el => { const r = D.receitas.find(x => x.id === el.dataset.id); formModal({ titulo: 'Confirmar recebimento', sub: esc(r.descricao) + ' · saldo ' + brl(r.valor), ok: 'Confirmar', campos: [{ k: 'valor', l: 'Valor recebido (R$)', t: 'moeda', req: true, ajuda: 'Valor menor registra recebimento parcial.', validar: x => x > r.valor ? 'Maior que o saldo previsto.' : '' }, { k: 'data', l: 'Data do recebimento', t: 'date', req: true }, { k: 'contaId', l: 'Conta bancária', t: 'select', ops: contasOps(), req: true }], valores: { valor: r.valor, data: hoje(), contaId: r.contaId || contaPadrao() }, salvar: async (v, rid) => { await api('POST', `/receitas/${r.id}/receber`, v, rid); await recarregar(); render(); toast(v.valor < r.valor ? 'Recebimento parcial registrado.' : 'Recebimento confirmado.', 'ok'); } }); };
ACOES.cancelarReceita = async el => { const r = D.receitas.find(x => x.id === el.dataset.id); if (!await confirmar({ titulo: 'Cancelar receita', texto: `Cancelar “${esc(r.descricao)}” (${brl(r.valor)})? O registro permanece no histórico.`, ok: 'Cancelar receita', perigo: true })) return; executar(() => api('DELETE', '/receitas/' + r.id), 'Receita cancelada.'); };

const statusDespesa = x => x.status === 'pendente' && x.vencimento < hoje() ? badge('atrasada', 'Atrasada') : badge(x.status);
const anexosHtml = l => (l || []).map(a => `<a href="${a.url}" title="${esc(a.nome)}">${ic('clipe', 14)}</a>`).join(' ');

function tabelaDespesas(chave, lista) {
  return tabela(chave, [
    { l: 'Vencimento', v: x => `<span class="${x.status === 'pendente' && x.vencimento < hoje() ? 'vermelho-t forte' : ''}">${dt(x.vencimento)}</span>`, s: x => x.vencimento },
    { l: 'Descrição', v: x => `<b class="forte">${esc(x.descricao)}</b> ${anexosHtml(x.anexos)}<div class="muted peq">${x.fornecedorId && D.fornMap[x.fornecedorId] ? `<a href="#/fornecedor/${x.fornecedorId}">${esc(x.fornecedor || D.fornMap[x.fornecedorId].nome)}</a>` : esc(x.fornecedor || '')}${x.nf ? ' · NF ' + esc(x.nf) : ''}${x.recorrencia === 'Mensal' ? ' · mensal' : ''}${(x.parciais || []).length ? ` · <span class="laranja-t">saldo de ${brl(x.valorOriginal)}</span>` : ''}${x.ordemId ? ' · ordem de serviço' : ''}</div>`, s: x => x.descricao },
    { l: 'Categoria', v: x => esc(x.categoria), s: x => x.categoria }, { l: 'Comp.', v: x => compTxt(x.competencia), s: x => x.competencia },
    { l: 'Valor', c: 'dir', v: x => `<b class="num">${brl(x.valor)}</b>`, s: x => x.valor },
    { l: 'Pagamento', v: x => x.pagamento ? dt(x.pagamento) : '—', s: x => x.pagamento || '' },
    { l: 'Status', v: statusDespesa, s: x => x.status },
    { l: '', c: 'dir', v: x => `<div class="linha-acoes">${pode('despesas') && x.status !== 'cancelada' ? (x.parcialDe ? `<button class="btn fantasma peq" data-act="desfazerParcial" data-col="despesas" data-id="${x.id}" title="Devolver ao saldo pendente">Desfazer</button>` : `${x.status === 'pendente' ? `<button class="btn verde peq" data-act="pagarDespesa" data-id="${x.id}">Pagar</button>` : `<button class="btn fantasma peq" data-act="reabrirDespesa" data-id="${x.id}" title="Desfazer pagamento">Desfazer</button>`}<button class="btn fantasma peq" data-act="editarDespesa" data-id="${x.id}" title="Editar">${ic('editar', 15)}</button><button class="btn fantasma peq" data-act="cancelarDespesa" data-id="${x.id}" title="Cancelar">${ic('lixo', 15)}</button>`) : ''}${btnHist('despesas', x, x.descricao)}</div>` },
  ], lista, { ordem: 0, vazio: 'Nenhuma despesa encontrada', vazioIc: 'carteira', rodape: rows => `<tr class="total"><td colspan="4">Total (${rows.length})</td><td class="dir num">${brl(soma(rows, x => x.valor))}</td><td colspan="3"></td></tr>` });
}
function tabelaReceitas(chave, lista) {
  return tabela(chave, [
    { l: 'Data', v: x => dt(x.recebimento || (x.competencia + '-01')), s: x => x.recebimento || x.competencia },
    { l: 'Descrição', v: x => `<b class="forte">${esc(x.descricao)}</b> ${anexosHtml(x.anexos)}${x.origem ? ` <a class="badge azul semponto" href="#/cobranca/${x.origem.id}">cobrança</a>` : ''}<div class="muted peq">${esc(x.forma || '')}${x.contaId && D.contaMap[x.contaId] ? ' · ' + esc(D.contaMap[x.contaId].nome) : ''}</div>`, s: x => x.descricao },
    { l: 'Categoria', v: x => esc(x.categoria), s: x => x.categoria }, { l: 'Comp.', v: x => compTxt(x.competencia), s: x => x.competencia },
    { l: 'Valor', c: 'dir', v: x => `<b class="num verde-t">${brl(x.valor)}</b>`, s: x => x.valor },
    { l: 'Status', v: x => badge(x.status), s: x => x.status },
    { l: '', c: 'dir', v: x => `<div class="linha-acoes">${pode('receitas') && x.status !== 'cancelada' && !x.origem ? (x.parcialDe ? `<button class="btn fantasma peq" data-act="desfazerParcial" data-col="receitas" data-id="${x.id}">Desfazer</button>` : `${x.status === 'prevista' ? `<button class="btn verde peq" data-act="receberReceita" data-id="${x.id}">Receber</button>` : ''}<button class="btn fantasma peq" data-act="editarReceita" data-id="${x.id}">${ic('editar', 15)}</button><button class="btn fantasma peq" data-act="cancelarReceita" data-id="${x.id}">${ic('lixo', 15)}</button>`) : ''}${btnHist('receitas', x, x.descricao)}</div>` },
  ], lista, { ordem: 0, desc: true, vazio: 'Nenhuma receita encontrada', vazioIc: 'dinheiro', rodape: rows => `<tr class="total"><td colspan="4">Total (${rows.length})</td><td class="dir num">${brl(soma(rows, x => x.valor))}</td><td colspan="2"></td></tr>` });
}

// ================================================================ composição da taxa
ACOES.editarComposicao = () => {
  const c = D.condo; let itens = JSON.parse(JSON.stringify(c.composicao));
  const linha = (i, k) => `<tr data-i="${k}"><td><input class="ci-nome" value="${esc(i.nome)}" style="width:100%;padding:7px 9px;border:1px solid var(--borda);border-radius:8px"></td>
    <td><select class="ci-tipo" style="padding:7px;border:1px solid var(--borda);border-radius:8px"><option value="fixo" ${i.tipo === 'fixo' ? 'selected' : ''}>Valor fixo (R$)</option><option value="percentual" ${i.tipo === 'percentual' ? 'selected' : ''}>% sobre itens acima</option><option value="fracao" ${i.tipo === 'fracao' ? 'selected' : ''}>Rateio por fração ideal (total R$)</option></select></td>
    <td><input class="ci-valor" value="${i.tipo === 'percentual' ? String(i.valor).replace('.', ',') : centsTxt(i.valor)}" style="width:120px;padding:7px 9px;border:1px solid var(--borda);border-radius:8px;text-align:right"></td>
    <td class="cen"><input type="checkbox" class="ci-ativo" ${i.ativo ? 'checked' : ''}></td><td class="cen"><input type="radio" name="ci-ord" class="ci-ord" ${i.ordinaria ? 'checked' : ''}></td>
    <td><button class="btn fantasma peq ci-del" type="button">${ic('lixo', 15)}</button></td></tr>`;
  const m = abrirModal({
    titulo: 'Composição da taxa condominial', sub: 'Valores aplicados nas próximas cobranças. Cobranças já emitidas não são alteradas.', largura: 'largo',
    corpo: `<div class="tabela-wrap"><table><thead><tr><th>Item</th><th>Cálculo</th><th class="dir">Valor</th><th class="cen">Ativo</th><th class="cen" title="Item substituído pela taxa personalizada da unidade">Ordinária</th><th></th></tr></thead><tbody id="ci-corpo">${itens.map(linha).join('')}</tbody></table></div>
      <button class="btn leve peq mt" id="ci-add" type="button">${ic('mais', 14)} Adicionar item (água, gás, outros encargos…)</button>
      <div class="form-grade mt"><div class="campo"><label>Multa por atraso (%)</label><input id="ci-multa" type="number" step="0.1" min="0" max="2" value="${c.config.multa}"><span class="ajuda">Limite legal de 2% (art. 1.336 do Código Civil).</span></div>
      <div class="campo"><label>Juros de mora (% ao mês)</label><input id="ci-juros" type="number" step="0.1" min="0" value="${c.config.jurosMes}"><span class="ajuda">Calculados pro rata dia sobre o principal em aberto.</span></div></div>
      <div class="aviso mt" id="ci-prev"></div>`,
    rodape: `<button class="btn leve" data-act="fecharModal">Cancelar</button><button class="btn" id="ci-ok">Salvar composição</button>`,
  });
  const ler = () => $$('#ci-corpo tr', m).map((tr, k) => { const tipo = $('.ci-tipo', tr).value; const raw = $('.ci-valor', tr).value; return { id: (itens[k] || {}).id, nome: $('.ci-nome', tr).value.trim(), tipo, valor: tipo === 'percentual' ? Number(raw.replace(',', '.')) || 0 : parseMoeda(raw), ativo: $('.ci-ativo', tr).checked, ordinaria: $('.ci-ord', tr).checked }; });
  const prev = () => { const r = Calc.composicaoUnidade(ler(), D.unidades[0], D.unidades.length); $('#ci-prev', m).innerHTML = `${ic('info', 16)}<span>Prévia para uma unidade padrão: <b>${brl(r.total)}</b> por mês (${r.itens.map(i => esc(i.nome) + ' ' + brl(i.valor)).join(' + ') || 'nenhum item ativo'}).</span>`; };
  const ligar = () => { $$('#ci-corpo input, #ci-corpo select', m).forEach(e => { e.oninput = prev; e.onchange = prev; }); $$('.ci-del', m).forEach((b, k) => b.onclick = () => { itens = ler(); itens.splice(k, 1); $('#ci-corpo', m).innerHTML = itens.map(linha).join(''); ligar(); prev(); }); $$('.ci-valor', m).forEach(e => e.addEventListener('blur', () => { const tr = e.closest('tr'); if ($('.ci-tipo', tr).value !== 'percentual') e.value = centsTxt(parseMoeda(e.value.includes(',') ? e.value : e.value + ',00')); })); };
  $('#ci-add', m).onclick = () => { itens = ler(); itens.push({ nome: 'Novo item', tipo: 'fixo', valor: 0, ativo: true }); $('#ci-corpo', m).innerHTML = itens.map(linha).join(''); ligar(); prev(); };
  ligar(); prev();
  $('#ci-ok', m).onclick = async () => {
    const lista = ler(); if (lista.some(i => !i.nome)) return toast('Informe o nome de todos os itens.', 'erro');
    try { await api('PUT', `/condominios/${c.id}/composicao`, { composicao: lista, config: { multa: Number($('#ci-multa', m).value), jurosMes: Number($('#ci-juros', m).value) } }); fecharModal(); await recarregar(); render(); toast('Composição da taxa atualizada.', 'ok'); }
    catch (e) { toast(e.message, 'erro'); }
  };
};

function cardComposicao() {
  const r = Calc.composicaoUnidade(D.condo.composicao, null, D.unidades.length);
  return `<div class="card"><div class="card-cab"><div><h3>Composição da taxa · unidade padrão</h3><p>Multa ${pct(D.cfg.multa, 1)} · juros ${pct(D.cfg.jurosMes, 1)} ao mês</p></div>${pode('composicao') ? `<button class="btn leve peq" data-act="editarComposicao">${ic('editar', 14)} Editar</button>` : ''}</div>
    <table class="composicao"><thead><tr><th>Item</th><th class="dir">Valor</th></tr></thead><tbody>${r.itens.map(i => `<tr><td>${esc(i.nome)}${i.tipo === 'percentual' ? ` (${pct(i.ref, 0)})` : i.tipo === 'fracao' ? ' (fração ideal)' : ''}</td><td class="dir num">${brl(i.valor)}</td></tr>`).join('') || '<tr><td colspan="2" class="muted">Nenhum item ativo.</td></tr>'}<tr class="destaque"><td>Total por unidade</td><td class="dir num">${brl(r.total)}</td></tr></tbody></table>
    <p class="muted peq" style="margin:14px 0 0">Rateio por fração ideal ou valor fixo, com multa, juros e descontos configuráveis. Total mensal estimado: <b>${brl(soma(D.unidades, u => Calc.composicaoUnidade(D.condo.composicao, u, D.unidades.length).total))}</b> para ${D.unidades.length} unidades.</p></div>`;
}

// ================================================================ conciliação bancária
ACOES.novaConta = () => formModal({ titulo: 'Cadastrar conta bancária', campos: [{ k: 'nome', l: 'Apelido da conta', req: true, ph: 'Conta movimento' }, { k: 'banco', l: 'Banco', req: true }, { k: 'agencia', l: 'Agência' }, { k: 'numero', l: 'Número da conta' }, { k: 'saldoInicial', l: 'Saldo inicial (R$)', t: 'moeda', zero: true }, { k: 'dataSaldo', l: 'Data do saldo inicial', t: 'date', req: true }], valores: { dataSaldo: hoje() }, salvar: async (v, rid) => { v.condoId = S.condoId; await api('POST', '/contas', v, rid); await recarregar(); render(); toast('Conta cadastrada.', 'ok'); } });
ACOES.editarConta = el => { const c = D.contaMap[el.dataset.id]; formModal({ titulo: 'Editar conta bancária', campos: [{ k: 'nome', l: 'Apelido da conta', req: true }, { k: 'banco', l: 'Banco', req: true }, { k: 'agencia', l: 'Agência' }, { k: 'numero', l: 'Número da conta' }, { k: 'saldoInicial', l: 'Saldo inicial (R$)', t: 'moeda', zero: true }, { k: 'dataSaldo', l: 'Data do saldo inicial', t: 'date', req: true }], valores: c, salvar: async (v, rid) => { await api('PUT', '/contas/' + c.id, v, rid); await recarregar(); render(); toast('Conta atualizada.', 'ok'); } }); };
ACOES.novaMov = () => formModal({ titulo: 'Registrar movimentação bancária', sub: 'Lançamento manual de uma linha do extrato.', campos: [{ k: 'contaId', l: 'Conta', t: 'select', ops: contasOps(), req: true }, { k: 'data', l: 'Data', t: 'date', req: true }, { k: 'descricao', l: 'Histórico', req: true, full: true }, { k: 'tipo', l: 'Tipo', t: 'select', ops: [['c', 'Entrada (crédito)'], ['d', 'Saída (débito)']], req: true, vazio: false }, { k: 'valor', l: 'Valor (R$)', t: 'moeda', req: true }], valores: { contaId: fv('cc-conta', contaPadrao()), data: hoje() }, salvar: async (v, rid) => { await api('POST', '/extrato', { condoId: S.condoId, contaId: v.contaId, data: v.data, descricao: v.descricao, valor: v.tipo === 'd' ? -v.valor : v.valor }, rid); await recarregar(); render(); toast('Movimentação registrada.', 'ok'); } });
ACOES.importarExtrato = () => {
  const m = abrirModal({
    titulo: 'Importar extrato (CSV)', largura: 'largo', sub: 'Colunas: data;descrição;valor — data em DD/MM/AAAA, valor negativo para saídas.',
    corpo: `<div class="form-grade"><div class="campo"><label>Conta bancária</label><select id="ie-conta">${contasOps().map(([v, l]) => `<option value="${v}" ${v === fv('cc-conta', contaPadrao()) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div><div class="campo"><label>Arquivo CSV</label><input type="file" id="ie-arq" accept=".csv,text/csv,.txt"></div></div><div id="ie-prev" class="mt"></div>
      <div class="aviso mt">${ic('info', 16)}<span>Linhas repetidas (mesma data, valor e histórico) são ignoradas. A importação não concilia nada automaticamente: você confirma cada correspondência.</span></div>`,
    rodape: `<button class="btn leve" data-act="fecharModal">Cancelar</button><button class="btn" id="ie-ok" disabled>Importar</button>`,
  });
  let linhas = [];
  $('#ie-arq', m).onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const txt = (await f.text()).replace(/^﻿/, ''); const ls = txt.split(/\r?\n/).filter(l => l.trim());
    const sep = ls[0].includes(';') ? ';' : ',';
    linhas = []; let inval = 0;
    ls.forEach(l => {
      const p = l.split(sep).map(s => s.trim().replace(/^"|"$/g, ''));
      const md = (p[0] || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/) || (p[0] || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!md) { inval++; return; }
      const data = md[3].length === 4 ? `${md[3]}-${md[2]}-${md[1]}` : p[0];
      const vtxt = (p[p.length - 1] || '').replace(/[R$\s]/g, ''); const neg = vtxt.includes('-') || /D$/i.test(vtxt);
      const v = parseMoeda(vtxt.includes(',') ? vtxt : vtxt.replace('.', ',')); if (!v) { inval++; return; }
      linhas.push({ data, descricao: p.slice(1, -1).join(' ') || 'Movimentação', valor: neg ? -Math.abs(v) : Math.abs(v) });
    });
    $('#ie-prev', m).innerHTML = linhas.length ? `<div class="tabela-wrap"><table><thead><tr><th>Data</th><th>Histórico</th><th class="dir">Valor</th></tr></thead><tbody>${linhas.slice(0, 8).map(l => `<tr><td>${dt(l.data)}</td><td>${esc(l.descricao)}</td><td class="dir ${l.valor < 0 ? 'vermelho-t' : 'verde-t'}">${brl(l.valor)}</td></tr>`).join('')}</tbody></table></div><p class="muted peq">${linhas.length} linha(s) válida(s)${inval ? `, ${inval} ignorada(s) (cabeçalho ou formato inválido)` : ''}.</p>` : `<div class="aviso vermelho">${ic('alerta', 16)}<span>Nenhuma linha válida encontrada.</span></div>`;
    $('#ie-ok', m).disabled = !linhas.length;
  };
  $('#ie-ok', m).onclick = async () => { try { const r = await api('POST', '/extrato/importar', { contaId: $('#ie-conta', m).value, linhas }); fecharModal(); await recarregar(); render(); toast(`${r.novos} movimentação(ões) importada(s)${r.repetidos ? `, ${r.repetidos} repetida(s) ignorada(s)` : ''}.`, 'ok'); } catch (e) { toast(e.message, 'erro'); } };
};
function candidatos(ex) {
  const tipo = ex.valor > 0 ? 'receita' : 'despesa'; const lista = tipo === 'receita' ? D.receitas.filter(r => r.status === 'recebida') : D.despesas.filter(d => d.status === 'paga');
  const usados = new Set(D.extrato.filter(e => e.conciliado && e.conciliado.tipo === tipo).map(e => e.conciliado.id));
  return lista.filter(l => l.valor === Math.abs(ex.valor) && !usados.has(l.id) && (!l.contaId || l.contaId === ex.contaId))
    .map(l => ({ l, tipo, dist: Math.abs(Calc.dias(ex.data, tipo === 'receita' ? l.recebimento : l.pagamento)) }))
    .sort((a, b) => a.dist - b.dist);
}
ACOES.conciliar = el => {
  const ex = D.extrato.find(e => e.id === el.dataset.id); const cs = candidatos(ex);
  const m = abrirModal({
    titulo: 'Conciliar movimentação', largura: 'largo', sub: `${dt(ex.data)} · ${esc(ex.descricao)} · <b class="${ex.valor > 0 ? 'verde-t' : 'vermelho-t'}">${brl(ex.valor)}</b>`,
    corpo: cs.length ? `<p class="muted" style="margin-top:0">Lançamentos ${ex.valor > 0 ? 'recebidos' : 'pagos'} com o mesmo valor, ainda não conciliados. Selecione a correspondência correta:</p>
      <div class="tabela-wrap"><table><thead><tr><th>Data</th><th>Lançamento</th><th class="dir">Valor</th><th>Diferença</th><th></th></tr></thead><tbody>${cs.slice(0, 15).map(c => `<tr><td>${dt(c.tipo === 'receita' ? c.l.recebimento : c.l.pagamento)}</td><td><b class="forte">${esc(c.l.descricao)}</b><div class="muted peq">${esc(c.l.categoria)}</div></td><td class="dir">${brl(c.l.valor)}</td><td>${c.dist === 0 ? '<span class="badge verde">mesma data</span>' : c.dist + ' dia(s)'}</td><td class="dir"><button class="btn peq" data-vincular="${c.l.id}" data-tipo="${c.tipo}">Vincular</button></td></tr>`).join('')}</tbody></table></div>`
      : `<div class="aviso laranja">${ic('info', 16)}<span>Nenhum lançamento ${ex.valor > 0 ? 'recebido' : 'pago'} com valor ${brl(Math.abs(ex.valor))} disponível. Você pode registrar um novo lançamento a partir desta movimentação.</span></div>`,
    rodape: `<button class="btn leve" data-act="fecharModal">Fechar</button><button class="btn sec" id="cc-lancar">${ic('mais', 14)} Criar ${ex.valor > 0 ? 'receita' : 'despesa'} a partir do extrato</button>`,
  });
  $$('[data-vincular]', m).forEach(b => b.onclick = async () => { b.disabled = true; try { await api('POST', `/extrato/${ex.id}/conciliar`, { tipo: b.dataset.tipo, id: b.dataset.vincular }); fecharModal(); await recarregar(); render(); toast('Movimentação conciliada.', 'ok'); } catch (e) { toast(e.message, 'erro'); b.disabled = false; } });
  $('#cc-lancar', m).onclick = () => formModal({
    titulo: `Criar ${ex.valor > 0 ? 'receita' : 'despesa'} conciliada`, sub: `${dt(ex.data)} · ${brl(Math.abs(ex.valor))}`,
    campos: [{ k: 'descricao', l: 'Descrição', req: true, full: true }, { k: 'categoria', l: 'Categoria', t: 'select', ops: ex.valor > 0 ? catReceita() : catDespesa(), req: true }, ...(ex.valor < 0 ? [{ k: 'fornecedor', l: 'Fornecedor' }] : [{ k: 'unidadeId', l: 'Unidade', t: 'select', ops: D.unidades.map(u => [u.id, nomeU(u)]), vazio: 'Nenhuma' }])],
    valores: { descricao: ex.descricao }, ok: 'Criar e conciliar',
    salvar: async (v, rid) => { await api('POST', `/extrato/${ex.id}/lancar`, v, rid); await recarregar(); render(); toast('Lançamento criado e conciliado.', 'ok'); },
  });
};
ACOES.desconciliar = async el => { if (!await confirmar({ titulo: 'Desfazer conciliação', texto: 'A movimentação voltará para a lista de pendentes.', ok: 'Desfazer' })) return; executar(() => api('POST', `/extrato/${el.dataset.id}/desfazer`), 'Conciliação desfeita.'); };
ACOES.excluirMov = async el => { if (!await confirmar({ titulo: 'Excluir movimentação', texto: 'Excluir esta linha do extrato importado?', ok: 'Excluir', perigo: true })) return; executar(() => api('DELETE', '/extrato/' + el.dataset.id), 'Movimentação excluída.'); };

// ================================================================ página Financeiro
PAGINAS.financeiro = () => {
  const aba = fv('fin-aba', 'visao'); const h = hoje();
  let corpo = '';
  if (aba === 'visao') {
    const k = kpis(); const mes = mesAtual();
    const recMes = soma(D.receitas.filter(r => r.status === 'recebida' && r.competencia === mes), r => r.valor);
    const desMes = soma(D.despesas.filter(x => x.status !== 'cancelada' && x.competencia === mes), x => x.valor);
    const proximas = D.despesas.filter(x => x.status === 'pendente').sort((a, b) => a.vencimento.localeCompare(b.vencimento)).slice(0, 6);
    corpo = `<div class="grade g4">
      <div class="card kpi"><div class="rotulo"><span class="ico">${ic('banco', 17)}</span>Saldo em caixa</div><div class="valor num">${brl(k.saldo)}</div><div class="sub">${D.contas.length} conta(s) bancária(s)</div></div>
      <div class="card kpi"><div class="rotulo"><span class="ico verde">${ic('seta_cima', 17)}</span>Receitas de ${MESES_L[+mes.slice(5) - 1].toLowerCase()}</div><div class="valor num verde-t">${brl(recMes)}</div><div class="sub">recebidas no mês</div></div>
      <div class="card kpi"><div class="rotulo"><span class="ico laranja">${ic('seta_baixo', 17)}</span>Despesas de ${MESES_L[+mes.slice(5) - 1].toLowerCase()}</div><div class="valor num">${brl(desMes)}</div><div class="sub">competência do mês</div></div>
      <div class="card kpi"><div class="rotulo"><span class="ico ${recMes - desMes >= 0 ? 'verde' : 'vermelho'}">${ic('tendencia', 17)}</span>Resultado do mês</div><div class="valor num ${recMes - desMes >= 0 ? 'verde-t' : 'vermelho-t'}">${brl(recMes - desMes)}</div><div class="sub">receitas − despesas</div></div></div>
      <div class="grade g2 mt">${cardComposicao()}
      <div class="card"><div class="card-cab"><div><h3>Próximos vencimentos</h3><p>Contas a pagar pendentes</p></div><button class="btn fantasma peq" data-act="aba" data-g="fin-aba" data-v="pagar">Ver todas</button></div>
        ${proximas.length ? `<div class="alertas">${proximas.map(x => `<div class="alerta" style="cursor:default"><div class="ic ${x.vencimento < h ? 'vermelho' : x.vencimento <= Calc.addDias(h, 7) ? 'laranja' : ''}">${ic('carteira', 17)}</div><div style="flex:1"><b>${esc(x.descricao)}</b><small>${dt(x.vencimento)} · ${esc(x.fornecedor || x.categoria)}</small></div><div class="dir"><b class="num">${brl(x.valor)}</b>${pode('despesas') ? `<div><button class="btn fantasma peq" data-act="pagarDespesa" data-id="${x.id}">Pagar</button></div>` : ''}</div></div>`).join('')}</div>` : estadoVazio('Nenhuma conta pendente', '', 'check')}
      </div></div>`;
  } else if (aba === 'composicao') {
    corpo = `<div class="grade g2">${cardComposicao()}<div class="painel-escuro"><h3>Como a taxa é calculada</h3><ul>
      <li><span><b>Valor fixo:</b> mesmo valor para todas as unidades.</span></li><li><span><b>Percentual:</b> aplicado sobre a soma dos itens não percentuais listados acima (ex.: fundo de reserva de 10% sobre a ordinária).</span></li>
      <li><span><b>Fração ideal:</b> o valor informado é o total do condomínio, dividido conforme a fração ideal de cada unidade.</span></li><li><span><b>Taxa personalizada:</b> se a unidade tiver uma taxa própria, ela substitui o item marcado como “ordinária”.</span></li>
      <li><span><b>Multa e juros:</b> multa única de ${pct(D.cfg.multa, 1)} após o vencimento e juros de ${pct(D.cfg.jurosMes, 1)} ao mês, pro rata dia, sobre o principal em aberto.</span></li></ul></div></div>`;
  } else if (aba === 'pagar') {
    const st = fv('cp-st', 'pendente'), cat = fv('cp-cat'), de = fv('cp-de'), ate = fv('cp-ate'), q = fv('cp-q').toLowerCase();
    const lista = D.despesas.filter(x => (st === 'todas' || (st === 'atrasada' ? x.status === 'pendente' && x.vencimento < h : st === 'semana' ? x.status === 'pendente' && x.vencimento >= h && x.vencimento <= Calc.addDias(h, 7) : x.status === st)) && (!cat || x.categoria === cat) && (!de || x.vencimento >= de) && (!ate || x.vencimento <= ate) && (!q || (x.descricao + x.fornecedor + x.nf).toLowerCase().includes(q)));
    const pend = D.despesas.filter(x => x.status === 'pendente');
    corpo = `<div class="grade g4"><div class="card kpi"><div class="rotulo">Total pendente</div><div class="valor num">${brl(soma(pend, x => x.valor))}</div><div class="sub">${pend.length} conta(s)</div></div>
      <div class="card kpi"><div class="rotulo">Atrasadas</div><div class="valor num vermelho-t">${brl(soma(pend.filter(x => x.vencimento < h), x => x.valor))}</div><div class="sub">${pend.filter(x => x.vencimento < h).length} conta(s)</div></div>
      <div class="card kpi"><div class="rotulo">Vencem em 7 dias</div><div class="valor num laranja-t">${brl(soma(pend.filter(x => x.vencimento >= h && x.vencimento <= Calc.addDias(h, 7)), x => x.valor))}</div><div class="sub">${pend.filter(x => x.vencimento >= h && x.vencimento <= Calc.addDias(h, 7)).length} conta(s)</div></div>
      <div class="card kpi"><div class="rotulo">Pagas no mês</div><div class="valor num verde-t">${brl(soma(D.despesas.filter(x => x.status === 'paga' && Calc.mesDe(x.pagamento) === mesAtual()), x => x.valor))}</div><div class="sub">histórico de pagamentos</div></div></div>
      <div class="card mt"><div class="filtros"><input type="search" data-f="cp-q" data-t="cp" placeholder="Buscar descrição, fornecedor ou NF" value="${esc(fv('cp-q'))}">
        ${sel('cp-st', [['pendente', 'Pendentes'], ['atrasada', 'Atrasadas'], ['semana', 'Vencem em 7 dias'], ['paga', 'Pagas'], ['cancelada', 'Canceladas'], ['todas', 'Todas']], 'pendente', 'Status')}${sel('cp-cat', [['', 'Todas as categorias'], ...catDespesa()], '', 'Categoria')}
        <label class="muted peq">De <input type="date" data-f="cp-de" value="${esc(de)}"></label><label class="muted peq">até <input type="date" data-f="cp-ate" value="${esc(ate)}"></label></div>
        ${tabelaDespesas('cp', lista)}</div>`;
  } else if (aba === 'receber') {
    const st = fv('cr-st', 'aberto'), comp = fv('cr-comp'), q = fv('cr-q').toLowerCase();
    const lista = D.cobrancas.filter(c => { const s = D.sit[c.id]; const u = D.uMap[c.unidadeId]; return (st === 'todas' || (st === 'aberto' ? s.saldo > 0 && !['cancelada', 'rascunho'].includes(s.status) : s.status === st)) && (!comp || c.competencia === comp) && (!q || (nomeU(u) + c.codigo + (u ? u.responsavel : '')).toLowerCase().includes(q)); });
    const prevs = D.receitas.filter(r => r.status === 'prevista');
    corpo = `<div class="card"><div class="card-cab"><div><h3>Cobranças a receber</h3><p>Descontos, multa e juros aplicados conforme as regras do condomínio</p></div></div>
      <div class="filtros"><input type="search" data-f="cr-q" data-t="cr" placeholder="Buscar unidade, código ou responsável" value="${esc(fv('cr-q'))}">${sel('cr-st', [['aberto', 'Em aberto'], ['vencida', 'Vencidas'], ['parcial', 'Parcialmente pagas'], ['paga', 'Pagas'], ['todas', 'Todas']], 'aberto', 'Situação')}<input type="month" data-f="cr-comp" value="${esc(comp)}" title="Competência"></div>
      ${tabelaCobrancas('cr', lista)}</div>
      <div class="card mt"><div class="card-cab"><div><h3>Outras receitas previstas</h3><p>Lançamentos com status previsto (ainda não recebidos)</p></div>${pode('receitas') ? `<button class="btn peq" data-act="novaReceita">${ic('mais', 14)} Lançar receita</button>` : ''}</div>${tabelaReceitas('rp', prevs)}</div>`;
  } else if (aba === 'conciliacao') {
    const conta = fv('cc-conta', contaPadrao()); const st = fv('cc-st', 'pendentes');
    const todas = D.extrato.filter(e => e.contaId === conta);
    const lista = todas.filter(e => st === 'todas' || (st === 'pendentes' ? !e.conciliado : !!e.conciliado));
    const nPend = todas.filter(e => !e.conciliado).length;
    const saldoSis = saldoCaixa(null, conta);
    corpo = `<div class="grade g4"><div class="card kpi"><div class="rotulo">Movimentações importadas</div><div class="valor">${todas.length}</div><div class="sub">nesta conta</div></div>
      <div class="card kpi"><div class="rotulo">Conciliadas</div><div class="valor verde-t">${todas.length - nPend}</div><div class="sub">${todas.length ? pct((todas.length - nPend) / todas.length * 100, 0) : '0%'} do extrato</div></div>
      <div class="card kpi"><div class="rotulo">Pendentes</div><div class="valor ${nPend ? 'laranja-t' : ''}">${nPend}</div><div class="sub">aguardando correspondência</div></div>
      <div class="card kpi"><div class="rotulo">Saldo no sistema</div><div class="valor num">${brl(saldoSis)}</div><div class="sub">conta selecionada</div></div></div>
      <div class="card mt"><div class="filtros">${sel('cc-conta', contasOps(), contaPadrao(), 'Conta')}${sel('cc-st', [['pendentes', 'Pendentes'], ['conciliadas', 'Conciliadas'], ['todas', 'Todas']], 'pendentes', 'Situação')}
        <span style="margin-left:auto" class="acoes">${pode('extrato') ? `<button class="btn leve peq" data-act="novaMov">${ic('mais', 14)} Movimentação</button><button class="btn peq" data-act="importarExtrato">${ic('subir', 14)} Importar extrato CSV</button>` : ''}</span></div>
      ${tabela('cc', [
        { l: 'Data', v: e => dt(e.data), s: e => e.data }, { l: 'Histórico do banco', v: e => esc(e.descricao), s: e => e.descricao },
        { l: 'Valor', c: 'dir', v: e => `<b class="num ${e.valor > 0 ? 'verde-t' : 'vermelho-t'}">${brl(e.valor)}</b>`, s: e => e.valor },
        { l: 'Lançamento no SISCON', v: e => { if (!e.conciliado) { const n = candidatos(e).length; return n ? `<span class="badge azul">${n} possível(is) correspondência(s)</span>` : '<span class="badge laranja">Sem correspondência</span>'; } const l = (e.conciliado.tipo === 'receita' ? D.receitas : D.despesas).find(x => x.id === e.conciliado.id); return `<span class="badge verde">Conciliado</span> <span class="peq">${esc(l ? l.descricao : '')}</span>`; } },
        { l: '', c: 'dir', v: e => pode('extrato') ? (e.conciliado ? `<button class="btn fantasma peq" data-act="desconciliar" data-id="${e.id}">Desfazer</button>` : `<div class="linha-acoes"><button class="btn peq" data-act="conciliar" data-id="${e.id}">Conciliar</button><button class="btn fantasma peq" data-act="excluirMov" data-id="${e.id}">${ic('lixo', 15)}</button></div>`) : '' },
      ], lista, { ordem: 0, desc: true, vazio: st === 'pendentes' ? 'Nenhuma movimentação pendente' : 'Nenhuma movimentação', vazioSub: 'Importe o extrato CSV do banco para comparar com os lançamentos.', vazioIc: 'banco' })}</div>`;
  } else if (aba === 'contas') {
    corpo = `<div class="card"><div class="card-cab"><h3>Contas bancárias</h3>${pode('contas') ? `<button class="btn peq" data-act="novaConta">${ic('mais', 14)} Nova conta</button>` : ''}</div>
      ${tabela('contas', [{ l: 'Conta', v: c => `<b class="forte">${esc(c.nome)}</b><div class="muted peq">${esc(c.banco)} · ag. ${esc(c.agencia || '—')} · c/c ${esc(c.numero || '—')}</div>` }, { l: 'Saldo inicial', c: 'dir', v: c => brl(c.saldoInicial) + `<div class="muted peq">em ${dt(c.dataSaldo)}</div>` }, { l: 'Saldo atual', c: 'dir', v: c => `<b class="num">${brl(saldoCaixa(null, c.id))}</b>` }, { l: '', c: 'dir', v: c => pode('contas') ? `<button class="btn fantasma peq" data-act="editarConta" data-id="${c.id}">${ic('editar', 15)}</button>` : '' }], D.contas, { semPaginacao: true, vazio: 'Nenhuma conta cadastrada', vazioIc: 'banco' })}</div>`;
  }
  return `${cabecalho('Módulo financeiro', 'Financeiro', 'Taxas, contas a pagar e a receber, conciliação bancária e contas.', `${pode('despesas') ? `<button class="btn leve" data-act="novaDespesa">${ic('carteira', 16)} Nova despesa</button>` : ''}${pode('receitas') ? `<button class="btn" data-act="novaReceita">${ic('mais', 16)} Lançar receita</button>` : ''}`)}
  ${abas('fin-aba', [['visao', 'Visão geral'], ['composicao', 'Composição da taxa'], ['pagar', 'Contas a pagar'], ['receber', 'Contas a receber'], ['conciliacao', 'Conciliação bancária'], ['contas', 'Contas bancárias']], 'visao')}${corpo}`;
};

// ================================================================ Despesas e receitas (lançadas e conciliadas)
PAGINAS.lancamentos = () => {
  const comp = fv('lc-comp', mesAtual()); const aba = fv('lc-aba', 'resumo');
  const desp = D.despesas.filter(x => x.status !== 'cancelada'); const rec = D.receitas.filter(r => r.status === 'recebida');
  const catD = porCategoria(desp, comp); const totD = soma(catD, c => c[1]);
  const catR = porCategoria(rec, comp); const totR = soma(catR, c => c[1]);
  const conc = id => D.extrato.some(e => e.conciliado && e.conciliado.id === id);
  const lancMes = rec.filter(r => r.competencia === comp).length + desp.filter(x => x.competencia === comp).length;
  const concMes = rec.filter(r => r.competencia === comp && conc(r.id)).length + desp.filter(x => x.competencia === comp && conc(x.id)).length;
  const nomeMes = MESES_L[+comp.slice(5) - 1].toLowerCase();
  let corpo;
  if (aba === 'resumo') {
    corpo = `<div class="grade g-3-2">
      <div class="card"><div class="card-cab"><h3>Despesas de ${nomeMes}</h3><b class="num" style="font-size:20px">${brl(totD)}</b></div>
        ${catD.length ? catD.map(([c, v]) => barraH(c, `${brl0(v)} · ${pct(v / totD * 100, 0)}`, v / totD * 100)).join('') : estadoVazio('Sem despesas nesta competência', 'Cadastre despesas para ver a distribuição por categoria.', 'carteira')}
      </div>
      <div style="display:grid;gap:18px;align-content:start">
        <div class="card"><div class="card-cab" style="margin-bottom:8px"><h3>Receitas de ${nomeMes}</h3></div>
          <table class="composicao"><tbody>${catR.map(([c, v]) => `<tr><td>${esc(c)}</td><td class="dir num">${brl0(v)}</td></tr>`).join('') || '<tr><td class="muted">Nenhuma receita recebida.</td></tr>'}<tr class="total"><td>Total</td><td class="dir num">${brl0(totR)}</td></tr></tbody></table>
          <p class="peq" style="margin:12px 0 0">Resultado do mês: <b class="${totR - totD >= 0 ? 'verde-t' : 'vermelho-t'}">${brl(totR - totD)}</b></p></div>
        <div class="painel-escuro"><ul>
          <li><span>Lançamento com anexo da nota fiscal</span></li>
          <li><span>Contas recorrentes e alerta de vencimento</span></li>
          <li><span>Conciliação com o extrato bancário · <b>${concMes} de ${lancMes}</b> lançamentos do mês conciliados</span></li>
        </ul></div>
      </div></div>`;
  } else if (aba === 'despesas') {
    const cat = fv('ld-cat'), st = fv('ld-st'), q = fv('ld-q').toLowerCase();
    corpo = `<div class="card"><div class="filtros"><input type="search" data-f="ld-q" data-t="ld" placeholder="Buscar despesa" value="${esc(fv('ld-q'))}">${sel('ld-cat', [['', 'Todas as categorias'], ...catDespesa()], '', 'Categoria')}${sel('ld-st', [['', 'Todos os status'], ['pendente', 'Pendentes'], ['paga', 'Pagas'], ['cancelada', 'Canceladas']], '', 'Status')}</div>
      ${tabelaDespesas('ld', D.despesas.filter(x => x.competencia === comp && (!cat || x.categoria === cat) && (!st || x.status === st) && (!q || (x.descricao + x.fornecedor).toLowerCase().includes(q))))}</div>`;
  } else {
    const cat = fv('lr-cat'), q = fv('lr-q').toLowerCase();
    corpo = `<div class="card"><div class="filtros"><input type="search" data-f="lr-q" data-t="lr" placeholder="Buscar receita" value="${esc(fv('lr-q'))}">${sel('lr-cat', [['', 'Todas as categorias'], ...catReceita()], '', 'Categoria')}</div>
      ${tabelaReceitas('lr', D.receitas.filter(r => r.competencia === comp && (!cat || r.categoria === cat) && (!q || r.descricao.toLowerCase().includes(q))))}</div>`;
  }
  return `${cabecalho('Módulo financeiro', 'Despesas e receitas lançadas e conciliadas', 'Receitas recebidas e despesas por competência, com anexos e conciliação bancária.',
    `<input type="month" data-f="lc-comp" value="${esc(comp)}" style="padding:8px 10px;border:1px solid var(--borda);border-radius:10px" aria-label="Competência">
     <button class="btn leve" data-act="exportarLanc">${ic('baixar', 16)} Exportar</button>${pode('despesas') ? `<button class="btn leve" data-act="novaDespesa">${ic('mais', 16)} Despesa</button>` : ''}${pode('receitas') ? `<button class="btn" data-act="novaReceita">${ic('mais', 16)} Receita</button>` : ''}`)}
  ${abas('lc-aba', [['resumo', 'Resumo do mês'], ['despesas', 'Despesas'], ['receitas', 'Receitas']], 'resumo')}${corpo}`;
};
ACOES.exportarLanc = () => {
  const comp = fv('lc-comp', mesAtual());
  const l = [...D.receitas.filter(r => r.competencia === comp).map(r => ['Receita', r.descricao, r.categoria, compTxt(r.competencia), dt(r.recebimento), csvValor(r.valor), r.status]),
    ...D.despesas.filter(x => x.competencia === comp).map(x => ['Despesa', x.descricao, x.categoria, compTxt(x.competencia), dt(x.pagamento || x.vencimento), csvValor(-x.valor), x.status])];
  baixarCSV('lancamentos-' + comp, ['Tipo', 'Descrição', 'Categoria', 'Competência', 'Data', 'Valor (R$)', 'Status'], l);
};

// ================================================================ Fluxo de caixa
PAGINAS.fluxo = () => {
  const atras = +fv('fx-atras', '6'), frente = +fv('fx-frente', '3'), conta = fv('fx-conta');
  const linhas = fluxoCaixa(atras, frente, conta || null);
  const real = linhas.filter(l => !l.futuro);
  return `${cabecalho('Módulo financeiro', 'Fluxo de caixa', 'Entradas e saídas realizadas, valores previstos e projeção dos próximos meses.', `<button class="btn leve" data-act="exportarFluxo">${ic('baixar', 16)} Exportar</button><button class="btn leve" data-act="imprimirFluxo">${ic('imprimir', 16)} PDF</button>`)}
  <div class="filtros"><span class="muted peq">Condomínio: <b>${esc(D.condo.nome)}</b></span>${sel('fx-conta', [['', 'Todas as contas'], ...contasOps()], '', 'Conta')}${sel('fx-atras', [['3', 'Últimos 3 meses'], ['6', 'Últimos 6 meses'], ['12', 'Últimos 12 meses']], '6', 'Período')}${sel('fx-frente', [['0', 'Sem projeção'], ['3', 'Projeção de 3 meses'], ['6', 'Projeção de 6 meses']], '3', 'Projeção')}</div>
  <div class="grade g4">
    <div class="card kpi"><div class="rotulo">Saldo inicial do período</div><div class="valor num">${brl(linhas[0].ini)}</div><div class="sub">${compLongo(linhas[0].mes)}</div></div>
    <div class="card kpi"><div class="rotulo"><span class="ico verde">${ic('seta_cima', 16)}</span>Entradas realizadas</div><div class="valor num verde-t">${brl(soma(real, l => l.recR))}</div><div class="sub">no período</div></div>
    <div class="card kpi"><div class="rotulo"><span class="ico vermelho">${ic('seta_baixo', 16)}</span>Saídas realizadas</div><div class="valor num vermelho-t">${brl(soma(real, l => l.desR))}</div><div class="sub">no período</div></div>
    <div class="card kpi"><div class="rotulo"><span class="ico">${ic('tendencia', 16)}</span>Saldo projetado</div><div class="valor num">${brl(linhas[linhas.length - 1].fim)}</div><div class="sub">ao final de ${compLongo(linhas[linhas.length - 1].mes)}</div></div>
  </div>
  <div class="card mt"><div class="card-cab"><div><h3>Entradas, saídas e saldo</h3><p>Meses futuros incluem valores previstos e estimados</p></div><div class="legenda"><span><i style="background:${COR.verde}"></i>Entradas</span><span><i style="background:${COR.vermelho}"></i>Saídas</span><span><i style="background:${COR.azul}"></i>Saldo final</span></div></div>
    ${grafBarras({ rotulos: linhas.map(l => compTxt(l.mes) + (l.futuro ? '*' : '')), series: [{ nome: 'Entradas', cor: COR.verde, valores: linhas.map(l => l.recR + l.recP) }, { nome: 'Saídas', cor: COR.vermelho, valores: linhas.map(l => l.desR + l.desP) }], linha: { nome: 'Saldo final', cor: COR.azul, valores: linhas.map(l => l.fim) }, altura: 280 })}
  </div>
  <div class="card mt"><div class="tabela-wrap"><table><thead><tr><th>Mês</th><th class="dir">Saldo inicial</th><th class="dir">Receitas realizadas</th><th class="dir">Despesas realizadas</th><th class="dir">Receitas previstas</th><th class="dir">Despesas previstas</th><th class="dir">Saldo final</th></tr></thead><tbody>
    ${linhas.map(l => `<tr class="${l.atual ? 'destaque' : ''}"><td><b>${compLongo(l.mes)}</b>${l.atual ? ' <span class="badge azul semponto">atual</span>' : ''}${l.estimado ? ' <span class="badge laranja semponto">estimado</span>' : ''}</td><td class="dir num">${brl(l.ini)}</td><td class="dir num verde-t">${brl(l.recR)}</td><td class="dir num vermelho-t">${brl(l.desR)}</td><td class="dir num">${l.recP ? brl(l.recP) : '—'}</td><td class="dir num">${l.desP ? brl(l.desP) : '—'}</td><td class="dir num forte">${brl(l.fim)}</td></tr>`).join('')}
  </tbody></table></div>
  <p class="muted peq" style="margin:12px 0 0">Realizado considera a data efetiva de recebimento/pagamento. Previsto considera cobranças em aberto (pelo vencimento — vencidas entram no mês atual), receitas previstas e despesas pendentes. Meses sem cobranças emitidas usam a taxa padrão × unidades e a média das despesas dos últimos 3 meses (marcados como estimado).</p></div>`;
};
const linhasFluxoCSV = () => fluxoCaixa(+fv('fx-atras', '6'), +fv('fx-frente', '3'), fv('fx-conta') || null);
ACOES.exportarFluxo = () => baixarCSV('fluxo-de-caixa', ['Mês', 'Saldo inicial', 'Receitas realizadas', 'Despesas realizadas', 'Receitas previstas', 'Despesas previstas', 'Saldo final', 'Estimado'], linhasFluxoCSV().map(l => [compLongo(l.mes), csvValor(l.ini), csvValor(l.recR), csvValor(l.desR), csvValor(l.recP), csvValor(l.desP), csvValor(l.fim), l.estimado ? 'sim' : '']));
ACOES.imprimirFluxo = () => imprimir('Fluxo de caixa', `<h1>Fluxo de caixa</h1><table><tr><th>Mês</th><th class="dir">Saldo inicial</th><th class="dir">Rec. realizadas</th><th class="dir">Desp. realizadas</th><th class="dir">Rec. previstas</th><th class="dir">Desp. previstas</th><th class="dir">Saldo final</th></tr>${linhasFluxoCSV().map(l => `<tr><td>${compLongo(l.mes)}${l.estimado ? ' (est.)' : ''}</td><td class="dir">${brl(l.ini)}</td><td class="dir">${brl(l.recR)}</td><td class="dir">${brl(l.desR)}</td><td class="dir">${brl(l.recP)}</td><td class="dir">${brl(l.desP)}</td><td class="dir"><b>${brl(l.fim)}</b></td></tr>`).join('')}</table>`);
