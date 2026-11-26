/* SISCON — Ocorrências, reservas e notificações */
'use strict';

// ================================================================ OCORRÊNCIAS
const CAT_OC = ['Vazamento', 'Barulho', 'Elevador', 'Limpeza', 'Segurança', 'Iluminação', 'Garagem', 'Área comum', 'Outros'];
const ST_OC = ['Aberta', 'Em andamento', 'Aguardando fornecedor', 'Resolvida', 'Cancelada'];
const ocAberta = o => ['Aberta', 'Em andamento', 'Aguardando fornecedor'].includes(o.status);
const ocAtrasada = o => ocAberta(o) && o.prazo && o.prazo < hoje();
const camposOc = () => [
  { k: 'titulo', l: 'Título', req: true, full: true }, { k: 'categoria', l: 'Categoria', t: 'select', ops: CAT_OC, req: true },
  { k: 'prioridade', l: 'Prioridade', t: 'select', ops: ['Baixa', 'Média', 'Alta'], req: true, vazio: false },
  { k: 'unidadeId', l: 'Unidade', t: 'select', ops: D.unidades.map(u => [u.id, nomeU(u)]), vazio: 'Área comum / não se aplica' }, { k: 'local', l: 'Local', ph: 'Ex.: Garagem G2, hall do bloco B' },
  { k: 'solicitante', l: 'Solicitante' }, { k: 'responsavel', l: 'Responsável pelo atendimento' },
  { k: 'abertura', l: 'Data de abertura', t: 'date', req: true }, { k: 'prazo', l: 'Prazo', t: 'date' },
  { k: 'descricao', l: 'Descrição', t: 'textarea', full: true }, { k: 'anexo', l: 'Foto ou anexo', t: 'arquivo', aceitar: 'image/*,.pdf', full: true },
];
ACOES.novaOcorrencia = () => formModal({
  titulo: 'Registrar ocorrência', largura: 'largo', campos: camposOc(), valores: { prioridade: 'Média', abertura: hoje(), prazo: Calc.addDias(hoje(), 3), solicitante: S.user.nome },
  salvar: async (v, rid) => { if (v.unidadeId && !v.local) v.local = 'Unidade ' + nomeU(D.uMap[v.unidadeId]); v.anexos = v.anexo || []; delete v.anexo; v.condoId = S.condoId; const o = await api('POST', '/ocorrencias', v, rid); await recarregar(); ir('ocorrencias/' + o.id); toast('Ocorrência registrada.', 'ok'); },
});
ACOES.editarOc = el => { const o = D.ocorrencias.find(x => x.id === el.dataset.id); formModal({ titulo: 'Editar ocorrência', largura: 'largo', campos: camposOc(), valores: o, salvar: async (v, rid) => { if (v.anexo) v.anexos = (o.anexos || []).concat(v.anexo); delete v.anexo; await api('PUT', '/ocorrencias/' + o.id, v, rid); await recarregar(); render(); toast('Ocorrência atualizada.', 'ok'); } }); };
ACOES.statusOc = async el => {
  const o = D.ocorrencias.find(x => x.id === el.dataset.id); const st = el.dataset.s;
  if (st === 'Cancelada' && !await confirmar({ titulo: 'Cancelar ocorrência', texto: 'A ocorrência será marcada como cancelada e permanecerá no histórico.', ok: 'Cancelar ocorrência', perigo: true })) return;
  executar(() => api('PUT', '/ocorrencias/' + o.id, { status: st }), 'Status alterado para ' + st + '.');
};
ACOES.comentarOc = el => { const t = $('#oc-com'); if (!t.value.trim()) return toast('Escreva o comentário.', 'erro'); executar(() => api('PUT', '/ocorrencias/' + el.dataset.id, { comentario: t.value.trim() }), 'Comentário registrado.', el); };
ACOES.anexarOc = el => { const o = D.ocorrencias.find(x => x.id === el.dataset.id); formModal({ titulo: 'Anexar arquivo', campos: [{ k: 'anexo', l: 'Arquivo (até 5 MB)', t: 'arquivo', req: true, full: true }], salvar: async (v, rid) => { if (!v.anexo) throw new Error('Selecione um arquivo.'); await api('PUT', '/ocorrencias/' + o.id, { anexos: (o.anexos || []).concat(v.anexo) }, rid); await recarregar(); render(); toast('Arquivo anexado.', 'ok'); } }); };
ACOES.osDaOcorrencia = el => { const o = D.ocorrencias.find(x => x.id === el.dataset.id); abrirOS({ ocorrenciaId: o.id, titulo: o.titulo, prioridade: o.prioridade, tipo: 'Corretiva', responsavel: o.responsavel, prazo: o.prazo || Calc.addDias(hoje(), 7), descricao: o.descricao }); };
ACOES.excluirOc = async el => { if (!await confirmar({ titulo: 'Excluir ocorrência', texto: 'Excluir definitivamente este registro? Para manter o histórico prefira “Cancelar”.', ok: 'Excluir', perigo: true })) return; await executar(() => api('DELETE', '/ocorrencias/' + el.dataset.id), 'Ocorrência excluída.'); ir('ocorrencias'); };

