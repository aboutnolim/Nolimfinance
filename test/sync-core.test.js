'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/sync-core.js');

const mk = () => ({
  v: 1, settings: { theme: 'auto', emergencyTarget: 0, emergencyMonths: 6, monthLimit: 0, lock: { hash: 'x' } },
  accounts: [{ id: 'a1', name: 'Carteira', initial: 0 }], categories: [{ id: 'k1', name: 'Mercado', type: 'despesa', subs: [] }],
  tx: [], cards: [], purchases: [], invoicePaid: {}, debts: [], debtPayments: [], investments: [], goals: [], serasa: [],
});
const clone = (o) => JSON.parse(JSON.stringify(o));
const tx = (id, amount) => ({ id, type: 'despesa', desc: id, amount, date: '2026-12-01', accountId: 'a1', catId: 'k1', status: 'pago' });
const sanit = (s) => C.sanitize(clone(s));
const sync = (a, b) => C.merge(a, sanit(b));

test('stamp: registro novo recebe _u; alteração atualiza; remoção vira lápide; recriação limpa lápide', () => {
  const s = mk(); s.tx.push(tx('t1', 100));
  C.stamp(s, 1000); assert.equal(s.tx[0]._u, 1000);
  assert.equal(C.stamp(s, 2000), 0); assert.equal(s.tx[0]._u, 1000, 'sem mudança não carimba');
  s.tx[0].amount = 200; assert.equal(C.stamp(s, 3000), 1); assert.equal(s.tx[0]._u, 3000);
  s.tx = []; C.stamp(s, 4000); assert.equal(s.sync.t.tx.t1, 4000);
  s.tx.push(Object.assign(tx('t1', 5), { _u: 5000 })); C.stamp(s, 5000); assert.equal(s.sync.t.tx.t1, undefined);
});

test('dois aparelhos adicionam lançamentos diferentes: os dois aparecem nos dois', () => {
  const base = mk(); C.stamp(base, 1000);
  const A = clone(base), B = clone(base);
  A.tx.push(tx('tA', 100)); C.stamp(A, 2000);
  B.tx.push(tx('tB', 200)); C.stamp(B, 2100);
  const mA = sync(A, B), mB = sync(B, A);
  assert.deepEqual(mA.tx.map((t) => t.id).sort(), ['tA', 'tB']);
  assert.deepEqual(mB.tx.map((t) => t.id).sort(), ['tA', 'tB']);
  assert.equal(C.fingerprint(mA), C.fingerprint(mB), 'junção é comutativa');
});

test('mesma edição: a mais recente vence; empate decide igual nos dois lados', () => {
  const base = mk(); base.tx.push(tx('t1', 100)); C.stamp(base, 1000);
  const A = clone(base), B = clone(base);
  A.tx[0].amount = 111; C.stamp(A, 2000); B.tx[0].amount = 222; C.stamp(B, 3000);
  assert.equal(sync(A, B).tx[0].amount, 222); assert.equal(sync(B, A).tx[0].amount, 222);
  const A2 = clone(base), B2 = clone(base); A2.tx[0].amount = 1; B2.tx[0].amount = 2; C.stamp(A2, 5000); C.stamp(B2, 5000);
  assert.equal(sync(A2, B2).tx[0].amount, sync(B2, A2).tx[0].amount);
});

test('exclusão propaga; edição posterior à exclusão ressuscita; exclusão posterior vence a edição', () => {
  const base = mk(); base.tx.push(tx('t1', 100), tx('t2', 50)); C.stamp(base, 1000);
  const A = clone(base), B = clone(base);
  A.tx = A.tx.filter((t) => t.id !== 't1'); C.stamp(A, 2000);
  const m = sync(B, A); assert.deepEqual(m.tx.map((t) => t.id), ['t2']);
  const B2 = clone(base); B2.tx[0].amount = 999; C.stamp(B2, 3000);
  assert.equal(sync(A, B2).tx.find((t) => t.id === 't1').amount, 999, 'edição mais nova que a exclusão');
  const A3 = clone(base); A3.tx = A3.tx.filter((t) => t.id !== 't2'); C.stamp(A3, 4000);
  const B3 = clone(base); B3.tx[1].amount = 1; C.stamp(B3, 3500);
  assert.deepEqual(sync(B3, A3).tx.map((t) => t.id), ['t1']);
});

test('fatura paga e desfeita sincroniza', () => {
  const base = mk(); C.stamp(base, 1000);
  const A = clone(base), B = clone(base);
  A.invoicePaid['c1|2026-12'] = { accountId: 'a1', date: '2026-12-17', amount: 500 }; C.stamp(A, 2000);
  const m = sync(B, A); assert.ok(m.invoicePaid['c1|2026-12']);
  const B2 = clone(m); C.stamp(B2, 2500); delete B2.invoicePaid['c1|2026-12']; C.stamp(B2, 3000);
  assert.equal(Object.keys(sync(A, B2).invoicePaid).length, 0);
});

