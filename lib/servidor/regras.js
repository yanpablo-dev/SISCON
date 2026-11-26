/* SISCON — servidor: regras (extraído de server.js sem alterar a lógica) */
'use strict';
const Calc = require('../calc');
const Integracoes = require('../integracoes');
const { hoje, agoraISO } = require('./config');
const { db, salvar, novoId, auditar } = require('./banco');
const { COLECOES, PERFIS, pode, podeAprovar, MASCARAR_PESSOAIS, docVisivel, publicoUsuario } = require('./perfis');
const { Erro } = require('./http-util');
const { req_, centavos, dataISO, condoExiste, doCondo, VALIDAR, validarCadastroCondo, lancamentoConciliado } = require('./validacoes');

// ---------------------------------------------------------------- Dados visíveis por perfil
function dadosPara(u) {
  const out = { hoje: hoje(), perfis: Object.fromEntries(Object.entries(PERFIS).map(([k, v]) => [k, v.nome])), perfisLegados: Object.keys(PERFIS).filter(k => PERFIS[k].legado), integracoes: Integracoes.status() };
  for (const c of COLECOES) {
    if (!pode(u, 'ler', c)) { out[c] = []; continue; }
    out[c] = db[c];
  }
  out.documentos = db.documentos.filter(d => docVisivel(u, d));
  // certificado digital: só os dados públicos (nunca a senha); o arquivo fica apenas no servidor
  out.condominios = out.condominios.map(c => c.certificado ? Object.assign({}, c, { certificado: Object.assign({}, c.certificado, { senhaCifrada: undefined }) }) : c);
  const mascCpf = c => c ? '***.***.***-' + String(c).slice(-2) : '';
  if (MASCARAR_PESSOAIS.includes(u.perfil)) out.unidades = out.unidades.map(x => x.proprietarioCpf || x.inquilinoCpf ? Object.assign({}, x, { proprietarioCpf: mascCpf(x.proprietarioCpf), inquilinoCpf: mascCpf(x.inquilinoCpf) }) : x);
  if (MASCARAR_PESSOAIS.includes(u.perfil)) out.moradores = out.moradores.map(m => Object.assign({}, m, { cpf: m.cpf ? '***.***.***-' + m.cpf.slice(-2) : '', email: m.email ? '(restrito)' : '', rg: undefined, nascimento: undefined }));
  out.lidas = u.lidas || [];
  // atividades recentes: somente módulos que o perfil pode ver
  out.atividades = db.auditoria.filter(a => a.acao !== 'login' && a.colecao !== 'usuarios' && pode(u, 'ler', a.colecao)).slice(-60).reverse().map(a => ({ ts: a.ts, usuario: a.usuario, acao: a.acao, colecao: a.colecao, registroId: a.registroId, resumo: a.resumo, condoId: a.condoId }));
  if (u.perfil === 'admin') { out.usuarios = db.usuarios.map(publicoUsuario); out.auditoria = db.auditoria.slice(-500).reverse(); }
  return out;
}

// ---------------------------------------------------------------- Regras de negócio (rotas específicas)
function cfgDe(condoId) { return (db.condominios.find(c => c.id === condoId) || {}).config || {}; }

function previaLote(b) {
  condoExiste(b.condoId);
  const condo = db.condominios.find(c => c.id === b.condoId);
  if (!/^\d{4}-\d{2}$/.test(b.competencia || '')) throw new Erro(400, 'Competência inválida.');
  dataISO(b.vencimento, 'vencimento');
  req_(b.tipo, 'o tipo de cobrança');
  const ids = Array.isArray(b.unidadeIds) ? b.unidadeIds : [];
  if (!ids.length) throw new Erro(400, 'Selecione ao menos uma unidade.');
  const extras = (b.extras || []).filter(e => e && e.nome && e.valor > 0);
  extras.forEach(e => centavos(e.valor, 'taxa extra'));
  const desconto = Number(b.desconto || 0); centavos(desconto, 'desconto');
  const totalU = db.unidades.filter(u => u.condoId === b.condoId).length;
  const itensBase = b.usarComposicao === false ? [] : null;
  const linhas = ids.map(uid => {
    const u = doCondo('unidades', uid, b.condoId);
    let itens;
    if (itensBase) itens = [{ id: 'valor', nome: b.tipo, valor: Number(b.valorFixo || 0) }];
    else itens = Calc.composicaoUnidade(condo.composicao, u, totalU).itens;
    itens = itens.concat(extras.map((e, i) => ({ id: 'x' + i, nome: e.nome, valor: e.valor })));
    const valor = itens.reduce((s, i) => s + i.valor, 0);
    const dup = db.cobrancas.find(c => c.unidadeId === uid && c.competencia === b.competencia && c.tipo === b.tipo && c.status !== 'cancelada');
    return { unidadeId: uid, unidade: (u.bloco ? u.bloco + '-' : '') + u.numero, itens, valor, desconto: Math.min(desconto, valor), duplicada: dup ? dup.codigo : null };
  });
  if (linhas.some(l => l.valor <= 0)) throw new Erro(400, 'Há unidades com valor de cobrança zerado. Revise a composição da taxa.');
  const validas = linhas.filter(l => !l.duplicada || b.permitirDuplicadas);
  return {
    linhas, quantidade: validas.length, duplicadas: linhas.filter(l => l.duplicada).length,
    total: validas.reduce((s, l) => s + l.valor - l.desconto, 0), vencimento: b.vencimento, competencia: b.competencia,
  };
}