function detalheOcorrencia(o) {
  const ed = pode('ocorrencias');
  return `<button class="voltar" data-act="ir" data-h="ocorrencias">${ic('esq', 16)} Ocorrências</button>
  ${cabecalho(esc(o.categoria) + ' · prioridade ' + esc(o.prioridade), esc(o.titulo), `${esc(o.local || '')} · aberta em ${dt(o.abertura)} por ${esc(o.solicitante || '—')}`, `${badge(o.status)}${ocAtrasada(o) ? badge('atrasada', 'Atrasada') : ''}${ed ? `<button class="btn leve" data-act="editarOc" data-id="${o.id}">${ic('editar', 16)} Editar</button>` : ''}${pode('ordens') && ocAberta(o) ? `<button class="btn" data-act="osDaOcorrencia" data-id="${o.id}">${ic('martelo', 16)} Abrir ordem de serviço</button>` : ''}`)}
  ${(oss => oss.length ? `<div class="aviso" style="margin-bottom:16px">${ic('martelo', 16)}<span>Ordens de serviço: ${oss.map(x => `<a href="#" data-act="verOS" data-id="${x.id}">${esc(x.codigo)}</a> (${esc(x.status.toLowerCase())})`).join(', ')}</span></div>` : '')(D.ordens.filter(x => x.ocorrenciaId === o.id))}
  <div class="grade g-3-2"><div style="display:grid;gap:18px;align-content:start">
    <div class="card"><div class="card-cab"><h3>Detalhes</h3></div><dl class="dl"><dt>Descrição</dt><dd>${esc(o.descricao || '—')}</dd><dt>Unidade</dt><dd>${o.unidadeId && D.uMap[o.unidadeId] ? `<a href="#/unidade/${o.unidadeId}">${esc(nomeU(D.uMap[o.unidadeId]))}</a>` : '—'}</dd><dt>Responsável</dt><dd>${esc(o.responsavel || 'não atribuído')}</dd><dt>Prazo</dt><dd>${dt(o.prazo)}</dd>${o.conclusao ? `<dt>Concluída em</dt><dd>${dt(o.conclusao)} (${Calc.dias(o.abertura, o.conclusao)} dia(s) de atendimento)</dd>` : ''}
      <dt>Anexos</dt><dd>${(o.anexos || []).map(a => `<a href="${a.url}">${ic('clipe', 14)} ${esc(a.nome)}</a>`).join('<br>') || '—'} ${ed ? `<button class="btn fantasma peq" data-act="anexarOc" data-id="${o.id}">${ic('mais', 14)} Anexar</button>` : ''}</dd></dl>
      ${ed && ocAberta(o) ? `<div class="acoes mt">${ST_OC.filter(s => s !== o.status && s !== 'Cancelada').map(s => `<button class="btn ${s === 'Resolvida' ? 'verde' : 'leve'} peq" data-act="statusOc" data-id="${o.id}" data-s="${s}">${s === 'Resolvida' ? 'Concluir (resolvida)' : 'Mover para ' + s.toLowerCase()}</button>`).join('')}<button class="btn fantasma peq" data-act="statusOc" data-id="${o.id}" data-s="Cancelada">Cancelar</button></div>` : ed ? `<div class="acoes mt"><button class="btn leve peq" data-act="statusOc" data-id="${o.id}" data-s="Aberta">Reabrir</button><button class="btn fantasma peq" data-act="excluirOc" data-id="${o.id}">Excluir</button></div>` : ''}</div>
    <div class="card"><div class="card-cab"><h3>Comentários</h3></div>${(o.comentarios || []).length ? `<div class="linha-tempo">${o.comentarios.map(c => `<div>${esc(c.texto)}<small>${dt(c.data)} · ${esc(c.autor)}</small></div>`).join('')}</div>` : '<p class="muted" style="margin:0">Nenhum comentário.</p>'}
      ${ed ? `<div class="campo mt"><textarea id="oc-com" placeholder="Registrar andamento, contato com fornecedor…"></textarea></div><div class="acoes mt"><button class="btn peq" data-act="comentarOc" data-id="${o.id}">Adicionar comentário</button></div>` : ''}</div></div>
    <div class="card"><div class="card-cab"><h3>Histórico</h3></div><div class="linha-tempo">${(o.historico || []).slice().reverse().map(h => `<div>${esc(h.acao)}<small>${dt(h.data)} · ${esc(h.usuario || '')}</small></div>`).join('')}</div></div></div>`;
}

