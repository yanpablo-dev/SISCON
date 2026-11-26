/* SISCON — Plano de contas: estrutura hierárquica de receitas e despesas, vinculada às categorias dos lançamentos */
'use strict';

/* ordena códigos 1, 1.1, 1.1.01, 1.2, 2 … numericamente, segmento a segmento */
const cmpCodigo = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { if (x[i] == null) return -1; if (y[i] == null) return 1; if (x[i] !== y[i]) return x[i] - y[i]; } return 0; };
const nivelPc = c => c.codigo.split('.').length;
const paiPc = codigo => codigo.includes('.') ? codigo.slice(0, codigo.lastIndexOf('.')) : '';
const contasPc = () => D.planoContas.slice().sort((a, b) => cmpCodigo(a.codigo, b.codigo));
const filhasPc = c => D.planoContas.filter(x => x.codigo.startsWith(c.codigo + '.'));
const anoPc = () => +fv('pc-ano', hoje().slice(0, 4));
const catsTipo = tipo => tipo === 'despesa' ? catDespesa() : catReceita();

/* próximo código livre abaixo de uma conta-pai (ou no primeiro nível) */
function proximoCodigoPc(pai) {
  const irmas = D.planoContas.filter(c => paiPc(c.codigo) === pai).map(c => +c.codigo.split('.').pop());
  const n = (irmas.length ? Math.max(...irmas) : 0) + 1;
  if (!pai) return String(n);
  return pai + '.' + (pai.split('.').length >= 2 ? String(n).padStart(2, '0') : String(n));
}

/* realizado e orçado no ano, por conta analítica (pela categoria vinculada), somados nas sintéticas */
function valoresPc(ano) {
  const real = {}, orc = {};
  const comps = new Set(MESES.map((_, i) => ano + '-' + String(i + 1).padStart(2, '0')));
  const somaCat = (tipo, cat) => {
    const l = tipo === 'despesa' ? D.despesas.filter(x => x.status !== 'cancelada') : D.receitas.filter(r => r.status === 'recebida');
    return soma(l.filter(x => x.categoria === cat && comps.has(x.competencia)), x => x.valor);
  };
  const orcCat = (tipo, cat) => { const o = D.orcamento.find(x => x.ano === ano && x.tipo === tipo && x.categoria === cat); return o ? soma(o.valores) : 0; };
  D.planoContas.filter(c => c.natureza === 'analitica' && c.categoria).forEach(c => {
    const r = somaCat(c.tipo, c.categoria), o = orcCat(c.tipo, c.categoria);
    // soma na própria conta e em todas as contas acima dela
    let cod = c.codigo;
    while (cod) { real[cod] = (real[cod] || 0) + r; orc[cod] = (orc[cod] || 0) + o; cod = paiPc(cod); }
  });
  return { real, orc };
}

/* categorias usadas (configuradas ou lançadas) que ainda não têm conta analítica vinculada */
function categoriasSemContaPc() {
  const out = [];
  ['receita', 'despesa'].forEach(tipo => {
    const usadas = new Set(catsTipo(tipo).concat((tipo === 'despesa' ? D.despesas : D.receitas).filter(x => x.status !== 'cancelada').map(x => x.categoria)).filter(Boolean));
    const vinc = new Set(D.planoContas.filter(c => c.tipo === tipo && c.categoria).map(c => c.categoria));
    usadas.forEach(cat => { if (!vinc.has(cat)) out.push({ tipo, cat }); });
  });
  return out;
}

