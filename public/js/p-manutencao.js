/* SISCON — Manutenção: equipamentos, plano preventivo, calendário e ordens de serviço */
'use strict';

const TIPOS_EQ = ['Elevador', 'Bomba d’água', 'Portão automático', 'Gerador', 'Interfone', 'CFTV / câmeras', 'Sistema de incêndio', 'Para-raios (SPDA)', 'Piscina', 'Ar-condicionado', 'Iluminação', 'Outro'];
const ST_EQ = ['Operando', 'Em manutenção', 'Parado', 'Desativado'];
const fornOps = () => D.fornecedores.filter(f => f.ativo !== false).map(f => [f.id, f.nome]);
const eqOps = () => D.equipamentos.filter(e => e.status !== 'Desativado').map(e => [e.id, e.nome + (e.local ? ' · ' + e.local : '')]);
const nomeEq = id => (D.eqMap[id] || {}).nome || '';

// ================================================================ EQUIPAMENTOS
const camposEq = () => [
  { k: 'nome', l: 'Identificação', req: true, full: true, ph: 'Ex.: Elevador social bloco A' }, { k: 'tipo', l: 'Tipo', t: 'select', ops: TIPOS_EQ, req: true },
  { k: 'status', l: 'Situação', t: 'select', ops: ST_EQ, vazio: false }, { k: 'local', l: 'Localização' }, { k: 'fabricante', l: 'Fabricante' }, { k: 'modelo', l: 'Modelo' },
  { k: 'numeroSerie', l: 'Número de série' }, { k: 'instalacao', l: 'Data de instalação', t: 'date' }, { k: 'garantiaAte', l: 'Garantia até', t: 'date' },
  ...(D.fornecedores.length ? [{ k: 'fornecedorId', l: 'Empresa de manutenção', t: 'select', ops: fornOps(), vazio: 'Não definida' }] : []),
  { k: 'obs', l: 'Observações', t: 'textarea', full: true },
];
ACOES.novoEquipamento = () => formModal({ titulo: 'Cadastrar equipamento', largura: 'largo', campos: camposEq(), valores: { status: 'Operando' }, salvar: async (v, rid) => { v.condoId = S.condoId; const e = await api('POST', '/equipamentos', v, rid); await recarregar(); ir('equipamento/' + e.id); toast('Equipamento cadastrado.', 'ok'); } });
ACOES.editarEquipamento = el => { const e = D.eqMap[el.dataset.id]; formModal({ titulo: 'Editar equipamento', largura: 'largo', campos: camposEq(), valores: e, salvar: async (v, rid) => { await api('PUT', '/equipamentos/' + e.id, v, rid); await recarregar(); render(); toast('Equipamento atualizado.', 'ok'); } }); };
ACOES.excluirEquipamento = async el => { if (!await confirmar({ titulo: 'Excluir equipamento', texto: 'Equipamentos com ordens de serviço, planos ou despesas vinculadas não podem ser excluídos — marque como desativado.', ok: 'Excluir', perigo: true })) return; await executar(() => api('DELETE', '/equipamentos/' + el.dataset.id), 'Equipamento excluído.'); ir('manutencao'); };