PAGINAS.ocorrencias = rota => {
  if (rota[1]) { const o = D.ocorrencias.find(x => x.id === rota[1]); return o ? detalheOcorrencia(o) : estadoVazio('Ocorrência não encontrada', '', 'ferramenta', '<a class="btn" href="#/ocorrencias">Voltar</a>'); }
  const st = fv('oc-st', 'abertas'), pr = fv('oc-pr'), cat = fv('oc-cat'), de = fv('oc-de'), ate = fv('oc-ate'), q = fv('oc-q').toLowerCase();
  const lista = D.ocorrencias.filter(o => (st === 'todas' || (st === 'abertas' ? ocAberta(o) : st === 'atrasadas' ? ocAtrasada(o) : o.status === st)) && (!pr || o.prioridade === pr) && (!cat || o.categoria === cat) && (!de || o.abertura >= de) && (!ate || o.abertura <= ate) && (!q || (o.titulo + ' ' + o.local + ' ' + o.responsavel).toLowerCase().includes(q)));
  const resMes = D.ocorrencias.filter(o => o.status === 'Resolvida' && o.conclusao && Calc.mesDe(o.conclusao) === mesAtual());
  const n = s => D.ocorrencias.filter(o => o.status === s).length;
  return `${cabecalho('Operação', 'Ocorrências', 'Registre e acompanhe problemas do condomínio até a solução.', pode('ocorrencias') ? `<button class="btn" data-act="novaOcorrencia">${ic('mais', 16)} Registrar ocorrência</button>` : '')}
  <div class="grade g5">
    <div class="card kpi"><div class="rotulo"><span class="ico vermelho">${ic('alerta', 16)}</span>Abertas</div><div class="valor">${n('Aberta')}</div></div>
    <div class="card kpi"><div class="rotulo"><span class="ico laranja">${ic('ferramenta', 16)}</span>Em andamento</div><div class="valor">${n('Em andamento')}</div></div>
    <div class="card kpi"><div class="rotulo"><span class="ico">${ic('relogio', 16)}</span>Aguardando fornecedor</div><div class="valor">${n('Aguardando fornecedor')}</div></div>
    <div class="card kpi"><div class="rotulo"><span class="ico vermelho">${ic('relogio', 16)}</span>Atrasadas</div><div class="valor vermelho-t">${D.ocorrencias.filter(ocAtrasada).length}</div><div class="sub">prazo vencido</div></div>
    <div class="card kpi"><div class="rotulo"><span class="ico verde">${ic('check', 16)}</span>Resolvidas no mês</div><div class="valor verde-t">${resMes.length}</div><div class="sub">${resMes.length ? 'média ' + (soma(resMes, o => Calc.dias(o.abertura, o.conclusao)) / resMes.length).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' dia(s)' : '—'}</div></div>
  </div>
  <div class="card mt"><div class="filtros"><input type="search" data-f="oc-q" data-t="oc" placeholder="Buscar título, local ou responsável" value="${esc(fv('oc-q'))}">
    ${sel('oc-st', [['abertas', 'Em aberto'], ['atrasadas', 'Atrasadas'], ...ST_OC.map(s => [s, s]), ['todas', 'Todas']], 'abertas', 'Status')}${sel('oc-pr', [['', 'Todas as prioridades'], 'Alta', 'Média', 'Baixa'], '', 'Prioridade')}${sel('oc-cat', [['', 'Todas as categorias'], ...CAT_OC], '', 'Categoria')}
    <label class="muted peq">De <input type="date" data-f="oc-de" value="${esc(de)}"></label><label class="muted peq">até <input type="date" data-f="oc-ate" value="${esc(ate)}"></label></div>
  ${tabela('oc', [
    { l: 'Ocorrência', v: o => `<b class="forte">${esc(o.titulo)}</b><div class="muted peq">${esc(o.categoria)} · ${esc(o.local || '')}</div>`, s: o => o.titulo },
    { l: 'Abertura', v: o => dt(o.abertura), s: o => o.abertura }, { l: 'Prazo', v: o => `<span class="${ocAtrasada(o) ? 'vermelho-t forte' : ''}">${dt(o.prazo)}</span>`, s: o => o.prazo || '' },
    { l: 'Responsável', v: o => esc(o.responsavel || '—'), s: o => o.responsavel || '' }, { l: 'Prioridade', v: o => badge(o.prioridade), s: o => ({ Alta: 0, Média: 1, Baixa: 2 }[o.prioridade]) },
    { l: 'Status', v: o => badge(o.status) + (ocAtrasada(o) ? ' ' + badge('atrasada', 'Atrasada') : ''), s: o => o.status },
  ], lista, { ordem: 1, desc: true, linha: o => `class="clicavel" data-href="ocorrencias/${o.id}"`, vazio: 'Nenhuma ocorrência encontrada', vazioIc: 'ferramenta' })}</div>`;
};

