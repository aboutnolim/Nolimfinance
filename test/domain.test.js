'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../js/domain.js');

const card = { id: 'c1', name: 'Visa', limit: 500000, closeDay: 10, dueDay: 17 };
const base = () => ({
  settings: { emergencyTarget: 0 },
  accounts: [{ id: 'a1', name: 'Conta', initial: 100000 }, { id: 'a2', name: 'Poupança', initial: 0 }],
  categories: [{ id: 'k1', name: 'Mercado', type: 'despesa', budget: 0 }, { id: 'k2', name: 'Salário', type: 'receita' }],
  tx: [], cards: [card], purchases: [], invoicePaid: {}, debts: [], investments: [], goals: [],
});

test('dinheiro: formatação e leitura brasileira', () => {
  assert.equal(D.brl(123456), 'R$\u00a01.234,56');
  assert.equal(D.brl(-5), '-R$\u00a00,05');
  assert.equal(D.parseMoney('1.234,56'), 123456);
  assert.equal(D.parseMoney('R$ 12,5'), 1250);
  assert.equal(D.parseMoney('12.50'), 1250);
  assert.equal(D.parseMoney('1.234'), 123400);
  assert.equal(D.parseMoney('1,234.56'), 123456);
  assert.equal(D.fmtDate('2026-03-05'), '05/03/2026');
});

test('parcelas: soma exata, última absorve a diferença', () => {
  const p = D.splitInstallments(10000, 3);
  assert.deepEqual(p, [3333, 3333, 3334]);
  assert.equal(p.reduce((a, b) => a + b, 0), 10000);
});

test('fatura: compra até o fechamento entra no ciclo atual; depois, no seguinte', () => {
  // fecha dia 10, vence dia 17 (mesmo mês)
  assert.deepEqual(D.installmentInvoice('2026-03-10', 0, card), { closeKey: '2026-03', dueKey: '2026-03' });
  assert.deepEqual(D.installmentInvoice('2026-03-11', 0, card), { closeKey: '2026-04', dueKey: '2026-04' });
  // vencimento antes do fechamento => vence no mês seguinte ao fechamento
  const c2 = { closeDay: 25, dueDay: 5 };
  assert.deepEqual(D.installmentInvoice('2026-03-20', 0, c2), { closeKey: '2026-03', dueKey: '2026-04' });
  assert.deepEqual(D.installmentInvoice('2026-03-26', 0, c2), { closeKey: '2026-04', dueKey: '2026-05' });
});

test('distribuição de parcelas entre meses, virada de ano', () => {
  const s = base();
  s.purchases.push({ id: 'p1', cardId: 'c1', name: 'TV', amount: 120000, date: '2026-11-20', n: 4, catId: 'k1' });
  const inv = D.cardInvoices(s, card);
  assert.deepEqual(Object.keys(inv).sort(), ['2026-12', '2027-01', '2027-02', '2027-03']);
  assert.equal(inv['2026-12'].total, 30000);
  assert.equal(inv['2027-03'].items[0].no, 4);
  assert.equal(inv['2026-12'].dueDate, '2026-12-17');
});

test('limite: comprometido soma faturas não pagas; pagar libera limite', () => {
  const s = base();
  s.purchases.push({ id: 'p1', cardId: 'c1', name: 'A', amount: 60000, date: '2026-03-05', n: 3, catId: 'k1' });
  let l = D.cardLimits(s, card);
  assert.equal(l.committed, 60000); assert.equal(l.available, 440000);
  s.invoicePaid['c1|2026-03'] = { accountId: 'a1', date: '2026-03-17', amount: 20000 };
  l = D.cardLimits(s, card);
  assert.equal(l.committed, 40000);
  assert.equal(D.currentInvoice(s, card).key, '2026-04');
});

