/*
 * Estrutura inicial do banco do SISCON.
 * O sistema começa VAZIO: nenhum condomínio, unidade, morador ou lançamento.
 * Apenas um usuário administrador é criado para o primeiro acesso.
 */
const crypto = require('crypto');

function vazio(usuarios) {
  return {
    versao: 2, condominios: [], unidades: [], moradores: [], cobrancas: [], receitas: [], despesas: [],
    contas: [], extrato: [], ocorrencias: [], espacos: [], reservas: [], avisos: [], contatos: [], documentos: [],
    fornecedores: [], contratos: [], cotacoes: [], equipamentos: [], planos: [], ordens: [], orcamento: [], planoContas: [],
    usuarios: usuarios || [], auditoria: [],
  };
}

function hashSenha(senha, salt) {
  salt = salt || crypto.randomBytes(16).toString('hex');
  return { salt, hash: crypto.scryptSync(senha, salt, 32).toString('hex') };
}

function usuariosPadrao() {
  return [Object.assign({ id: 'usr-1', nome: 'Administrador', email: 'admin@siscon.local', perfil: 'admin', ativo: true, lidas: [], trocarSenha: true }, hashSenha('admin123'))];
}

module.exports = { vazio, hashSenha, usuariosPadrao };
