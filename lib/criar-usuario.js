/*
 * SISCON — criador de usuário e senha pelo terminal.
 * Útil quando ninguém consegue entrar no sistema (ex.: senha do administrador esquecida).
 * O servidor precisa estar FECHADO, pois ele mantém o banco em memória e sobrescreveria a alteração.
 */
const fs = require('fs');
const path = require('path');
const net = require('net');
const crypto = require('crypto');
const readline = require('readline');
const Seed = require('./seed');

const DB_FILE = path.join(__dirname, '..', 'data', 'siscon-db.json');
const PORT = Number(process.env.PORT || 3000);
const PERFIS = { 1: ['admin', 'Administrador'], 2: ['sindico', 'Síndico'], 3: ['financeiro', 'Financeiro'], 4: ['funcionario', 'Porteiro / funcionário'], 5: ['consulta', 'Consulta'] };

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
// respostas enfileiradas: funciona tanto digitando quanto com entrada redirecionada
const fila = [], esperando = [];
rl.on('line', l => { const a = l.trim(); if (esperando.length) esperando.shift()(a); else fila.push(a); });
rl.on('close', () => { while (esperando.length) esperando.shift()(''); });
const pergunta = q => { process.stdout.write(q); return fila.length ? Promise.resolve(fila.shift()) : new Promise(r => esperando.push(r)); };

function gerarSenha(tam = 12) {
  const grupos = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnpqrstuvwxyz', '23456789', '@#$%*!?'];
  const todos = grupos.join('');
  const s = grupos.map(g => g[crypto.randomInt(g.length)]);
  while (s.length < tam) s.push(todos[crypto.randomInt(todos.length)]);
  for (let i = s.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [s[i], s[j]] = [s[j], s[i]]; }
  return s.join('');
}
function sugerirLogin(nome, existentes) {
  const p = nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z\s]/g, '').split(/\s+/).filter(x => x && !['da', 'de', 'do', 'das', 'dos', 'e'].includes(x));
  const base = p.length > 1 ? p[0] + '.' + p[p.length - 1] : (p[0] || 'usuario');
  let email = base + '@siscon.local', n = 2;
  while (existentes.has(email)) email = base + n++ + '@siscon.local';
  return email;
}
function portaEmUso() {
  return new Promise(r => { const s = net.connect(PORT, '127.0.0.1'); s.once('connect', () => { s.destroy(); r(true); }); s.once('error', () => r(false)); });
}
function salvar(db) {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  if (fs.existsSync(DB_FILE)) fs.copyFileSync(DB_FILE, DB_FILE + '.antes-criar-usuario');
  fs.writeFileSync(DB_FILE + '.tmp', JSON.stringify(db)); fs.renameSync(DB_FILE + '.tmp', DB_FILE);
}
function mostrar(nome, email, senha, perfil) {
  console.log('\n  ==============================================');
  console.log('   DADOS DE ACESSO — entregue ao usuário');
  console.log('  ----------------------------------------------');
  console.log('   Nome:          ' + nome);
  console.log('   Usuário:       ' + email);
  console.log('   Senha inicial: ' + senha);
  console.log('   Perfil:        ' + perfil);
  console.log('  ==============================================');
  console.log('   No primeiro acesso o sistema pedirá a troca da senha.\n');
}

(async () => {
  console.log('\n  SISCON — Criador de usuário e senha\n');
  if (await portaEmUso()) {
    console.log(`  O servidor do SISCON está aberto (porta ${PORT}).`);
    console.log('  Feche a janela do servidor e execute este programa novamente.');
    console.log('  Com o sistema aberto, crie usuários em Configurações › Usuários e permissões.\n');
    rl.close(); return;
  }
  const db = fs.existsSync(DB_FILE) ? JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) : Seed.vazio(Seed.usuariosPadrao());
  const existentes = new Set(db.usuarios.map(u => u.email.toLowerCase()));

  console.log('  1) Criar novo usuário');
  console.log('  2) Redefinir senha de um usuário existente');
  console.log('  3) Listar usuários');
  const op = await pergunta('\n  Escolha [1-3]: ');

  if (op === '3') {
    console.log('');
    db.usuarios.forEach(u => console.log(`   ${u.ativo ? ' ' : 'x'} ${u.email.padEnd(32)} ${u.nome}  (${u.perfil})`));
    console.log('');
  } else if (op === '2') {
    const email = (await pergunta('  E-mail do usuário: ')).toLowerCase();
    const u = db.usuarios.find(x => x.email.toLowerCase() === email);
    if (!u) { console.log('\n  Usuário não encontrado. Use a opção 3 para listar.\n'); rl.close(); return; }
    let senha = await pergunta('  Nova senha (Enter para gerar automaticamente): ');
    if (!senha) senha = gerarSenha();
    if (senha.length < 8) { console.log('\n  A senha deve ter pelo menos 8 caracteres.\n'); rl.close(); return; }
    Object.assign(u, Seed.hashSenha(senha), { trocarSenha: true, ativo: true });
    salvar(db);
    mostrar(u.nome, u.email, senha, (Object.values(PERFIS).find(p => p[0] === u.perfil) || [, u.perfil])[1]);
  } else if (op === '1') {
    const nome = await pergunta('  Nome completo: ');
    if (!nome) { console.log('\n  Informe o nome.\n'); rl.close(); return; }
    const sugestao = sugerirLogin(nome, existentes);
    const email = ((await pergunta(`  Usuário/e-mail [${sugestao}]: `)) || sugestao).toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { console.log('\n  E-mail inválido.\n'); rl.close(); return; }
    if (existentes.has(email)) { console.log('\n  Este e-mail já está cadastrado. Use a opção 2 para redefinir a senha.\n'); rl.close(); return; }
    console.log('\n  Perfis: 1) Administrador  2) Síndico  3) Financeiro  4) Porteiro/funcionário  5) Consulta');
    const p = PERFIS[await pergunta('  Perfil [1-5]: ')];
    if (!p) { console.log('\n  Perfil inválido.\n'); rl.close(); return; }
    let senha = await pergunta('  Senha (Enter para gerar automaticamente): ');
    if (!senha) senha = gerarSenha();
    if (senha.length < 8) { console.log('\n  A senha deve ter pelo menos 8 caracteres.\n'); rl.close(); return; }
    db.usuarios.push(Object.assign({ id: 'usr-' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'), nome, email, perfil: p[0], ativo: true, lidas: [], trocarSenha: true }, Seed.hashSenha(senha)));
    salvar(db);
    mostrar(nome, email, senha, p[1]);
  } else {
    console.log('\n  Opção inválida.\n');
  }
  rl.close();
})();