// ================================================================ PLANOS PREVENTIVOS
const camposPlano = () => [
  { k: 'equipamentoId', l: 'Equipamento', t: 'select', ops: eqOps(), req: true }, { k: 'tipo', l: 'Tipo', t: 'select', ops: ['Preventiva', 'Inspeção obrigatória', 'Limpeza / higienização', 'Teste de funcionamento'], vazio: false },
  { k: 'titulo', l: 'Manutenção', req: true, full: true, ph: 'Ex.: Revisão mensal do elevador, limpeza da caixa d’água' },
  { k: 'periodicidadeMeses', l: 'Repetir a cada (meses)', t: 'number', min: 1, max: 120, req: true }, { k: 'proximaData', l: 'Próxima execução', t: 'date', req: true },
  ...(D.fornecedores.length ? [{ k: 'fornecedorId', l: 'Fornecedor', t: 'select', ops: fornOps(), vazio: 'Equipe própria' }] : []), { k: 'responsavel', l: 'Responsável interno' },
  { k: 'ativo', l: 'Plano ativo', t: 'check' }, { k: 'obs', l: 'Checklist / observações', t: 'textarea', full: true },
];
ACOES.novoPlano = el => {
  if (!D.equipamentos.length) return toast('Cadastre o equipamento antes do plano de manutenção.', 'erro');
  const eq = el && el.dataset && el.dataset.eq;
  formModal({ titulo: 'Plano de manutenção preventiva', largura: 'largo', campos: camposPlano(), valores: { equipamentoId: eq, tipo: 'Preventiva', periodicidadeMeses: 1, proximaData: hoje(), ativo: true, fornecedorId: eq && D.eqMap[eq] ? D.eqMap[eq].fornecedorId : '' }, salvar: async (v, rid) => { v.condoId = S.condoId; await api('POST', '/planos', v, rid); await recarregar(); render(); toast('Plano cadastrado. Ele aparece no calendário de manutenção.', 'ok'); } });
};
ACOES.editarPlano = el => { const p = D.planos.find(x => x.id === el.dataset.id); formModal({ titulo: 'Editar plano', largura: 'largo', campos: camposPlano(), valores: p, salvar: async (v, rid) => { await api('PUT', '/planos/' + p.id, v, rid); await recarregar(); render(); toast('Plano atualizado.', 'ok'); } }); };
ACOES.excluirPlano = async el => { if (!await confirmar({ titulo: 'Excluir plano', texto: 'Planos com execuções registradas não podem ser excluídos — desative-os.', ok: 'Excluir', perigo: true })) return; executar(() => api('DELETE', '/planos/' + el.dataset.id), 'Plano excluído.'); };
ACOES.executarPlano = el => {
  const p = D.planos.find(x => x.id === el.dataset.id);
  formModal({ titulo: 'Registrar execução', sub: esc(p.titulo) + ' · ' + esc(nomeEq(p.equipamentoId)), campos: [{ k: 'data', l: 'Data da execução', t: 'date', req: true }, { k: 'obs', l: 'Observações', t: 'textarea', full: true }], valores: { data: hoje() }, ok: 'Registrar',
    salvar: async (v, rid) => { await api('POST', `/planos/${p.id}/executar`, v, rid); await recarregar(); render(); toast(`Execução registrada. Próxima em ${p.periodicidadeMeses} mês(es).`, 'ok'); } });
};
ACOES.osDoPlano = el => { const p = D.planos.find(x => x.id === el.dataset.id); abrirOS({ planoId: p.id, equipamentoId: p.equipamentoId, fornecedorId: p.fornecedorId, titulo: p.titulo, tipo: 'Preventiva', prazo: p.proximaData < hoje() ? hoje() : p.proximaData, responsavel: p.responsavel, descricao: p.obs }); };

