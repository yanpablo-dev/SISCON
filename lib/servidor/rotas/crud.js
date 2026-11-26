/* SISCON — rotas da API: cadastro, edição e exclusão genéricos das coleções (trecho de server.js sem alterar a lógica) */
'use strict';
const { hoje } = require('../config');
const { db, salvar, auditar, diferencas } = require('../banco');
const { COLECOES, pode, podeAprovar, docVisivel } = require('../perfis');
const { Erro, lerCorpo } = require('../http-util');
const { VALIDAR, sincInquilino, validarCadastroCondo, PROTEGIDOS, STATUS_CONTROLADO, lancamentoConciliado } = require('../validacoes');
const { novoRegistro } = require('../regras');
const { NAO_TRATADO: _NT } = require('../http-util');

module.exports = async function rotas_crud(ctx) {
  const { req, res, url, metodo, partes, rid, responder, u, exigir } = ctx; // eslint-disable-line no-unused-vars
  // ---- CRUD genérico
  const col = partes[0];
  if (!COLECOES.includes(col)) throw new Erro(404, 'Rota não encontrada.');
  if (col === 'cobrancas') throw new Erro(400, 'Use as operações específicas de cobrança.');
  if (col === 'orcamento') throw new Erro(400, 'Use a tela de orçamento anual para gravar o orçamento.');
  exigir(col);
  const b = metodo === 'DELETE' ? {} : await lerCorpo(req);
  PROTEGIDOS.forEach(k => { if (k !== 'condoId') delete b[k]; });

  if (metodo === 'POST' && !partes[1]) {
    const x = novoRegistro(u, col, b);
    if (col === 'unidades') sincInquilino(u, x, null);
    db[col].push(x); auditar(u, 'criar', col, x.id, x.nome || x.titulo || x.descricao || ''); salvar();
    return responder(201, x);
  }

  const atual = db[col].find(x => x.id === partes[1]);
  if (!atual) throw new Erro(404, 'Registro não encontrado.');
  if (col === 'documentos' && !docVisivel(u, atual)) throw new Erro(403, 'Documento com acesso restrito.');

  if (metodo === 'PUT') {
    if (STATUS_CONTROLADO.includes(col)) { delete b.status; delete b.escolhida; delete b.codigo; }
    if (col === 'cotacoes' && atual.status !== 'Em cotação') throw new Erro(400, 'Cotação já decidida não pode ser alterada.');
    if (col === 'contratos' && ['Encerrado', 'Cancelado', 'Rejeitado'].includes(atual.status)) throw new Erro(400, 'Contrato encerrado, cancelado ou rejeitado não pode ser alterado.');
    if (col === 'contratos' && atual.status === 'Ativo' && b.valor !== undefined && b.valor !== atual.valor && !podeAprovar(u)) throw new Erro(403, 'Alterar o valor de um contrato aprovado exige síndico ou administrador.');
    if (col === 'ordens' && ['Concluída', 'Cancelada'].includes(atual.status)) throw new Erro(400, 'Ordem de serviço encerrada não pode ser alterada.');
    if (['receitas', 'despesas'].includes(col) && atual.parcialDe && b.status && b.status !== atual.status) throw new Erro(400, 'Use “Desfazer parcial” para reverter um pagamento parcial.');
    if (['receitas', 'despesas'].includes(col) && (atual.parciais || []).length && b.valor !== undefined && b.valor !== atual.valor) throw new Erro(400, 'Este lançamento tem pagamentos parciais: o saldo é ajustado pelos próprios pagamentos.');
    if (col === 'receitas' && atual.origem) throw new Erro(400, 'Recebimentos de cobrança são alterados pela própria cobrança (estorno).');
    if (['receitas', 'despesas'].includes(col) && lancamentoConciliado(col === 'receitas' ? 'receita' : 'despesa', atual.id) && b.valor !== undefined && b.valor !== atual.valor) throw new Erro(400, 'Lançamento conciliado: desfaça a conciliação antes de alterar o valor.');
    if (['receitas', 'despesas'].includes(col) && atual.status === 'cancelada') throw new Erro(400, 'Lançamento cancelado não pode ser editado.');
    if (col === 'planoContas' && (b.codigo !== undefined && b.codigo !== atual.codigo || b.tipo !== undefined && b.tipo !== atual.tipo) && db.planoContas.some(c => c.condoId === atual.condoId && c.codigo.startsWith(atual.codigo + '.'))) throw new Erro(400, 'Conta com subcontas: o código e o tipo não podem ser alterados.');
    const x = Object.assign({}, atual, b, { id: atual.id, condoId: atual.condoId });
    if (col === 'ocorrencias') {
      x.comentarios = atual.comentarios; x.historico = atual.historico.slice();
      if (b.comentario) x.comentarios = atual.comentarios.concat([{ data: hoje(), autor: u.nome, texto: String(b.comentario).slice(0, 2000) }]);
      delete x.comentario;
      if (b.status && b.status !== atual.status) { x.historico.push({ data: hoje(), acao: 'Status alterado para ' + b.status, usuario: u.nome }); if (b.status === 'Resolvida') x.conclusao = hoje(); }
      if (b.responsavel && b.responsavel !== atual.responsavel) x.historico.push({ data: hoje(), acao: 'Responsável: ' + b.responsavel, usuario: u.nome });
    }
    if (col === 'reservas' && b.status && b.status !== atual.status && ['aprovada', 'rejeitada'].includes(b.status) && !pode(u, 'escrever', 'espacos')) throw new Erro(403, 'Somente síndico ou administrador aprovam reservas.');
    if (col === 'despesas' && atual.status === 'paga' && b.status === 'pendente') { x.pagamento = ''; if (lancamentoConciliado('despesa', atual.id)) throw new Erro(400, 'Desfaça a conciliação antes de reabrir a despesa.'); }
    if (col === 'contratos' && atual.status === 'Ativo' && b.fim && b.fim !== atual.fim) x.historico = (atual.historico || []).concat([{ data: hoje(), acao: `Vigência alterada: ${atual.fim || 'indeterminada'} → ${b.fim}`, usuario: u.nome }]);
    VALIDAR[col] && VALIDAR[col](x);
    if (col === 'condominios' && b.nome !== undefined) validarCadastroCondo(x); // edição pelo formulário completo
    const campos = diferencas(atual, x);
    if (col === 'unidades') sincInquilino(u, x, atual);
    Object.assign(atual, x); auditar(u, 'editar', col, atual.id, atual.nome || atual.titulo || atual.descricao || atual.objeto || '', campos); salvar();
    return responder(200, atual);
  }

  if (metodo === 'DELETE') {
    if (col === 'condominios') throw new Erro(400, 'Condomínios não são excluídos: desative o cadastro.');
    if (col === 'unidades' && (db.cobrancas.some(c => c.unidadeId === atual.id) || db.moradores.some(m => m.unidadeId === atual.id))) throw new Erro(400, 'A unidade possui moradores ou cobranças vinculadas. Altere o status em vez de excluir.');
    if (col === 'contas' && (db.receitas.some(r => r.contaId === atual.id) || db.despesas.some(r => r.contaId === atual.id))) throw new Erro(400, 'A conta possui lançamentos e não pode ser excluída.');
    if (col === 'espacos' && db.reservas.some(r => r.espacoId === atual.id)) throw new Erro(400, 'O espaço possui reservas. Desative-o em vez de excluir.');
    if (['receitas', 'despesas'].includes(col)) {
      // financeiro: nunca apaga — cancela preservando o histórico
      if (col === 'receitas' && atual.origem) throw new Erro(400, 'Recebimentos de cobrança são estornados pela própria cobrança.');
      if (lancamentoConciliado(col === 'receitas' ? 'receita' : 'despesa', atual.id)) throw new Erro(400, 'Desfaça a conciliação antes de cancelar.');
      atual.status = 'cancelada'; atual.canceladoEm = hoje(); atual.canceladoPor = u.nome;
      auditar(u, 'cancelar', col, atual.id, atual.descricao); salvar();
      return responder(200, atual);
    }
    if (col === 'planoContas' && db.planoContas.some(c => c.condoId === atual.condoId && c.codigo.startsWith(atual.codigo + '.'))) throw new Erro(400, 'Exclua primeiro as subcontas desta conta.');
    if (col === 'extrato' && atual.conciliado) throw new Erro(400, 'Desfaça a conciliação antes de excluir.');
    const refs = { fornecedores: ['despesas:fornecedorId', 'contratos:fornecedorId', 'equipamentos:fornecedorId', 'ordens:fornecedorId', 'planos:fornecedorId'], equipamentos: ['ordens:equipamentoId', 'planos:equipamentoId', 'despesas:equipamentoId', 'contratos:equipamentoId'] }[col];
    if (refs && refs.some(r => { const [c, k] = r.split(':'); return db[c].some(x => x[k] === atual.id); }) || (col === 'fornecedores' && db.cotacoes.some(c => c.propostas.some(p => p.fornecedorId === atual.id))))
      throw new Erro(400, 'Há registros vinculados (despesas, contratos, cotações ou ordens). Marque como inativo em vez de excluir.');
    if (col === 'contratos' && !['Em aprovação', 'Rejeitado'].includes(atual.status)) throw new Erro(400, 'Contratos aprovados não são excluídos: encerre ou cancele para manter o histórico.');
    if (col === 'cotacoes' && atual.status === 'Aprovada') throw new Erro(400, 'Cotação aprovada não pode ser excluída.');
    if (col === 'ordens' && (atual.status === 'Concluída' || atual.despesaId)) throw new Erro(400, 'Ordem concluída faz parte do histórico de manutenção e não pode ser excluída.');
    if (col === 'planos' && (atual.execucoes || []).length) throw new Erro(400, 'O plano já tem execuções registradas. Desative-o em vez de excluir.');
    db[col] = db[col].filter(x => x.id !== atual.id);
    auditar(u, 'excluir', col, atual.id, atual.nome || atual.titulo || atual.descricao || ''); salvar();
    return responder(200, { ok: true });
  }
  throw new Erro(405, 'Método não suportado.');
  return _NT;
};
