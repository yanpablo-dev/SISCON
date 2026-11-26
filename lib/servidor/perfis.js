/* SISCON — servidor: perfis (extraído de server.js sem alterar a lógica) */
'use strict';


// ---------------------------------------------------------------- Perfis e permissões
const COLECOES = ['condominios', 'unidades', 'moradores', 'cobrancas', 'receitas', 'despesas', 'contas', 'extrato', 'ocorrencias', 'espacos', 'reservas', 'avisos', 'contatos', 'documentos',
  'fornecedores', 'contratos', 'cotacoes', 'equipamentos', 'planos', 'ordens', 'orcamento', 'planoContas'];
const FINANCEIRAS = ['cobrancas', 'receitas', 'despesas', 'contas', 'extrato', 'contatos', 'documentos', 'orcamento', 'cotacoes', 'contratos', 'planoContas'];
const MANUTENCAO = ['equipamentos', 'planos', 'ordens'];
/*
 * Perfis administrativos. "aprovar" = aprova contratações, cotações e reservas; "ia" = acesso ao SISCON Inteligência.
 * O perfil "funcionario" é mantido para usuários criados em versões anteriores.
 */
const PERFIS = {
  admin: { nome: 'Administrador', ler: COLECOES, escrever: [...COLECOES, 'composicao', 'usuarios'], aprovar: true, ia: true },
  sindico: { nome: 'Síndico', ler: COLECOES, escrever: ['unidades', 'moradores', 'ocorrencias', 'reservas', 'espacos', 'avisos', 'contatos', 'documentos', 'fornecedores', 'contratos', 'cotacoes', ...MANUTENCAO], aprovar: true, ia: true },
  financeiro: { nome: 'Financeiro', ler: COLECOES, escrever: ['cobrancas', 'receitas', 'despesas', 'contas', 'extrato', 'contatos', 'avisos', 'composicao', 'documentos', 'fornecedores', 'contratos', 'cotacoes', 'orcamento', 'planoContas'], aprovar: false, ia: true },
  assistente: { nome: 'Assistente administrativo', ler: COLECOES.filter(c => c !== 'extrato'), escrever: ['unidades', 'moradores', 'ocorrencias', 'reservas', 'avisos', 'contatos', 'documentos', 'fornecedores', 'cotacoes', ...MANUTENCAO], aprovar: false, ia: false },
  manutencao: { nome: 'Manutenção', ler: ['condominios', 'unidades', 'moradores', 'ocorrencias', 'espacos', 'reservas', 'avisos', 'documentos', 'fornecedores', ...MANUTENCAO], escrever: ['ocorrencias', ...MANUTENCAO], aprovar: false, ia: false },
  consulta: { nome: 'Consulta', ler: COLECOES, escrever: [], aprovar: false, ia: false },
  funcionario: { nome: 'Porteiro / funcionário (legado)', ler: COLECOES.filter(c => !FINANCEIRAS.includes(c)), escrever: ['ocorrencias', 'reservas'], aprovar: false, ia: false, legado: true },
};
const pode = (u, acao, col) => !!(u && PERFIS[u.perfil] && PERFIS[u.perfil][acao].includes(col));
const podeAprovar = u => !!(u && PERFIS[u.perfil] && PERFIS[u.perfil].aprovar);
/* LGPD: perfis operacionais não veem CPF completo nem contatos pessoais dos moradores */
const MASCARAR_PESSOAIS = ['funcionario', 'manutencao'];
/* nível de acesso de documentos: equipe (todos que veem documentos), financeiro, gestao (administrador e síndico) */
function docVisivel(u, d) {
  if (!pode(u, 'ler', 'documentos')) return false;
  if (d.acesso === 'gestao') return ['admin', 'sindico'].includes(u.perfil);
  if (d.acesso === 'financeiro') return pode(u, 'ler', 'receitas');
  return true;
}

const publicoUsuario = u => ({ id: u.id, nome: u.nome, email: u.email, perfil: u.perfil, perfilNome: PERFIS[u.perfil].nome, ativo: u.ativo, trocarSenha: !!u.trocarSenha, pedidoSenha: u.pedidoSenha ? u.pedidoSenha.em : null, permissoes: { ler: PERFIS[u.perfil].ler, escrever: PERFIS[u.perfil].escrever, aprovar: !!PERFIS[u.perfil].aprovar, ia: !!PERFIS[u.perfil].ia } });

module.exports = { COLECOES, FINANCEIRAS, MANUTENCAO, PERFIS, pode, podeAprovar, MASCARAR_PESSOAIS, docVisivel, publicoUsuario };