function emitirLote(u, b) {
  const p = previaLote(b); // sem autorização, as duplicadas são simplesmente ignoradas
  if (!p.quantidade) throw new Erro(409, 'Todas as unidades selecionadas já possuem esta cobrança na competência.');
  if (b.permitirDuplicadas && !String(b.justificativa || '').trim()) throw new Erro(400, 'Informe a justificativa para emitir cobranças repetidas.');
  const loteId = novoId('lote');
  const criadas = [];
  let seq = db.cobrancas.reduce((m, c) => Math.max(m, Number(String(c.codigo).replace(/\D/g, '')) || 0), 100000);
  for (const l of p.linhas) {
    if (l.duplicada && !b.permitirDuplicadas) continue;
    const c = {
      id: novoId('cb'), condoId: b.condoId, unidadeId: l.unidadeId, competencia: b.competencia, tipo: b.tipo,
      vencimento: b.vencimento, itens: l.itens, valor: l.valor, desconto: l.desconto, status: 'emitida', enviada: false,
      pagamentos: [], codigo: 'SC' + (++seq), loteId, criadoEm: hoje(),
      historico: [{ data: hoje(), acao: 'Emitida em lote' + (l.duplicada ? ' (repetição autorizada: ' + b.justificativa + ')' : ''), usuario: u.nome }],
    };
    db.cobrancas.push(c); criadas.push(c);
  }
  auditar(u, 'emitir-lote', 'cobrancas', loteId, `${criadas.length} cobranças ${b.competencia}`);
  salvar();
  return { loteId, criadas: criadas.length, ignoradas: p.linhas.length - criadas.length, ids: criadas.map(c => c.id) };
}

function registrarPagamento(u, cob, b) {
  if (cob.status === 'cancelada') throw new Erro(400, 'Cobrança cancelada não pode receber pagamento.');
  dataISO(b.data, 'data do pagamento');
  if (b.data > hoje()) throw new Erro(400, 'A data do pagamento não pode ser futura.');
  centavos(b.valor, 'valor pago'); if (!b.valor) throw new Erro(400, 'Informe o valor pago.');
  doCondo('contas', b.contaId, cob.condoId);
  const ultimos = cob.pagamentos.filter(p => !p.estornado).map(p => p.data).sort();
  if (ultimos.length && b.data < ultimos[ultimos.length - 1]) throw new Erro(400, 'A data não pode ser anterior ao último pagamento registrado.');
  const cfg = cfgDe(cob.condoId);
  const div = Calc.dividirPagamento(cob, cfg, b.data, b.valor);
  if (div.saldoAntes <= 0) throw new Erro(400, 'Esta cobrança já está quitada.');
  if (b.valor > div.saldoAntes) throw new Erro(400, `Valor maior que o saldo devedor (${(div.saldoAntes / 100).toFixed(2).replace('.', ',')}).`);
  const un = db.unidades.find(x => x.id === cob.unidadeId) || {};
  const nomeU = (un.bloco ? un.bloco + '-' : '') + un.numero;
  const pg = { id: novoId('pg'), data: b.data, valor: b.valor, principal: div.principal, encargos: div.encargos, forma: b.forma || 'Boleto', contaId: b.contaId, obs: b.obs || '', comprovante: b.comprovante || null, registradoPor: u.nome, registradoEm: agoraISO(), receitaIds: [] };
  const comp = cob.competencia.split('-').reverse().join('/');
  const base = { condoId: cob.condoId, unidadeId: cob.unidadeId, competencia: Calc.mesDe(b.data), recebimento: b.data, forma: pg.forma, contaId: b.contaId, status: 'recebida', obs: '', anexos: [] };
  if (div.principal > 0) { const r = Object.assign({ id: novoId('r'), descricao: `${cob.tipo} ${comp} · ${nomeU}`, categoria: 'Taxas condominiais', valor: div.principal, origem: { tipo: 'cobranca', id: cob.id, pagamentoId: pg.id } }, base); db.receitas.push(r); pg.receitaIds.push(r.id); }
  if (div.encargos > 0) { const r = Object.assign({ id: novoId('r'), descricao: `Multa e juros ${comp} · ${nomeU}`, categoria: 'Multas e juros', valor: div.encargos, origem: { tipo: 'cobranca', id: cob.id, pagamentoId: pg.id } }, base); db.receitas.push(r); pg.receitaIds.push(r.id); }
  cob.pagamentos.push(pg);
  const sit = Calc.situacao(cob, cfg, b.data);
  cob.historico.push({ data: b.data, acao: `Pagamento de R$ ${(b.valor / 100).toFixed(2).replace('.', ',')} registrado (${sit.status === 'paga' ? 'quitada' : 'parcial'})`, usuario: u.nome });
  auditar(u, 'pagamento', 'cobrancas', cob.id, `${cob.codigo} ${b.valor}`);
  salvar();
  return cob;
}