test('saldo das contas: pagos/recebidos, transferência e fatura paga', () => {
  const s = base();
  s.tx.push(
    { id: 't1', type: 'receita', amount: 500000, date: '2026-03-01', accountId: 'a1', status: 'recebido', catId: 'k2' },
    { id: 't2', type: 'despesa', amount: 20000, date: '2026-03-02', accountId: 'a1', status: 'pago', catId: 'k1' },
    { id: 't3', type: 'despesa', amount: 99999, date: '2026-03-03', accountId: 'a1', status: 'pendente', catId: 'k1' },
    { id: 't4', type: 'transferencia', amount: 30000, date: '2026-03-04', accountId: 'a1', toAccountId: 'a2', status: 'pago' },
  );
  assert.equal(D.accountBalance(s, 'a1'), 100000 + 500000 - 20000 - 30000);
  assert.equal(D.accountBalance(s, 'a2'), 30000);
  s.invoicePaid['c1|2026-03'] = { accountId: 'a1', date: '2026-03-17', amount: 10000 };
  assert.equal(D.accountBalance(s, 'a1'), 100000 + 500000 - 20000 - 30000 - 10000);
  assert.equal(D.totalBalance(s), 540000 + 30000);
});

test('estatísticas do mês: receitas, despesas, faturas e categorias', () => {
  const s = base();
  s.tx.push(
    { id: 't1', type: 'receita', amount: 400000, date: '2026-03-05', accountId: 'a1', status: 'recebido', catId: 'k2' },
    { id: 't2', type: 'despesa', amount: 50000, date: '2026-03-06', accountId: 'a1', status: 'pago', catId: 'k1' },
    { id: 't3', type: 'transferencia', amount: 1, date: '2026-03-06', accountId: 'a1', toAccountId: 'a2', status: 'pago' },
  );
  s.purchases.push({ id: 'p1', cardId: 'c1', name: 'X', amount: 30000, date: '2026-03-02', n: 1, catId: 'k1' });
  const m = D.monthStats(s, '2026-03');
  assert.equal(m.receitas, 400000); assert.equal(m.despesas, 80000);
  assert.equal(m.saldo, 320000); assert.equal(m.faturas, 30000); assert.equal(m.byCat.k1, 80000);
});

test('dívidas: avalanche economiza mais juros que bola de neve quando a maior taxa é a maior dívida', () => {
  const debts = [
    { id: 'd1', name: 'Cartão', balance: 300000, rate: 5, payment: 30000 },
    { id: 'd2', name: 'Empréstimo', balance: 100000, rate: 2, payment: 15000 },
  ];
  const c = D.compareDebtStrategies(debts, 20000);
  assert.ok(c.snow.finished && c.aval.finished && c.base.finished);
  assert.ok(c.aval.interest <= c.snow.interest);
  assert.ok(c.aval.months <= c.base.months);
  assert.ok(c.savingAval >= c.savingSnow);
  assert.equal(c.snow.order[0].id, 'd2');
  assert.equal(c.aval.order[0].id, 'd1');
  assert.equal(c.aval.series[c.aval.series.length - 1], 0);
});

test('dívidas: parcela menor que os juros nunca quita', () => {
  const r = D.simulateDebts([{ id: 'x', name: 'x', balance: 1000000, rate: 10, payment: 50000 }], 'avalanche', 0);
  assert.equal(r.finished, false); assert.equal(r.months, null);
});

test('dívidas: pagamento extra reduz prazo', () => {
  const d = [{ id: 'x', name: 'x', balance: 100000, rate: 2, payment: 10000 }];
  const a = D.simulateDebts(d, 'avalanche', 0), b = D.simulateDebts(d, 'avalanche', 10000);
  assert.ok(b.months < a.months); assert.ok(b.interest < a.interest);
});

test('dívidas: conferência manual de 1 mês (juros 1% sobre 1000,00 pagando 100,00)', () => {
  const r = D.simulateDebts([{ id: 'x', name: 'x', balance: 100000, rate: 1, payment: 10000 }], 'minimo', 0);
  assert.equal(r.series[1], 100000 + 1000 - 10000);
});

