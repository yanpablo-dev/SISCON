/* SISCON — Fornecedores, contratos, cotações (comparação e aprovação) e documentos */
'use strict';

const CAT_FORN = ['Manutenção predial', 'Elevadores', 'Bombas e hidráulica', 'Elétrica', 'Portões e automação', 'Segurança e portaria', 'Limpeza', 'Jardinagem', 'Seguros', 'Contabilidade e jurídico', 'Materiais', 'Outros'];
const nomeForn = id => (D.fornMap[id] || {}).nome || '—';
const anexoLinks = l => (l || []).map(a => `<a href="${a.url}">${ic('clipe', 14)} ${esc(a.nome)}</a>`).join('<br>') || '—';
/* pagamentos ao fornecedor: despesas vinculadas pelo cadastro ou com o mesmo nome */
const despesasDoForn = f => D.despesas.filter(x => x.status !== 'cancelada' && (x.fornecedorId === f.id || (!x.fornecedorId && x.fornecedor && x.fornecedor.trim().toLowerCase() === f.nome.trim().toLowerCase())));

// ================================================================ FORNECEDORES
const camposForn = () => [
  { k: 'nome', l: 'Razão social / nome', req: true, full: true }, { k: 'cnpj', l: 'CNPJ', t: 'cnpj' }, { k: 'categoria', l: 'Ramo de atuação', t: 'select', ops: CAT_FORN },
  { k: 'servicos', l: 'Serviços prestados', full: true, ph: 'Ex.: manutenção preventiva de elevadores, troca de cabos' },
  { k: 'contato', l: 'Pessoa de contato' }, { k: 'telefone', l: 'Telefone', t: 'tel' }, { k: 'email', l: 'E-mail', t: 'email' }, { k: 'pix', l: 'Chave Pix / dados bancários' },
  { k: 'cep', l: 'CEP', t: 'cep', ajuda: 'O endereço é preenchido automaticamente pelos Correios.' }, { k: 'endereco', l: 'Endereço', ph: 'Rua, número, bairro, cidade/UF' }, { k: 'ativo', l: 'Fornecedor ativo', t: 'check' }, { k: 'obs', l: 'Observações', t: 'textarea', full: true },
];
ACOES.novoFornecedor = () => formModal({ titulo: 'Cadastrar fornecedor', largura: 'largo', campos: camposForn(), valores: { ativo: true }, salvar: async (v, rid) => { v.condoId = S.condoId; const f = await api('POST', '/fornecedores', v, rid); await recarregar(); ir('fornecedor/' + f.id); toast('Fornecedor cadastrado.', 'ok'); } });
ACOES.editarFornecedor = el => { const f = D.fornMap[el.dataset.id]; formModal({ titulo: 'Editar fornecedor', largura: 'largo', campos: camposForn(), valores: f, salvar: async (v, rid) => { await api('PUT', '/fornecedores/' + f.id, v, rid); await recarregar(); render(); toast('Fornecedor atualizado.', 'ok'); } }); };
ACOES.excluirFornecedor = async el => { if (!await confirmar({ titulo: 'Excluir fornecedor', texto: 'Fornecedores com despesas, contratos, cotações ou ordens vinculadas não podem ser excluídos — marque como inativo.', ok: 'Excluir', perigo: true })) return; await executar(() => api('DELETE', '/fornecedores/' + el.dataset.id), 'Fornecedor excluído.'); ir('fornecedores'); };

function abaFornecedores() {
  const q = fv('fo-q').toLowerCase(), cat = fv('fo-cat'), st = fv('fo-st', 'ativos');
  const lista = D.fornecedores.filter(f => (st === 'todos' || (st === 'ativos' ? f.ativo !== false : f.ativo === false)) && (!cat || f.categoria === cat) && (!q || (f.nome + ' ' + (f.cnpj || '') + ' ' + (f.servicos || '')).toLowerCase().includes(q)));
  const ano = Calc.addDias(hoje(), -365);
  return `<div class="card"><div class="filtros"><input type="search" data-f="fo-q" data-t="fo" placeholder="Buscar nome, CNPJ ou serviço" value="${esc(fv('fo-q'))}">${sel('fo-cat', [['', 'Todos os ramos'], ...CAT_FORN], '', 'Ramo')}${sel('fo-st', [['ativos', 'Ativos'], ['inativos', 'Inativos'], ['todos', 'Todos']], 'ativos', 'Situação')}</div>
  ${tabela('fo', [
    { l: 'Fornecedor', v: f => `<b class="forte">${esc(f.nome)}</b><div class="muted peq">${esc(f.cnpj || 'sem CNPJ')}${f.servicos ? ' · ' + esc(f.servicos) : ''}</div>`, s: f => f.nome },
    { l: 'Ramo', v: f => esc(f.categoria || '—'), s: f => f.categoria || '' },
    { l: 'Contato', v: f => `${esc(f.contato || '—')}<div class="muted peq">${esc([f.telefone, f.email].filter(Boolean).join(' · '))}</div>` },
    { l: 'Contratos ativos', c: 'dir', v: f => D.contratos.filter(c => c.fornecedorId === f.id && c.status === 'Ativo').length, s: f => D.contratos.filter(c => c.fornecedorId === f.id && c.status === 'Ativo').length },
    ...(podeLer('despesas') ? [{ l: 'Pago em 12 meses', c: 'dir', v: f => `<b class="num">${brl(soma(despesasDoForn(f).filter(x => x.status === 'paga' && x.pagamento >= ano), x => x.valor))}</b>`, s: f => soma(despesasDoForn(f).filter(x => x.status === 'paga' && x.pagamento >= ano), x => x.valor) }] : []),
    { l: 'Status', v: f => badge(f.ativo !== false ? 'Ativo' : 'Inativo') },
  ], lista, { ordem: 0, linha: f => `class="clicavel" data-href="fornecedor/${f.id}"`, vazio: 'Nenhum fornecedor cadastrado', vazioSub: 'Cadastre empresas de manutenção, limpeza, segurança, seguros e demais prestadores.', vazioIc: 'caminhao' })}</div>`;
}

