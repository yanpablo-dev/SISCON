/* SISCON — Dashboard (todos os números vêm dos registros; séries reconstituídas mês a mês) */
'use strict';

const FORMULAS = {
  saldo: ['Saldo em caixa', 'Soma dos saldos iniciais das contas bancárias + receitas efetivamente recebidas − despesas efetivamente pagas. Receitas previstas e despesas pendentes não entram. A variação compara com o saldo no último dia do mês anterior. A linha mostra o saldo no fim de cada um dos últimos 6 meses.'],
  receber: ['Contas a receber', 'Soma do principal em aberto das cobranças emitidas e não quitadas (inclui vencidas, exclui canceladas). O valor “atualizado” acrescenta multa e juros. A linha mostra o principal em aberto no fim de cada mês, reconstituído pelos pagamentos registrados (cobranças canceladas ficam de fora).'],
  pagar: ['Despesas pendentes', 'Soma das despesas com status pendente (ainda não pagas), de qualquer vencimento. A linha distribui as pendentes pelo mês de vencimento, de 2 meses atrás até 3 meses à frente.'],
  inad: ['Contas em atraso', 'Saldo atualizado (principal + multa + juros) das cobranças vencidas e não quitadas. Inadimplência (%) = unidades com ao menos uma cobrança vencida ÷ total de unidades × 100. A linha mostra o valor em atraso no fim de cada mês, reconstituído pelos pagamentos registrados.'],
  mor: ['Moradores', 'Moradores com cadastro ativo e unidades cadastradas no condomínio.'],
  prev: ['Previsão financeira', 'ESTIMATIVA. Saldo em caixa atual + valores a receber (cobranças em aberto e receitas previstas) − despesas pendentes, mês a mês. Meses sem cobranças emitidas usam a taxa padrão × unidades e a média das despesas dos últimos 3 meses. É o mesmo cálculo da tela Fluxo de caixa. A linha tracejada é a parte projetada.'],
  rec: ['Receitas do mês', 'Soma das receitas com status recebida cuja competência é o mês atual. A variação compara com as receitas recebidas da competência do mês anterior. A linha mostra os últimos 6 meses.'],
  desp: ['Despesas do mês', 'Soma das despesas lançadas (exceto canceladas) com competência no mês atual, pagas ou pendentes. A variação compara com o mês anterior; aumento aparece em vermelho. A linha mostra os últimos 6 meses.'],
  ctr: ['Contratos ativos', 'Contratos com status Ativo. O valor mensal soma os contratos de periodicidade mensal; trimestrais e anuais entram proporcionalmente (÷ 3 e ÷ 12). A linha mostra os contratos vigentes no fim de cada mês.'],
  ctrv: ['Contratos próximos do vencimento', 'Contratos ativos cujo fim da vigência está dentro do prazo de aviso do contrato (padrão de 60 dias), mais os que já passaram do fim e continuam ativos. A linha mostra quantos contratos ativos terminam em cada um dos próximos 6 meses.'],
  oc: ['Ocorrências abertas', 'Ocorrências com status Aberta, Em andamento ou Aguardando fornecedor. Atrasadas são as que passaram do prazo informado. A linha mostra quantas ocorrências foram registradas em cada um dos últimos 6 meses.'],
};
const NOME_MODULO = { condominios: 'Condomínio', unidades: 'Unidade', moradores: 'Morador', cobrancas: 'Cobrança', receitas: 'Receita', despesas: 'Despesa', contas: 'Conta bancária', extrato: 'Extrato', ocorrencias: 'Ocorrência', espacos: 'Espaço', reservas: 'Reserva', avisos: 'Aviso', contatos: 'Contato de cobrança', documentos: 'Documento', fornecedores: 'Fornecedor', contratos: 'Contrato', cotacoes: 'Cotação', equipamentos: 'Equipamento', planos: 'Plano de manutenção', ordens: 'Ordem de serviço', orcamento: 'Orçamento', planoContas: 'Plano de contas' };
const VERBO = { criar: 'cadastrou', editar: 'editou', excluir: 'excluiu', cancelar: 'cancelou', pagar: 'registrou pagamento', receber: 'confirmou recebimento', pagamento: 'registrou pagamento', 'pagamento-parcial': 'registrou pagamento parcial', 'recebimento-parcial': 'registrou recebimento parcial', estorno: 'estornou pagamento', 'emitir-lote': 'emitiu cobranças em lote', aprovar: 'aprovou', rejeitar: 'rejeitou', concluir: 'concluiu', encerrar: 'encerrou', conciliar: 'conciliou', 'importar-extrato': 'importou extrato', importar: 'importou planilha', orcamento: 'atualizou orçamento', executar: 'registrou execução', status: 'alterou status', 'consulta-ia': 'consultou o SISCON Inteligência', composicao: 'alterou a composição da taxa', 'desfazer-parcial': 'desfez pagamento parcial', 'lancar-extrato': 'lançou a partir do extrato', 'desfazer-conciliacao': 'desfez conciliação', disponibilizar: 'disponibilizou cobranças' };
function textoAtividade(a) { return `${VERBO[a.acao] || a.acao} · ${NOME_MODULO[a.colecao] || a.colecao}${a.resumo ? ': ' + a.resumo : ''}`; }
function quando(ts) { const d = new Date(ts); const min = Math.round((Date.now() - d) / 60000); if (min < 1) return 'agora'; if (min < 60) return `há ${min} min`; if (min < 24 * 60) return `há ${Math.round(min / 60)} h`; return d.toLocaleDateString('pt-BR'); }
ACOES.formula = el => { const [t, x] = FORMULAS[el.dataset.k]; abrirModal({ titulo: 'Como é calculado: ' + t, corpo: `<p style="margin:0;line-height:1.6">${x}</p>`, largura: 'estreito' }); };
const chipInfo = k => `<button class="chip-info info" data-act="formula" data-k="${k}" title="Como é calculado" aria-label="Como é calculado">?</button>`;