const camposPc = (valores = {}) => [
  { k: 'codigo', l: 'Código', req: true, ph: 'Ex.: 2.1.01', ajuda: 'Números separados por ponto. A conta-pai (ex.: 2.1) precisa existir.', validar: x => /^\d{1,4}(\.\d{1,4}){0,5}$/.test(x) ? '' : 'Use números separados por ponto, ex.: 2.1.01.' },
  { k: 'nome', l: 'Nome da conta', req: true, ph: 'Ex.: Energia elétrica' },
  { k: 'tipo', l: 'Tipo', t: 'select', ops: [['receita', 'Receita'], ['despesa', 'Despesa']], vazio: false, req: true },
  { k: 'natureza', l: 'Natureza', t: 'select', ops: [['sintetica', 'Sintética — agrupa outras contas'], ['analitica', 'Analítica — recebe lançamentos']], vazio: false, req: true },
  {
    k: 'categoria', l: 'Categoria dos lançamentos', t: 'select', vazio: 'Nenhuma', full: true,
    ops: [...new Set(catReceita().concat(catDespesa(), valores.categoria ? [valores.categoria] : []))],
    ajuda: 'Somente contas analíticas. Os lançamentos desta categoria passam a somar nesta conta.',
    validar: (x, v) => {
      if (!x) return '';
      if (v.natureza !== 'analitica') return 'Contas sintéticas não recebem categoria.';
      if (!catsTipo(v.tipo).includes(x) && x !== valores.categoria) return `“${x}” não é uma categoria de ${v.tipo}.`;
      return '';
    },
  },
  { k: 'ativo', l: 'Conta ativa', t: 'check', full: true },
];
const salvarPc = id => async (v, rid) => {
  v.codigo = v.codigo.trim();
  if (id) await api('PUT', '/planoContas/' + id, v, rid); else { v.condoId = S.condoId; await api('POST', '/planoContas', v, rid); }
  await recarregar(); render(); toast(id ? 'Conta atualizada.' : 'Conta cadastrada.', 'ok');
};
ACOES.novaContaPc = el => {
  const pai = el.dataset.pai || '';
  const p = pai ? D.planoContas.find(c => c.codigo === pai) : null;
  const v = { codigo: proximoCodigoPc(pai), tipo: p ? p.tipo : (el.dataset.tipo || 'despesa'), natureza: p && nivelPc(p) >= 2 ? 'analitica' : 'sintetica', categoria: el.dataset.cat || '', ativo: true };
  if (el.dataset.cat) { v.natureza = 'analitica'; v.nome = el.dataset.cat; }
  formModal({ titulo: p ? 'Nova subconta de ' + p.codigo + ' · ' + p.nome : 'Nova conta', sub: 'Plano de contas de ' + D.condo.nome, campos: camposPc(v), valores: v, salvar: salvarPc() });
};
ACOES.editarContaPc = el => {
  const c = D.planoContas.find(x => x.id === el.dataset.id);
  formModal({ titulo: 'Editar conta ' + c.codigo, campos: camposPc(c), valores: c, salvar: salvarPc(c.id) });
};
ACOES.excluirContaPc = async el => {
  const c = D.planoContas.find(x => x.id === el.dataset.id);
  if (filhasPc(c).length) return toast('Exclua primeiro as subcontas de ' + c.codigo + '.', 'erro');
  if (!await confirmar({ titulo: 'Excluir conta', texto: `Excluir a conta <b>${esc(c.codigo)} · ${esc(c.nome)}</b>? Os lançamentos não são alterados; apenas deixam de somar nesta conta.`, ok: 'Excluir', perigo: true })) return;
  executar(() => api('DELETE', '/planoContas/' + c.id), 'Conta excluída.').catch(() => { });
};
ACOES.pcRecolher = el => { const s = S.ui.pcFechadas || (S.ui.pcFechadas = {}); s[el.dataset.c] = !s[el.dataset.c]; render(); };
ACOES.pcAno = el => { S.f['pc-ano'] = String(anoPc() + +el.dataset.d); render(); };