PAGINAS.fornecedor = rota => {
  const f = D.fornMap[rota[1]];
  if (!f) return estadoVazio('Fornecedor não encontrado', '', 'caminhao', '<a class="btn" href="#/fornecedores">Voltar</a>');
  const ed = pode('fornecedores'); const fin = podeLer('despesas');
  const desp = fin ? despesasDoForn(f).sort((a, b) => (b.pagamento || b.vencimento).localeCompare(a.pagamento || a.vencimento)) : [];
  const ctrs = D.contratos.filter(c => c.fornecedorId === f.id);
  const docs = D.documentos.filter(d => d.vinculo && d.vinculo.tipo === 'fornecedor' && d.vinculo.id === f.id);
  const cots = D.cotacoes.filter(c => c.propostas.some(p => p.fornecedorId === f.id));
  const pagas = desp.filter(x => x.status === 'paga');
  return `<button class="voltar" data-act="ir" data-h="fornecedores">${ic('esq', 16)} Fornecedores</button>
  ${cabecalho(esc(f.categoria || 'Fornecedor'), esc(f.nome), esc([f.cnpj, f.servicos].filter(Boolean).join(' · ')), `${badge(f.ativo !== false ? 'Ativo' : 'Inativo')}${ed ? `<button class="btn leve" data-act="editarFornecedor" data-id="${f.id}">${ic('editar', 16)} Editar</button><button class="btn fantasma" data-act="excluirFornecedor" data-id="${f.id}" title="Excluir">${ic('lixo', 16)}</button>` : ''}${pode('despesas') ? `<button class="btn" data-act="despesaForn" data-id="${f.id}">${ic('mais', 16)} Lançar despesa</button>` : ''}`)}
  ${fin ? `<div class="grade g4"><div class="card kpi"><div class="rotulo">Total pago</div><div class="valor num">${brl(soma(pagas, x => x.valor))}</div><div class="sub">${pagas.length} pagamento(s)</div></div>
    <div class="card kpi"><div class="rotulo">Pago em ${hoje().slice(0, 4)}</div><div class="valor num">${brl(soma(pagas.filter(x => x.pagamento.slice(0, 4) === hoje().slice(0, 4)), x => x.valor))}</div></div>
    <div class="card kpi"><div class="rotulo">A pagar</div><div class="valor num laranja-t">${brl(soma(desp.filter(x => x.status === 'pendente'), x => x.valor))}</div><div class="sub">${desp.filter(x => x.status === 'pendente').length} conta(s)</div></div>
    <div class="card kpi"><div class="rotulo">Contratos ativos</div><div class="valor">${ctrs.filter(c => c.status === 'Ativo').length}</div><div class="sub">${brl(soma(ctrs.filter(c => c.status === 'Ativo'), c => c.valor || 0))} em contratos</div></div></div>` : ''}
  <div class="grade g-3-2 mt"><div style="display:grid;gap:18px;align-content:start">
    ${fin ? `<div class="card"><div class="card-cab"><div><h3>Histórico de pagamentos</h3><p>Despesas vinculadas ao fornecedor</p></div></div>${tabelaDespesas('fo-desp', desp)}</div>` : ''}
    <div class="card"><div class="card-cab"><h3>Contratos</h3>${pode('contratos') ? `<button class="btn peq" data-act="novoContrato" data-forn="${f.id}">${ic('mais', 14)} Novo contrato</button>` : ''}</div>${tabelaContratos('fo-ctr', ctrs)}</div>
  </div><div style="display:grid;gap:18px;align-content:start">
    <div class="card"><div class="card-cab"><h3>Dados de contato</h3></div><dl class="dl"><dt>Contato</dt><dd>${esc(f.contato || '—')}</dd><dt>Telefone</dt><dd>${esc(f.telefone || '—')}</dd><dt>E-mail</dt><dd>${esc(f.email || '—')}</dd><dt>Endereço</dt><dd>${esc(f.endereco || '—')}</dd>${fin ? `<dt>Pix / banco</dt><dd>${esc(f.pix || '—')}</dd>` : ''}<dt>Observações</dt><dd>${esc(f.obs || '—')}</dd></dl></div>
    <div class="card"><div class="card-cab"><h3>Documentos</h3>${pode('documentos') ? `<button class="btn fantasma peq" data-act="novoDocumento" data-vt="fornecedor" data-vi="${f.id}">${ic('mais', 14)} Anexar</button>` : ''}</div>${docs.length ? docs.map(d => `<div><a href="#" data-act="verDocumento" data-id="${d.id}">${ic('pasta', 14)} ${esc(d.titulo)}</a> <span class="muted peq">${esc(d.categoria)}${d.validade ? ' · validade ' + dt(d.validade) : ''}</span></div>`).join('') : '<p class="muted" style="margin:0">Nenhum documento vinculado.</p>'}</div>
    ${cots.length ? `<div class="card"><div class="card-cab"><h3>Cotações</h3></div>${cots.map(c => { const p = c.propostas.find(x => x.fornecedorId === f.id); return `<div class="peq" style="margin-bottom:6px"><a href="#" data-act="verCotacao" data-id="${c.id}">${esc(c.titulo)}</a> · ${brl(p.valor)} ${c.escolhida === p.id ? badge('Aprovada', 'Escolhida') : badge(c.status)}</div>`; }).join('')}</div>` : ''}
  </div></div>`;
};
ACOES.despesaForn = el => { const f = D.fornMap[el.dataset.id]; novaDespesaCom({ fornecedorId: f.id, fornecedor: f.nome }); };