function estornarPagamento(u, cob, pgId, motivo) {
  const pg = cob.pagamentos.find(p => p.id === pgId && !p.estornado);
  if (!pg) throw new Erro(404, 'Pagamento não encontrado.');
  req_(motivo, 'o motivo do estorno');
  const posteriores = cob.pagamentos.filter(p => !p.estornado && p.data > pg.data);
  if (posteriores.length) throw new Erro(400, 'Estorne primeiro os pagamentos posteriores.');
  for (const rid of pg.receitaIds || []) {
    const r = db.receitas.find(x => x.id === rid);
    if (!r) continue;
    if (lancamentoConciliado('receita', r.id)) throw new Erro(400, 'O recebimento está conciliado com o extrato. Desfaça a conciliação antes do estorno.');
    r.status = 'cancelada'; r.canceladoEm = hoje(); r.obs = (r.obs ? r.obs + ' · ' : '') + 'Estorno: ' + motivo;
  }
  pg.estornado = true; pg.estornoMotivo = motivo; pg.estornadoPor = u.nome; pg.estornadoEm = agoraISO();
  cob.historico.push({ data: hoje(), acao: `Pagamento de ${pg.data.split('-').reverse().join('/')} estornado: ${motivo}`, usuario: u.nome });
  auditar(u, 'estorno', 'cobrancas', cob.id, motivo);
  salvar();
  return cob;
}

/* monta e valida um registro novo (usado no cadastro individual e na importação em lote) */
function novoRegistro(u, col, b) {
  const x = Object.assign({}, b, { id: novoId(col.slice(0, 3)) });
  if (col === 'condominios') {
    x.ativo = true; x.composicao = [{ id: 'ord', nome: 'Taxa ordinária', tipo: 'fixo', valor: x.taxaPadrao || 0, ativo: true, ordinaria: true }, { id: 'fr', nome: 'Fundo de reserva', tipo: 'percentual', valor: 10, ativo: false }];
    x.config = { multa: 2, jurosMes: 1, descontoPontualidade: 0, rateio: 'fixo' };
    validarCadastroCondo(x);
  } else { condoExiste(x.condoId); }
  if (col === 'reservas') x.status = x.status === 'aprovada' && pode(u, 'escrever', 'espacos') ? 'aprovada' : 'solicitada';
  if (col === 'ocorrencias') { x.status = x.status || 'Aberta'; x.comentarios = []; x.historico = [{ data: hoje(), acao: 'Ocorrência aberta', usuario: u.nome }]; }
  if (col === 'receitas') { x.origem = null; if (x.status !== 'recebida') { x.status = 'prevista'; x.recebimento = ''; } }
  if (col === 'despesas') { if (x.status !== 'paga') { x.status = 'pendente'; x.pagamento = ''; } }
  if (col === 'extrato') x.conciliado = null;
  if (col === 'contratos') {
    const ja = x.aprovarAgora && podeAprovar(u); delete x.aprovarAgora;
    x.status = ja ? 'Ativo' : 'Em aprovação'; x.aprovacao = ja ? { decisao: 'aprovado', por: u.nome, em: agoraISO(), obs: 'Aprovado no cadastro' } : null;
    x.historico = [{ data: hoje(), acao: ja ? 'Cadastrado e aprovado' : 'Cadastrado — aguardando aprovação', usuario: u.nome }];
  }
  if (col === 'cotacoes') { x.status = 'Em cotação'; x.escolhida = null; x.aprovacao = null; x.propostas = Array.isArray(x.propostas) ? x.propostas : []; }
  if (col === 'ordens') {
    x.status = 'Aberta'; x.despesaId = null;
    const seq = db.ordens.reduce((m, o) => Math.max(m, Number(String(o.codigo || '').replace(/\D/g, '')) || 0), 0);
    x.codigo = 'OS-' + String(seq + 1).padStart(4, '0');
    x.historico = [{ data: hoje(), acao: 'Ordem de serviço aberta', usuario: u.nome }];
  }
  if (col === 'planos') x.execucoes = [];
  if (col === 'equipamentos') x.status = x.status || 'Operando';
  if (col === 'documentos') x.acesso = x.acesso || 'equipe';
  x.criadoEm = hoje(); x.criadoPor = u.nome;
  VALIDAR[col] && VALIDAR[col](x);
  return x;
}
const IMPORTAVEIS = ['unidades', 'moradores', 'despesas', 'receitas'];

module.exports = { dadosPara, cfgDe, previaLote, emitirLote, registrarPagamento, estornarPagamento, novoRegistro, IMPORTAVEIS };
