/*
 * Teste de ponta a ponta pela API: liga um servidor DESCARTÁVEL (pasta temporária, porta própria)
 * e percorre o fluxo real — login, cadastro, emissão em lote, pagamento em atraso e permissões.
 * Nunca usa o banco real (data/).
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Calc = require('../lib/calc.js');

const PORTA = 3190 + Math.floor(Math.random() * 9);
const BASE = `http://127.0.0.1:${PORTA}/api`;
const HOJE = '2026-03-12';
const dados = fs.mkdtempSync(path.join(os.tmpdir(), 'siscon-teste-'));
let srv;

async function chamar(metodo, url, corpo, cookie) {
  const h = { 'Content-Type': 'application/json' };
  if (metodo !== 'GET') h['X-Request-Id'] = Math.random().toString(36).slice(2);
  if (cookie) h.Cookie = cookie;
  const r = await fetch(BASE + url, { method: metodo, headers: h, body: corpo ? JSON.stringify(corpo) : undefined });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, j, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
async function entrar(email, senha) { const r = await chamar('POST', '/login', { email, senha }); assert.equal(r.status, 200, 'login ' + email); return r.cookie; }

test.before(async () => {
  srv = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: Object.assign({}, process.env, { PORT: String(PORTA), HOST: '127.0.0.1', SISCON_DADOS: dados, SISCON_HOJE: HOJE }), stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + '/me'); return; } catch (e) { await new Promise(r => setTimeout(r, 100)); } }
  throw new Error('O servidor de teste não iniciou.');
});
test.after(() => { if (srv) srv.kill(); fs.rmSync(dados, { recursive: true, force: true }); });

test('fluxo completo: cadastro, cobrança em lote, atraso, pagamento e permissões', async t => {
  let adm;
  await t.test('login recusa senha errada e exige sessão', async () => {
    assert.equal((await chamar('POST', '/login', { email: 'admin@siscon.local', senha: 'errada' })).status, 401);
    assert.equal((await chamar('GET', '/dados')).status, 401);
    adm = await entrar('admin@siscon.local', 'admin123');
  });

  let condo;
  await t.test('cadastro do condomínio valida CNPJ', async () => {
    const base = { nome: 'Residencial Teste', cep: '70000-000', endereco: 'Rua A, 1', cidade: 'Brasília', uf: 'DF', sindico: 'Ana', administradora: 'Adm', telefone: '(61) 3333-4444', email: 'c@teste.local', unidadesQtd: 2, inicio: '2026-01-01', taxaPadrao: 50000, diaVencimento: 10 };
    assert.equal((await chamar('POST', '/condominios', Object.assign({ cnpj: '11.222.333/0001-00' }, base), adm)).status, 400);
    const r = await chamar('POST', '/condominios', Object.assign({ cnpj: '11.222.333/0001-81' }, base), adm);
    assert.equal(r.status, 201); condo = r.j;
  });

  await t.test('multa acima de 2% é recusada (Código Civil)', async () => {
    const comp = [{ nome: 'Taxa ordinária', tipo: 'fixo', valor: 50000, ativo: true, ordinaria: true }];
    assert.equal((await chamar('PUT', `/condominios/${condo.id}/composicao`, { composicao: comp, config: { multa: 5, jurosMes: 1 } }, adm)).status, 400);
    assert.equal((await chamar('PUT', `/condominios/${condo.id}/composicao`, { composicao: comp, config: { multa: 2, jurosMes: 1 } }, adm)).status, 200);
  });

  let conta, unidades = [];
  await t.test('conta bancária e unidades', async () => {
    conta = (await chamar('POST', '/contas', { condoId: condo.id, nome: 'Conta corrente', banco: 'Banco', saldoInicial: 100000, dataSaldo: '2026-01-01' }, adm)).j;
    assert.ok(conta.id);
    for (const numero of ['101', '102']) { const r = await chamar('POST', '/unidades', { condoId: condo.id, bloco: 'A', numero, taxa: 0, status: 'Ocupada' }, adm); assert.equal(r.status, 201); unidades.push(r.j); }
    assert.equal((await chamar('POST', '/unidades', { condoId: condo.id, bloco: 'A', numero: '101' }, adm)).status, 409, 'unidade repetida');
  });

  const lote = { condoId: null, competencia: '2026-02', vencimento: '2026-02-10', tipo: 'Taxa condominial', unidadeIds: [] };
  await t.test('emissão em lote não duplica cobranças', async () => {
    Object.assign(lote, { condoId: condo.id, unidadeIds: unidades.map(u => u.id) });
    const r = await chamar('POST', '/cobrancas/lote', lote, adm);
    assert.equal(r.status, 201); assert.equal(r.j.criadas, 2);
    assert.equal((await chamar('POST', '/cobrancas/lote', lote, adm)).status, 409, 'segunda emissão igual é bloqueada');
    const d = (await chamar('GET', '/dados', null, adm)).j;
    assert.equal(d.cobrancas.length, 2);
    assert.ok(d.cobrancas.every(c => c.valor === 50000));
  });

  await t.test('pagamento em atraso cobra multa e juros e quita a cobrança', async () => {
    const d = (await chamar('GET', '/dados', null, adm)).j;
    const cob = d.cobrancas[0];
    const sit = Calc.situacao(cob, { multa: 2, jurosMes: 1 }, HOJE); // 30 dias de atraso
    assert.equal(sit.status, 'vencida'); assert.equal(sit.saldo, 50000 + 1000 + 500);
    assert.equal((await chamar('POST', `/cobrancas/${cob.id}/pagamento`, { data: HOJE, valor: sit.saldo + 1, contaId: conta.id }, adm)).status, 400, 'valor acima do saldo');
    assert.equal((await chamar('POST', `/cobrancas/${cob.id}/pagamento`, { data: '2026-03-13', valor: 100, contaId: conta.id }, adm)).status, 400, 'data futura');
    assert.equal((await chamar('POST', `/cobrancas/${cob.id}/pagamento`, { data: HOJE, valor: sit.saldo, contaId: conta.id, forma: 'Pix' }, adm)).status, 200);
    const d2 = (await chamar('GET', '/dados', null, adm)).j;
    const paga = d2.cobrancas.find(c => c.id === cob.id);
    assert.equal(Calc.situacao(paga, { multa: 2, jurosMes: 1 }, HOJE).status, 'paga');
    const rec = d2.receitas.filter(r => r.origem && r.origem.id === cob.id);
    assert.equal(rec.reduce((s, r) => s + r.valor, 0), sit.saldo, 'receitas geradas somam o valor pago');
    assert.deepEqual(rec.map(r => r.categoria).sort(), ['Multas e juros', 'Taxas condominiais']);
    assert.equal((await chamar('POST', `/cobrancas/${cob.id}/pagamento`, { data: HOJE, valor: 100, contaId: conta.id }, adm)).status, 400, 'cobrança já quitada');
  });

  await t.test('permissões são conferidas no servidor', async () => {
    const r = await chamar('POST', '/usuarios', { nome: 'Porteiro Teste', email: 'porteiro@teste.local', perfil: 'manutencao', senha: 'senha-teste-123' }, adm);
    assert.equal(r.status, 201);
    const port = await entrar('porteiro@teste.local', 'senha-teste-123');
    assert.equal((await chamar('POST', '/despesas', { condoId: condo.id, descricao: 'x', categoria: 'Outros', valor: 100, vencimento: HOJE, competencia: '2026-03' }, port)).status, 403);
    const d = (await chamar('GET', '/dados', null, port)).j;
    assert.ok(!d.cobrancas || d.cobrancas.length === 0, 'perfil sem acesso financeiro não recebe cobranças');
    const oc = await chamar('POST', '/ocorrencias', { condoId: condo.id, titulo: 'Lâmpada', categoria: 'Manutenção', abertura: HOJE }, port);
    assert.equal(oc.status, 201, 'mas pode registrar ocorrências');
  });
});