/* indicador de crescimento/redução — só aparece quando há base de comparação */
function tendencia(atual, anterior, inverso) {
  if (!anterior) return '';
  const v = (atual - anterior) / Math.abs(anterior) * 100;
  if (Math.abs(v) < 0.05) return `<span class="tend neutro">= 0%</span>`;
  const bom = inverso ? v < 0 : v > 0;
  return `<span class="tend ${bom ? 'pos' : 'neg'}">${v > 0 ? '▲' : '▼'} ${pct(Math.abs(v))}</span>`;
}
/* variação em quantidade (para contagens) */
function tendQtd(atual, anterior, inverso) {
  if (anterior == null) return '';
  const d = atual - anterior; if (!d) return `<span class="tend neutro">= 0</span>`;
  const bom = inverso ? d < 0 : d > 0;
  return `<span class="tend ${bom ? 'pos' : 'neg'}">${d > 0 ? '▲ +' : '▼ '}${d}</span>`;
}
const valorMensalContrato = c => { const v = c.valor || 0; return c.periodicidade === 'Mensal' ? v : c.periodicidade === 'Trimestral' ? Math.round(v / 3) : c.periodicidade === 'Anual' ? Math.round(v / 12) : 0; };
const mesesAte = (n, ate) => { ate = ate || mesAtual(); const m = []; for (let i = n - 1; i >= 0; i--) m.push(Calc.addMeses(ate, -i)); return m; };
/* contratos vigentes ao fim de cada mês (início até o fim do mês e sem término antes do mês) */
function serieContratos(n) {
  const validos = D.contratos.filter(c => c.inicio && !['Rejeitado', 'Cancelado', 'Em aprovação'].includes(c.status));
  return mesesAte(n).map(m => ({ mes: m, n: validos.filter(c => c.inicio <= fimMes(m) && (!c.fim || c.fim >= m + '-01')).length }));
}
/* situação das cobranças numa data passada: considera só os pagamentos registrados até a data */
function cobrancasEm(data) {
  const r = { aberto: 0, atraso: 0, unidades: new Set() };
  const comp = Calc.mesDe(data);
  D.cobrancas.forEach(c => {
    if (['cancelada', 'rascunho'].includes(c.status) || (c.competencia || Calc.mesDe(c.vencimento)) > comp) return;
    const s = data >= hoje() ? D.sit[c.id] : Calc.situacao(Object.assign({}, c, { pagamentos: (c.pagamentos || []).filter(p => p.data <= data) }), D.cfg, data);
    if (s.saldo <= 0) return;
    r.aberto += s.principalAberto;
    if (s.status === 'vencida') { r.atraso += s.saldo; r.unidades.add(c.unidadeId); }
  });
  return r;
}
function historicoCobrancas(n) { return mesesAte(n).map(m => Object.assign({ mes: m }, cobrancasEm(m === mesAtual() ? hoje() : fimMes(m)))); }

/* cartão de indicador premium: ícone, valor animado, comparação, sparkline e explicação do cálculo */
function cardIndicador({ k, rotulo, icone, cor = '', valor, fmt = 'brl', comp = '', sub = '', serie, serieCor, serieLeg, estimadoDesde, link, estimativa, compacto }) {
  const nav = link && paginaPermitida(link.split('/')[0]) ? `data-act="ir" data-h="${link}" role="link" tabindex="0"` : '';
  const corSpark = serieCor || { verde: '#10B981', laranja: '#F59E0B', vermelho: '#EF4444', ciano: '#22D3EE' }[cor] || '#3987FF';
  return `<div class="card kpi kpi-p ${cor} ${compacto ? 'compacto' : ''}" ${nav} title="${esc(FORMULAS[k] ? FORMULAS[k][0] : rotulo)}${nav ? ' — clique para abrir' : ''}">
    ${k ? chipInfo(k) : ''}
    <div class="rotulo"><span class="ico ${cor}">${ic(icone, compacto ? 16 : 18)}</span><span>${rotulo}</span></div>
    <div class="valor num">${typeof valor === 'number' ? contador(valor, fmt) : valor}${estimativa ? '<span class="selo selo-est" title="Valor projetado, não realizado">Estimativa</span>' : ''}</div>
    <div class="kpi-base"><div class="sub">${comp}${sub}</div>${serie ? `<div class="kpi-spark" title="${esc(serieLeg || '')}">${sparkline(serie, { cor: corSpark, estimadoDesde })}</div>` : ''}</div>
  </div>`;
}