test('configurações: só limite/reserva sincronizam; tema e PIN ficam no aparelho', () => {
  const A = mk(), B = mk(); C.stamp(A, 1000); C.stamp(B, 1000);
  B.settings.monthLimit = 300000; B.settings.theme = 'dark'; B.settings.lock = { hash: 'outro' }; C.stamp(B, 2000);
  const m = sync(A, B);
  assert.equal(m.settings.monthLimit, 300000); assert.equal(m.settings.theme, 'auto'); assert.deepEqual(m.settings.lock, { hash: 'x' });
  C.stamp(m, 3000); assert.equal(C.stamp(clone(m), 3500), 0, 'após a junção não há novas mudanças');
});

test('após a junção, carimbar de novo não gera mudanças (evita laço de sincronização)', () => {
  const base = mk(); C.stamp(base, 1000);
  const A = clone(base), B = clone(base); A.tx.push(tx('tA', 1)); C.stamp(A, 2000); B.tx.push(tx('tB', 2)); C.stamp(B, 2100);
  const m = sync(A, B); assert.equal(C.stamp(m, 9000), 0);
  assert.equal(C.fingerprint(sync(m, m)), C.fingerprint(m));
});

test('sanitize: ids perigosos são descartados e __proto__ aninhado não polui nada', () => {
  const evil = JSON.parse('{"tx":[{"id":"__proto__x/../","amount":1},{"id":"ok","amount":2,"nested":{"__proto__":{"polluted":true}}}],"invoicePaid":{"__proto__":{"a":1},"c|2026-01":{"accountId":"a"}},"sync":{"t":{"tx":{"__proto__":5,"z":7}},"su":1}}');
  const s = C.sanitize(evil);
  assert.deepEqual(s.tx.map((t) => t.id), ['ok']);
  assert.equal(({}).polluted, undefined); assert.equal(s.invoicePaid.a, undefined, 'sem herança por __proto__'); assert.equal(Object.getPrototypeOf(s.invoicePaid), Object.prototype); assert.equal(Object.keys(s.invoicePaid).join(), 'c|2026-01');
  assert.equal(s.sync.t.tx.z, 7); assert.equal(Object.keys(s.sync.t.tx).length, 1);
  assert.throws(() => C.sanitize(null));
});

test('adoptIds: categorias e contas com mesmo nome usam o id da nuvem', () => {
  const local = mk(); local.categories = [{ id: 'kL', name: 'Mercado', type: 'despesa', subs: [] }]; local.accounts = [{ id: 'aL', name: 'carteira', initial: 0 }];
  local.tx.push({ id: 't1', type: 'despesa', amount: 1, date: '2026-12-01', accountId: 'aL', catId: 'kL', status: 'pago' }); C.stamp(local, 1000);
  const remote = mk(); remote.categories[0].id = 'kR'; remote.accounts[0].id = 'aR'; C.stamp(remote, 900);
  const rs = sanit(remote); const n = C.adoptIds(local, rs);
  assert.equal(n, 2); assert.equal(local.tx[0].catId, 'kR'); assert.equal(local.tx[0].accountId, 'aR');
  C.stamp(local, 2000); const m = C.merge(local, rs);
  assert.equal(m.categories.length, 1); assert.equal(m.accounts.length, 1); assert.equal(m.tx[0].catId, 'kR');
});

test('adopt: aparelho novo assume a nuvem e mantém tema/PIN locais', () => {
  const remote = mk(); remote.tx.push(tx('t1', 1)); remote.settings.monthLimit = 5; C.stamp(remote, 1000);
  const local = mk(); local.settings.theme = 'dark'; local.settings.lock = { hash: 'meu' };
  const a = C.adopt(local, sanit(remote));
  assert.equal(a.tx.length, 1); assert.equal(a.settings.theme, 'dark'); assert.equal(a.settings.lock.hash, 'meu'); assert.equal(a.settings.monthLimit, 5);
  assert.equal(C.stamp(a, 5000), 0);
  assert.ok(C.isPristine(local)); local.tx.push(tx('x', 1)); assert.ok(!C.isPristine(local));
});

test('forceUp: o que só existe na nuvem é excluído e o resto recebe carimbo novo', () => {
  const remote = mk(); remote.tx.push(tx('old', 1), tx('keep', 2)); C.stamp(remote, 1000);
  const local = mk(); local.tx.push(tx('keep', 2), tx('new', 3)); C.stamp(local, 500);
  const up = C.forceUp(local, sanit(remote), 9000);
  assert.equal(up.sync.t.tx.old, 9000); assert.ok(up.tx.every((t) => t._u === 9000));
  const m = sync(remote, up); assert.deepEqual(m.tx.map((t) => t.id).sort(), ['keep', 'new']);
});

test('exclusão logo após uma junção é percebida (sem carimbar antes)', () => {
  const base = mk(); base.tx.push(tx('t1', 1)); C.stamp(base, 1000);
  const A = clone(base), B = clone(base); B.tx.push(tx('t2', 2)); C.stamp(B, 2000);
  const m = sync(A, B);                       // A recebeu t2 por junção
  m.tx = m.tx.filter((t) => t.id !== 't2');   // e excluiu na sequência
  C.stamp(m, 3000);
  assert.equal(m.sync.t.tx.t2, 3000);
  assert.deepEqual(sync(B, m).tx.map((t) => t.id), ['t1']);
});
