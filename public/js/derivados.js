/* SISCON — indicadores calculados a partir dos registros (nenhum número é fixo) */
'use strict';

const CAT_DESPESA = ['Pessoal e encargos', 'Água e energia', 'Manutenção', 'Seguros', 'Administração', 'Limpeza', 'Segurança', 'Elevadores', 'Obras', 'Outros'];
const CAT_RECEITA = ['Taxas condominiais', 'Multas e juros', 'Aluguel de áreas comuns', 'Rendimentos', 'Receitas extras', 'Outros'];
const catDespesa = () => (D.condo && D.condo.categoriasDespesa) || CAT_DESPESA;
const catReceita = () => (D.condo && D.condo.categoriasReceita) || CAT_RECEITA;
const COR = { azul: '#1769FF', azul2: '#8DB8FF', verde: '#10B981', laranja: '#F59E0B', vermelho: '#EF4444', escuro: '#07152E', ciano: '#22D3EE', violeta: '#8B5CF6' };
/* sequência para gráficos por categoria (tons de azul primeiro, depois acentos discretos) */
const COR_SERIE = ['#1769FF', '#3987FF', '#22D3EE', '#8DB8FF', '#10B981', '#8B5CF6', '#F59E0B', '#F472B6', '#5B7FC7', '#94A3B8'];

function derivar() {
  const d = S.d, cid = S.condoId;
  const f = c => (d[c] || []).filter(x => x.condoId === cid);
  const condo = d.condominios.find(c => c.id === cid) || null;
  D = { condo, cfg: (condo && condo.config) || {} };
  ['unidades', 'moradores', 'cobrancas', 'receitas', 'despesas', 'contas', 'extrato', 'ocorrencias', 'espacos', 'reservas', 'avisos', 'contatos', 'documentos',
    'fornecedores', 'contratos', 'cotacoes', 'equipamentos', 'planos', 'ordens', 'orcamento', 'planoContas'].forEach(c => { D[c] = f(c); });
  D.fornMap = Object.fromEntries(D.fornecedores.map(x => [x.id, x])); D.eqMap = Object.fromEntries(D.equipamentos.map(x => [x.id, x]));
  D.atividades = (d.atividades || []).filter(a => !a.condoId || a.condoId === cid);
  D.unidades.sort((a, b) => (a.bloco || '').localeCompare(b.bloco || '') || (parseInt(a.numero) || 0) - (parseInt(b.numero) || 0) || String(a.numero).localeCompare(String(b.numero)));
  const idx = arr => Object.fromEntries(arr.map(x => [x.id, x]));
  D.uMap = idx(D.unidades); D.mMap = idx(D.moradores); D.contaMap = idx(D.contas); D.espMap = idx(D.espacos);
  D.morPorU = {}; D.moradores.forEach(m => (D.morPorU[m.unidadeId] = D.morPorU[m.unidadeId] || []).push(m));
  D.sit = {}; const h = hoje();
  D.cobrancas.forEach(c => { D.sit[c.id] = Calc.situacao(c, D.cfg, h); });
}
const responsavelU = u => { const ms = D.morPorU[u.id] || []; return ms.find(m => m.responsavel && m.status === 'Ativo') || ms.find(m => m.status === 'Ativo') || ms[0] || null; };

