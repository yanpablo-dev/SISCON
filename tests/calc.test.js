/* Testes das regras de cálculo (lib/calc.js). Rodar: testar.bat  ou  runtime\node.exe --test tests/ */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Calc = require('../lib/calc.js');

const CFG = { multa: 2, jurosMes: 1 }; // 2% de multa, 1% ao mês
const cob = (extra = {}) => Object.assign({ valor: 100000, vencimento: '2026-01-10', status: 'emitida', enviada: true, pagamentos: [] }, extra);

test('datas: dias, addDias, addMeses e mesDe', () => {
  assert.equal(Calc.dias('2026-01-10', '2026-02-09'), 30);
  assert.equal(Calc.addDias('2026-02-27', 2), '2026-03-01');
  assert.equal(Calc.addDias('2028-02-28', 1), '2028-02-29'); // ano bissexto
  assert.equal(Calc.addMeses('2026-11', 3), '2027-02');
  assert.equal(Calc.addMeses('2026-01', -1), '2025-12');
  assert.equal(Calc.addMeses('2026-05', -17), '2024-12');
  assert.equal(Calc.mesDe('2026-07-15'), '2026-07');
  assert.equal(Calc.mesDe(''), '');
});

test('encargos: nada até o vencimento', () => {
  assert.deepEqual(Calc.encargosAte(100000, '2026-01-10', '2026-01-10', '2026-01-10', false, CFG), { multa: 0, juros: 0 });
  assert.deepEqual(Calc.encargosAte(0, '2026-01-10', '2026-01-10', '2026-03-10', false, CFG), { multa: 0, juros: 0 });
});

test('encargos: multa uma vez e juros simples pro rata dia', () => {
  // 30 dias de atraso sobre R$ 1.000,00 → multa R$ 20,00 e juros R$ 10,00
  assert.deepEqual(Calc.encargosAte(100000, '2026-01-10', '2026-01-10', '2026-02-09', false, CFG), { multa: 2000, juros: 1000 });
  // multa já aplicada não se repete
  assert.equal(Calc.encargosAte(100000, '2026-01-10', '2026-01-10', '2026-02-09', true, CFG).multa, 0);
  // sem configuração de multa e juros
  assert.deepEqual(Calc.encargosAte(100000, '2026-01-10', '2026-01-10', '2026-02-09', false, {}), { multa: 0, juros: 0 });
});

test('situação: emitida, pendente, paga e cancelada', () => {
  assert.equal(Calc.situacao(cob({ enviada: false }), CFG, '2026-01-05').status, 'emitida');
  assert.equal(Calc.situacao(cob(), CFG, '2026-01-05').status, 'pendente');
  const paga = Calc.situacao(cob({ pagamentos: [{ data: '2026-01-05', valor: 100000 }] }), CFG, '2026-03-01');
  assert.equal(paga.status, 'paga'); assert.equal(paga.saldo, 0);
  const canc = Calc.situacao(cob({ status: 'cancelada' }), CFG, '2026-03-01');
  assert.equal(canc.status, 'cancelada'); assert.equal(canc.saldo, 0);
  assert.equal(Calc.situacao(cob({ status: 'rascunho' }), CFG, '2026-01-05').status, 'rascunho');
});

test('situação: vencida soma principal, multa e juros', () => {
  const s = Calc.situacao(cob(), CFG, '2026-02-09');
  assert.equal(s.status, 'vencida');
  assert.equal(s.diasAtraso, 30);
  assert.equal(s.multa, 2000); assert.equal(s.juros, 1000);
  assert.equal(s.saldo, 103000);
});

test('situação: desconto reduz o valor líquido', () => {
  const s = Calc.situacao(cob({ desconto: 5000 }), CFG, '2026-01-05');
  assert.equal(s.liquido, 95000); assert.equal(s.saldo, 95000);
});

test('pagamento parcial antes do vencimento fica como parcial', () => {
  const s = Calc.situacao(cob({ pagamentos: [{ data: '2026-01-05', valor: 30000 }] }), CFG, '2026-01-08');
  assert.equal(s.status, 'parcial'); assert.equal(s.saldo, 70000); assert.equal(s.pago, 30000);
});

test('pagamento em atraso quita primeiro os encargos e os juros recomeçam do pagamento', () => {
  // 15 dias de atraso: multa 2.000 + juros 500 = 2.500 de encargos; principal abatido: 47.500
  const c = cob({ pagamentos: [{ data: '2026-01-25', valor: 50000 }] });
  const s = Calc.situacao(c, CFG, '2026-02-09');
  assert.equal(s.pagoEncargos, 2500);
  assert.equal(s.pagoPrincipal, 47500);
  assert.equal(s.principalAberto, 52500);
  assert.equal(s.multa, 0, 'multa não é cobrada duas vezes');
  assert.equal(s.juros, 263, 'juros de 15 dias sobre 52.500, arredondado');
  assert.equal(s.saldo, 52763);
  assert.equal(s.status, 'vencida');
});

test('pagamento estornado é ignorado', () => {
  const s = Calc.situacao(cob({ pagamentos: [{ data: '2026-01-05', valor: 100000, estornado: true }] }), CFG, '2026-01-06');
  assert.equal(s.status, 'pendente'); assert.equal(s.saldo, 100000);
});

test('dividirPagamento separa encargos e principal', () => {
  assert.deepEqual(Calc.dividirPagamento(cob(), CFG, '2026-02-09', 10000), { encargos: 3000, principal: 7000, saldoAntes: 103000 });
  assert.deepEqual(Calc.dividirPagamento(cob(), CFG, '2026-02-09', 1000), { encargos: 1000, principal: 0, saldoAntes: 103000 });
  assert.deepEqual(Calc.dividirPagamento(cob(), CFG, '2026-01-05', 100000), { encargos: 0, principal: 100000, saldoAntes: 100000 });
});

test('composição da taxa: fixo, percentual sobre os itens acima e rateio por fração', () => {
  const comp = [
    { id: 'a', nome: 'Taxa ordinária', tipo: 'fixo', valor: 50000, ativo: true, ordinaria: true },
    { id: 'b', nome: 'Fundo de reserva', tipo: 'percentual', valor: 10, ativo: true },
    { id: 'c', nome: 'Obra', tipo: 'fracao', valor: 120000, ativo: true },
    { id: 'd', nome: 'Inativo', tipo: 'fixo', valor: 99999, ativo: false },
  ];
  const r = Calc.composicaoUnidade(comp, { fracao: 0.25 }, 4);
  assert.deepEqual(r.itens.map(i => i.valor), [50000, 5000, 30000]);
  assert.equal(r.total, 85000);
  // taxa personalizada da unidade substitui o item ordinário (e muda a base do percentual)
  assert.equal(Calc.composicaoUnidade(comp, { fracao: 0.25, taxa: 60000 }, 4).total, 96000);
  // sem fração cadastrada, rateia igualmente entre as unidades
  assert.equal(Calc.composicaoUnidade(comp, {}, 4).itens[2].valor, 30000);
});

test('faixas de atraso', () => {
  assert.equal(Calc.faixaAtraso(0), null);
  assert.equal(Calc.faixaAtraso(30), 'ate30');
  assert.equal(Calc.faixaAtraso(31), '31a60');
  assert.equal(Calc.faixaAtraso(90), '61a90');
  assert.equal(Calc.faixaAtraso(91), 'mais90');
});