/* destaque do topo: saudação, resumo financeiro, saúde financeira e ações rápidas */
function heroPainel(fin, resumo, saude) {
  const h = new Date().getHours();
  const saud = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const nome = S.user.nome.split(' ')[0];
  const data = new Date(Calc.parseISO(hoje())).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const botoes = [
    pode('cobrancas') ? `<button class="btn branco" data-act="irAba" data-h="boletos" data-g="bl-aba" data-v="gerar">${ic('boleto', 16)} Gerar boletos</button>` : '',
    pode('despesas') ? `<button class="btn vidro" data-act="novaDespesa">${ic('carteira', 16)} Nova despesa</button>` : '',
    pode('ocorrencias') ? `<button class="btn vidro" data-act="novaOcorrencia">${ic('ferramenta', 16)} Registrar ocorrência</button>` : '',
    `<button class="btn vidro" data-act="abrirBusca">${ic('busca', 16)} Pesquisar <span class="kbd">Ctrl K</span></button>`,
  ].join('');
  return `<section class="hero hero-p">
    <div class="hero-aurora" aria-hidden="true"><i></i><i></i><i></i></div><div class="hero-grade" aria-hidden="true"></div><div class="hero-particulas" aria-hidden="true"></div>
    <div class="hero-esq">
      <div class="saudacao"><span class="pulso"></span>${saud}, ${esc(nome)} <span>${esc(data.charAt(0).toUpperCase() + data.slice(1))}</span></div>
      <h1>${esc(D.condo.nome)}</h1>
      <p>${fin ? 'Resumo financeiro do mês e indicadores calculados dos lançamentos do sistema.' : 'Acompanhe a operação do condomínio em um só lugar.'}</p>
      ${resumo ? `<div class="hero-resumo">
        <div><small>Receitas do mês</small><b class="num">${contador(resumo.rec)}</b></div>
        <div><small>Despesas do mês</small><b class="num">${contador(resumo.des)}</b></div>
        <div><small>Resultado</small><b class="num ${resumo.rec - resumo.des >= 0 ? 'pos' : 'neg'}">${contador(resumo.rec - resumo.des)}</b></div>
        <div><small>Saldo disponível</small><b class="num">${contador(resumo.saldo)}</b></div>
      </div>` : ''}
      ${botoes ? `<div class="acoes hero-acoes">${botoes}</div>` : ''}
    </div>
    ${saude ? `<div class="hero-dir">${medidorSaude(saude)}
      ${saude.comp && !saude.semDados ? `<div class="saude-comp">${saude.comp.map(c => `<div title="${esc(c.det)}"><span>${esc(c.nome)}</span><i><em style="width:${Math.round(c.nota * 100)}%"></em></i></div>`).join('')}</div>` : ''}
      <div class="hero-dir-rod">${chipInfo('saude')}<a href="#/analitica">Ver análise completa ${ic('dir', 14)}</a></div></div>` : ''}
  </section>`;
}
ACOES.irAba = el => { S.f[el.dataset.g] = el.dataset.v; ir(el.dataset.h); };
/* checklist de implantação: aparece enquanto o condomínio não estiver configurado */
function primeirosPassos() {
  if (S.f.passosOcultos === D.condo.id) return '';
  const passos = [
    ['Cadastrar contas bancárias', D.contas.length > 0, 'financeiro', 'fin-aba', 'contas', 'contas'],
    ['Configurar a composição da taxa', D.condo.composicao.some(c => c.ativo && c.valor > 0), 'financeiro', 'fin-aba', 'composicao', 'composicao'],
    ['Cadastrar unidades', D.unidades.length > 0, 'unidades', 'un-aba', 'unidades', 'unidades'],
    ['Cadastrar moradores', D.moradores.length > 0, 'unidades', 'un-aba', 'moradores', 'moradores'],
    ['Cadastrar espaços comuns', D.espacos.length > 0, 'reservas', 'rv-aba', 'espacos', 'espacos'],
    ['Gerar as primeiras cobranças', D.cobrancas.length > 0, 'boletos', 'bl-aba', 'gerar', 'cobrancas'],
  ].filter(p => podeLer(p[5]) || pode(p[5]));
  const feitos = passos.filter(p => p[1]).length;
  if (feitos === passos.length) return '';
  return `<div class="card" style="margin-bottom:20px"><div class="card-cab"><div><h3>Primeiros passos</h3><p>${feitos} de ${passos.length} etapas concluídas para colocar o condomínio em operação</p></div><button class="btn fantasma peq" data-act="ocultarPassos">Ocultar</button></div>
    <div class="barra-h" style="margin-bottom:16px"><div class="trilho"><div style="width:${Math.round(feitos / passos.length * 100)}%"></div></div></div>
    <div class="atalhos">${passos.map(([t, ok, h, g, v]) => `<button class="atalho" data-act="irAba" data-h="${h}" data-g="${g}" data-v="${v}" ${ok ? 'style="opacity:.6"' : ''}><span class="ic" style="${ok ? 'background:var(--grad-verde)' : ''}">${ic(ok ? 'check' : 'dir', 18)}</span>${t}</button>`).join('')}</div></div>`;
}
ACOES.ocultarPassos = () => { S.f.passosOcultos = D.condo.id; render(); };