/* modelo padrão para condomínios — liga as contas analíticas às categorias que existem neste condomínio */
function modeloPc() {
  const S_ = (codigo, nome, tipo) => ({ codigo, nome, tipo, natureza: 'sintetica' });
  const A = (codigo, nome, tipo, cat) => ({ codigo, nome, tipo, natureza: 'analitica', categoria: catsTipo(tipo).includes(cat) ? cat : '' });
  const R = 'receita', Dp = 'despesa';
  const base = [
    S_('1', 'Receitas', R),
    S_('1.1', 'Receitas ordinárias', R), A('1.1.01', 'Taxas condominiais', R, 'Taxas condominiais'), A('1.1.02', 'Multas e juros', R, 'Multas e juros'),
    S_('1.2', 'Outras receitas', R), A('1.2.01', 'Aluguel de áreas comuns', R, 'Aluguel de áreas comuns'), A('1.2.02', 'Rendimentos financeiros', R, 'Rendimentos'), A('1.2.03', 'Receitas extras', R, 'Receitas extras'), A('1.2.99', 'Outras receitas', R, 'Outros'),
    S_('2', 'Despesas', Dp),
    S_('2.1', 'Pessoal', Dp), A('2.1.01', 'Pessoal e encargos', Dp, 'Pessoal e encargos'),
    S_('2.2', 'Consumo e operação', Dp), A('2.2.01', 'Água e energia', Dp, 'Água e energia'), A('2.2.02', 'Limpeza', Dp, 'Limpeza'), A('2.2.03', 'Segurança', Dp, 'Segurança'),
    S_('2.3', 'Manutenção e conservação', Dp), A('2.3.01', 'Manutenção predial', Dp, 'Manutenção'), A('2.3.02', 'Elevadores', Dp, 'Elevadores'), A('2.3.03', 'Obras e benfeitorias', Dp, 'Obras'),
    S_('2.4', 'Administrativas', Dp), A('2.4.01', 'Administração', Dp, 'Administração'), A('2.4.02', 'Seguros', Dp, 'Seguros'), A('2.4.99', 'Outras despesas', Dp, 'Outros'),
  ];
  // categorias personalizadas do condomínio que o modelo não cobre entram como contas extras
  const usadas = new Set(base.filter(c => c.categoria).map(c => c.tipo + '|' + c.categoria));
  let nr = 4, nd = 3;
  catReceita().forEach(cat => { if (!usadas.has(R + '|' + cat)) base.push(A('1.2.' + String(nr++).padStart(2, '0'), cat, R, cat)); });
  catDespesa().forEach(cat => { if (!usadas.has(Dp + '|' + cat)) base.push(A('2.4.' + String(nd++).padStart(2, '0'), cat, Dp, cat)); });
  return base;
}
ACOES.pcModelo = async el => {
  if (!await confirmar({ titulo: 'Carregar plano de contas padrão', texto: 'Cria a estrutura padrão para condomínios (receitas ordinárias, outras receitas, pessoal, consumo, manutenção e administrativas), já vinculada às categorias deste condomínio. Depois você pode editar, incluir ou excluir contas.', ok: 'Carregar modelo' })) return;
  executar(() => api('POST', '/planoContas/modelo', { condoId: S.condoId, contas: modeloPc() }), 'Plano de contas padrão carregado.', el).catch(() => { });
};
ACOES.pcExportar = () => {
  const ano = anoPc(), { real, orc } = valoresPc(ano);
  baixarXLS('plano-de-contas-' + ano, [{ titulo: `Plano de contas · ${D.condo.nome}`, cab: ['Código', 'Conta', 'Tipo', 'Natureza', 'Categoria vinculada', 'Situação', `Orçado ${ano}`, `Realizado ${ano}`], linhas: contasPc().map(c => [c.codigo, c.nome, c.tipo === 'receita' ? 'Receita' : 'Despesa', c.natureza === 'sintetica' ? 'Sintética' : 'Analítica', c.categoria || '', c.ativo === false ? 'Inativa' : 'Ativa', (orc[c.codigo] || 0) / 100, (real[c.codigo] || 0) / 100]) }]);
};

