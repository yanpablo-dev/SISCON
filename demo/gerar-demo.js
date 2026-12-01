/*
 * Gera um banco de DEMONSTRAÇÃO com um condomínio fictício, usando a própria API do SISCON
 * (as mesmas validações do sistema). Nada aqui é dado real.
 *
 *   node demo/gerar-demo.js [pasta]      (padrão: demo/dados)
 *
 * Depois, para abrir a demonstração:
 *   SISCON_DADOS=demo/dados SISCON_HOJE=2026-11-20 PORT=3100 node server.js
 *   (Windows: demo\iniciar-demo.bat)
 * Login: admin@siscon.local / demo1234
 */
'use strict';
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const PASTA = path.resolve(process.argv[2] || path.join(__dirname, 'dados'));
const HOJE = '2026-11-20';
const PORTA = 3180 + Math.floor(Math.random() * 9);
const BASE = `http://127.0.0.1:${PORTA}/api`;

// gerador pseudoaleatório fixo: a demonstração sai sempre igual
let semente = 20261120;
const rnd = () => { semente = (semente * 1664525 + 1013904223) >>> 0; return semente / 4294967296; };
const escolher = l => l[Math.floor(rnd() * l.length)];

function cpfFicticio(n) {
  const base = String(100000000 + n * 7919).slice(0, 9).split('').map(Number);
  const dv = b => { const s = b.reduce((t, d, i) => t + d * (b.length + 1 - i), 0); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  const d1 = dv(base); const d2 = dv(base.concat(d1));
  const c = base.concat(d1, d2).join('');
  return `${c.slice(0, 3)}.${c.slice(3, 6)}.${c.slice(6, 9)}-${c.slice(9)}`;
}

let cookie = '';
async function api(metodo, url, corpo) {
  const h = { 'Content-Type': 'application/json' };
  if (metodo !== 'GET') h['X-Request-Id'] = Math.random().toString(36).slice(2);
  if (cookie) h.Cookie = cookie;
  const r = await fetch(BASE + url, { method: metodo, headers: h, body: corpo ? JSON.stringify(corpo) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status >= 400) throw new Error(`${metodo} ${url}: ${r.status} ${j.erro || JSON.stringify(j)}`);
  const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
  return j;
}

const NOMES = ['Ana', 'Bruno', 'Carla', 'Daniel', 'Eduarda', 'Felipe', 'Gabriela', 'Henrique', 'Isabela', 'João', 'Larissa', 'Marcos', 'Natália', 'Otávio', 'Paula', 'Rafael', 'Sofia', 'Tiago', 'Vanessa', 'Vítor'];
const SOBRENOMES = ['Almeida', 'Barbosa', 'Cardoso', 'Duarte', 'Ferreira', 'Gomes', 'Lima', 'Martins', 'Nogueira', 'Oliveira', 'Pereira', 'Ribeiro', 'Santos', 'Teixeira', 'Vieira'];
const nome = () => `${escolher(NOMES)} ${escolher(SOBRENOMES)} (fictício)`;
const MESES = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];

async function gerar() {
  const condo = await api('POST', '/condominios', {
    nome: 'Residencial Jardim das Acácias (demonstração)', cnpj: '11.222.333/0001-81', cep: '70000-000',
    endereco: 'Rua Exemplo, 100', cidade: 'Brasília', uf: 'DF', sindico: 'Síndica Exemplo', administradora: 'Administradora Demonstração',
    telefone: '(61) 3000-0000', email: 'contato@demo.local', unidadesQtd: 24, inicio: '2026-01-01', taxaPadrao: 135000, diaVencimento: 10,
  });
  const C = condo.id;
  await api('PUT', `/condominios/${C}/composicao`, { composicao: [
    { nome: 'Taxa ordinária', tipo: 'fixo', valor: 120000, ativo: true, ordinaria: true },
    { nome: 'Fundo de reserva', tipo: 'fixo', valor: 15000, ativo: true },
  ], config: { multa: 2, jurosMes: 1 } });

  const conta = await api('POST', '/contas', { condoId: C, nome: 'Conta corrente', banco: 'Banco Demonstração', saldoInicial: 4500000, dataSaldo: '2026-06-01' });
  await api('POST', '/contas', { condoId: C, nome: 'Poupança — fundo de reserva', banco: 'Banco Demonstração', saldoInicial: 12000000, dataSaldo: '2026-06-01' });

  const unidades = []; let n = 1;
  for (const bloco of ['A', 'B']) for (let andar = 1; andar <= 4; andar++) for (let ap = 1; ap <= 3; ap++) {
    const alugada = rnd() < 0.25;
    const u = await api('POST', '/unidades', { condoId: C, bloco, numero: `${andar}0${ap}`, taxa: 0, status: 'Ocupada', proprietarioNome: nome(), proprietarioCpf: cpfFicticio(n++),
      alugada, inquilinoNome: alugada ? nome() : '', inquilinoCpf: alugada ? cpfFicticio(n++) : '' });
    unidades.push(u);
    if (!alugada) await api('POST', '/moradores', { condoId: C, unidadeId: u.id, nome: u.proprietarioNome, cpf: u.proprietarioCpf, tipo: 'Proprietário', telefone: '(61) 90000-0000', email: `morador${n}@demo.local`, status: 'Ativo' });
  }

  // cobranças de seis meses: a maioria paga em dia, algumas com atraso e algumas em aberto
  for (const comp of MESES) {
    const venc = comp === '2026-11' ? '2026-11-25' : `${comp}-10`; // novembro ainda a vencer
    await api('POST', '/cobrancas/lote', { condoId: C, competencia: comp, vencimento: venc, tipo: 'Taxa condominial', unidadeIds: unidades.map(u => u.id) });
  }
  const dados = await api('GET', '/dados');
  for (const cob of dados.cobrancas) {
    const r = rnd(); const recente = cob.vencimento >= '2026-11-01';
    if (recente && r < 0.5) continue; // mês atual ainda em aberto
    if (!recente && r < 0.03) continue; // inadimplentes
    const atraso = r > 0.85 ? 5 + Math.floor(rnd() * 20) : 0;
    const d = new Date(cob.vencimento + 'T12:00:00'); d.setDate(d.getDate() + atraso - (atraso ? 0 : Math.floor(rnd() * 5)));
    const data = d.toISOString().slice(0, 10) > HOJE ? HOJE : d.toISOString().slice(0, 10);
    const saldo = (await api('GET', '/dados')).cobrancas.find(c => c.id === cob.id);
    if (!saldo) continue;
    try { await api('POST', `/cobrancas/${cob.id}/pagamento`, { data, valor: cobrancaSaldo(saldo, data), contaId: conta.id, forma: escolher(['Pix', 'Boleto', 'Boleto', 'Transferência']) }); } catch (e) { /* valor com encargos fora da regra: deixa em aberto */ }
  }

  const fornecedores = {};
  for (const [nomeF, cat] of [['Limpeza Brilho Ltda (fictícia)', 'Limpeza'], ['Elevadores Sobe Bem (fictícia)', 'Elevadores'], ['Vigilância Atenta (fictícia)', 'Segurança'], ['Jardins Verdes (fictícia)', 'Manutenção']]) {
    fornecedores[cat] = await api('POST', '/fornecedores', { condoId: C, nome: nomeF, categoria: cat, telefone: '(61) 3000-1111', email: 'fornecedor@demo.local', status: 'Ativo' });
  }

  const DESPESAS = [
    ['Folha de pagamento — portaria', 'Pessoal e encargos', 820000], ['Energia elétrica — áreas comuns', 'Água e energia', 160000],
    ['Água e esgoto', 'Água e energia', 240000], ['Limpeza terceirizada', 'Limpeza', 330000], ['Manutenção dos elevadores', 'Elevadores', 150000],
    ['Vigilância noturna', 'Segurança', 280000], ['Seguro predial (parcela)', 'Seguros', 75000], ['Honorários da administradora', 'Administração', 190000],
    ['Jardinagem', 'Manutenção', 60000],
  ];
  for (const comp of MESES) {
    for (const [descricao, categoria, base] of DESPESAS) {
      const valor = Math.round(base * (0.92 + rnd() * 0.16));
      const venc = `${comp}-${categoria === 'Pessoal e encargos' ? '05' : '15'}`;
      const paga = venc <= HOJE;
      await api('POST', '/despesas', { condoId: C, descricao, categoria, valor, vencimento: venc, competencia: comp, status: paga ? 'paga' : 'pendente', pagamento: paga ? venc : '', contaId: conta.id, fornecedorId: fornecedores[categoria] ? fornecedores[categoria].id : undefined });
    }
  }
  await api('POST', '/despesas', { condoId: C, descricao: 'Pintura da fachada — bloco A', categoria: 'Obras', valor: 1850000, vencimento: '2026-09-20', competencia: '2026-09', status: 'paga', pagamento: '2026-09-20', contaId: conta.id });
  for (const comp of MESES) await api('POST', '/receitas', { condoId: C, descricao: 'Aluguel do salão de festas', categoria: 'Aluguel de áreas comuns', valor: 30000 + Math.round(rnd() * 3) * 15000, competencia: comp, status: 'recebida', recebimento: `${comp}-${comp === '2026-11' ? '18' : '25'}`, contaId: conta.id });

  const salao = await api('POST', '/espacos', { condoId: C, nome: 'Salão de festas', capacidade: 60, abertura: '08:00', fechamento: '23:00', valor: 30000, ativo: true });
  const churras = await api('POST', '/espacos', { condoId: C, nome: 'Churrasqueira', capacidade: 20, abertura: '09:00', fechamento: '22:00', valor: 15000, ativo: true });
  for (const [esp, data, ini, fim, status] of [[salao, '2026-11-22', '18:00', '23:00', 'aprovada'], [churras, '2026-11-23', '11:00', '17:00', 'solicitada'], [salao, '2026-11-29', '14:00', '20:00', 'solicitada'], [churras, '2026-12-06', '12:00', '18:00', 'aprovada']]) {
    await api('POST', '/reservas', { condoId: C, espacoId: esp.id, unidadeId: escolher(unidades).id, data, inicio: ini, fim, status });
  }

  for (const [titulo, categoria, status, abertura] of [['Lâmpada queimada na garagem', 'Manutenção', 'Aberta', '2026-11-18'], ['Barulho após as 22h — bloco B', 'Convivência', 'Em andamento', '2026-11-15'],
    ['Portão da garagem lento', 'Manutenção', 'Aberta', '2026-11-19'], ['Vazamento no hall do bloco A', 'Manutenção', 'Resolvida', '2026-11-03'], ['Encomenda extraviada', 'Portaria', 'Resolvida', '2026-10-28']]) {
    await api('POST', '/ocorrencias', { condoId: C, titulo, categoria, status, abertura, prioridade: escolher(['Baixa', 'Média', 'Alta']), unidadeId: escolher(unidades).id });
  }
  for (const [titulo, data] of [['Assembleia geral ordinária — 05/12 às 19h', '2026-11-18'], ['Dedetização das áreas comuns no sábado', '2026-11-12'], ['Nova regra de uso da churrasqueira', '2026-10-30']]) {
    await api('POST', '/avisos', { condoId: C, titulo, data, texto: 'Aviso de demonstração com dados fictícios.', publico: 'Todos' });
  }
  const elev = await api('POST', '/equipamentos', { condoId: C, nome: 'Elevador social — bloco A', tipo: 'Elevador', categoria: 'Elevadores', local: 'Bloco A', fornecedorId: fornecedores.Elevadores.id, status: 'Em operação' });
  await api('POST', '/planos', { condoId: C, titulo: 'Manutenção preventiva do elevador', equipamentoId: elev.id, periodicidadeMeses: 1, proximaData: '2026-12-01', fornecedorId: fornecedores.Elevadores.id });
}

// saldo da cobrança na data (mesma regra do sistema: multa de 2% e juros de 1% ao mês)
const Calc = require(path.join(RAIZ, 'lib', 'calc.js'));
function cobrancaSaldo(cob, data) { return Calc.situacao(cob, { multa: 2, jurosMes: 1 }, data).saldo; }

(async () => {
  if (fs.existsSync(path.join(PASTA, 'siscon-db.json'))) { console.error(`Já existe um banco em ${PASTA}. Apague a pasta para gerar de novo.`); process.exit(1); }
  fs.mkdirSync(PASTA, { recursive: true });
  const srv = spawn(process.execPath, ['server.js'], { cwd: RAIZ, env: Object.assign({}, process.env, { PORT: String(PORTA), HOST: '127.0.0.1', SISCON_DADOS: PASTA, SISCON_HOJE: HOJE, SISCON_DEMO_ONLINE: '' }), stdio: 'ignore' });
  try {
    for (let i = 0; i < 50; i++) { try { await fetch(BASE + '/me'); break; } catch (e) { await new Promise(r => setTimeout(r, 100)); } }
    await api('POST', '/login', { email: 'admin@siscon.local', senha: 'admin123' });
    await gerar();
    await api('POST', '/senha', { atual: 'admin123', nova: 'demo1234' }); // senha própria da demonstração
    console.log(`Banco de demonstração criado em ${PASTA}`);
  } catch (e) {
    console.error('Falha ao gerar a demonstração:', e.message); process.exitCode = 1;
  } finally { srv.kill(); }
})();