// ------------------------------------------------------------------ central de atividades (auditoria visível ao perfil)
const GRUPO_ATIV = {
  financeiro: ['cobrancas', 'receitas', 'despesas', 'contas', 'extrato', 'orcamento', 'planoContas', 'contatos'],
  contratos: ['fornecedores', 'contratos', 'cotacoes'],
  administracao: ['condominios', 'unidades', 'moradores', 'documentos', 'avisos', 'espacos', 'reservas', 'ocorrencias', 'equipamentos', 'planos', 'ordens'],
};
const IC_ATIV = { cobrancas: 'boleto', receitas: 'dinheiro', despesas: 'carteira', contas: 'banco', extrato: 'banco', orcamento: 'alvo', planoContas: 'lista', contatos: 'telefone', fornecedores: 'caminhao', contratos: 'contrato', cotacoes: 'contrato', condominios: 'predio', unidades: 'casa', moradores: 'pessoas', documentos: 'pasta', avisos: 'info', espacos: 'calendario', reservas: 'calendario', ocorrencias: 'ferramenta', equipamentos: 'martelo', planos: 'martelo', ordens: 'martelo' };
const PAG_ATIV = { receitas: 'lancamentos', despesas: 'lancamentos', contas: 'financeiro', extrato: 'financeiro', contratos: 'fornecedores', cotacoes: 'fornecedores', documentos: 'documentos', ordens: 'manutencao', planos: 'manutencao', reservas: 'reservas', espacos: 'reservas', avisos: 'notificacoes', orcamento: 'orcamento', planoContas: 'planocontas', condominios: 'condominios', moradores: 'unidades', contatos: 'inadimplencia', cobrancas: 'boletos', ocorrencias: 'ocorrencias', fornecedores: 'fornecedores', equipamentos: 'manutencao', unidades: 'unidades' };
function linkAtividade(a) {
  const det = { cobrancas: 'cobranca/', ocorrencias: 'ocorrencias/', fornecedores: 'fornecedor/', equipamentos: 'equipamento/', unidades: 'unidade/' }[a.colecao];
  const h = det && a.registroId && a.acao !== 'excluir' ? det + a.registroId : PAG_ATIV[a.colecao];
  return h && paginaPermitida(h.split('/')[0]) ? h : '';
}
const corAtividade = a => ['excluir', 'cancelar', 'estorno', 'rejeitar'].includes(a.acao) ? 'vermelho' : ['pagar', 'receber', 'pagamento', 'aprovar', 'concluir', 'conciliar'].includes(a.acao) ? 'verde' : GRUPO_ATIV.financeiro.includes(a.colecao) ? '' : 'laranja';
function linhaTempo(lista) {
  if (!lista.length) return estadoVazio('Sem atividades', 'As operações realizadas pela equipe aparecem aqui.', 'relogio');
  const hj = new Date().toDateString(), ont = new Date(Date.now() - 864e5).toDateString();
  let dia = '', h = '<div class="timeline">';
  lista.forEach(a => {
    const d = new Date(a.ts); const ds = d.toDateString();
    if (ds !== dia) { dia = ds; h += `<div class="tl-dia">${ds === hj ? 'Hoje' : ds === ont ? 'Ontem' : d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}</div>`; }
    const lk = linkAtividade(a);
    h += `<div class="tl-item ${lk ? 'clicavel' : ''}" ${lk ? `data-act="ir" data-h="${lk}" role="link" tabindex="0"` : ''}><span class="tl-ic ${corAtividade(a)}">${ic(IC_ATIV[a.colecao] || 'relogio', 14)}</span><div><b>${esc(a.usuario)}</b> ${esc(textoAtividade(a))}<small>${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · ${quando(a.ts)}</small></div></div>`;
  });
  return h + '</div>';
}