test('juros compostos: valor futuro conhecido', () => {
  // 1000 a 12% a.a. por 12 meses, sem aportes = 1120
  const r = D.futureValue(100000, 0, 12, 12);
  assert.ok(Math.abs(r.final - 112000) <= 1);
  // sem rendimento: só soma os aportes
  const z = D.futureValue(0, 10000, 0, 12);
  assert.equal(z.final, 120000); assert.equal(z.interest, 0);
  // aportes com rendimento superam o investido
  const w = D.futureValue(0, 10000, 12, 12);
  assert.ok(w.final > w.invested);
});

test('investimento: valor atual cresce com o tempo e considera aportes', () => {
  const inv = { initial: 100000, rate: 10, startDate: '2025-01-01', contribs: [{ date: '2025-07-01', amount: 50000 }] };
  const v = D.investmentValueAt(inv, '2026-01-01');
  assert.ok(v > 150000 && v < 170000);
  assert.equal(D.investmentValueAt(inv, '2024-12-31'), 0);
  assert.equal(D.investmentInvested(inv), 150000);
});

test('metas: aporte mensal necessário', () => {
  const g = { target: 1200000, saved: 200000, date: '2027-06-15' };
  const r = D.goalMonthly(g, '2026-12-21');
  assert.equal(r.months, 6); assert.equal(r.monthly, Math.ceil(1000000 / 6));
  assert.equal(D.goalMonthly({ target: 100, saved: 100, date: '2027-01-01' }, '2026-12-21').monthly, 0);
  assert.equal(D.goalMonthly({ target: 100000, saved: 0, date: '2020-01-01' }, '2026-12-21').months, 1);
});

test('visão anual: acumulado e projeção para meses futuros', () => {
  const s = base();
  for (const m of ['2026-10', '2026-11', '2026-12']) {
    s.tx.push({ id: 'r' + m, type: 'receita', amount: 500000, date: m + '-05', accountId: 'a1', status: 'recebido', catId: 'k2' });
    s.tx.push({ id: 'd' + m, type: 'despesa', amount: 300000, date: m + '-06', accountId: 'a1', status: 'pago', catId: 'k1' });
  }
  const y = D.yearView(s, 2026, '2026-12-21');
  assert.equal(y.months[9].saldo, 200000);
  assert.equal(y.months[11].acum, 600000);
  const y2 = D.yearView(s, 2027, '2026-12-21');
  assert.ok(y2.months.every((m) => m.proj));
  assert.equal(y2.months[0].receitas, 500000); assert.equal(y2.months[0].despesas, 300000);
});

test('assistente: alerta orçamento e vencimento próximo', () => {
  const s = base();
  s.categories[0].budget = 10000;
  s.tx.push({ id: 't1', type: 'despesa', amount: 20000, date: '2026-12-10', accountId: 'a1', status: 'pago', catId: 'k1' });
  s.tx.push({ id: 't2', type: 'despesa', amount: 9000, date: '2026-12-23', accountId: 'a1', status: 'pendente', catId: 'k1', desc: 'Luz' });
  const tips = D.assistant(s, '2026-12-21').map((t) => t.text).join(' | ');
  assert.match(tips, /Orçamento de Mercado ultrapassado/);
  assert.match(tips, /Luz vence em 2 dia/);
});

test('datas: mês com 31 dias e dia de fechamento 31', () => {
  assert.equal(D.addMonths('2026-01-31', 1), '2026-02-28');
  const c = { closeDay: 31, dueDay: 10 };
  assert.deepEqual(D.installmentInvoice('2026-02-28', 0, c), { closeKey: '2026-02', dueKey: '2026-03' });
});