// ================================================================ ORDENS DE SERVIÇO
const camposOS = () => [
  { k: 'titulo', l: 'Serviço', req: true, full: true }, { k: 'tipo', l: 'Tipo', t: 'select', ops: ['Corretiva', 'Preventiva', 'Inspeção', 'Melhoria'], vazio: false },
  { k: 'prioridade', l: 'Prioridade', t: 'select', ops: ['Baixa', 'Média', 'Alta'], vazio: false },
  ...(D.equipamentos.length ? [{ k: 'equipamentoId', l: 'Equipamento', t: 'select', ops: eqOps(), vazio: 'Não se aplica' }] : []),
  ...(D.fornecedores.length ? [{ k: 'fornecedorId', l: 'Fornecedor', t: 'select', ops: fornOps(), vazio: 'Equipe própria' }] : []),
  { k: 'responsavel', l: 'Responsável' }, { k: 'ocorrenciaId', l: 'Ocorrência relacionada', t: 'select', ops: D.ocorrencias.filter(o => ['Aberta', 'Em andamento', 'Aguardando fornecedor'].includes(o.status)).map(o => [o.id, o.titulo]), vazio: 'Nenhuma' },
  { k: 'abertura', l: 'Abertura', t: 'date', req: true }, { k: 'prazo', l: 'Prazo', t: 'date' },
  { k: 'descricao', l: 'Descrição do problema / escopo', t: 'textarea', full: true }, { k: 'anexo', l: 'Foto ou anexo', t: 'arquivo', aceitar: 'image/*,.pdf', full: true },
];
function abrirOS(pre) {
  formModal({ titulo: 'Abrir ordem de serviço', largura: 'largo', campos: camposOS(), valores: Object.assign({ tipo: 'Corretiva', prioridade: 'Média', abertura: hoje(), prazo: Calc.addDias(hoje(), 7) }, pre),
    salvar: async (v, rid) => { v.anexos = v.anexo || []; delete v.anexo; if (pre.planoId) v.planoId = pre.planoId; v.condoId = S.condoId; const o = await api('POST', '/ordens', v, rid); await recarregar(); S.f['mn-aba'] = 'ordens'; render(); toast(`Ordem ${o.codigo} aberta.`, 'ok'); } });
}
ACOES.novaOS = el => abrirOS(el && el.dataset && el.dataset.eq ? { equipamentoId: el.dataset.eq, fornecedorId: (D.eqMap[el.dataset.eq] || {}).fornecedorId } : {});
ACOES.editarOS = el => { const o = D.ordens.find(x => x.id === el.dataset.id); formModal({ titulo: 'Editar ' + o.codigo, largura: 'largo', campos: camposOS(), valores: o, salvar: async (v, rid) => { if (v.anexo) v.anexos = (o.anexos || []).concat(v.anexo); delete v.anexo; await api('PUT', '/ordens/' + o.id, v, rid); await recarregar(); render(); toast('Ordem de serviço atualizada.', 'ok'); } }); };
ACOES.statusOS = async el => {
  const o = D.ordens.find(x => x.id === el.dataset.id); const st = el.dataset.s;
  let motivo = '';
  if (st === 'Cancelada') { motivo = await confirmar({ titulo: 'Cancelar ' + o.codigo, texto: esc(o.titulo), ok: 'Cancelar ordem', perigo: true, motivo: true }); if (!motivo) return; }
  executar(() => api('POST', `/ordens/${o.id}/status`, { status: st, motivo }), o.codigo + ': ' + st.toLowerCase() + '.');
};
ACOES.concluirOS = el => {
  const o = D.ordens.find(x => x.id === el.dataset.id); const desp = pode('despesas');
  const m = formModal({
    titulo: 'Concluir ' + o.codigo, sub: esc(o.titulo), largura: 'largo', ok: 'Concluir ordem',
    campos: [{ k: 'conclusao', l: 'Data de conclusão', t: 'date', req: true }, { k: 'custo', l: 'Custo do serviço (R$)', t: 'moeda', zero: true }, { k: 'servico', l: 'Serviço realizado', t: 'textarea', req: true, full: true }, { k: 'anexo', l: 'Nota fiscal / laudo / foto', t: 'arquivo', full: true },
      ...(desp ? [{ k: 'gerarDespesa', l: 'Lançar o custo como conta a pagar', t: 'check', full: true }, { k: 'categoria', l: 'Categoria da despesa', t: 'select', ops: catDespesa() }, { k: 'vencimento', l: 'Vencimento', t: 'date' }, { k: 'nf', l: 'Nota fiscal nº' }] : [])],
    valores: { conclusao: hoje(), custo: 0, gerarDespesa: false, categoria: (D.eqMap[o.equipamentoId] || {}).tipo === 'Elevador' ? 'Elevadores' : 'Manutenção', vencimento: Calc.addDias(hoje(), 10) },
    extra: desp ? '' : `<div class="aviso mt">${ic('info', 16)}<span>O custo fica registrado no histórico do equipamento. O lançamento da conta a pagar é feito pelo perfil financeiro.</span></div>`,
    salvar: async (v, rid) => {
      if (v.gerarDespesa && !v.custo) throw new Error('Informe o custo para lançar a despesa.');
      if (v.gerarDespesa && (!v.categoria || !v.vencimento)) throw new Error('Informe a categoria e o vencimento da despesa.');
      const corpo = Object.assign({}, v, { anexo: v.anexo ? v.anexo[0] : null });
      await api('POST', `/ordens/${o.id}/concluir`, corpo, rid); await recarregar(); render();
      toast(`${o.codigo} concluída${v.gerarDespesa ? ' e despesa lançada em contas a pagar' : ''}${o.planoId ? '. Próxima preventiva reagendada' : ''}.`, 'ok');
    },
  });
  return m;
};
ACOES.verOS = el => {
  const o = D.ordens.find(x => x.id === el.dataset.id); const oc = o.ocorrenciaId && D.ocorrencias.find(x => x.id === o.ocorrenciaId);
  const ed = pode('ordens') && osAberta(o);
  abrirModal({
    titulo: o.codigo + ' · ' + o.titulo, sub: `${badge(o.status)} ${osAtrasada(o) ? badge('atrasada', 'Atrasada') : ''} · ${esc(o.tipo)} · prioridade ${esc(o.prioridade)}`, largura: 'largo',
    corpo: `<dl class="dl"><dt>Equipamento</dt><dd>${o.equipamentoId ? `<a href="#/equipamento/${o.equipamentoId}">${esc(nomeEq(o.equipamentoId))}</a>` : '—'}</dd><dt>Fornecedor</dt><dd>${o.fornecedorId ? esc((D.fornMap[o.fornecedorId] || {}).nome || '') : 'Equipe própria'}</dd><dt>Responsável</dt><dd>${esc(o.responsavel || '—')}</dd>
      <dt>Abertura / prazo</dt><dd>${dt(o.abertura)} · ${dt(o.prazo)}</dd>${oc ? `<dt>Ocorrência</dt><dd><a href="#/ocorrencias/${oc.id}">${esc(oc.titulo)}</a></dd>` : ''}${o.planoId ? `<dt>Plano preventivo</dt><dd>${esc((D.planos.find(p => p.id === o.planoId) || {}).titulo || '')}</dd>` : ''}
      <dt>Descrição</dt><dd>${esc(o.descricao || '—')}</dd>${o.conclusao ? `<dt>Concluída em</dt><dd>${dt(o.conclusao)}</dd><dt>Serviço realizado</dt><dd>${esc(o.servico || '')}</dd><dt>Custo</dt><dd>${brl(o.custo)}${o.despesaId ? ' · lançado em contas a pagar' : ''}</dd>` : ''}<dt>Anexos</dt><dd>${anexoLinks(o.anexos)}</dd></dl>
      <h3 class="mt" style="font-size:15px">Histórico</h3><div class="linha-tempo">${(o.historico || []).slice().reverse().map(h => `<div>${esc(h.acao)}<small>${dt(h.data)} · ${esc(h.usuario || '')}</small></div>`).join('')}</div>`,
    rodape: `${ed ? `${o.status !== 'Em execução' ? `<button class="btn leve peq" data-act="statusOS" data-s="Em execução" data-id="${o.id}">Em execução</button>` : ''}${o.status !== 'Aguardando fornecedor' ? `<button class="btn leve peq" data-act="statusOS" data-s="Aguardando fornecedor" data-id="${o.id}">Aguardando fornecedor</button>` : ''}<button class="btn fantasma peq" data-act="statusOS" data-s="Cancelada" data-id="${o.id}">Cancelar</button><button class="btn fantasma peq" data-act="editarOS" data-id="${o.id}">${ic('editar', 15)}</button><button class="btn verde" data-act="concluirOS" data-id="${o.id}">Concluir</button>` : ''}<button class="btn leve" data-act="fecharModal">Fechar</button>`,
  });
};
function tabelaOS(chave, lista) {
  return tabela(chave, [
    { l: 'Ordem', v: o => `<b class="forte">${esc(o.codigo)} · ${esc(o.titulo)}</b><div class="muted peq">${esc(o.tipo)}${o.equipamentoId ? ' · ' + esc(nomeEq(o.equipamentoId)) : ''}${o.fornecedorId ? ' · ' + esc((D.fornMap[o.fornecedorId] || {}).nome || '') : ''}</div>`, s: o => o.codigo },
    { l: 'Abertura', v: o => dt(o.abertura), s: o => o.abertura }, { l: 'Prazo', v: o => `<span class="${osAtrasada(o) ? 'vermelho-t forte' : ''}">${dt(o.prazo)}</span>`, s: o => o.prazo || '9999' },
    { l: 'Prioridade', v: o => badge(o.prioridade), s: o => ({ Alta: 0, Média: 1, Baixa: 2 }[o.prioridade]) },
    { l: 'Custo', c: 'dir', v: o => o.custo ? brl(o.custo) : '—', s: o => o.custo || 0 },
    { l: 'Status', v: o => badge(o.status) + (osAtrasada(o) ? ' ' + badge('atrasada', 'Atrasada') : ''), s: o => o.status },
  ], lista, { ordem: 1, desc: true, linha: o => `class="clicavel" data-act="verOS" data-id="${o.id}"`, vazio: 'Nenhuma ordem de serviço', vazioSub: 'Abra ordens para reparos, preventivas e inspeções.', vazioIc: 'martelo' });
}