// ================================================================ CONTRATOS
const camposContrato = () => [
  { k: 'fornecedorId', l: 'Fornecedor', t: 'select', ops: D.fornecedores.filter(f => f.ativo !== false).map(f => [f.id, f.nome]), req: true },
  { k: 'categoria', l: 'Categoria de despesa', t: 'select', ops: catDespesa() },
  { k: 'objeto', l: 'Objeto do contrato', req: true, full: true, ph: 'Ex.: manutenção mensal dos elevadores' },
  { k: 'valor', l: 'Valor (R$)', t: 'moeda', zero: true }, { k: 'periodicidade', l: 'Periodicidade do valor', t: 'select', ops: ['Mensal', 'Trimestral', 'Anual', 'Pagamento único'], vazio: false },
  { k: 'inicio', l: 'Início da vigência', t: 'date', req: true }, { k: 'fim', l: 'Fim da vigência', t: 'date', ajuda: 'Deixe em branco para prazo indeterminado.' },
  { k: 'avisoDias', l: 'Avisar quantos dias antes do vencimento', t: 'number', min: 1, max: 365 }, { k: 'reajuste', l: 'Índice de reajuste', ph: 'Ex.: IGP-M anual' },
  ...(D.equipamentos.length ? [{ k: 'equipamentoId', l: 'Equipamento atendido', t: 'select', ops: D.equipamentos.map(e => [e.id, e.nome]), vazio: 'Nenhum' }] : []),
  { k: 'renovacaoAutomatica', l: 'Renovação automática', t: 'check' },
  { k: 'anexo', l: 'Contrato assinado (PDF)', t: 'arquivo', aceitar: 'application/pdf,.pdf,image/*', full: true }, { k: 'obs', l: 'Observações', t: 'textarea', full: true },
];
ACOES.novoContrato = (el, e, pre) => {
  if (!D.fornecedores.some(f => f.ativo !== false)) return toast('Cadastre o fornecedor antes do contrato.', 'erro');
  const campos = camposContrato().concat(podeAprovar() ? [{ k: 'aprovarAgora', l: 'Aprovar a contratação agora', t: 'check', full: true, ajuda: 'Sem marcar, o contrato fica aguardando aprovação do síndico ou administrador.' }] : []);
  formModal({
    titulo: 'Novo contrato', sub: podeAprovar() ? '' : 'O contrato será enviado para aprovação do síndico ou administrador.', largura: 'largo', campos,
    valores: Object.assign({ fornecedorId: el && el.dataset && el.dataset.forn, periodicidade: 'Mensal', inicio: hoje(), avisoDias: 60, categoria: 'Manutenção' }, pre || {}),
    salvar: async (v, rid) => { v.anexos = v.anexo || []; delete v.anexo; v.avisoDias = v.avisoDias || 60; v.condoId = S.condoId; if (pre && pre.cotacaoId) v.cotacaoId = pre.cotacaoId; await api('POST', '/contratos', v, rid); await recarregar(); S.f['fo-aba'] = 'contratos'; render(); toast(v.aprovarAgora ? 'Contrato cadastrado e aprovado.' : 'Contrato cadastrado — aguardando aprovação.', 'ok'); },
  });
};
ACOES.editarContrato = el => { const c = D.contratos.find(x => x.id === el.dataset.id); formModal({ titulo: 'Editar contrato', largura: 'largo', campos: camposContrato(), valores: c, salvar: async (v, rid) => { if (v.anexo) v.anexos = (c.anexos || []).concat(v.anexo); delete v.anexo; await api('PUT', '/contratos/' + c.id, v, rid); await recarregar(); render(); toast('Contrato atualizado.', 'ok'); } }); };
ACOES.aprovarContrato = async el => {
  const c = D.contratos.find(x => x.id === el.dataset.id); const rej = el.dataset.d === 'rejeitar';
  const r = await confirmar({ titulo: rej ? 'Rejeitar contratação' : 'Aprovar contratação', texto: `${esc(c.objeto)} · ${esc(nomeForn(c.fornecedorId))} · ${brl(c.valor)} ${esc((c.periodicidade || '').toLowerCase())}`, ok: rej ? 'Rejeitar' : 'Aprovar', perigo: rej, motivo: rej ? 'Motivo da rejeição' : false });
  if (!r) return;
  executar(() => api('POST', `/contratos/${c.id}/aprovar`, { decisao: rej ? 'rejeitar' : 'aprovar', obs: rej ? r : '' }), rej ? 'Contratação rejeitada.' : 'Contratação aprovada.');
};
ACOES.statusContrato = async el => {
  const c = D.contratos.find(x => x.id === el.dataset.id); const st = el.dataset.s;
  const m = await confirmar({ titulo: st === 'Encerrado' ? 'Encerrar contrato' : 'Cancelar contrato', texto: `${esc(c.objeto)}. O contrato permanece no histórico.`, ok: st === 'Encerrado' ? 'Encerrar' : 'Cancelar contrato', perigo: true, motivo: true });
  if (m) executar(() => api('POST', `/contratos/${c.id}/status`, { status: st, motivo: m }), 'Contrato ' + st.toLowerCase() + '.');
};
ACOES.excluirContrato = async el => { if (!await confirmar({ titulo: 'Excluir contrato', texto: 'Somente contratos não aprovados podem ser excluídos.', ok: 'Excluir', perigo: true })) return; executar(() => api('DELETE', '/contratos/' + el.dataset.id), 'Contrato excluído.'); };
ACOES.despesaContrato = el => { const c = D.contratos.find(x => x.id === el.dataset.id); novaDespesaCom({ descricao: c.objeto, fornecedorId: c.fornecedorId, fornecedor: nomeForn(c.fornecedorId), contratoId: c.id, categoria: c.categoria, valor: c.valor, equipamentoId: c.equipamentoId, recorrencia: c.periodicidade === 'Mensal' ? 'Mensal' : 'Não recorrente' }); };
ACOES.verContrato = el => {
  const c = D.contratos.find(x => x.id === el.dataset.id); const s = situacaoContrato(c);
  const desp = D.despesas.filter(x => x.contratoId === c.id && x.status !== 'cancelada');
  abrirModal({
    titulo: c.objeto, sub: `${esc(nomeForn(c.fornecedorId))} · ${badge(c.status)}${s && s !== 'vigente' ? ' ' + badge(s) : ''}`, largura: 'largo',
    corpo: `<dl class="dl"><dt>Valor</dt><dd>${brl(c.valor)} · ${esc(c.periodicidade || '')}</dd><dt>Vigência</dt><dd>${dt(c.inicio)} a ${c.fim ? dt(c.fim) : 'prazo indeterminado'}${c.renovacaoAutomatica ? ' · renovação automática' : ''}</dd><dt>Reajuste</dt><dd>${esc(c.reajuste || '—')}</dd>${c.equipamentoId ? `<dt>Equipamento</dt><dd><a href="#/equipamento/${c.equipamentoId}">${esc((D.eqMap[c.equipamentoId] || {}).nome || '')}</a></dd>` : ''}
      <dt>Aprovação</dt><dd>${c.aprovacao ? `${esc(c.aprovacao.decisao)} por ${esc(c.aprovacao.por)} em ${new Date(c.aprovacao.em).toLocaleDateString('pt-BR')}${c.aprovacao.obs ? ' — ' + esc(c.aprovacao.obs) : ''}` : 'aguardando'}</dd><dt>Anexos</dt><dd>${anexoLinks(c.anexos)}</dd><dt>Observações</dt><dd>${esc(c.obs || '—')}</dd></dl>
      ${podeLer('despesas') ? `<h3 class="mt" style="font-size:15px">Pagamentos vinculados</h3>${desp.length ? `<table class="composicao"><tbody>${desp.map(x => `<tr><td>${dt(x.pagamento || x.vencimento)}</td><td>${esc(x.descricao)}</td><td>${badge(x.status)}</td><td class="dir num">${brl(x.valor)}</td></tr>`).join('')}<tr class="total"><td colspan="3">Total pago</td><td class="dir num">${brl(soma(desp.filter(x => x.status === 'paga'), x => x.valor))}</td></tr></tbody></table>` : '<p class="muted">Nenhuma despesa vinculada.</p>'}` : ''}
      <h3 class="mt" style="font-size:15px">Histórico</h3><div class="linha-tempo">${(c.historico || []).slice().reverse().map(h => `<div>${esc(h.acao)}<small>${dt(h.data)} · ${esc(h.usuario || '')}</small></div>`).join('')}</div>`,
    rodape: acoesContrato(c, true) + '<button class="btn leve" data-act="fecharModal">Fechar</button>',
  });
};
function acoesContrato(c, modal) {
  const b = [];
  if (c.status === 'Em aprovação' && podeAprovar()) b.push(`<button class="btn verde peq" data-act="aprovarContrato" data-id="${c.id}">Aprovar</button><button class="btn leve peq" data-act="aprovarContrato" data-d="rejeitar" data-id="${c.id}">Rejeitar</button>`);
  if (c.status === 'Ativo' && pode('despesas')) b.push(`<button class="btn leve peq" data-act="despesaContrato" data-id="${c.id}">Lançar despesa</button>`);
  if (pode('contratos') && ['Ativo', 'Em aprovação'].includes(c.status)) b.push(`<button class="btn fantasma peq" data-act="editarContrato" data-id="${c.id}" title="Editar">${ic('editar', 15)}</button>`);
  if (pode('contratos') && c.status === 'Ativo' && modal) b.push(`<button class="btn fantasma peq" data-act="statusContrato" data-s="Encerrado" data-id="${c.id}">Encerrar</button><button class="btn fantasma peq" data-act="statusContrato" data-s="Cancelado" data-id="${c.id}">Cancelar</button>`);
  if (pode('contratos') && ['Em aprovação', 'Rejeitado'].includes(c.status)) b.push(`<button class="btn fantasma peq" data-act="excluirContrato" data-id="${c.id}" title="Excluir">${ic('lixo', 15)}</button>`);
  b.push(btnHist('contratos', c, c.objeto));
  return b.join('');
}
function tabelaContratos(chave, lista) {
  return tabela(chave, [
    { l: 'Contrato', v: c => `<b class="forte">${esc(c.objeto)}</b> ${(c.anexos || []).length ? ic('clipe', 13) : ''}<div class="muted peq">${esc(nomeForn(c.fornecedorId))}${c.categoria ? ' · ' + esc(c.categoria) : ''}</div>`, s: c => c.objeto },
    { l: 'Valor', c: 'dir', v: c => `<b class="num">${brl(c.valor)}</b><div class="muted peq">${esc(c.periodicidade || '')}</div>`, s: c => c.valor || 0 },
    { l: 'Vigência', v: c => `${dt(c.inicio)} a ${c.fim ? dt(c.fim) : 'indeterminado'}`, s: c => c.fim || '9999' },
    { l: 'Situação', v: c => { const s = situacaoContrato(c); return badge(c.status) + (s && s !== 'vigente' ? ' ' + badge(s, s === 'vencido' ? 'Vencido' : 'Vence em ' + Calc.dias(hoje(), c.fim) + ' dia(s)') : ''); }, s: c => c.status },
    { l: '', c: 'dir', v: c => `<div class="linha-acoes">${acoesContrato(c, false)}</div>` },
  ], lista, { ordem: 2, linha: c => `class="clicavel" data-act="verContrato" data-id="${c.id}"`, vazio: 'Nenhum contrato', vazioSub: 'Registre contratos de manutenção, limpeza, portaria, seguros e outros serviços.', vazioIc: 'contrato' });
}
function abaContratos() {
  const st = fv('ct-st', 'vigentes');
  const lista = D.contratos.filter(c => st === 'todos' || (st === 'vigentes' ? ['Ativo', 'Em aprovação'].includes(c.status) : st === 'avencer' ? ['avencer', 'vencido'].includes(situacaoContrato(c)) : c.status === st));
  const ativos = D.contratos.filter(c => c.status === 'Ativo');
  const mensal = soma(ativos, c => c.periodicidade === 'Mensal' ? c.valor : c.periodicidade === 'Trimestral' ? Math.round(c.valor / 3) : c.periodicidade === 'Anual' ? Math.round(c.valor / 12) : 0);
  return `<div class="grade g4">
    <div class="card kpi"><div class="rotulo"><span class="ico verde">${ic('contrato', 16)}</span>Contratos ativos</div><div class="valor">${ativos.length}</div><div class="sub">${brl(mensal)} por mês (equivalente)</div></div>
    <div class="card kpi"><div class="rotulo"><span class="ico laranja">${ic('relogio', 16)}</span>A vencer</div><div class="valor laranja-t">${D.contratos.filter(c => situacaoContrato(c) === 'avencer').length}</div><div class="sub">dentro do prazo de aviso</div></div>
    <div class="card kpi"><div class="rotulo"><span class="ico vermelho">${ic('alerta', 16)}</span>Vencidos</div><div class="valor vermelho-t">${D.contratos.filter(c => situacaoContrato(c) === 'vencido').length}</div><div class="sub">ativos com vigência encerrada</div></div>
    <div class="card kpi"><div class="rotulo"><span class="ico">${ic('check', 16)}</span>Aguardando aprovação</div><div class="valor">${D.contratos.filter(c => c.status === 'Em aprovação').length}</div><div class="sub">${podeAprovar() ? 'sua decisão' : 'síndico ou administrador'}</div></div></div>
  <div class="card mt"><div class="filtros">${sel('ct-st', [['vigentes', 'Ativos e em aprovação'], ['avencer', 'A vencer e vencidos'], ['Em aprovação', 'Em aprovação'], ['Encerrado', 'Encerrados'], ['Cancelado', 'Cancelados'], ['Rejeitado', 'Rejeitados'], ['todos', 'Todos']], 'vigentes', 'Situação')}</div>${tabelaContratos('ct', lista)}</div>`;
}