test('limite de gastos: prioridade usuário > orçamentos > receitas; status verde/vermelho', () => {
  const s = base();
  assert.deepEqual(D.spendingLimit(s, '2026-12', 0), { value: 0, source: 'sem limite definido' });
  assert.equal(D.spendingLimit(s, '2026-12', 500000).value, 500000);
  s.categories[0].budget = 120000;
  assert.equal(D.spendingLimit(s, '2026-12', 500000).value, 120000);
  s.settings.monthLimit = 300000;
  assert.equal(D.spendingLimit(s, '2026-12', 500000).value, 300000);
  assert.equal(D.limitStatus(300000, 300000), 'ok');
  assert.equal(D.limitStatus(300001, 300000), 'bad');
  assert.equal(D.limitStatus(10, 0), 'none');
});

test('atraso: pendente com data anterior a hoje', () => {
  assert.equal(D.isOverdue('2026-12-20', '2026-12-21'), true);
  assert.equal(D.isOverdue('2026-12-21', '2026-12-21'), false);
});

test('assistente: alerta quando gastos passam do limite mensal', () => {
  const s = base(); s.settings.monthLimit = 10000;
  s.tx.push({ id: 't1', type: 'despesa', amount: 25000, date: '2026-12-10', accountId: 'a1', status: 'pago', catId: 'k1' });
  assert.match(D.assistant(s, '2026-12-21').map((t) => t.text).join('|'), /acima do limite/);
});

test('ask: responde sobre compra, dia e dívidas com base nos dados', () => {
  const st = { categories: [{ id: 'c1', name: 'Mercado', type: 'despesa' }], tx: [{ id: 't1', type: 'despesa', amount: 40000, date: '2026-12-02', status: 'pago', catId: 'c1', desc: 'x', accId: 'a1' }],
    cards: [], accounts: [{ id: 'a1', name: 'Conta', initial: 100000 }], debts: [{ id: 'd1', name: 'Loja', balance: 50000, rate: 5, payment: 5000, status: 'ativa' }], goals: [], investments: [], settings: { monthLimit: 100000 } };
  const a = D.ask(st, 'posso comprar 300,00?', '2026-12-10');
  assert.match(a.text, /Cabe/);
  const b = D.ask(st, 'posso comprar R$ 5.000', '2026-12-10');
  assert.match(b.text, /não cobre/);
  assert.match(D.ask(st, 'Quanto posso gastar por dia?', '2026-12-10').text, /por dia/);
  assert.match(D.ask(st, 'qual dívida pagar primeiro', '2026-12-10').text, /Loja/);
  assert.match(D.ask(st, 'blablabla', '2026-12-10').text, /Ainda não entendi/);
});

test('benefícios ficam fora do saldo do mês e do saldo de pagamento', () => {
  const st = { categories: [], tx: [
    { id: 'r1', type: 'receita', amount: 500000, date: '2026-12-05', status: 'recebido', accountId: 'a1', catId: null, desc: 'Salário' },
    { id: 'r2', type: 'receita', amount: 80000, date: '2026-12-05', status: 'recebido', accountId: 'b1', catId: null, desc: 'Vale' },
    { id: 'd1', type: 'despesa', amount: 25000, date: '2026-12-06', status: 'pago', accountId: 'b1', catId: null, desc: 'Mercado' },
    { id: 'd2', type: 'despesa', amount: 10000, date: '2026-12-07', status: 'pago', accountId: 'a1', catId: null, desc: 'Luz' }],
    cards: [], debts: [], goals: [], investments: [], settings: {}, invoicePaid: {},
    accounts: [{ id: 'a1', name: 'Banco', type: 'corrente', initial: 0 }, { id: 'b1', name: 'Alelo', type: 'vale alimentação', initial: 0 }] };
  const m = D.monthStats(st, '2026-12');
  assert.equal(m.receitas, 500000); assert.equal(m.despesas, 10000); assert.equal(m.saldo, 490000);
  assert.equal(D.totalBalance(st), 490000); assert.equal(D.benefitBalance(st), 55000);
  const b = D.benefitMonth(st, '2026-12', '2026-12-10')[0];
  assert.deepEqual([b.entrou, b.gasto, b.saldo], [80000, 25000, 55000]);
  assert.match(D.ask(st, 'quanto tenho de vale?', '2026-12-10').lines[0], /Alelo/);
});