// ================================================================ CALENDÁRIO PREVENTIVO
/* projeta as próximas execuções de cada plano ativo dentro do horizonte (meses) */
function agendaPreventiva(meses) {
  const lim = Calc.addMeses(mesAtual(), meses) + '-01'; const out = [];
  D.planos.filter(planoAtivo).forEach(p => {
    let d = p.proximaData; let n = 0;
    while (d < lim && n < 60) { out.push({ data: d, p, projetada: n > 0 }); d = Calc.addMeses(d.slice(0, 7), p.periodicidadeMeses) + d.slice(7); if (+d.slice(8) > 28) d = d.slice(0, 8) + '28'; n++; }
  });
  return out.sort((a, b) => a.data.localeCompare(b.data));
}

PAGINAS.manutencao = () => {
  const aba = fv('mn-aba', 'calendario'); const h = hoje(); const ed = pode('ordens');
  let corpo;
  if (aba === 'ordens') {
    const st = fv('os-st', 'abertas'), eq = fv('os-eq');
    const lista = D.ordens.filter(o => (st === 'todas' || (st === 'abertas' ? osAberta(o) : st === 'atrasadas' ? osAtrasada(o) : o.status === st)) && (!eq || o.equipamentoId === eq));
    corpo = `<div class="card"><div class="filtros">${sel('os-st', [['abertas', 'Em aberto'], ['atrasadas', 'Atrasadas'], ['Concluída', 'Concluídas'], ['Cancelada', 'Canceladas'], ['todas', 'Todas']], 'abertas', 'Status')}${sel('os-eq', [['', 'Todos os equipamentos'], ...D.equipamentos.map(e => [e.id, e.nome])], '', 'Equipamento')}</div>${tabelaOS('os', lista)}</div>`;
  } else if (aba === 'equipamentos') {
    corpo = `<div class="card">${tabela('eq', [
      { l: 'Equipamento', v: e => `<b class="forte">${esc(e.nome)}</b><div class="muted peq">${esc(e.tipo)}${e.local ? ' · ' + esc(e.local) : ''}${e.fabricante ? ' · ' + esc(e.fabricante) : ''}</div>`, s: e => e.nome },
      { l: 'Manutenção', v: e => esc((D.fornMap[e.fornecedorId] || {}).nome || '—') },
      { l: 'Próxima preventiva', v: e => { const p = D.planos.filter(x => x.equipamentoId === e.id && planoAtivo(x)).sort((a, b) => a.proximaData.localeCompare(b.proximaData))[0]; return p ? `<span class="${p.proximaData < h ? 'vermelho-t forte' : ''}">${dt(p.proximaData)}</span>` : '<span class="muted">sem plano</span>'; } },
      { l: 'OS abertas', c: 'dir', v: e => D.ordens.filter(o => o.equipamentoId === e.id && osAberta(o)).length },
      { l: 'Custo em 12 meses', c: 'dir', v: e => brl(soma(D.ordens.filter(o => o.equipamentoId === e.id && o.status === 'Concluída' && o.conclusao >= Calc.addDias(h, -365)), o => o.custo || 0)) },
      { l: 'Situação', v: e => badge(e.status || 'Operando'), s: e => e.status },
    ], D.equipamentos, { ordem: 0, linha: e => `class="clicavel" data-href="equipamento/${e.id}"`, vazio: 'Nenhum equipamento cadastrado', vazioSub: 'Cadastre elevadores, bombas, portões, geradores, sistema de incêndio e outros.', vazioIc: 'martelo' })}</div>`;
  } else if (aba === 'planos') {
    corpo = `<div class="card">${tabela('pl', [
      { l: 'Manutenção', v: p => `<b class="forte">${esc(p.titulo)}</b><div class="muted peq">${esc(p.tipo || 'Preventiva')} · a cada ${p.periodicidadeMeses} mês(es)</div>`, s: p => p.titulo },
      { l: 'Equipamento', v: p => `<a href="#/equipamento/${p.equipamentoId}">${esc(nomeEq(p.equipamentoId))}</a>`, s: p => nomeEq(p.equipamentoId) },
      { l: 'Responsável', v: p => esc(p.fornecedorId ? (D.fornMap[p.fornecedorId] || {}).nome || '' : p.responsavel || 'Equipe própria') },
      { l: 'Última', v: p => dt(p.ultimaExecucao), s: p => p.ultimaExecucao || '' },
      { l: 'Próxima', v: p => `<span class="${p.proximaData < h ? 'vermelho-t forte' : p.proximaData <= Calc.addDias(h, 15) ? 'laranja-t forte' : ''}">${dt(p.proximaData)}</span>`, s: p => p.proximaData },
      { l: 'Status', v: p => badge(planoAtivo(p) ? 'Ativo' : 'Inativo') },
      { l: '', c: 'dir', v: p => pode('planos') ? `<div class="linha-acoes">${planoAtivo(p) ? `<button class="btn leve peq" data-act="osDoPlano" data-id="${p.id}">Gerar OS</button><button class="btn fantasma peq" data-act="executarPlano" data-id="${p.id}">Executada</button>` : ''}<button class="btn fantasma peq" data-act="editarPlano" data-id="${p.id}">${ic('editar', 15)}</button><button class="btn fantasma peq" data-act="excluirPlano" data-id="${p.id}">${ic('lixo', 15)}</button></div>` : '' },
    ], D.planos, { ordem: 4, vazio: 'Nenhum plano preventivo', vazioSub: 'Defina a periodicidade das manutenções e inspeções de cada equipamento.', vazioIc: 'calendario' })}</div>`;
  } else {
    const ag = agendaPreventiva(+fv('mn-hor', '6'));
    const atras = ag.filter(x => x.data < h);
    const porMes = {}; ag.forEach(x => (porMes[x.data.slice(0, 7)] = porMes[x.data.slice(0, 7)] || []).push(x));
    corpo = `<div class="grade g4">
      <div class="card kpi"><div class="rotulo"><span class="ico">${ic('martelo', 16)}</span>Equipamentos</div><div class="valor">${D.equipamentos.filter(e => e.status !== 'Desativado').length}</div><div class="sub">${D.equipamentos.filter(e => ['Parado', 'Em manutenção'].includes(e.status)).length} parado(s) ou em manutenção</div></div>
      <div class="card kpi"><div class="rotulo"><span class="ico laranja">${ic('ferramenta', 16)}</span>OS em aberto</div><div class="valor">${D.ordens.filter(osAberta).length}</div><div class="sub">${D.ordens.filter(osAtrasada).length ? `<span class="vermelho-t">${D.ordens.filter(osAtrasada).length} atrasada(s)</span>` : 'nenhuma atrasada'}</div></div>
      <div class="card kpi"><div class="rotulo"><span class="ico vermelho">${ic('relogio', 16)}</span>Preventivas atrasadas</div><div class="valor ${atras.length ? 'vermelho-t' : ''}">${atras.length}</div><div class="sub">data prevista já passou</div></div>
      <div class="card kpi"><div class="rotulo"><span class="ico verde">${ic('dinheiro', 16)}</span>Custo de manutenção no ano</div><div class="valor num">${brl(soma(D.ordens.filter(o => o.status === 'Concluída' && (o.conclusao || '').slice(0, 4) === h.slice(0, 4)), o => o.custo || 0))}</div><div class="sub">ordens concluídas</div></div></div>
      <div class="card mt"><div class="card-cab"><div><h3>Calendário de manutenção preventiva</h3><p>Execuções previstas pelos planos ativos (as seguintes à próxima são projeções)</p></div>${segmentado('mn-hor', [['3', '3 meses'], ['6', '6 meses'], ['12', '12 meses']], '6')}</div>
      ${ag.length ? Object.entries(porMes).map(([m, l]) => `<h4 style="margin:14px 0 6px;font-size:14px">${compLongo(m)}</h4><div class="alertas">${l.map(x => `<div class="alerta" style="cursor:default"><div class="ic ${x.data < h ? 'vermelho' : x.data <= Calc.addDias(h, 15) ? 'laranja' : ''}">${ic('calendario', 16)}</div><div style="flex:1"><b>${dt(x.data)} · ${esc(x.p.titulo)}</b><small>${esc(nomeEq(x.p.equipamentoId))} · ${esc(x.p.fornecedorId ? (D.fornMap[x.p.fornecedorId] || {}).nome || '' : x.p.responsavel || 'Equipe própria')}${x.projetada ? ' · projeção' : ''}</small></div>${!x.projetada && pode('ordens') ? `<div class="acoes"><button class="btn fantasma peq" data-act="osDoPlano" data-id="${x.p.id}">Gerar OS</button></div>` : ''}</div>`).join('')}</div>`).join('') : estadoVazio('Nenhuma manutenção programada', 'Cadastre os equipamentos e os planos preventivos.', 'calendario')}</div>`;
  }
  const botao = { equipamentos: pode('equipamentos') ? `<button class="btn" data-act="novoEquipamento">${ic('mais', 16)} Novo equipamento</button>` : '', planos: pode('planos') ? `<button class="btn" data-act="novoPlano">${ic('mais', 16)} Novo plano</button>` : '' }[aba] || (ed ? `<button class="btn" data-act="novaOS">${ic('mais', 16)} Abrir ordem de serviço</button>` : '');
  return `${cabecalho('Administração', 'Manutenção', 'Equipamentos, manutenção preventiva, ordens de serviço e custos.', botao)}
  ${abas('mn-aba', [['calendario', 'Painel e calendário'], ['ordens', 'Ordens de serviço'], ['equipamentos', 'Equipamentos'], ['planos', 'Planos preventivos']], 'calendario')}${corpo}`;
};