// ================================================================ RESERVAS
const camposEspaco = () => [{ k: 'nome', l: 'Nome do espaço', req: true, full: true }, { k: 'abertura', l: 'Disponível a partir de', t: 'time', req: true }, { k: 'fechamento', l: 'Disponível até', t: 'time', req: true }, { k: 'valor', l: 'Valor da reserva (R$)', t: 'moeda', zero: true }, { k: 'capacidade', l: 'Capacidade (pessoas)', t: 'number', min: 1 }, { k: 'regras', l: 'Regras de utilização', t: 'textarea', full: true }, { k: 'ativo', l: 'Disponível para reservas', t: 'check' }];
ACOES.novoEspaco = () => formModal({ titulo: 'Cadastrar espaço', campos: camposEspaco(), valores: { abertura: '08:00', fechamento: '22:00', ativo: true }, salvar: async (v, rid) => { v.condoId = S.condoId; await api('POST', '/espacos', v, rid); await recarregar(); render(); toast('Espaço cadastrado.', 'ok'); } });
ACOES.editarEspaco = el => { const e = D.espMap[el.dataset.id]; formModal({ titulo: 'Editar espaço', campos: camposEspaco(), valores: e, salvar: async (v, rid) => { await api('PUT', '/espacos/' + e.id, v, rid); await recarregar(); render(); toast('Espaço atualizado.', 'ok'); } }); };
ACOES.excluirEspaco = async el => { if (!await confirmar({ titulo: 'Excluir espaço', texto: 'Espaços com reservas não podem ser excluídos — desative-os.', ok: 'Excluir', perigo: true })) return; executar(() => api('DELETE', '/espacos/' + el.dataset.id), 'Espaço excluído.'); };

ACOES.novaReserva = el => {
  const ativos = D.espacos.filter(e => e.ativo !== false);
  if (!ativos.length) return toast('Cadastre um espaço comum antes de criar reservas.', 'erro');
  if (!D.unidades.length) return toast('Cadastre as unidades antes de criar reservas.', 'erro');
  const aprova = pode('espacos');
  const m = formModal({
    titulo: 'Nova reserva', largura: 'largo',
    campos: [{ k: 'espacoId', l: 'Espaço', t: 'select', ops: ativos.map(e => [e.id, e.nome]), req: true }, { k: 'data', l: 'Data', t: 'date', req: true },
      { k: 'inicio', l: 'Início', t: 'time', req: true }, { k: 'fim', l: 'Fim', t: 'time', req: true },
      { k: 'unidadeId', l: 'Unidade', t: 'select', ops: D.unidades.map(u => [u.id, nomeU(u)]), req: true }, { k: 'moradorId', l: 'Morador', t: 'select', ops: [] },
      ...(aprova ? [{ k: 'aprovar', l: 'Aprovar imediatamente', t: 'check' }] : []), { k: 'obs', l: 'Observações', t: 'textarea', full: true }],
    valores: { data: (el && el.dataset.d) || hoje(), inicio: '14:00', fim: '18:00', aprovar: aprova, espacoId: ativos[0].id },
    extra: '<div class="aviso mt" id="rv-info"></div>',
    salvar: async (v, rid) => { v.status = v.aprovar ? 'aprovada' : 'solicitada'; delete v.aprovar; v.condoId = S.condoId; v.criadoEm = hoje(); await api('POST', '/reservas', v, rid); await recarregar(); render(); toast(v.status === 'aprovada' ? 'Reserva aprovada.' : 'Reserva registrada como solicitada.', 'ok'); },
  });
  const atual = () => {
    const e = D.espMap[$('#fc-espacoId', m).value]; const d = $('#fc-data', m).value;
    const mor = D.morPorU[$('#fc-unidadeId', m).value] || [];
    const ms = $('#fc-moradorId', m); const prev = ms.value;
    ms.innerHTML = '<option value="">Selecione…</option>' + mor.filter(x => x.status === 'Ativo').map(x => `<option value="${x.id}" ${x.id === prev ? 'selected' : ''}>${esc(x.nome)}</option>`).join('');
    if (!e) return;
    const ocup = D.reservas.filter(r => r.espacoId === e.id && r.data === d && ['aprovada', 'solicitada'].includes(r.status)).sort((a, b) => a.inicio.localeCompare(b.inicio));
    $('#rv-info', m).innerHTML = `${ic('info', 16)}<span><b>${esc(e.nome)}</b>: ${e.abertura}–${e.fechamento}${e.valor ? ' · ' + brl(e.valor) : ' · sem custo'}${e.regras ? ' · ' + esc(e.regras) : ''}<br>${ocup.length ? 'Já reservado em ' + dt(d) + ': ' + ocup.map(r => `${r.inicio}–${r.fim} (${r.status})`).join(', ') : 'Livre em ' + dt(d) + '.'}</span>`;
  };
  ['#fc-espacoId', '#fc-data', '#fc-unidadeId'].forEach(s => $(s, m).addEventListener('change', atual)); atual();
};
ACOES.statusReserva = async el => {
  const r = D.reservas.find(x => x.id === el.dataset.id); const st = el.dataset.s;
  if (['cancelada', 'rejeitada'].includes(st) && !await confirmar({ titulo: st === 'cancelada' ? 'Cancelar reserva' : 'Rejeitar solicitação', texto: `${esc((D.espMap[r.espacoId] || {}).nome || '')} em ${dt(r.data)}, ${r.inicio}–${r.fim}.`, ok: st === 'cancelada' ? 'Cancelar reserva' : 'Rejeitar', perigo: true })) return;
  executar(() => api('PUT', '/reservas/' + r.id, { status: st }), { aprovada: 'Reserva aprovada.', rejeitada: 'Solicitação rejeitada.', cancelada: 'Reserva cancelada.' }[st]);
};
ACOES.verReserva = el => {
  const r = D.reservas.find(x => x.id === el.dataset.id); const e = D.espMap[r.espacoId] || {}; const mor = D.mMap[r.moradorId];
  abrirModal({ titulo: e.nome || 'Reserva', sub: badge(r.status), largura: 'estreito', corpo: `<dl class="dl"><dt>Data</dt><dd>${dt(r.data)} · ${r.inicio}–${r.fim}</dd><dt>Unidade</dt><dd>${esc(nomeU(D.uMap[r.unidadeId]))}</dd><dt>Morador</dt><dd>${esc(mor ? mor.nome : '—')}</dd><dt>Valor</dt><dd>${e.valor ? brl(e.valor) : 'sem custo'}</dd><dt>Observações</dt><dd>${esc(r.obs || '—')}</dd></dl>`, rodape: acoesReserva(r) + '<button class="btn leve" data-act="fecharModal">Fechar</button>' });
};
const acoesReserva = r => {
  if (!pode('reservas') || ['cancelada', 'rejeitada'].includes(r.status)) return '';
  return `${r.status === 'solicitada' && pode('espacos') ? `<button class="btn verde peq" data-act="statusReserva" data-id="${r.id}" data-s="aprovada">Aprovar</button><button class="btn leve peq" data-act="statusReserva" data-id="${r.id}" data-s="rejeitada">Rejeitar</button>` : ''}<button class="btn fantasma peq" data-act="statusReserva" data-id="${r.id}" data-s="cancelada">Cancelar</button>`;
};
ACOES.calNav = el => { const modo = fv('rv-modo', 'mes'); const ref = fv('rv-ref', hoje()); const d = +el.dataset.d; S.f['rv-ref'] = d === 0 ? hoje() : modo === 'mes' ? Calc.addMeses(ref.slice(0, 7), d) + '-01' : Calc.addDias(ref, 7 * d); render(); };

