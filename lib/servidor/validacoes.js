/* SISCON — servidor: validacoes (extraído de server.js sem alterar a lógica) */
'use strict';
const { hoje } = require('./config');
const { db, novoId } = require('./banco');
const { Erro } = require('./http-util');

// ---------------------------------------------------------------- Validações
const req_ = (v, nome) => { if (v === undefined || v === null || String(v).trim() === '') throw new Erro(400, `Informe ${nome}.`); };
const centavos = (v, nome) => { if (!Number.isInteger(v) || v < 0) throw new Erro(400, `Valor inválido em ${nome}.`); };
const dataISO = (v, nome, opcional) => { if (opcional && !v) return; if (!/^\d{4}-\d{2}-\d{2}$/.test(v || '')) throw new Erro(400, `Data inválida em ${nome}.`); };
const condoExiste = id => { if (!db.condominios.find(c => c.id === id)) throw new Erro(400, 'Condomínio inválido.'); };
const doCondo = (col, id, condoId) => { const x = db[col].find(r => r.id === id); if (!x || x.condoId !== condoId) throw new Erro(400, 'Registro relacionado inválido.'); return x; };

const VALIDAR = {
  condominios(x) { req_(x.nome, 'o nome do condomínio'); req_(x.cnpj, 'o CNPJ'); centavos(x.taxaPadrao || 0, 'taxa padrão'); const d = Number(x.diaVencimento); if (!(d >= 1 && d <= 28)) throw new Erro(400, 'O dia de vencimento deve estar entre 1 e 28.'); },
  unidades(x) {
    req_(x.numero, 'o número da unidade'); centavos(x.taxa || 0, 'taxa');
    if (x.proprietarioCpf && !cpfValido(x.proprietarioCpf)) throw new Erro(400, 'CPF do proprietário inválido.');
    if (x.alugada) {
      req_(x.inquilinoNome, 'o nome do morador (inquilino)'); req_(x.inquilinoCpf, 'o CPF do morador (inquilino)');
      if (!cpfValido(x.inquilinoCpf)) throw new Erro(400, 'CPF do morador (inquilino) inválido.');
      if (x.proprietarioCpf && x.proprietarioCpf.replace(/\D/g, '') === x.inquilinoCpf.replace(/\D/g, '')) throw new Erro(400, 'O morador alugado não pode ter o mesmo CPF do proprietário.');
      x.status = 'Alugada';
    } else { x.inquilinoNome = ''; x.inquilinoCpf = ''; } if (db.unidades.some(u => u.id !== x.id && u.condoId === x.condoId && u.numero === x.numero && (u.bloco || '') === (x.bloco || ''))) throw new Erro(409, 'Já existe uma unidade com este número neste bloco.'); },
  moradores(x) { req_(x.nome, 'o nome'); req_(x.unidadeId, 'a unidade'); doCondo('unidades', x.unidadeId, x.condoId); if (x.cpf && x.status !== 'Inativo' && db.moradores.some(m => m.id !== x.id && m.condoId === x.condoId && m.cpf === x.cpf && m.status !== 'Inativo')) throw new Erro(409, 'Já existe um morador ativo com este CPF.'); },
  receitas(x) { req_(x.descricao, 'a descrição'); req_(x.categoria, 'a categoria'); centavos(x.valor, 'valor'); if (!x.valor) throw new Erro(400, 'Informe o valor.'); dataISO(x.competencia + '-01', 'competência'); if (x.status === 'recebida') { dataISO(x.recebimento, 'data de recebimento'); req_(x.contaId, 'a conta bancária'); } if (x.contaId) doCondo('contas', x.contaId, x.condoId); },
  despesas(x) { req_(x.descricao, 'a descrição'); req_(x.categoria, 'a categoria'); centavos(x.valor, 'valor'); if (!x.valor) throw new Erro(400, 'Informe o valor.'); dataISO(x.vencimento, 'vencimento'); dataISO(x.competencia + '-01', 'competência'); if (x.status === 'paga') { dataISO(x.pagamento, 'data de pagamento'); req_(x.contaId, 'a conta bancária'); } if (x.contaId) doCondo('contas', x.contaId, x.condoId); },
  contas(x) { req_(x.nome, 'o nome da conta'); req_(x.banco, 'o banco'); if (!Number.isInteger(x.saldoInicial)) throw new Erro(400, 'Saldo inicial inválido.'); dataISO(x.dataSaldo, 'data do saldo inicial'); },
  ocorrencias(x) { req_(x.titulo, 'o título'); req_(x.categoria, 'a categoria'); dataISO(x.abertura, 'data de abertura'); dataISO(x.prazo, 'prazo', true); },
  espacos(x) { req_(x.nome, 'o nome do espaço'); if (!(x.abertura < x.fechamento)) throw new Erro(400, 'O horário de abertura deve ser anterior ao de fechamento.'); centavos(x.valor || 0, 'valor'); },
  reservas(x) {
    req_(x.espacoId, 'o espaço'); req_(x.unidadeId, 'a unidade'); dataISO(x.data, 'data');
    const e = doCondo('espacos', x.espacoId, x.condoId); doCondo('unidades', x.unidadeId, x.condoId);
    if (x.moradorId) { const m = doCondo('moradores', x.moradorId, x.condoId); if (m.unidadeId !== x.unidadeId) throw new Erro(400, 'O morador não pertence à unidade selecionada.'); }
    if (!(x.inicio < x.fim)) throw new Erro(400, 'O horário final deve ser posterior ao inicial.');
    if (x.inicio < e.abertura || x.fim > e.fechamento) throw new Erro(400, `${e.nome} funciona das ${e.abertura} às ${e.fechamento}.`);
    if (['solicitada', 'aprovada'].includes(x.status)) {
      const conflito = db.reservas.find(r => r.id !== x.id && r.espacoId === x.espacoId && r.data === x.data && ['solicitada', 'aprovada'].includes(r.status) && x.inicio < r.fim && r.inicio < x.fim);
      if (conflito) throw new Erro(409, `Conflito de horário: já existe reserva ${conflito.status} das ${conflito.inicio} às ${conflito.fim}.`);
    }
  },
  avisos(x) { req_(x.titulo, 'o título'); dataISO(x.data, 'data'); },
  documentos(x) { req_(x.titulo, 'o título'); req_(x.categoria, 'a categoria'); dataISO(x.data, 'data'); if (!x.arquivo || !x.arquivo.id) throw new Erro(400, 'Anexe o arquivo.'); },
  contatos(x) { req_(x.unidadeId, 'a unidade'); req_(x.tipo, 'o tipo'); dataISO(x.data, 'data'); doCondo('unidades', x.unidadeId, x.condoId); },
  extrato(x) { dataISO(x.data, 'data'); if (!Number.isInteger(x.valor) || x.valor === 0) throw new Erro(400, 'Valor inválido.'); doCondo('contas', x.contaId, x.condoId); },
  fornecedores(x) {
    req_(x.nome, 'o nome do fornecedor');
    if (x.cnpj) { if (!cnpjValido(x.cnpj)) throw new Erro(400, 'CNPJ inválido (dígitos verificadores não conferem).'); if (db.fornecedores.some(f => f.id !== x.id && f.condoId === x.condoId && f.cnpj && f.cnpj.replace(/\D/g, '') === x.cnpj.replace(/\D/g, ''))) throw new Erro(409, 'Já existe um fornecedor com este CNPJ.'); }
    if (x.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x.email)) throw new Erro(400, 'E-mail inválido.');
  },
  contratos(x) {
    req_(x.objeto, 'o objeto do contrato'); req_(x.fornecedorId, 'o fornecedor'); doCondo('fornecedores', x.fornecedorId, x.condoId);
    centavos(x.valor || 0, 'valor'); dataISO(x.inicio, 'início da vigência'); dataISO(x.fim, 'fim da vigência', true);
    if (x.fim && x.fim < x.inicio) throw new Erro(400, 'O fim da vigência deve ser posterior ao início.');
    if (x.equipamentoId) doCondo('equipamentos', x.equipamentoId, x.condoId);
  },
  cotacoes(x) {
    req_(x.titulo, 'o serviço ou compra a cotar'); dataISO(x.abertura, 'data de abertura');
    if (!Array.isArray(x.propostas)) x.propostas = [];
    x.propostas.forEach(p => { req_(p.fornecedorId, 'o fornecedor da proposta'); doCondo('fornecedores', p.fornecedorId, x.condoId); centavos(p.valor, 'valor da proposta'); if (!p.valor) throw new Erro(400, 'Informe o valor de cada proposta.'); if (!p.id) p.id = novoId('prop'); });
    if (new Set(x.propostas.map(p => p.fornecedorId)).size !== x.propostas.length) throw new Erro(400, 'Cada fornecedor pode ter apenas uma proposta na cotação.');
  },
  equipamentos(x) { req_(x.nome, 'o nome do equipamento'); req_(x.tipo, 'o tipo'); dataISO(x.instalacao, 'data de instalação', true); dataISO(x.garantiaAte, 'fim da garantia', true); if (x.fornecedorId) doCondo('fornecedores', x.fornecedorId, x.condoId); },
  planos(x) {
    req_(x.titulo, 'o título da manutenção'); doCondo('equipamentos', x.equipamentoId, x.condoId);
    const p = Number(x.periodicidadeMeses); if (!(Number.isInteger(p) && p >= 1 && p <= 120)) throw new Erro(400, 'A periodicidade deve ser de 1 a 120 meses.');
    dataISO(x.proximaData, 'data da próxima execução'); if (x.fornecedorId) doCondo('fornecedores', x.fornecedorId, x.condoId);
  },
  ordens(x) {
    req_(x.titulo, 'o título da ordem de serviço'); dataISO(x.abertura, 'data de abertura'); dataISO(x.prazo, 'prazo', true);
    if (x.equipamentoId) doCondo('equipamentos', x.equipamentoId, x.condoId); if (x.fornecedorId) doCondo('fornecedores', x.fornecedorId, x.condoId);
    if (x.ocorrenciaId) doCondo('ocorrencias', x.ocorrenciaId, x.condoId); if (x.planoId) doCondo('planos', x.planoId, x.condoId);
    centavos(x.custo || 0, 'custo');
  },
};
/* plano de contas: código hierárquico (1, 1.1, 1.1.01…), único por condomínio; a conta-pai precisa existir e ser do mesmo tipo */
VALIDAR.planoContas = x => {
  x.codigo = String(x.codigo || '').trim(); x.nome = String(x.nome || '').trim();
  req_(x.codigo, 'o código da conta'); req_(x.nome, 'o nome da conta');
  if (!/^\d{1,4}(\.\d{1,4}){0,5}$/.test(x.codigo)) throw new Erro(400, 'Código inválido. Use números separados por ponto, por exemplo 2.1.01.');
  if (!['receita', 'despesa'].includes(x.tipo)) throw new Erro(400, 'Informe se a conta é de receita ou de despesa.');
  if (!['sintetica', 'analitica'].includes(x.natureza)) throw new Erro(400, 'Informe se a conta é sintética (agrupadora) ou analítica (recebe lançamentos).');
  if (x.natureza === 'sintetica') x.categoria = '';
  const doMesmo = db.planoContas.filter(c => c.condoId === x.condoId && c.id !== x.id);
  if (doMesmo.some(c => c.codigo === x.codigo)) throw new Erro(409, 'Já existe uma conta com o código ' + x.codigo + '.');
  const pai = x.codigo.includes('.') ? x.codigo.slice(0, x.codigo.lastIndexOf('.')) : '';
  if (pai) {
    const p = doMesmo.find(c => c.codigo === pai);
    if (!p) throw new Erro(400, 'Cadastre primeiro a conta-pai ' + pai + '.');
    if (p.natureza !== 'sintetica') throw new Erro(400, 'A conta-pai ' + pai + ' é analítica e não pode ter subcontas.');
    if (p.tipo !== x.tipo) throw new Erro(400, 'A conta deve ser do mesmo tipo (receita/despesa) da conta-pai ' + pai + '.');
  }
  if (x.natureza === 'analitica' && doMesmo.some(c => c.codigo.startsWith(x.codigo + '.'))) throw new Erro(400, 'Esta conta tem subcontas e precisa continuar sintética.');
  if (x.categoria && doMesmo.some(c => c.tipo === x.tipo && c.categoria === x.categoria)) throw new Erro(409, 'A categoria "' + x.categoria + '" já está vinculada a outra conta.');
  x.ativo = x.ativo !== false;
};
// vínculos opcionais de despesas com fornecedor, contrato, equipamento e ordem de serviço
const _valDesp = VALIDAR.despesas;
VALIDAR.despesas = x => { _valDesp(x); ['fornecedorId:fornecedores', 'contratoId:contratos', 'equipamentoId:equipamentos', 'ordemId:ordens'].forEach(p => { const [k, c] = p.split(':'); if (x[k]) doCondo(c, x[k], x.condoId); }); };
const _valDoc = VALIDAR.documentos;
VALIDAR.documentos = x => {
  _valDoc(x); dataISO(x.validade, 'validade', true);
  if (x.acesso && !['equipe', 'financeiro', 'gestao'].includes(x.acesso)) throw new Erro(400, 'Nível de acesso inválido.');
  if (x.vinculo && x.vinculo.id) { const col = { despesa: 'despesas', fornecedor: 'fornecedores', equipamento: 'equipamentos', contrato: 'contratos' }[x.vinculo.tipo]; if (!col) throw new Erro(400, 'Vínculo inválido.'); doCondo(col, x.vinculo.id, x.condoId); }
};
function cpfValido(v) {
  const d = String(v).replace(/\D/g, ''); if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  const dig = n => { let s = 0; for (let i = 0; i < n; i++) s += +d[i] * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return dig(9) === +d[9] && dig(10) === +d[10];
}
/* unidade alugada: o inquilino vira (ou atualiza) um morador da unidade, marcado como responsável */
function sincInquilino(usr, un, anterior) {
  if (!un.alugada) {
    // deixou de ser alugada: o inquilino anterior fica inativo (o histórico é mantido)
    if (anterior && anterior.alugada) db.moradores.filter(m => m.unidadeId === un.id && m.vinculo === 'Inquilino' && m.status === 'Ativo').forEach(m => { m.status = 'Inativo'; m.responsavel = false; });
    return;
  }
  const cpf = un.inquilinoCpf;
  // só bloqueia se a pessoa ainda mora em outra unidade (ex-morador inativo pode alugar outra)
  const outro = db.moradores.find(m => m.condoId === un.condoId && m.cpf === cpf && m.unidadeId !== un.id && m.status === 'Ativo');
  if (outro) { const ou = db.unidades.find(x => x.id === outro.unidadeId) || {}; throw new Erro(409, `O CPF ${cpf} já está cadastrado como morador da unidade ${ou.bloco ? ou.bloco + '-' : ''}${ou.numero || ''}.`); }
  const daUnidade = db.moradores.filter(m => m.unidadeId === un.id);
  // troca de inquilino: o anterior fica inativo
  daUnidade.filter(m => m.vinculo === 'Inquilino' && m.status === 'Ativo' && m.cpf !== cpf).forEach(m => { m.status = 'Inativo'; m.responsavel = false; });
  daUnidade.forEach(m => { if (m.cpf !== cpf) m.responsavel = false; });
  let m = daUnidade.find(x => x.cpf === cpf);
  if (m) Object.assign(m, { nome: un.inquilinoNome, vinculo: 'Inquilino', status: 'Ativo', responsavel: true });
  else db.moradores.push({ id: novoId('mor'), condoId: un.condoId, unidadeId: un.id, nome: un.inquilinoNome, cpf, telefone: '', email: '', vinculo: 'Inquilino', entrada: hoje(), status: 'Ativo', responsavel: true, app: false, criadoEm: hoje(), criadoPor: usr.nome });
  un.responsavel = un.inquilinoNome;
}
function cnpjValido(v) {
  const d = String(v).replace(/\D/g, ''); if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
  const calc = n => { let s = 0, p = n - 7; for (let i = 0; i < n; i++) { s += +d[i] * p--; if (p < 2) p = 9; } const r = s % 11; return r < 2 ? 0 : 11 - r; };
  return calc(12) === +d[12] && calc(13) === +d[13];
}
/* cadastro do condomínio: todos os campos são obrigatórios (aplicado ao cadastrar e ao editar pelo formulário) */
const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];
function validarCadastroCondo(x) {
  [['nome', 'o nome do condomínio'], ['cnpj', 'o CNPJ'], ['cep', 'o CEP'], ['endereco', 'o endereço'], ['cidade', 'a cidade'], ['uf', 'o estado'], ['sindico', 'o nome do síndico'], ['administradora', 'a administradora'], ['telefone', 'o telefone'], ['email', 'o e-mail']].forEach(([k, n]) => req_(x[k], n));
  if (!cnpjValido(x.cnpj)) throw new Erro(400, 'CNPJ inválido (dígitos verificadores não conferem).');
  if (db.condominios.some(c => c.id !== x.id && String(c.cnpj).replace(/\D/g, '') === String(x.cnpj).replace(/\D/g, ''))) throw new Erro(409, 'Já existe um condomínio com este CNPJ.');
  if (String(x.cep).replace(/\D/g, '').length !== 8) throw new Erro(400, 'CEP inválido.');
  if (!UFS.includes(x.uf)) throw new Erro(400, 'Estado inválido.');
  if (String(x.telefone).replace(/\D/g, '').length < 10) throw new Erro(400, 'Telefone inválido.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x.email)) throw new Erro(400, 'E-mail inválido.');
  if (!(Number.isInteger(Number(x.unidadesQtd)) && Number(x.unidadesQtd) >= 1)) throw new Erro(400, 'Informe a quantidade de unidades.');
  dataISO(x.inicio, 'início da administração');
  if (!(x.taxaPadrao > 0)) throw new Erro(400, 'Informe a taxa condominial padrão.');
}
// campos que nunca podem ser alterados pela rota genérica
const PROTEGIDOS = ['id', 'condoId', 'certificado', 'origem', 'conciliado', 'pagamentos', 'composicao', 'config', 'aprovacao', 'parcialDe', 'parciais', 'valorOriginal', 'despesaId', 'execucoes'];
/* status que só mudam pelas rotas de aprovação/conclusão */
const STATUS_CONTROLADO = ['contratos', 'cotacoes', 'ordens'];

function lancamentoConciliado(tipo, id) { return db.extrato.find(e => e.conciliado && e.conciliado.tipo === tipo && e.conciliado.id === id); }

module.exports = { req_, centavos, dataISO, condoExiste, doCondo, VALIDAR, _valDesp, _valDoc, cpfValido, sincInquilino, cnpjValido, UFS, validarCadastroCondo, PROTEGIDOS, STATUS_CONTROLADO, lancamentoConciliado };