PAGINAS.dashboard = () => {
  const k = kpis();
  const fin = podeLer('receitas');
  const n = +fv('dash-per', '6');
  const h = hoje(); const mes = mesAtual();
  // operação pendente
  const ocAb = D.ocorrencias.filter(o => ['Aberta', 'Em andamento', 'Aguardando fornecedor'].includes(o.status));
  const ocAtr = ocAb.filter(o => o.prazo && o.prazo < h);
  const ocMes = mesesAte(6).map(m => D.ocorrencias.filter(o => Calc.mesDe(o.abertura) === m).length);
  const osAb = D.ordens.filter(osAberta), osAtr = osAb.filter(osAtrasada);
  const plProx = D.planos.filter(p => planoAtivo(p) && p.proximaData <= Calc.addDias(h, 30));
  // contratos
  const verCtr = podeLer('contratos') || D.contratos.length > 0;
  const ctrAtivos = D.contratos.filter(c => c.status === 'Ativo');
  const ctrAVencer = ctrAtivos.filter(c => situacaoContrato(c) === 'avencer'), ctrVencidos = ctrAtivos.filter(c => situacaoContrato(c) === 'vencido');
  const ctrMensal = soma(ctrAtivos, valorMensalContrato);
  const ctrSerie = serieContratos(6);
  const ctrFimProx = Array.from({ length: 6 }, (_, i) => Calc.addMeses(mes, i)).map(m => ctrAtivos.filter(c => c.fim && Calc.mesDe(c.fim) === m).length);
  const linhaOp = (rot, qt, extra, cor, link, icone) => `<div class="alerta" data-act="ir" data-h="${link}" role="link" tabindex="0"><div class="ic ${cor}">${ic(icone, 16)}</div><div style="flex:1"><b>${rot}</b><small>${extra}</small></div><b class="num op-n">${qt}</b></div>`;
  // vencimentos próximos (contratos, documentos e contas a pagar)
  const venc = [
    ...(D.condo.certificado && D.condo.certificado.validoAte <= Calc.addDias(h, 30) ? [{ d: D.condo.certificado.validoAte, t: 'Certificado digital A1', s: 'Certificado · ' + D.condo.certificado.titular, cor: D.condo.certificado.validoAte < h ? 'vermelho' : 'laranja', ic: 'escudo', link: 'configuracoes' }] : []),
    ...D.contratos.filter(c => ['avencer', 'vencido'].includes(situacaoContrato(c))).map(c => ({ d: c.fim, t: c.objeto, s: 'Contrato · ' + ((D.fornMap[c.fornecedorId] || {}).nome || ''), cor: c.fim < h ? 'vermelho' : 'laranja', ic: 'contrato', link: c.fornecedorId ? 'fornecedor/' + c.fornecedorId : 'fornecedores' })),
    ...D.documentos.filter(d => ['avencer', 'vencido'].includes(situacaoDoc(d))).map(d => ({ d: d.validade, t: d.titulo, s: 'Documento · ' + d.categoria, cor: d.validade < h ? 'vermelho' : 'laranja', ic: 'pasta', link: 'documentos' })),
    ...(fin ? D.despesas.filter(x => x.status === 'pendente' && x.vencimento <= Calc.addDias(h, 7)).map(x => ({ d: x.vencimento, t: x.descricao, s: 'Conta a pagar · ' + brl(x.valor), cor: x.vencimento < h ? 'vermelho' : 'laranja', ic: 'carteira', link: 'financeiro' })) : []),
  ].sort((a, b) => a.d.localeCompare(b.d)).slice(0, 6);
  const nots = notificacoes().slice(0, 6);
  const filtroAt = fv('dash-at', '');
  const ativ = D.atividades.filter(a => !filtroAt || (GRUPO_ATIV[filtroAt] || []).includes(a.colecao)).slice(0, 9);

  let kpisHtml, graficos = '', resumo = null, saude = null;
  if (fin) {
    const s6 = serieMensal(6); const [ant, at] = s6.slice(-2);
    const saldos = mesesAte(6).map(m => m === mes ? k.saldo : saldoCaixa(fimMes(m)));
    const fl = fluxoCaixa(1, 3); const prev = fl[2] || previsaoSaldo();
    const hc = historicoCobrancas(6);
    const pendVenc = Array.from({ length: 6 }, (_, i) => Calc.addMeses(mes, i - 2)).map(m => soma(D.despesas.filter(x => x.status === 'pendente' && Calc.mesDe(x.vencimento) === m), x => x.valor));
    resumo = { rec: at.receitas, des: at.despesas, saldo: k.saldo };
    saude = saudeFinanceira();
    kpisHtml = `<div class="secao-tit" style="margin-top:4px">Indicadores · ${compLongo(mes).toLowerCase()}<span class="secao-nota">${ic('info', 13)} Clique em um cartão para abrir o módulo · “?” explica o cálculo</span></div>
    <div class="grade g5 kpis">
      ${cardIndicador({ k: 'rec', rotulo: 'Receitas do mês', icone: 'dinheiro', cor: 'verde', valor: at.receitas, comp: tendencia(at.receitas, ant.receitas), sub: ant.receitas ? 'vs. mês anterior' : 'recebidas na competência', serie: s6.map(s => s.receitas), serieLeg: 'Receitas recebidas · últimos 6 meses', link: 'lancamentos' })}
      ${cardIndicador({ k: 'desp', rotulo: 'Despesas do mês', icone: 'carteira', cor: 'laranja', valor: at.despesas, comp: tendencia(at.despesas, ant.despesas, true), sub: ant.despesas ? 'vs. mês anterior' : 'lançadas na competência', serie: s6.map(s => s.despesas), serieLeg: 'Despesas lançadas · últimos 6 meses', link: 'lancamentos' })}
      ${cardIndicador({ k: 'saldo', rotulo: 'Saldo disponível', icone: 'banco', valor: k.saldo, comp: k.saldoAnt ? tendencia(k.saldo, k.saldoAnt) : '', sub: k.saldoAnt ? 'vs. fim do mês anterior' : 'soma das contas bancárias', serie: saldos, serieLeg: 'Saldo no fim de cada mês · últimos 6 meses', link: 'financeiro' })}
      ${cardIndicador({ k: 'prev', rotulo: 'Previsão financeira', icone: 'tendencia', cor: prev.fim >= 0 ? 'ciano' : 'vermelho', valor: prev.fim, estimativa: true, comp: tendencia(prev.fim, k.saldo), sub: `saldo ao fim de ${compLongo(prev.mes).toLowerCase()}`, serie: [k.saldo, ...fl.map(l => l.fim)], estimadoDesde: 1, serieLeg: 'Hoje e saldo projetado para os próximos meses (tracejado = estimativa)', link: 'fluxo' })}
      ${cardIndicador({ k: 'receber', rotulo: 'Contas a receber', icone: 'boleto', valor: k.aReceber, comp: tendencia(hc[5].aberto, hc[4].aberto, true), sub: `${k.qtdAbertas} boleto${k.qtdAbertas === 1 ? '' : 's'} em aberto`, serie: hc.map(x => x.aberto), serieLeg: 'Principal em aberto no fim de cada mês', link: 'boletos' })}
      ${cardIndicador({ k: 'inad', rotulo: 'Contas em atraso', icone: 'alerta', cor: 'vermelho', valor: k.inadValor, comp: tendencia(hc[5].atraso, hc[4].atraso, true), sub: `${k.inadUnid} unidade${k.inadUnid === 1 ? '' : 's'} · ${pct(k.inadPct)}`, serie: hc.map(x => x.atraso), serieLeg: 'Valor em atraso no fim de cada mês', link: 'inadimplencia' })}
      ${cardIndicador({ k: 'pagar', rotulo: 'Despesas pendentes', icone: 'relogio', cor: 'laranja', valor: k.aPagar, sub: `${k.qtdAPagar} pendente${k.qtdAPagar === 1 ? '' : 's'}${k.despVencidas ? ` · <span class="vermelho-t">${k.despVencidas} vencida${k.despVencidas > 1 ? 's' : ''}</span>` : ''}`, serie: pendVenc, serieLeg: 'Pendentes por mês de vencimento (2 meses atrás a 3 à frente)', link: 'financeiro' })}
      ${verCtr ? cardIndicador({ k: 'ctr', rotulo: 'Contratos ativos', icone: 'contrato', valor: ctrAtivos.length, fmt: 'int', comp: tendQtd(ctrSerie[5].n, ctrSerie[4].n), sub: ctrMensal ? `${brl0(ctrMensal)}/mês` : 'sem valor mensal', serie: ctrSerie.map(c => c.n), serieLeg: 'Contratos vigentes no fim de cada mês', link: 'fornecedores' }) : ''}
      ${verCtr ? cardIndicador({ k: 'ctrv', rotulo: 'Contratos a vencer', icone: 'calendario', cor: ctrAVencer.length || ctrVencidos.length ? 'laranja' : 'verde', valor: ctrAVencer.length + ctrVencidos.length, fmt: 'int', sub: ctrVencidos.length ? `<span class="vermelho-t">${ctrVencidos.length} com vigência encerrada</span>` : 'no prazo de aviso', serie: ctrFimProx, serieLeg: 'Contratos que terminam em cada um dos próximos 6 meses', link: 'fornecedores' }) : ''}
      ${cardIndicador({ k: 'oc', rotulo: 'Ocorrências abertas', icone: 'ferramenta', cor: ocAtr.length ? 'vermelho' : 'laranja', valor: ocAb.length, fmt: 'int', comp: tendQtd(ocMes[5], ocMes[4], true), sub: ocAtr.length ? `<span class="vermelho-t">${ocAtr.length} atrasada${ocAtr.length > 1 ? 's' : ''}</span>` : 'registradas vs. mês anterior', serie: ocMes, serieLeg: 'Ocorrências registradas por mês', link: 'ocorrencias' })}
    </div>`;
    // gráficos principais (os demais ficam na Visão analítica)
    const serie = serieMensal(n);
    const resultado = serie.map(s => s.receitas - s.despesas); const totRes = soma(resultado);
    const flx = fluxoCaixa(n, 3); const iAtual = flx.findIndex(l => l.atual);
    graficos = `
    <div class="secao-tit">Análise financeira · últimos ${n} meses<span class="secao-acao">${segmentado('dash-per', [['3', '3 meses'], ['6', '6 meses'], ['12', '12 meses']], '6')}</span></div>
    <div class="grade g2">
      <div class="card"><div class="card-cab"><div><h3>Receitas x despesas</h3><p>Regime de competência · a linha é o resultado do mês</p></div>
        <div class="legenda"><span><i style="background:${COR.azul}"></i>Receitas</span><span><i style="background:${COR.azul2}"></i>Despesas</span><span><i style="background:${COR.ciano}"></i>Resultado</span></div></div>
        ${grafBarras({ rotulos: serie.map(s => compTxt(s.mes)), series: [{ nome: 'Receitas', cor: COR.azul, valores: serie.map(s => s.receitas) }, { nome: 'Despesas', cor: COR.azul2, valores: serie.map(s => s.despesas) }], linha: { nome: 'Resultado', cor: COR.ciano, valores: resultado } })}
        <div class="legenda" style="margin-top:10px"><span>Resultado no período: <b class="${totRes >= 0 ? 'verde-t' : 'vermelho-t'}">${brl(totRes)}</b></span>${paginaPermitida('analitica') ? `<a class="btn fantasma peq" style="margin-left:auto" href="#/analitica">Visão analítica ${ic('dir', 14)}</a>` : ''}</div></div>
      <div class="card"><div class="card-cab"><div><h3>Fluxo de caixa projetado</h3><p>Saldo ao fim de cada mês · tracejado = estimativa</p></div><a class="btn fantasma peq" href="#/fluxo">Fluxo completo</a></div>
        ${D.contas.length ? grafLinha({ rotulos: flx.map(l => compTxt(l.mes)), series: [{ nome: 'Saldo final', cor: COR.azul, valores: flx.map(l => l.fim), area: true }], tracejarDesde: iAtual >= 0 ? iAtual : null, marcarHoje: iAtual >= 0 ? iAtual : null, altura: 250 }) : estadoVazio('Nenhuma conta bancária', 'Cadastre as contas para acompanhar o saldo.', 'banco')}
        ${flx.some(l => l.estimado) ? `<div class="aviso laranja peq" style="margin-top:10px">${ic('info', 14)}<span>Meses sem cobranças emitidas usam a taxa padrão × unidades e a média de despesas: <b>estimativa</b>, não valor realizado.</span></div>` : ''}</div>
    </div>`;
  } else {
    kpisHtml = `<div class="grade g4 kpis">
      ${cardIndicador({ k: 'oc', rotulo: 'Ocorrências em aberto', icone: 'ferramenta', cor: 'laranja', valor: ocAb.length, fmt: 'int', comp: tendQtd(ocMes[5], ocMes[4], true), sub: ocAtr.length ? `<span class="vermelho-t">${ocAtr.length} atrasada(s)</span>` : 'nenhuma atrasada', serie: ocMes, serieLeg: 'Ocorrências registradas por mês', link: 'ocorrencias' })}
      ${cardIndicador({ rotulo: 'Ordens de serviço', icone: 'martelo', valor: osAb.length, fmt: 'int', sub: osAtr.length ? `<span class="vermelho-t">${osAtr.length} atrasada(s)</span>` : 'em aberto', link: 'manutencao' })}
      ${cardIndicador({ rotulo: 'Reservas futuras', icone: 'calendario', cor: 'verde', valor: D.reservas.filter(r => r.data >= hoje() && ['aprovada', 'solicitada'].includes(r.status)).length, fmt: 'int', sub: 'aprovadas ou solicitadas', link: 'reservas' })}
      ${verCtr ? cardIndicador({ k: 'ctr', rotulo: 'Contratos ativos', icone: 'contrato', valor: ctrAtivos.length, fmt: 'int', sub: `${ctrAVencer.length} a vencer`, serie: ctrSerie.map(c => c.n), serieLeg: 'Contratos vigentes no fim de cada mês', link: 'fornecedores' }) : ''}
    </div>`;
  }

  return `
  ${heroPainel(fin, resumo, saude)}
  ${primeirosPassos()}
  ${kpisHtml}
  ${graficos}
  <div class="secao-tit">Acompanhamento</div>
  <div class="grade g3">
    <div class="card"><div class="card-cab"><div><h3>Central de alertas</h3><p>Gerados a partir dos registros</p></div><a class="btn fantasma peq" href="#/notificacoes">Ver todos</a></div>
      ${nots.length ? `<div class="alertas">${nots.map(x => `<div class="alerta" data-act="irNot" data-h="${esc(x.link)}" data-k="${esc(x.chave)}" role="link" tabindex="0"><div class="ic ${x.nivel}">${ic(x.ic, 16)}</div><div style="min-width:0"><b>${esc(x.titulo)}</b><small>${esc(x.texto)}</small></div></div>`).join('')}</div>` : estadoVazio('Tudo em dia', 'Nenhum alerta no momento.', 'check')}</div>
    <div class="card"><div class="card-cab"><div><h3>Vencimentos próximos</h3><p>Contratos, documentos${fin ? ' e contas a pagar' : ''}</p></div></div>
      ${venc.length ? `<div class="alertas">${venc.map(x => `<div class="alerta" data-act="ir" data-h="${x.link}" role="link" tabindex="0"><div class="ic ${x.cor}">${ic(x.ic, 16)}</div><div style="flex:1;min-width:0"><b>${esc(x.t)}</b><small>${esc(x.s)}</small></div><span class="data-chip ${x.cor}">${dt(x.d)}</span></div>`).join('')}</div>` : estadoVazio('Nada vencendo', 'Nenhum contrato, documento ou conta próxima do vencimento.', 'check')}</div>
    <div class="card"><div class="card-cab"><div><h3>Operação pendente</h3><p>Ocorrências, manutenção e espaços comuns</p></div></div>
      <div class="alertas">
        ${linhaOp('Ocorrências em aberto', ocAb.length, ocAtr.length ? `<span class="vermelho-t">${ocAtr.length} com prazo vencido</span>` : 'nenhuma atrasada', ocAtr.length ? 'vermelho' : 'laranja', 'ocorrencias', 'ferramenta')}
        ${podeLer('ordens') ? linhaOp('Ordens de serviço abertas', osAb.length, osAtr.length ? `<span class="vermelho-t">${osAtr.length} atrasada(s)</span>` : 'dentro do prazo', osAtr.length ? 'vermelho' : '', 'manutencao', 'martelo') : ''}
        ${podeLer('planos') ? linhaOp('Preventivas em 30 dias', plProx.length, plProx.filter(p => p.proximaData < h).length ? `<span class="vermelho-t">${plProx.filter(p => p.proximaData < h).length} atrasada(s)</span>` : 'calendário em dia', plProx.some(p => p.proximaData < h) ? 'vermelho' : '', 'manutencao', 'calendario') : ''}
        ${podeLer('reservas') ? linhaOp('Reservas aguardando aprovação', D.reservas.filter(r => r.status === 'solicitada' && r.data >= h).length, 'espaços comuns', '', 'reservas', 'calendario') : ''}
      </div></div>
  </div>
  <div class="grade g-2-1 mt">
    <div class="card"><div class="card-cab"><div><h3>Central de atividades</h3><p>Movimentações registradas pela auditoria do sistema</p></div><div class="acoes">${segmentado('dash-at', [['', 'Tudo'], ['financeiro', 'Financeiro'], ['contratos', 'Contratos'], ['administracao', 'Administração']], '')}<a class="btn fantasma peq" href="#/auditoria">Ver tudo</a></div></div>
      ${linhaTempo(ativ)}</div>
    <div class="card"><div class="card-cab"><div><h3>Acesso rápido</h3><p>Tarefas mais comuns</p></div></div>
      <div class="atalhos atalhos-col">
        ${pode('despesas') ? `<button class="atalho" data-act="novaDespesa"><span class="ic">${ic('carteira', 18)}</span>Cadastrar despesa</button>` : ''}
        ${pode('receitas') ? `<button class="atalho" data-act="novaReceita"><span class="ic">${ic('dinheiro', 18)}</span>Lançar receita</button>` : ''}
        ${pode('cobrancas') ? `<button class="atalho" data-act="irAba" data-h="boletos" data-g="bl-aba" data-v="gerar"><span class="ic">${ic('boleto', 18)}</span>Gerar boletos</button>` : ''}
        ${pode('ocorrencias') ? `<button class="atalho" data-act="novaOcorrencia"><span class="ic">${ic('ferramenta', 18)}</span>Registrar ocorrência</button>` : ''}
        ${pode('reservas') ? `<button class="atalho" data-act="novaReserva"><span class="ic">${ic('calendario', 18)}</span>Reservar espaço comum</button>` : ''}
        ${pode('ordens') ? `<button class="atalho" data-act="novaOS"><span class="ic">${ic('martelo', 18)}</span>Abrir ordem de serviço</button>` : ''}
        ${pode('fornecedores') ? `<button class="atalho" data-act="novoFornecedor"><span class="ic">${ic('caminhao', 18)}</span>Cadastrar fornecedor</button>` : ''}
        ${S.user.permissoes.ia ? `<button class="atalho" data-act="ir" data-h="inteligencia"><span class="ic">${ic('brilho', 18)}</span>SISCON Inteligência</button>` : ''}
        ${!pode('despesas') && !pode('ocorrencias') ? `<span class="muted">Seu perfil é somente de consulta.</span>` : ''}
      </div></div>
  </div>`;
};