function calendarioMes(ref, reservas) {
  const comp = ref.slice(0, 7); const [y, mo] = comp.split('-').map(Number);
  const primeiro = new Date(Date.UTC(y, mo - 1, 1)).getUTCDay();
  const ini = Calc.addDias(comp + '-01', -primeiro); const h = hoje();
  let html = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(d => `<div class="dsem">${d}</div>`).join('');
  for (let i = 0; i < 42; i++) {
    const d = Calc.addDias(ini, i); const rs = reservas.filter(r => r.data === d).sort((a, b) => a.inicio.localeCompare(b.inicio));
    html += `<div class="dia ${d.slice(0, 7) !== comp ? 'fora' : ''} ${d === h ? 'hoje' : ''}" ${pode('reservas') ? `data-act="novaReserva" data-d="${d}"` : ''}><div class="n">${+d.slice(8)}</div>${rs.slice(0, 3).map(r => `<span class="ev ${r.status}" data-act="verReserva" data-id="${r.id}" title="${esc((D.espMap[r.espacoId] || {}).nome)} ${r.inicio}–${r.fim}">${r.inicio} ${esc((D.espMap[r.espacoId] || {}).nome || '')}</span>`).join('')}${rs.length > 3 ? `<span class="ev mais">+${rs.length - 3}</span>` : ''}</div>`;
  }
  return `<div class="cal">${html}</div>`;
}
function calendarioSemana(ref, reservas) {
  const dow = new Date(Calc.parseISO(ref)).getUTCDay(); const ini = Calc.addDias(ref, -dow); const h = hoje();
  const horas = []; for (let i = 7; i <= 23; i++) horas.push(i);
  const dias = [0, 1, 2, 3, 4, 5, 6].map(i => Calc.addDias(ini, i));
  const min = t => { const [a, b] = t.split(':').map(Number); return a * 60 + b; };
  return `<div class="semana"><div class="cabd" style="border-left:0"></div>${dias.map(d => `<div class="cabd ${d === h ? 'hoje' : ''}">${['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][new Date(Calc.parseISO(d)).getUTCDay()]} ${d.slice(8)}/${d.slice(5, 7)}</div>`).join('')}
    <div>${horas.map(hh => `<div class="h">${hh}h</div>`).join('')}</div>
    ${dias.map(d => `<div class="col">${horas.map(() => '<div class="slot"></div>').join('')}${reservas.filter(r => r.data === d).map(r => { const top = (min(r.inicio) - 7 * 60) / 60 * 40; const alt = Math.max(18, (min(r.fim) - min(r.inicio)) / 60 * 40); return `<div class="bloco ${r.status}" style="top:${top}px;height:${alt}px" data-act="verReserva" data-id="${r.id}"><b>${r.inicio}–${r.fim}</b><br>${esc((D.espMap[r.espacoId] || {}).nome || '')} · ${esc(nomeU(D.uMap[r.unidadeId]))}</div>`; }).join('')}</div>`).join('')}</div>`;
}

PAGINAS.reservas = () => {
  const aba = fv('rv-aba', 'calendario'); const esp = fv('rv-esp');
  const ativas = D.reservas.filter(r => ['aprovada', 'solicitada'].includes(r.status) && (!esp || r.espacoId === esp));
  let corpo;
  if (aba === 'calendario') {
    const modo = fv('rv-modo', 'mes'); const ref = fv('rv-ref', hoje());
    const titulo = modo === 'mes' ? compLongo(ref.slice(0, 7)) : `Semana de ${dt(Calc.addDias(ref, -new Date(Calc.parseISO(ref)).getUTCDay()))}`;
    corpo = `<div class="card"><div class="filtros" style="justify-content:space-between"><div class="acoes"><button class="btn leve peq" data-act="calNav" data-d="-1">${ic('esq', 15)}</button><button class="btn leve peq" data-act="calNav" data-d="0">Hoje</button><button class="btn leve peq" data-act="calNav" data-d="1">${ic('dir', 15)}</button><b style="font-size:16px;margin-left:8px">${titulo}</b></div>
      <div class="acoes">${sel('rv-esp', [['', 'Todos os espaços'], ...D.espacos.map(e => [e.id, e.nome])], '', 'Espaço')}${segmentado('rv-modo', [['mes', 'Mensal'], ['semana', 'Semanal']], 'mes')}</div></div>
      ${D.espacos.length ? (modo === 'mes' ? calendarioMes(ref, ativas) : calendarioSemana(ref, ativas)) : estadoVazio('Nenhum espaço cadastrado', 'Cadastre os espaços comuns na aba Espaços.', 'calendario')}
      <div class="legenda mt"><span><i style="background:var(--azul)"></i>Aprovada</span><span><i style="background:var(--laranja)"></i>Solicitada</span><span>Clique em um dia para criar uma reserva.</span></div></div>`;
  } else if (aba === 'lista') {
    const st = fv('rv-st', 'futuras');
    const lista = D.reservas.filter(r => (!esp || r.espacoId === esp) && (st === 'todas' || (st === 'futuras' ? r.data >= hoje() && ['aprovada', 'solicitada'].includes(r.status) : r.status === st)));
    corpo = `<div class="card"><div class="filtros">${sel('rv-st', [['futuras', 'Próximas'], ['solicitada', 'Solicitadas'], ['aprovada', 'Aprovadas'], ['rejeitada', 'Rejeitadas'], ['cancelada', 'Canceladas'], ['todas', 'Todas']], 'futuras', 'Status')}${sel('rv-esp', [['', 'Todos os espaços'], ...D.espacos.map(e => [e.id, e.nome])], '', 'Espaço')}</div>
      ${tabela('rv', [{ l: 'Data', v: r => `<b>${dt(r.data)}</b><div class="muted peq">${r.inicio}–${r.fim}</div>`, s: r => r.data + r.inicio }, { l: 'Espaço', v: r => esc((D.espMap[r.espacoId] || {}).nome || '—'), s: r => (D.espMap[r.espacoId] || {}).nome || '' }, { l: 'Unidade', v: r => esc(nomeU(D.uMap[r.unidadeId])) }, { l: 'Morador', v: r => esc((D.mMap[r.moradorId] || {}).nome || '—') }, { l: 'Status', v: r => badge(r.status), s: r => r.status }, { l: '', c: 'dir', v: r => `<div class="linha-acoes">${acoesReserva(r)}</div>` }], lista, { ordem: 0, vazio: 'Nenhuma reserva encontrada', vazioIc: 'calendario' })}</div>`;
  } else if (aba === 'historico') {
    // histórico de utilização: reservas aprovadas já realizadas, por espaço
    const de = fv('rv-hde', Calc.addMeses(mesAtual(), -11)), ate = fv('rv-hate', mesAtual());
    const usadas = D.reservas.filter(r => r.status === 'aprovada' && r.data < hoje() && r.data.slice(0, 7) >= de && r.data.slice(0, 7) <= ate && (!esp || r.espacoId === esp));
    const todas = D.reservas.filter(r => r.data.slice(0, 7) >= de && r.data.slice(0, 7) <= ate && (!esp || r.espacoId === esp));
    const hrs = r => { const m = t => +t.slice(0, 2) * 60 + +t.slice(3, 5); return (m(r.fim) - m(r.inicio)) / 60; };
    corpo = `<div class="card"><div class="filtros"><label class="muted peq">De <input type="month" data-f="rv-hde" value="${de}"></label><label class="muted peq">até <input type="month" data-f="rv-hate" value="${ate}"></label>${sel('rv-esp', [['', 'Todos os espaços'], ...D.espacos.map(e => [e.id, e.nome])], '', 'Espaço')}</div>
      <div class="tabela-wrap"><table><thead><tr><th>Espaço</th><th class="dir">Utilizações</th><th class="dir">Horas de uso</th><th class="dir">Canceladas</th><th class="dir">Rejeitadas</th><th class="dir">Unidades diferentes</th>${podeLer('receitas') ? '<th class="dir">Valor das reservas</th>' : ''}</tr></thead><tbody>
      ${D.espacos.filter(e => !esp || e.id === esp).map(e => { const u = usadas.filter(r => r.espacoId === e.id); const t = todas.filter(r => r.espacoId === e.id); return `<tr><td><b>${esc(e.nome)}</b></td><td class="dir">${u.length}</td><td class="dir">${soma(u, hrs).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}</td><td class="dir">${t.filter(r => r.status === 'cancelada').length}</td><td class="dir">${t.filter(r => r.status === 'rejeitada').length}</td><td class="dir">${new Set(u.map(r => r.unidadeId)).size}</td>${podeLer('receitas') ? `<td class="dir num">${brl(u.length * (e.valor || 0))}</td>` : ''}</tr>`; }).join('') || `<tr><td colspan="7">${estadoVazio('Nenhum espaço', '', 'calendario')}</td></tr>`}
      </tbody></table></div>
      <h3 class="mt" style="font-size:15px">Utilizações no período</h3>
      ${tabela('rvh', [{ l: 'Data', v: r => `${dt(r.data)} <span class="muted peq">${r.inicio}–${r.fim}</span>`, s: r => r.data + r.inicio }, { l: 'Espaço', v: r => esc((D.espMap[r.espacoId] || {}).nome || '—') }, { l: 'Unidade', v: r => esc(nomeU(D.uMap[r.unidadeId])) }, { l: 'Registrada por', v: r => esc(r.criadoPor || '—') }], usadas, { ordem: 0, desc: true, vazio: 'Nenhuma utilização no período', vazioIc: 'calendario' })}</div>`;
  } else {
    corpo = `<div class="card"><div class="card-cab"><h3>Espaços comuns</h3>${pode('espacos') ? `<button class="btn peq" data-act="novoEspaco">${ic('mais', 14)} Novo espaço</button>` : ''}</div>
      ${tabela('esp', [{ l: 'Espaço', v: e => `<b class="forte">${esc(e.nome)}</b><div class="muted peq">${esc(e.regras || '')}</div>` }, { l: 'Horário', v: e => `${e.abertura}–${e.fechamento}` }, { l: 'Capacidade', c: 'dir', v: e => e.capacidade || '—' }, { l: 'Valor', c: 'dir', v: e => e.valor ? brl(e.valor) : 'Sem custo' }, { l: 'Status', v: e => badge(e.ativo !== false ? 'Ativo' : 'Inativo') }, { l: '', c: 'dir', v: e => pode('espacos') ? `<div class="linha-acoes"><button class="btn fantasma peq" data-act="editarEspaco" data-id="${e.id}">${ic('editar', 15)}</button><button class="btn fantasma peq" data-act="excluirEspaco" data-id="${e.id}">${ic('lixo', 15)}</button></div>` : '' }], D.espacos, { semPaginacao: true, vazio: 'Nenhum espaço cadastrado', vazioSub: 'Ex.: salão de festas, churrasqueira, quadra, espaço gourmet, sala de reuniões.', vazioIc: 'calendario' })}</div>`;
  }
  const solic = D.reservas.filter(r => r.status === 'solicitada' && r.data >= hoje()).length;
  return `${cabecalho('Operação', 'Reservas', 'Registro interno de reservas dos espaços comuns pela administração, sem conflitos de horário.', pode('reservas') ? `<button class="btn" data-act="novaReserva">${ic('mais', 16)} Nova reserva</button>` : '')}
  ${solic && pode('espacos') ? `<div class="aviso laranja" style="margin-bottom:16px">${ic('calendario', 16)}<span>${solic} solicitação(ões) aguardando aprovação. <a href="#" data-act="aba" data-g="rv-aba" data-v="lista">Ver solicitações</a></span></div>` : ''}
  ${abas('rv-aba', [['calendario', 'Calendário'], ['lista', 'Lista'], ['historico', 'Histórico de utilização'], ['espacos', 'Espaços']], 'calendario')}${corpo}`;
};

// ================================================================ NOTIFICAÇÕES
ACOES.lerNot = el => executar(() => api('POST', '/notificacoes/lidas', el.dataset.desmarcar ? { desmarcar: [el.dataset.k] } : { chaves: [el.dataset.k] }));
ACOES.lerTodas = () => executar(() => api('POST', '/notificacoes/lidas', { chaves: notificacoes().map(n => n.chave) }), 'Todas marcadas como lidas.');
const camposAviso = () => [{ k: 'tipo', l: 'Tipo', t: 'select', ops: ['Assembleia', 'Manutenção', 'Contrato', 'Administrativo'], req: true, vazio: false }, { k: 'data', l: 'Data', t: 'date', req: true }, { k: 'titulo', l: 'Título', req: true, full: true }, { k: 'descricao', l: 'Descrição', t: 'textarea', full: true }];
ACOES.novoAviso = () => formModal({ titulo: 'Novo aviso', campos: camposAviso(), valores: { tipo: 'Administrativo', data: hoje() }, salvar: async (v, rid) => { v.condoId = S.condoId; await api('POST', '/avisos', v, rid); await recarregar(); render(); toast('Aviso registrado no sistema.', 'ok'); } });
ACOES.editarAviso = el => { const a = D.avisos.find(x => x.id === el.dataset.id); formModal({ titulo: 'Editar aviso', campos: camposAviso(), valores: a, salvar: async (v, rid) => { await api('PUT', '/avisos/' + a.id, v, rid); await recarregar(); render(); toast('Aviso atualizado.', 'ok'); } }); };
ACOES.excluirAviso = async el => { if (!await confirmar({ titulo: 'Excluir aviso', texto: 'Excluir este aviso?', ok: 'Excluir', perigo: true })) return; executar(() => api('DELETE', '/avisos/' + el.dataset.id), 'Aviso excluído.'); };

PAGINAS.notificacoes = () => {
  const cat = fv('nt-cat'), so = fv('nt-so', 'todas'); const lidas = new Set(S.d.lidas || []);
  const todas = notificacoes();
  const lista = todas.filter(n => (!cat || n.cat === cat) && (so === 'todas' || !lidas.has(n.chave)));
  const naoLidas = todas.filter(n => !lidas.has(n.chave)).length;
  return `${cabecalho('Comunicação', 'Notificações', 'Alertas gerados automaticamente a partir dos registros do sistema.', naoLidas ? `<button class="btn leve" data-act="lerTodas">${ic('check', 16)} Marcar todas como lidas</button>` : '')}
  <div class="aviso" style="margin-bottom:16px">${ic('info', 16)}<span>Estas notificações são <b>geradas e exibidas dentro do SISCON</b> para a equipe. Nada é entregue a moradores por e-mail, WhatsApp ou app enquanto as integrações não forem configuradas.</span></div>
  <div class="grade g-2-1"><div class="card"><div class="filtros">${sel('nt-cat', [['', 'Todas as categorias'], ...Object.entries(CAT_NOT)], '', 'Categoria')}${segmentado('nt-so', [['todas', 'Todas'], ['naolidas', `Não lidas (${naoLidas})`]], 'todas')}</div>
    ${lista.length ? `<div class="alertas">${lista.map(n => { const l = lidas.has(n.chave); return `<div class="alerta ${l ? 'lida' : ''}" style="cursor:default"><div class="ic ${n.nivel}">${ic(n.ic, 17)}</div><div style="flex:1"><b>${esc(n.titulo)}</b><small>${esc(CAT_NOT[n.cat])} · ${esc(n.texto)}</small></div><div class="acoes"><a class="btn fantasma peq" href="#/${n.link}">Abrir</a><button class="btn fantasma peq" data-act="lerNot" data-k="${esc(n.chave)}" ${l ? 'data-desmarcar="1"' : ''}>${l ? 'Marcar não lida' : 'Marcar lida'}</button></div></div>`; }).join('')}</div>` : estadoVazio('Nenhuma notificação', 'Os alertas aparecem conforme houver vencimentos, ocorrências, reservas e avisos.', 'sino')}</div>
  <div class="card"><div class="card-cab"><div><h3>Avisos administrativos</h3><p>Assembleias, manutenções e contratos</p></div>${pode('avisos') ? `<button class="btn peq" data-act="novoAviso">${ic('mais', 14)} Novo</button>` : ''}</div>
    ${D.avisos.length ? `<div class="alertas">${D.avisos.slice().sort((a, b) => b.data.localeCompare(a.data)).map(a => `<div class="alerta" style="cursor:default"><div class="ic">${ic(a.tipo === 'Manutenção' ? 'ferramenta' : a.tipo === 'Assembleia' ? 'pessoas' : a.tipo === 'Contrato' ? 'escudo' : 'info', 16)}</div><div style="flex:1"><b>${esc(a.titulo)}</b><small>${esc(a.tipo)} · ${dt(a.data)}${a.descricao ? ' · ' + esc(a.descricao) : ''}</small></div>${pode('avisos') ? `<div class="acoes"><button class="btn fantasma peq" data-act="editarAviso" data-id="${a.id}">${ic('editar', 14)}</button><button class="btn fantasma peq" data-act="excluirAviso" data-id="${a.id}">${ic('lixo', 14)}</button></div>` : ''}</div>`).join('')}</div>` : estadoVazio('Nenhum aviso', 'Cadastre assembleias, manutenções programadas e vencimentos de contratos.', 'info')}</div></div>`;
};