PAGINAS.planocontas = () => {
  const ed = pode('planoContas'), ano = anoPc(), tipo = fv('pc-tipo', 'todas'), q = String(fv('pc-q', '')).trim().toLowerCase();
  const todas = contasPc();
  const { real, orc } = valoresPc(ano);
  const sem = categoriasSemContaPc();
  const nAnal = todas.filter(c => c.natureza === 'analitica').length;
  const fech = S.ui.pcFechadas || {};
  const escondida = c => { let p = paiPc(c.codigo); while (p) { if (fech[p]) return true; p = paiPc(p); } return false; };
  let linhas = todas.filter(c => tipo === 'todas' || c.tipo === tipo);
  if (q) linhas = linhas.filter(c => (c.codigo + ' ' + c.nome + ' ' + (c.categoria || '')).toLowerCase().includes(q));
  else linhas = linhas.filter(c => !escondida(c));
  const raiz = t => soma(todas.filter(c => c.tipo === t && !paiPc(c.codigo)), c => real[c.codigo] || 0);

  const acoesCab = `<div class="acoes"><button class="btn leve peq" data-act="pcAno" data-d="-1" aria-label="Ano anterior">${ic('esq', 15)}</button><b style="font-size:16px;padding:0 6px">${ano}</b><button class="btn leve peq" data-act="pcAno" data-d="1" aria-label="Próximo ano">${ic('dir', 15)}</button></div>
    ${todas.length ? `<button class="btn leve" data-act="pcExportar">${ic('baixar', 15)} Excel</button>` : ''}${ed ? `<button class="btn" data-act="novaContaPc">${ic('mais', 15)} Nova conta</button>` : ''}`;
  const cab = cabecalho('Módulo financeiro', 'Plano de contas', 'Estrutura de receitas e despesas do condomínio, com os valores realizados de cada conta.', acoesCab);

  if (!todas.length) return cab + `<div class="card">${estadoVazio('Nenhuma conta cadastrada', 'Comece pelo modelo padrão para condomínios — já ligado às categorias usadas nos lançamentos — ou cadastre as contas uma a uma.', 'lista',
    ed ? `<button class="btn" data-act="pcModelo">${ic('copiar', 15)} Carregar modelo padrão</button> <button class="btn leve" data-act="novaContaPc">${ic('mais', 15)} Cadastrar manualmente</button>` : '')}</div>`;

  const tR = raiz('receita'), tD = raiz('despesa');
  const kpis = `<div class="grade g4">
    <div class="card kpi"><div class="rotulo"><span class="ico">${ic('lista', 16)}</span>Contas cadastradas</div><div class="valor num">${todas.length}</div><div class="sub">${nAnal} analítica(s) · ${todas.length - nAnal} sintética(s)</div></div>
    <div class="card kpi"><div class="rotulo"><span class="ico verde">${ic('tendencia', 16)}</span>Receitas realizadas</div><div class="valor num">${brl(tR)}</div><div class="sub">recebidas em ${ano} (competência)</div></div>
    <div class="card kpi"><div class="rotulo"><span class="ico laranja">${ic('setas', 16)}</span>Despesas realizadas</div><div class="valor num">${brl(tD)}</div><div class="sub">lançadas em ${ano} (competência)</div></div>
    <div class="card kpi"><div class="rotulo"><span class="ico ${sem.length ? 'vermelho' : 'verde'}">${ic('alerta', 16)}</span>Categorias sem conta</div><div class="valor num">${sem.length}</div><div class="sub">${sem.length ? 'não entram no plano' : 'todas classificadas'}</div></div>
  </div>`;

  const aviso = sem.length ? `<div class="aviso laranja mt">${ic('info', 16)}<span>${sem.length} categoria(s) sem conta analítica vinculada — os lançamentos delas não somam no plano: ${sem.map(s => ed
    ? `<a href="#" data-act="novaContaPc" data-tipo="${s.tipo}" data-pai="${esc(paiSugeridoPc(s.tipo))}" data-cat="${esc(s.cat)}" title="Criar conta para esta categoria">${esc(s.cat)}</a> <span class="muted peq">(${s.tipo})</span>`
    : `<b>${esc(s.cat)}</b> <span class="muted peq">(${s.tipo})</span>`).join(', ')}.</span></div>` : '';

  const temFilhas = new Set(todas.map(c => paiPc(c.codigo)).filter(Boolean));
  const linhaHtml = c => {
    const n = nivelPc(c), sint = c.natureza === 'sintetica', r = real[c.codigo] || 0, o = orc[c.codigo] || 0;
    const pctExec = o ? r / o * 100 : null;
    const corExec = pctExec == null ? '' : c.tipo === 'despesa' ? (pctExec > 110 ? 'vermelho-t' : pctExec > 100 ? 'laranja-t' : '') : (pctExec < 90 ? 'laranja-t' : 'verde-t');
    const seta = !q && temFilhas.has(c.codigo) ? `<button class="btn fantasma peq" data-act="pcRecolher" data-c="${esc(c.codigo)}" aria-label="${fech[c.codigo] ? 'Expandir' : 'Recolher'}" style="padding:2px 4px;margin-right:2px">${ic(fech[c.codigo] ? 'dir' : 'baixo', 13)}</button>` : `<span style="display:inline-block;width:${q ? 0 : 26}px"></span>`;
    return `<tr${c.ativo === false ? ' style="opacity:.55"' : ''}>
      <td class="num" style="white-space:nowrap;${sint ? 'font-weight:700' : ''}">${esc(c.codigo)}</td>
      <td style="padding-left:${q ? 12 : 12 + (n - 1) * 22}px;white-space:nowrap">${seta}${sint ? `<b${n === 1 ? ' style="text-transform:uppercase;letter-spacing:.03em"' : ''}>${esc(c.nome)}</b>` : esc(c.nome)}${c.ativo === false ? ' <span class="badge cinza semponto">inativa</span>' : ''}</td>
      <td>${sint ? '<span class="muted peq">—</span>' : c.categoria ? esc(c.categoria) : '<span class="badge laranja semponto">sem categoria</span>'}</td>
      <td class="dir num">${o ? brl(o) : '<span class="muted">—</span>'}</td>
      <td class="dir num ${sint ? 'forte' : ''}">${brl(r)}</td>
      <td class="dir ${corExec}">${pctExec == null ? '<span class="muted">—</span>' : pct(pctExec, 0)}</td>
      ${ed ? `<td class="dir"><div class="linha-acoes">${sint ? `<button class="btn fantasma peq" data-act="novaContaPc" data-pai="${esc(c.codigo)}" title="Nova subconta">${ic('mais', 15)}</button>` : ''}<button class="btn fantasma peq" data-act="editarContaPc" data-id="${c.id}" title="Editar">${ic('editar', 15)}</button><button class="btn fantasma peq" data-act="excluirContaPc" data-id="${c.id}" title="Excluir">${ic('lixo', 15)}</button></div></td>` : ''}
    </tr>`;
  };

  return `${cab}${kpis}${aviso}
  <div class="card mt">
    <div class="filtros"><input type="search" data-f="pc-q" placeholder="Buscar por código, conta ou categoria" value="${esc(fv('pc-q', ''))}">${segmentado('pc-tipo', [['todas', 'Todas'], ['receita', 'Receitas'], ['despesa', 'Despesas']], 'todas')}</div>
    ${linhas.length ? `<div class="tabela-wrap"><table><thead><tr><th style="width:90px">Código</th><th>Conta</th><th>Categoria vinculada</th><th class="dir">Orçado ${ano}</th><th class="dir">Realizado ${ano}</th><th class="dir">Execução</th>${ed ? '<th></th>' : ''}</tr></thead>
      <tbody>${linhas.map(linhaHtml).join('')}</tbody></table></div>
      <p class="muted peq">Contas analíticas somam os lançamentos da categoria vinculada; contas sintéticas somam as subcontas. Despesas: lançadas e não canceladas · receitas: recebidas · pela competência. O orçado vem do Orçamento anual.</p>`
      : estadoVazio('Nenhuma conta encontrada', 'Ajuste a busca ou o filtro de tipo.', 'busca')}
  </div>`;
};
/* conta-pai sugerida ao criar conta para uma categoria solta: o último grupo sintético de 2º nível do tipo */
function paiSugeridoPc(tipo) {
  const g = contasPc().filter(c => c.tipo === tipo && c.natureza === 'sintetica');
  const n2 = g.filter(c => nivelPc(c) === 2);
  return (n2.length ? n2[n2.length - 1] : g[g.length - 1] || {}).codigo || '';
}