// ---------------------------------------------------------------- caixa
/* Saldo em caixa = saldos iniciais das contas + receitas RECEBIDAS − despesas PAGAS (até a data) */
function saldoCaixa(ate, contaId) {
  const contas = D.contas.filter(c => !contaId || c.id === contaId);
  const ids = new Set(contas.map(c => c.id));
  return soma(contas, c => c.saldoInicial)
    + soma(D.receitas.filter(r => r.status === 'recebida' && ids.has(r.contaId) && (!ate || r.recebimento <= ate)), r => r.valor)
    - soma(D.despesas.filter(x => x.status === 'paga' && ids.has(x.contaId) && (!ate || x.pagamento <= ate)), x => x.valor);
}
const fimMes = comp => { const [y, m] = comp.split('-').map(Number); return comp + '-' + String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0'); };

function kpis() {
  const h = hoje();
  const saldo = saldoCaixa();
  const saldoAnt = saldoCaixa(fimMes(Calc.addMeses(mesAtual(), -1)));
  const abertas = D.cobrancas.filter(c => { const s = D.sit[c.id]; return s.saldo > 0 && !['cancelada', 'rascunho'].includes(s.status); });
  const pend = D.despesas.filter(x => x.status === 'pendente');
  const inad = inadimplencia();
  const ativos = D.moradores.filter(m => m.status === 'Ativo');
  return {
    saldo, saldoAnt, variacao: saldoAnt ? (saldo - saldoAnt) / Math.abs(saldoAnt) * 100 : 0,
    aReceber: soma(abertas, c => D.sit[c.id].principalAberto), aReceberAtual: soma(abertas, c => D.sit[c.id].saldo), qtdAbertas: abertas.length,
    aPagar: soma(pend, x => x.valor), qtdAPagar: pend.length, despVencidas: pend.filter(x => x.vencimento < h).length,
    despSemana: pend.filter(x => x.vencimento >= h && x.vencimento <= Calc.addDias(h, 7)).length,
    inadPct: inad.pct, inadUnid: inad.unidades.length, inadValor: inad.total, inadOriginal: inad.original,
    moradores: ativos.length, app: ativos.filter(m => m.app).length,
  };
}

// ---------------------------------------------------------------- séries mensais (regime de competência)
function serieMensal(n, ate) {
  ate = ate || mesAtual();
  const meses = []; for (let i = n - 1; i >= 0; i--) meses.push(Calc.addMeses(ate, -i));
  return meses.map(m => ({
    mes: m,
    receitas: soma(D.receitas.filter(r => r.status === 'recebida' && r.competencia === m), r => r.valor),
    despesas: soma(D.despesas.filter(x => x.status !== 'cancelada' && x.competencia === m), x => x.valor),
  }));
}
function porCategoria(lista, comp) {
  const g = {}; lista.filter(x => x.competencia === comp).forEach(x => { g[x.categoria] = (g[x.categoria] || 0) + x.valor; });
  return Object.entries(g).sort((a, b) => b[1] - a[1]);
}

// ---------------------------------------------------------------- inadimplência
/* Inadimplência (%) = unidades com ao menos uma cobrança vencida e não quitada ÷ total de unidades cadastradas × 100 */
function inadimplencia() {
  const porU = {};
  D.cobrancas.forEach(c => {
    const s = D.sit[c.id]; if (s.status !== 'vencida') return;
    const p = porU[c.unidadeId] || (porU[c.unidadeId] = { u: D.uMap[c.unidadeId], cobs: [], original: 0, encargos: 0, atualizado: 0, maisAntigo: c.vencimento, dias: 0 });
    p.cobs.push(c); p.original += s.principalAberto; p.encargos += s.saldo - s.principalAberto; p.atualizado += s.saldo;
    if (c.vencimento < p.maisAntigo) p.maisAntigo = c.vencimento; p.dias = Math.max(p.dias, s.diasAtraso);
  });
  const unidades = Object.values(porU).filter(p => p.u).sort((a, b) => b.dias - a.dias);
  unidades.forEach(p => { p.faixa = Calc.faixaAtraso(p.dias); p.resp = responsavelU(p.u); p.contatos = D.contatos.filter(c => c.unidadeId === p.u.id).sort((a, b) => b.data.localeCompare(a.data)); });
  const faixas = { ate30: { l: 'Até 30 dias', u: new Set(), n: 0, v: 0 }, '31a60': { l: '31 a 60 dias', u: new Set(), n: 0, v: 0 }, '61a90': { l: '61 a 90 dias', u: new Set(), n: 0, v: 0 }, mais90: { l: 'Acima de 90 dias', u: new Set(), n: 0, v: 0 } };
  unidades.forEach(p => p.cobs.forEach(c => { const s = D.sit[c.id]; const f = faixas[Calc.faixaAtraso(s.diasAtraso)]; f.u.add(p.u.id); f.n++; f.v += s.saldo; }));
  const total = soma(unidades, p => p.atualizado);
  const nU = D.unidades.length || 1;
  return { unidades, faixas, total, original: soma(unidades, p => p.original), pct: unidades.length / nU * 100 };
}
/* Recuperação = pagamentos recebidos no período referentes a cobranças pagas após o vencimento */
function recuperado(de, ate) {
  let v = 0;
  D.cobrancas.forEach(c => (c.pagamentos || []).forEach(p => { if (!p.estornado && p.data > c.vencimento && p.data >= de && p.data <= ate) v += p.valor; }));
  return v;
}

// ---------------------------------------------------------------- fluxo de caixa
/*
 * Realizado: receitas recebidas e despesas pagas (por data de recebimento/pagamento).
 * Previsto: cobranças em aberto (pelo vencimento), receitas previstas e despesas pendentes.
 * Meses futuros sem cobranças emitidas usam estimativa: taxa padrão × unidades e média de despesas dos últimos 3 meses.
 */
function fluxoCaixa(mesesAtras, mesesFrente, contaId) {
  const atual = mesAtual(); const h = hoje();
  const contas = new Set(D.contas.filter(c => !contaId || c.id === contaId).map(c => c.id));
  const inicio = Calc.addMeses(atual, -(mesesAtras - 1));
  let saldo = saldoCaixa(fimMes(Calc.addMeses(inicio, -1)), contaId);
  const linhas = [];
  const mediaDesp = Math.round(soma(serieMensal(3, Calc.addMeses(atual, -1)), s => s.despesas) / 3);
  for (let i = 0; i < mesesAtras + mesesFrente; i++) {
    const m = Calc.addMeses(inicio, i); const futuro = m > atual;
    const recR = soma(D.receitas.filter(r => r.status === 'recebida' && contas.has(r.contaId) && Calc.mesDe(r.recebimento) === m), r => r.valor);
    const desR = soma(D.despesas.filter(x => x.status === 'paga' && contas.has(x.contaId) && Calc.mesDe(x.pagamento) === m), x => x.valor);
    // previstos (apenas não realizados); vencidos acumulam no mês atual
    const noMes = d => m === atual ? (d <= fimMes(m)) : Calc.mesDe(d) === m;
    let recP = 0, desP = 0, estimado = false;
    if (m >= atual) {
      recP = soma(D.cobrancas.filter(c => D.sit[c.id].saldo > 0 && !['cancelada', 'rascunho'].includes(D.sit[c.id].status) && noMes(c.vencimento)), c => D.sit[c.id].saldo)
        + soma(D.receitas.filter(r => r.status === 'prevista' && noMes(fimMes(r.competencia))), r => r.valor);
      desP = soma(D.despesas.filter(x => x.status === 'pendente' && noMes(x.vencimento)), x => x.valor);
      if (futuro && !D.cobrancas.some(c => Calc.mesDe(c.vencimento) === m && c.status !== 'cancelada')) { recP += (D.condo.taxaPadrao || 0) * D.unidades.length; estimado = true; }
      if (futuro && desP < mediaDesp * 0.5) { desP = Math.max(desP, mediaDesp); estimado = true; }
    }
    const ini = saldo; saldo = saldo + recR - desR + (m >= atual ? recP - desP : 0);
    linhas.push({ mes: m, futuro, atual: m === atual, ini, recR, desR, recP, desP, fim: saldo, estimado });
  }
  return linhas;
}

// ---------------------------------------------------------------- contratos, documentos e manutenção
/* contrato a vencer: ativo com fim dentro do prazo de aviso (padrão 60 dias) */
function situacaoContrato(c) {
  if (c.status !== 'Ativo' || !c.fim) return c.status === 'Ativo' ? 'vigente' : null;
  if (c.fim < hoje()) return 'vencido';
  return c.fim <= Calc.addDias(hoje(), +(c.avisoDias || 60)) ? 'avencer' : 'vigente';
}
function situacaoDoc(d) { if (!d.validade) return null; if (d.validade < hoje()) return 'vencido'; return d.validade <= Calc.addDias(hoje(), 30) ? 'avencer' : 'vigente'; }
const osAberta = o => !['Concluída', 'Cancelada'].includes(o.status);
const osAtrasada = o => osAberta(o) && o.prazo && o.prazo < hoje();
const planoAtivo = p => p.ativo !== false;
/* previsão: saldo projetado ao fim do mês seguinte, pelo mesmo cálculo do fluxo de caixa */
function previsaoSaldo() { const l = fluxoCaixa(1, 2); return l[l.length - 1]; }

// ---------------------------------------------------------------- orçamento anual
/* realizado por categoria e mês: despesas lançadas (competência, exceto canceladas) e receitas recebidas (competência) */
function realizadoMes(tipo, categoria, comp) {
  const l = tipo === 'despesa' ? D.despesas.filter(x => x.status !== 'cancelada') : D.receitas.filter(r => r.status === 'recebida');
  return soma(l.filter(x => x.categoria === categoria && x.competencia === comp), x => x.valor);
}
function orcadoVsRealizado(ano, tipo, ateMes) {
  ateMes = ateMes || 12;
  const linhas = D.orcamento.filter(o => o.ano === ano && o.tipo === tipo);
  const cats = [...new Set(linhas.map(o => o.categoria).concat((tipo === 'despesa' ? D.despesas.filter(x => x.status !== 'cancelada') : D.receitas.filter(r => r.status === 'recebida')).filter(x => +x.competencia.slice(0, 4) === ano).map(x => x.categoria)))];
  return cats.map(cat => {
    const o = linhas.find(x => x.categoria === cat);
    const prevMes = o ? o.valores : Array(12).fill(0);
    const realMes = prevMes.map((_, i) => realizadoMes(tipo, cat, ano + '-' + String(i + 1).padStart(2, '0')));
    const previsto = soma(prevMes.slice(0, ateMes)), realizado = soma(realMes.slice(0, ateMes));
    return { categoria: cat, prevMes, realMes, previsto, realizado, anual: soma(prevMes), desvio: realizado - previsto, pct: previsto ? (realizado - previsto) / previsto * 100 : null, semOrcamento: !o };
  }).sort((a, b) => b.anual - a.anual || b.realizado - a.realizado);
}

// ---------------------------------------------------------------- notificações (geradas no sistema, não enviadas)
const CAT_NOT = { senha: 'Pedidos de nova senha', certificado: 'Certificado digital', vencer: 'Boletos a vencer', vencidas: 'Cobranças vencidas', pagar: 'Contas a pagar', ocorrencias: 'Ocorrências pendentes', reservas: 'Reservas solicitadas', manutencao: 'Manutenções programadas', contratos: 'Contratos e aprovações', documentos: 'Documentos com validade', avisos: 'Avisos administrativos' };
/* pedidos de "esqueceu a senha" feitos na tela de login (somente o administrador vê) */
function pedidosSenha() {
  if (!S.user || S.user.perfil !== 'admin') return [];
  return (S.d.usuarios || []).filter(u => u.pedidoSenha).map(u => ({ chave: 'senha-' + u.id + '-' + u.pedidoSenha, cat: 'senha', nivel: 'laranja', ic: 'chave', titulo: `${u.nome} pediu uma nova senha`, texto: `${u.email} · em ${new Date(u.pedidoSenha).toLocaleString('pt-BR')} · redefina em Configurações › Usuários`, data: u.pedidoSenha.slice(0, 10), link: 'configuracoes' }));
}
function notificacoes() {
  if (!D || !D.condo) return pedidosSenha();
  const h = hoje(); const n = pedidosSenha();
  const em = dias => Calc.addDias(h, dias);
  if (podeLer('cobrancas')) {
    const aVencer = {};
    D.cobrancas.forEach(c => { const s = D.sit[c.id]; if (s.saldo > 0 && !['vencida', 'cancelada', 'rascunho'].includes(s.status) && c.vencimento >= h && c.vencimento <= em(5)) (aVencer[c.vencimento] = aVencer[c.vencimento] || []).push(c); });
    Object.entries(aVencer).forEach(([v, l]) => n.push({ chave: 'venc-' + v + '-' + l.length, cat: 'vencer', nivel: 'laranja', ic: 'boleto', titulo: `${l.length} boleto${l.length > 1 ? 's' : ''} vence${l.length > 1 ? 'm' : ''} em ${dt(v)}`, texto: 'Total ' + brl(soma(l, c => D.sit[c.id].saldo)), data: v, link: 'boletos' }));
    inadimplencia().unidades.forEach(p => n.push({ chave: 'inad-' + p.u.id + '-' + p.cobs.length, cat: 'vencidas', nivel: 'vermelho', ic: 'alerta', titulo: `Unidade ${nomeU(p.u)}: ${p.cobs.length} cobrança${p.cobs.length > 1 ? 's' : ''} vencida${p.cobs.length > 1 ? 's' : ''}`, texto: `${brl(p.atualizado)} atualizado · ${p.dias} dias de atraso`, data: p.maisAntigo, link: 'inadimplencia' }));
    D.despesas.filter(x => x.status === 'pendente' && x.vencimento <= em(7)).forEach(x => n.push({ chave: 'desp-' + x.id + '-' + x.vencimento, cat: 'pagar', nivel: x.vencimento < h ? 'vermelho' : 'laranja', ic: 'carteira', titulo: (x.vencimento < h ? 'Conta vencida: ' : 'Conta vence em ' + dt(x.vencimento) + ': ') + x.descricao, texto: `${x.fornecedor || ''} · ${brl(x.valor)}`, data: x.vencimento, link: 'financeiro' }));
  }
  D.ocorrencias.filter(o => ['Aberta', 'Em andamento', 'Aguardando fornecedor'].includes(o.status)).forEach(o => {
    const atrasada = o.prazo && o.prazo < h;
    n.push({ chave: 'oc-' + o.id + '-' + o.status + (atrasada ? '-atr' : ''), cat: 'ocorrencias', nivel: atrasada || o.prioridade === 'Alta' ? 'vermelho' : 'laranja', ic: 'ferramenta', titulo: (atrasada ? 'Ocorrência atrasada: ' : 'Ocorrência ' + o.status.toLowerCase() + ': ') + o.titulo, texto: `${o.local || ''} · prazo ${dt(o.prazo)} · ${o.responsavel || 'sem responsável'}`, data: o.abertura, link: 'ocorrencias/' + o.id });
  });
  D.reservas.filter(r => r.status === 'solicitada' && r.data >= h).forEach(r => n.push({ chave: 'res-' + r.id, cat: 'reservas', nivel: 'azul', ic: 'calendario', titulo: `Reserva solicitada: ${(D.espMap[r.espacoId] || {}).nome || 'Espaço'}`, texto: `${dt(r.data)} · ${r.inicio}–${r.fim} · unidade ${nomeU(D.uMap[r.unidadeId])}`, data: r.data, link: 'reservas' }));
  D.contratos.forEach(c => {
    const s = situacaoContrato(c); const f = (D.fornMap[c.fornecedorId] || {}).nome || '';
    if (s === 'vencido' || s === 'avencer') n.push({ chave: 'ctr-' + c.id + '-' + c.fim, cat: 'contratos', nivel: s === 'vencido' ? 'vermelho' : 'laranja', ic: 'contrato', titulo: (s === 'vencido' ? 'Contrato vencido: ' : 'Contrato vence em ' + dt(c.fim) + ': ') + c.objeto, texto: f + (c.renovacaoAutomatica ? ' · renovação automática' : ''), data: c.fim, link: 'fornecedores' });
    if (c.status === 'Em aprovação' && podeAprovar()) n.push({ chave: 'ctrap-' + c.id, cat: 'contratos', nivel: 'laranja', ic: 'contrato', titulo: 'Contrato aguardando aprovação: ' + c.objeto, texto: f + ' · ' + brl(c.valor), data: c.criadoEm || hoje(), link: 'fornecedores' });
  });
  if (podeAprovar()) D.cotacoes.filter(c => c.status === 'Em cotação' && c.propostas.length >= 2).forEach(c => n.push({ chave: 'cot-' + c.id + '-' + c.propostas.length, cat: 'contratos', nivel: 'azul', ic: 'caminhao', titulo: 'Cotação pronta para decisão: ' + c.titulo, texto: c.propostas.length + ' propostas recebidas', data: c.abertura, link: 'fornecedores' }));
  D.planos.filter(p => planoAtivo(p) && p.proximaData <= em(15)).forEach(p => n.push({ chave: 'pl-' + p.id + '-' + p.proximaData, cat: 'manutencao', nivel: p.proximaData < h ? 'vermelho' : 'laranja', ic: 'martelo', titulo: (p.proximaData < h ? 'Manutenção preventiva atrasada: ' : 'Manutenção preventiva em ' + dt(p.proximaData) + ': ') + p.titulo, texto: (D.eqMap[p.equipamentoId] || {}).nome || '', data: p.proximaData, link: 'manutencao' }));
  D.ordens.filter(osAtrasada).forEach(o => n.push({ chave: 'os-' + o.id + '-' + o.prazo, cat: 'manutencao', nivel: 'vermelho', ic: 'martelo', titulo: `Ordem de serviço atrasada: ${o.codigo} ${o.titulo}`, texto: 'prazo ' + dt(o.prazo) + ' · ' + o.status, data: o.prazo, link: 'manutencao' }));
  D.equipamentos.filter(e => e.garantiaAte && e.garantiaAte >= h && e.garantiaAte <= em(30)).forEach(e => n.push({ chave: 'gar-' + e.id + '-' + e.garantiaAte, cat: 'manutencao', nivel: 'azul', ic: 'escudo', titulo: 'Garantia termina em ' + dt(e.garantiaAte) + ': ' + e.nome, texto: e.local || e.tipo, data: e.garantiaAte, link: 'equipamento/' + e.id }));
  D.documentos.forEach(d => { const s = situacaoDoc(d); if (s === 'vencido' || s === 'avencer') n.push({ chave: 'doc-' + d.id + '-' + d.validade, cat: 'documentos', nivel: s === 'vencido' ? 'vermelho' : 'laranja', ic: 'pasta', titulo: (s === 'vencido' ? 'Documento vencido: ' : 'Documento vence em ' + dt(d.validade) + ': ') + d.titulo, texto: d.categoria, data: d.validade, link: 'documentos' }); });
  // certificado digital A1: aviso 30 dias antes e alerta depois de vencido
  const ce = D.condo.certificado;
  if (ce && ce.validoAte <= em(30)) n.push({ chave: 'cert-' + ce.serial + (ce.validoAte < h ? '-venc' : ''), cat: 'certificado', nivel: ce.validoAte < h ? 'vermelho' : 'laranja', ic: 'escudo', titulo: ce.validoAte < h ? `Certificado digital vencido em ${dt(ce.validoAte)}` : `Certificado digital vence em ${dt(ce.validoAte)}`, texto: `${ce.titular} · renove com a certificadora e envie o novo arquivo em Configurações`, data: ce.validoAte, link: 'configuracoes' });
  D.avisos.filter(a => a.data >= em(-1) && a.data <= em(45)).forEach(a => n.push({ chave: 'av-' + a.id, cat: a.tipo === 'Manutenção' ? 'manutencao' : 'avisos', nivel: a.tipo === 'Contrato' ? 'laranja' : 'azul', ic: a.tipo === 'Manutenção' ? 'ferramenta' : a.tipo === 'Assembleia' ? 'pessoas' : a.tipo === 'Contrato' ? 'escudo' : 'info', titulo: a.titulo + ' — ' + dt(a.data), texto: a.descricao || a.tipo, data: a.data, link: 'notificacoes' }));
  const ordem = { vermelho: 0, laranja: 1, azul: 2 };
  return n.sort((a, b) => ordem[a.nivel] - ordem[b.nivel] || a.data.localeCompare(b.data));
}
function contarNaoLidas() { const l = new Set(S.d.lidas || []); return notificacoes().filter(x => !l.has(x.chave)).length; }