// ================================================================ COTAÇÕES (comparação de orçamentos e aprovação)
ACOES.novaCotacao = () => formModal({
  titulo: 'Nova cotação', sub: 'Registre as propostas recebidas e envie para aprovação.',
  campos: [{ k: 'titulo', l: 'Serviço ou compra', req: true, full: true }, { k: 'categoria', l: 'Categoria', t: 'select', ops: catDespesa() }, { k: 'abertura', l: 'Data de abertura', t: 'date', req: true }, { k: 'prazoResposta', l: 'Prazo para decisão', t: 'date' }, { k: 'descricao', l: 'Escopo / especificação', t: 'textarea', full: true }],
  valores: { abertura: hoje(), categoria: 'Manutenção' },
  salvar: async (v, rid) => { v.condoId = S.condoId; const c = await api('POST', '/cotacoes', v, rid); await recarregar(); S.f['fo-aba'] = 'cotacoes'; render(); toast('Cotação criada. Adicione as propostas.', 'ok'); setTimeout(() => ACOES.verCotacao({ dataset: { id: c.id } }), 50); },
});
ACOES.addProposta = el => {
  const c = D.cotacoes.find(x => x.id === el.dataset.id);
  const livres = D.fornecedores.filter(f => f.ativo !== false && !c.propostas.some(p => p.fornecedorId === f.id));
  if (!livres.length) return toast('Cadastre outros fornecedores para comparar propostas.', 'erro');
  formModal({
    titulo: 'Adicionar proposta', sub: esc(c.titulo),
    campos: [{ k: 'fornecedorId', l: 'Fornecedor', t: 'select', ops: livres.map(f => [f.id, f.nome]), req: true }, { k: 'valor', l: 'Valor total (R$)', t: 'moeda', req: true }, { k: 'prazoExecucao', l: 'Prazo de execução', ph: 'Ex.: 15 dias' }, { k: 'validade', l: 'Validade da proposta', t: 'date' }, { k: 'condicoes', l: 'Condições de pagamento e garantia', t: 'textarea', full: true }, { k: 'anexo', l: 'Proposta (PDF)', t: 'arquivo', full: true }],
    salvar: async (v, rid) => { const p = { fornecedorId: v.fornecedorId, valor: v.valor, prazoExecucao: v.prazoExecucao, validade: v.validade, condicoes: v.condicoes, anexos: v.anexo || [] }; await api('PUT', '/cotacoes/' + c.id, { propostas: c.propostas.concat([p]) }, rid); await recarregar(); render(); toast('Proposta registrada.', 'ok'); setTimeout(() => ACOES.verCotacao({ dataset: { id: c.id } }), 50); },
  });
};
ACOES.removerProposta = async el => {
  const c = D.cotacoes.find(x => x.id === el.dataset.id);
  if (!await confirmar({ titulo: 'Remover proposta', texto: 'Remover esta proposta da comparação?', ok: 'Remover', perigo: true })) return;
  await executar(() => api('PUT', '/cotacoes/' + c.id, { propostas: c.propostas.filter(p => p.id !== el.dataset.p) }), 'Proposta removida.');
  ACOES.verCotacao({ dataset: { id: c.id } });
};
ACOES.decidirCotacao = async el => {
  const c = D.cotacoes.find(x => x.id === el.dataset.id); const d = el.dataset.d;
  if (d === 'aprovar') {
    const p = $('input[name="cot-escolha"]:checked'); if (!p) return toast('Selecione a proposta a aprovar.', 'erro');
    const prop = c.propostas.find(x => x.id === p.value); const menor = Math.min(...c.propostas.map(x => x.valor));
    const obs = prop.valor > menor ? await confirmar({ titulo: 'Aprovar proposta de maior valor', texto: `A proposta de ${esc(nomeForn(prop.fornecedorId))} (${brl(prop.valor)}) não é a de menor valor (${brl(menor)}). Justifique a escolha.`, ok: 'Aprovar', motivo: 'Justificativa' }) : (await confirmar({ titulo: 'Aprovar proposta', texto: `${esc(nomeForn(prop.fornecedorId))} · ${brl(prop.valor)}`, ok: 'Aprovar' })) && '';
    if (obs === false) return;
    await executar(() => api('POST', `/cotacoes/${c.id}/aprovar`, { decisao: 'aprovar', propostaId: prop.id, obs }), 'Proposta aprovada.');
  } else {
    const m = await confirmar({ titulo: d === 'cancelar' ? 'Cancelar cotação' : 'Rejeitar cotação', texto: esc(c.titulo), ok: d === 'cancelar' ? 'Cancelar cotação' : 'Rejeitar', perigo: true, motivo: true });
    if (!m) return; await executar(() => api('POST', `/cotacoes/${c.id}/aprovar`, { decisao: d, obs: m }), d === 'cancelar' ? 'Cotação cancelada.' : 'Cotação rejeitada.');
  }
};
ACOES.contratoDaCotacao = el => {
  const c = D.cotacoes.find(x => x.id === el.dataset.id); const p = c.propostas.find(x => x.id === c.escolhida);
  fecharModal(); ACOES.novoContrato(null, null, { fornecedorId: p.fornecedorId, objeto: c.titulo, categoria: c.categoria, valor: p.valor, periodicidade: 'Pagamento único', cotacaoId: c.id, aprovarAgora: podeAprovar() });
};
ACOES.verCotacao = el => {
  const c = D.cotacoes.find(x => x.id === el.dataset.id); if (!c) return;
  const props = c.propostas.slice().sort((a, b) => a.valor - b.valor); const menor = props.length ? props[0].valor : 0;
  const aberta = c.status === 'Em cotação'; const ed = pode('cotacoes') && aberta;
  abrirModal({
    titulo: c.titulo, sub: `${badge(c.status)} · aberta em ${dt(c.abertura)}${c.prazoResposta ? ' · decisão até ' + dt(c.prazoResposta) : ''}`, largura: 'largo',
    corpo: `${c.descricao ? `<p style="margin-top:0">${esc(c.descricao)}</p>` : ''}
      ${props.length ? `<div class="tabela-wrap"><table><thead><tr>${aberta && podeAprovar() ? '<th></th>' : ''}<th>Fornecedor</th><th class="dir">Valor</th><th class="dir">Diferença</th><th>Prazo</th><th>Condições</th><th></th></tr></thead><tbody>
      ${props.map(p => `<tr class="${c.escolhida === p.id ? 'destaque' : ''}">${aberta && podeAprovar() ? `<td><input type="radio" name="cot-escolha" value="${p.id}" ${p.valor === menor ? 'checked' : ''}></td>` : ''}<td><b>${esc(nomeForn(p.fornecedorId))}</b>${p.valor === menor ? ' <span class="badge verde semponto">menor valor</span>' : ''}${c.escolhida === p.id ? ' <span class="badge azul semponto">escolhida</span>' : ''}<div class="muted peq">${p.validade ? 'válida até ' + dt(p.validade) : ''}</div></td>
        <td class="dir num forte">${brl(p.valor)}</td><td class="dir ${p.valor > menor ? 'laranja-t' : ''}">${p.valor > menor ? '+' + pct((p.valor - menor) / menor * 100) : '—'}</td><td>${esc(p.prazoExecucao || '—')}</td><td class="peq">${esc(p.condicoes || '—')} ${anexosHtml(p.anexos)}</td>
        <td class="dir">${ed ? `<button class="btn fantasma peq" data-act="removerProposta" data-id="${c.id}" data-p="${p.id}" title="Remover">${ic('lixo', 14)}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : estadoVazio('Nenhuma proposta', 'Adicione ao menos duas propostas para comparar.', 'caminhao')}
      ${c.aprovacao ? `<div class="aviso mt">${ic('info', 16)}<span>Decisão: <b>${esc(c.aprovacao.decisao)}</b> por ${esc(c.aprovacao.por)} em ${new Date(c.aprovacao.em).toLocaleDateString('pt-BR')}${c.aprovacao.obs ? ' — ' + esc(c.aprovacao.obs) : ''}</span></div>` : ''}
      ${aberta && props.length < 2 ? `<p class="muted peq">Recomenda-se comparar ao menos duas propostas antes da aprovação.</p>` : ''}`,
    rodape: `${ed ? `<button class="btn leve" data-act="addProposta" data-id="${c.id}">${ic('mais', 15)} Proposta</button>` : ''}${aberta && pode('cotacoes') ? `<button class="btn fantasma" data-act="decidirCotacao" data-d="cancelar" data-id="${c.id}">Cancelar cotação</button>` : ''}
      ${aberta && podeAprovar() && props.length ? `<button class="btn leve" data-act="decidirCotacao" data-d="rejeitar" data-id="${c.id}">Rejeitar</button><button class="btn verde" data-act="decidirCotacao" data-d="aprovar" data-id="${c.id}">Aprovar selecionada</button>` : ''}
      ${c.status === 'Aprovada' && pode('contratos') && !D.contratos.some(x => x.cotacaoId === c.id) ? `<button class="btn" data-act="contratoDaCotacao" data-id="${c.id}">${ic('contrato', 15)} Registrar contrato</button>` : ''}<button class="btn leve" data-act="fecharModal">Fechar</button>`,
  });
};
function abaCotacoes() {
  const st = fv('cq-st', 'Em cotação');
  const lista = D.cotacoes.filter(c => st === 'todas' || c.status === st);
  return `<div class="card">${!podeAprovar() ? `<div class="aviso" style="margin-bottom:12px">${ic('info', 16)}<span>A aprovação de contratações é feita pelo síndico ou administrador.</span></div>` : ''}
    <div class="filtros">${sel('cq-st', [['Em cotação', 'Em cotação'], ['Aprovada', 'Aprovadas'], ['Rejeitada', 'Rejeitadas'], ['Cancelada', 'Canceladas'], ['todas', 'Todas']], 'Em cotação', 'Situação')}</div>
    ${tabela('cq', [
      { l: 'Cotação', v: c => `<b class="forte">${esc(c.titulo)}</b><div class="muted peq">${esc(c.categoria || '')} · aberta em ${dt(c.abertura)}</div>`, s: c => c.titulo },
      { l: 'Propostas', c: 'dir', v: c => c.propostas.length, s: c => c.propostas.length },
      { l: 'Menor valor', c: 'dir', v: c => c.propostas.length ? `<b class="num">${brl(Math.min(...c.propostas.map(p => p.valor)))}</b><div class="muted peq">${esc(nomeForn(c.propostas.slice().sort((a, b) => a.valor - b.valor)[0].fornecedorId))}</div>` : '—' },
      { l: 'Escolhida', v: c => c.escolhida ? (p => `${esc(nomeForn(p.fornecedorId))} · ${brl(p.valor)}`)(c.propostas.find(p => p.id === c.escolhida)) : '—' },
      { l: 'Status', v: c => badge(c.status), s: c => c.status },
    ], lista, { ordem: 0, linha: c => `class="clicavel" data-act="verCotacao" data-id="${c.id}"`, vazio: 'Nenhuma cotação', vazioSub: 'Compare orçamentos de fornecedores antes de contratar um serviço.', vazioIc: 'caminhao' })}</div>`;
}

PAGINAS.fornecedores = () => {
  const aba = fv('fo-aba', 'fornecedores');
  const corpo = aba === 'contratos' ? abaContratos() : aba === 'cotacoes' ? abaCotacoes() : abaFornecedores();
  const botoes = { fornecedores: pode('fornecedores') ? `<button class="btn" data-act="novoFornecedor">${ic('mais', 16)} Novo fornecedor</button>` : '', contratos: pode('contratos') ? `<button class="btn" data-act="novoContrato">${ic('mais', 16)} Novo contrato</button>` : '', cotacoes: pode('cotacoes') ? `<button class="btn" data-act="novaCotacao">${ic('mais', 16)} Nova cotação</button>` : '' }[aba];
  const nAp = D.contratos.filter(c => c.status === 'Em aprovação').length + D.cotacoes.filter(c => c.status === 'Em cotação' && c.propostas.length).length;
  return `${cabecalho('Administração', 'Fornecedores e contratos', 'Cadastro de prestadores, contratos com controle de vigência e comparação de orçamentos.', botoes)}
  ${nAp && podeAprovar() ? `<div class="aviso laranja" style="margin-bottom:16px">${ic('check', 16)}<span>${nAp} contratação(ões) aguardando sua decisão.</span></div>` : ''}
  ${abas('fo-aba', [['fornecedores', 'Fornecedores'], ...(podeLer('contratos') ? [['contratos', 'Contratos']] : []), ...(podeLer('cotacoes') ? [['cotacoes', 'Cotações e aprovações']] : [])], 'fornecedores')}${corpo}`;
};

// ================================================================ DOCUMENTOS
const CAT_DOC = ['Ata de assembleia', 'Convenção', 'Regimento interno', 'Contrato', 'Apólice de seguro', 'Nota fiscal', 'Comprovante', 'Laudo / vistoria', 'AVCB / licenças', 'Prestação de contas', 'Outro'];
const ACESSO_DOC = [['equipe', 'Toda a equipe com acesso a documentos'], ['financeiro', 'Somente perfis com acesso financeiro'], ['gestao', 'Somente síndico e administrador']];
const vinculoOps = () => [['', 'Nenhum'], ...D.fornecedores.map(f => ['fornecedor:' + f.id, 'Fornecedor · ' + f.nome]), ...D.equipamentos.map(e => ['equipamento:' + e.id, 'Equipamento · ' + e.nome]), ...D.contratos.map(c => ['contrato:' + c.id, 'Contrato · ' + c.objeto]), ...(podeLer('despesas') ? D.despesas.filter(x => x.status !== 'cancelada').slice(-150).reverse().map(x => ['despesa:' + x.id, 'Despesa · ' + x.descricao + ' · ' + brl(x.valor)]) : [])];
const nomeVinculo = v => { if (!v || !v.id) return ''; const x = v.tipo === 'fornecedor' ? D.fornMap[v.id] : v.tipo === 'equipamento' ? D.eqMap[v.id] : v.tipo === 'contrato' ? D.contratos.find(c => c.id === v.id) : D.despesas.find(d => d.id === v.id); return x ? (x.nome || x.objeto || x.descricao) : ''; };
const linkVinculo = v => !v || !v.id ? '—' : `<a href="#/${{ fornecedor: 'fornecedor/' + v.id, equipamento: 'equipamento/' + v.id, contrato: 'fornecedores', despesa: 'lancamentos' }[v.tipo]}">${esc({ fornecedor: 'Fornecedor', equipamento: 'Equipamento', contrato: 'Contrato', despesa: 'Despesa' }[v.tipo])}: ${esc(nomeVinculo(v))}</a>`;
const camposDoc = novo => [
  ...(novo ? [{ k: 'arquivo', l: 'Arquivo (PDF ou imagem, até 5 MB)', t: 'arquivo', aceitar: 'application/pdf,.pdf,image/*', req: true, full: true }] : []),
  { k: 'titulo', l: 'Título', req: true, full: true }, { k: 'categoria', l: 'Categoria', t: 'select', ops: CAT_DOC, req: true },
  { k: 'data', l: 'Data do documento', t: 'date', req: true }, { k: 'validade', l: 'Válido até', t: 'date', ajuda: 'Laudos, apólices, AVCB, licenças: o sistema avisa 30 dias antes.' },
  { k: 'acesso', l: 'Quem pode ver', t: 'select', ops: ACESSO_DOC, vazio: false }, { k: 'vinculo', l: 'Vincular a', t: 'select', ops: vinculoOps(), vazio: false, full: true },
  { k: 'obs', l: 'Observações', t: 'textarea', full: true },
];
const lerVinculo = v => { const [tipo, id] = String(v.vinculo || '').split(':'); v.vinculo = id ? { tipo, id } : null; };
ACOES.novoDocumento = el => {
  const pre = el && el.dataset && el.dataset.vt ? el.dataset.vt + ':' + el.dataset.vi : '';
  const m = formModal({
    titulo: 'Adicionar documento', largura: 'largo', campos: camposDoc(true), valores: { data: hoje(), categoria: el && el.dataset.vt === 'equipamento' ? 'Laudo / vistoria' : 'Ata de assembleia', acesso: 'equipe', vinculo: pre }, ok: 'Enviar documento',
    salvar: async (v, rid) => {
      if (!v.arquivo || !v.arquivo[0]) throw new Error('Selecione o arquivo.');
      if (!/\.(pdf|png|jpe?g|webp)$/i.test(v.arquivo[0].nome)) throw new Error('Envie um PDF ou imagem.');
      lerVinculo(v); v.arquivo = v.arquivo[0]; v.condoId = S.condoId;
      await api('POST', '/documentos', v, rid); await recarregar(); render(); toast('Documento adicionado.', 'ok');
    },
  });
  const inp = $('#fc-arquivo', m);
  inp.addEventListener('change', () => { const t = $('#fc-titulo', m); if (t && !t.value && inp.files[0]) t.value = inp.files[0].name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '); });
};
ACOES.editarDocumento = el => { const d = D.documentos.find(x => x.id === el.dataset.id); formModal({ titulo: 'Editar documento', largura: 'largo', campos: camposDoc(false), valores: Object.assign({}, d, { vinculo: d.vinculo ? d.vinculo.tipo + ':' + d.vinculo.id : '' }), salvar: async (v, rid) => { lerVinculo(v); await api('PUT', '/documentos/' + d.id, v, rid); await recarregar(); render(); toast('Documento atualizado.', 'ok'); } }); };
ACOES.excluirDocumento = async el => { const d = D.documentos.find(x => x.id === el.dataset.id); if (!await confirmar({ titulo: 'Excluir documento', texto: `Excluir “${esc(d.titulo)}” da lista de documentos?`, ok: 'Excluir', perigo: true })) return; executar(() => api('DELETE', '/documentos/' + d.id), 'Documento excluído.'); };
ACOES.verDocumento = el => { const d = D.documentos.find(x => x.id === el.dataset.id); window.open(d.arquivo.url + '?ver=1', '_blank', 'noopener'); };

PAGINAS.documentos = () => {
  const q = fv('dc-q').toLowerCase(), cat = fv('dc-cat'), st = fv('dc-st'), vt = fv('dc-vt');
  const lista = D.documentos.filter(d => (!cat || d.categoria === cat) && (!st || situacaoDoc(d) === st || (st === 'semvalidade' && !d.validade)) && (!vt || (d.vinculo && d.vinculo.tipo === vt)) && (!q || (d.titulo + ' ' + (d.obs || '') + ' ' + d.arquivo.nome + ' ' + nomeVinculo(d.vinculo)).toLowerCase().includes(q)));
  const ed = pode('documentos');
  const venc = D.documentos.filter(d => situacaoDoc(d) === 'vencido').length, avenc = D.documentos.filter(d => situacaoDoc(d) === 'avencer').length;
  return `${cabecalho('Administração', 'Documentos', 'Contratos, atas, notas fiscais, laudos e licenças com controle de validade e acesso.', ed ? `<button class="btn" data-act="novoDocumento">${ic('mais', 16)} Adicionar documento</button>` : '')}
  <div class="grade g4">
    <div class="card kpi"><div class="rotulo"><span class="ico">${ic('pasta', 16)}</span>Documentos</div><div class="valor">${D.documentos.length}</div><div class="sub">visíveis para o seu perfil</div></div>
    <div class="card kpi"><div class="rotulo"><span class="ico laranja">${ic('relogio', 16)}</span>Vencem em 30 dias</div><div class="valor laranja-t">${avenc}</div></div>
    <div class="card kpi"><div class="rotulo"><span class="ico vermelho">${ic('alerta', 16)}</span>Vencidos</div><div class="valor vermelho-t">${venc}</div></div>
    <div class="card kpi"><div class="rotulo"><span class="ico">${ic('escudo', 16)}</span>Acesso restrito</div><div class="valor">${D.documentos.filter(d => d.acesso && d.acesso !== 'equipe').length}</div><div class="sub">financeiro ou gestão</div></div></div>
  <div class="card mt"><div class="filtros"><input type="search" data-f="dc-q" data-t="dc" placeholder="Pesquisar título, arquivo, vínculo ou observação" value="${esc(fv('dc-q'))}">${sel('dc-cat', [['', 'Todas as categorias'], ...CAT_DOC], '', 'Categoria')}${sel('dc-st', [['', 'Qualquer validade'], ['vencido', 'Vencidos'], ['avencer', 'Vencem em 30 dias'], ['vigente', 'Vigentes'], ['semvalidade', 'Sem validade']], '', 'Validade')}${sel('dc-vt', [['', 'Qualquer vínculo'], ['fornecedor', 'Fornecedores'], ['equipamento', 'Equipamentos'], ['contrato', 'Contratos'], ['despesa', 'Despesas']], '', 'Vínculo')}</div>
  ${tabela('dc', [
    { l: 'Documento', v: d => `<b class="forte">${esc(d.titulo)}</b><div class="muted peq">${esc(d.arquivo.nome)} · ${(d.arquivo.tamanho / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} KB${d.acesso && d.acesso !== 'equipe' ? ' · ' + ic('escudo', 12) + ' ' + (d.acesso === 'gestao' ? 'gestão' : 'financeiro') : ''}</div>`, s: d => d.titulo },
    { l: 'Categoria', v: d => `<span class="badge azul semponto">${esc(d.categoria)}</span>`, s: d => d.categoria },
    { l: 'Data', v: d => dt(d.data), s: d => d.data },
    { l: 'Validade', v: d => d.validade ? `${dt(d.validade)} ${situacaoDoc(d) !== 'vigente' ? badge(situacaoDoc(d)) : ''}` : '—', s: d => d.validade || '9999' },
    { l: 'Vínculo', v: d => linkVinculo(d.vinculo) },
    { l: '', c: 'dir', v: d => `<div class="linha-acoes"><button class="btn fantasma peq" data-act="verDocumento" data-id="${d.id}" title="Abrir">${ic('olho', 15)}</button><a class="btn fantasma peq" href="${d.arquivo.url}" title="Baixar">${ic('baixar', 15)}</a>${ed ? `<button class="btn fantasma peq" data-act="editarDocumento" data-id="${d.id}" title="Editar">${ic('editar', 15)}</button><button class="btn fantasma peq" data-act="excluirDocumento" data-id="${d.id}" title="Excluir">${ic('lixo', 15)}</button>` : ''}</div>` },
  ], lista, { ordem: 2, desc: true, vazio: 'Nenhum documento', vazioSub: 'Adicione a convenção, o regimento interno, atas, contratos, notas fiscais e laudos.', vazioIc: 'pasta' })}</div>`;
};