PAGINAS.equipamento = rota => {
  const e = D.eqMap[rota[1]];
  if (!e) return estadoVazio('Equipamento não encontrado', '', 'martelo', '<a class="btn" href="#/manutencao">Voltar</a>');
  const os = D.ordens.filter(o => o.equipamentoId === e.id);
  const concl = os.filter(o => o.status === 'Concluída');
  const planos = D.planos.filter(p => p.equipamentoId === e.id);
  const docs = D.documentos.filter(d => d.vinculo && d.vinculo.tipo === 'equipamento' && d.vinculo.id === e.id);
  const ctrs = D.contratos.filter(c => c.equipamentoId === e.id);
  const desp = podeLer('despesas') ? D.despesas.filter(x => x.equipamentoId === e.id && x.status !== 'cancelada' && !x.ordemId) : [];
  return `<button class="voltar" data-act="ir" data-h="manutencao">${ic('esq', 16)} Manutenção</button>
  ${cabecalho(esc(e.tipo), esc(e.nome), esc([e.local, e.fabricante, e.modelo].filter(Boolean).join(' · ')), `${badge(e.status || 'Operando')}${pode('equipamentos') ? `<button class="btn leve" data-act="editarEquipamento" data-id="${e.id}">${ic('editar', 16)} Editar</button><button class="btn fantasma" data-act="excluirEquipamento" data-id="${e.id}" title="Excluir">${ic('lixo', 16)}</button>` : ''}${pode('ordens') ? `<button class="btn" data-act="novaOS" data-eq="${e.id}">${ic('mais', 16)} Ordem de serviço</button>` : ''}`)}
  <div class="grade g4"><div class="card kpi"><div class="rotulo">Reparos e serviços</div><div class="valor">${concl.length}</div><div class="sub">ordens concluídas</div></div>
    <div class="card kpi"><div class="rotulo">Custo total</div><div class="valor num">${brl(soma(concl, o => o.custo || 0) + soma(desp, x => x.valor))}</div><div class="sub">ordens + despesas vinculadas</div></div>
    <div class="card kpi"><div class="rotulo">OS em aberto</div><div class="valor">${os.filter(osAberta).length}</div></div>
    <div class="card kpi"><div class="rotulo">Garantia</div><div class="valor" style="font-size:20px">${e.garantiaAte ? dt(e.garantiaAte) : '—'}</div><div class="sub">${e.garantiaAte ? (e.garantiaAte < hoje() ? 'encerrada' : 'vigente') : 'não informada'}</div></div></div>
  <div class="grade g-3-2 mt"><div style="display:grid;gap:18px;align-content:start">
    <div class="card"><div class="card-cab"><div><h3>Histórico de reparos e serviços</h3><p>Ordens de serviço do equipamento</p></div></div>${tabelaOS('eq-os', os)}</div>
    <div class="card"><div class="card-cab"><h3>Planos preventivos</h3>${pode('planos') ? `<button class="btn peq" data-act="novoPlano" data-eq="${e.id}">${ic('mais', 14)} Plano</button>` : ''}</div>
      ${planos.length ? `<div class="alertas">${planos.map(p => `<div class="alerta" style="cursor:default"><div class="ic ${p.proximaData < hoje() ? 'vermelho' : ''}">${ic('calendario', 16)}</div><div style="flex:1"><b>${esc(p.titulo)}</b><small>a cada ${p.periodicidadeMeses} mês(es) · próxima ${dt(p.proximaData)} · última ${dt(p.ultimaExecucao)} · ${(p.execucoes || []).length} execução(ões)</small></div>${pode('planos') && planoAtivo(p) ? `<div class="acoes"><button class="btn fantasma peq" data-act="osDoPlano" data-id="${p.id}">Gerar OS</button><button class="btn fantasma peq" data-act="executarPlano" data-id="${p.id}">Executada</button></div>` : badge(planoAtivo(p) ? 'Ativo' : 'Inativo')}</div>`).join('')}</div>` : '<p class="muted" style="margin:0">Nenhum plano cadastrado.</p>'}</div>
  </div><div style="display:grid;gap:18px;align-content:start">
    <div class="card"><div class="card-cab"><h3>Dados técnicos</h3></div><dl class="dl"><dt>Tipo</dt><dd>${esc(e.tipo)}</dd><dt>Local</dt><dd>${esc(e.local || '—')}</dd><dt>Fabricante / modelo</dt><dd>${esc([e.fabricante, e.modelo].filter(Boolean).join(' · ') || '—')}</dd><dt>Nº de série</dt><dd>${esc(e.numeroSerie || '—')}</dd><dt>Instalação</dt><dd>${dt(e.instalacao)}</dd><dt>Manutenção</dt><dd>${e.fornecedorId ? `<a href="#/fornecedor/${e.fornecedorId}">${esc((D.fornMap[e.fornecedorId] || {}).nome || '')}</a>` : '—'}</dd><dt>Observações</dt><dd>${esc(e.obs || '—')}</dd></dl></div>
    <div class="card"><div class="card-cab"><h3>Laudos e documentos</h3>${pode('documentos') ? `<button class="btn fantasma peq" data-act="novoDocumento" data-vt="equipamento" data-vi="${e.id}">${ic('mais', 14)} Anexar</button>` : ''}</div>${docs.length ? docs.map(d => `<div style="margin-bottom:6px"><a href="#" data-act="verDocumento" data-id="${d.id}">${ic('pasta', 14)} ${esc(d.titulo)}</a> ${d.validade ? `<span class="muted peq">validade ${dt(d.validade)}</span> ${situacaoDoc(d) !== 'vigente' ? badge(situacaoDoc(d)) : ''}` : ''}</div>`).join('') : '<p class="muted" style="margin:0">Nenhum documento vinculado.</p>'}</div>
    ${ctrs.length ? `<div class="card"><div class="card-cab"><h3>Contratos</h3></div>${ctrs.map(c => `<div class="peq" style="margin-bottom:6px"><a href="#" data-act="verContrato" data-id="${c.id}">${esc(c.objeto)}</a> · ${badge(c.status)} ${c.fim ? 'até ' + dt(c.fim) : ''}</div>`).join('')}</div>` : ''}
  </div></div>`;
};
