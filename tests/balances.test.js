const test = require('node:test');
const assert = require('node:assert');
const { ledger_, moneyProblems_ } = require('../src/server/core/balances.js');

// Invented data only.
const data = (transactions = []) => ({
  Accounts: [
    { id: 'cash', kind: 'cash', opening_pt: 10000 },
    { id: 'bank', kind: 'debit', opening_pt: 50000 },
    { id: 'card', kind: 'credit', opening_pt: 2000, limit_pt: 30000 }
  ],
  Loans: [{ id: 'toMe', opening_pt: 0, person_id: 'p1' }],
  Holdings: [{ id: 'gold', type: 'gold21', opening_qty_e4: 0, opening_cost_pt: 0 }],
  Transactions: transactions
});
let n = 0;
const tx = (type, amount_pt, extra) => Object.assign(
  { id: 't' + (++n), date: '2026-12-29', created: String(n).padStart(6, '0'), type, amount_pt }, extra);
const problems = (d, after, before = null, tab = 'Transactions') => moneyProblems_(d, tab, before, after).map((p) => p.code);

test('balances follow the transactions, and a card shows what is owed', () => {
  const l = ledger_(data([
    tx('expense', 3000, { from_account_id: 'card' }),
    tx('refund', 500, { to_account_id: 'card' }),
    tx('transfer', 4000, { from_account_id: 'bank', to_account_id: 'card' }),
    tx('income', 100, { to_account_id: 'cash' }),
    tx('lend', 700, { from_account_id: 'cash', loan_id: 'toMe' }),
    tx('repay_in', 200, { to_account_id: 'cash', loan_id: 'toMe' }),
    tx('expense', 9999, { from_account_id: 'cash', deleted_at: '2026-12-29' })
  ]));
  assert.deepStrictEqual({ ...l.accounts }, { cash: 9600, bank: 46000, card: 500 });
  assert.strictEqual(l.loans.toMe, 500);
});

test('selling takes the cost out in proportion to the quantity', () => {
  const l = ledger_(data([
    tx('buy', 9000, { from_account_id: 'bank', holding_id: 'gold', qty_e4: 30000 }),
    tx('sell', 5000, { to_account_id: 'bank', holding_id: 'gold', qty_e4: 10000 })
  ]));
  assert.deepStrictEqual(l.holdings.gold, { type: 'gold21', qty: 20000, cost: 6000 });
});

test('each limit of PRD 4', () => {
  const d = data();
  assert.deepStrictEqual(problems(d, tx('expense', 10000, { from_account_id: 'cash' })), []);
  assert.deepStrictEqual(problems(d, tx('expense', 10001, { from_account_id: 'cash' })), ['not_enough']);
  assert.deepStrictEqual(problems(d, tx('expense', 28001, { from_account_id: 'card' })), ['over_limit']);
  assert.deepStrictEqual(problems(d, tx('transfer', 2001, { from_account_id: 'bank', to_account_id: 'card' })), ['more_than_owed']);
  assert.deepStrictEqual(problems(d, tx('refund', 5000, { to_account_id: 'card' })), []);
  assert.deepStrictEqual(problems(d, tx('repay_in', 1, { to_account_id: 'cash', loan_id: 'toMe' })), ['more_than_owed']);
  assert.deepStrictEqual(problems(d, tx('sell', 1, { to_account_id: 'bank', holding_id: 'gold', qty_e4: 1 })), ['more_than_held']);
});

test('removing money that was already spent is refused', () => {
  const income = tx('income', 5000, { to_account_id: 'cash' });
  const d = data([income, tx('expense', 12000, { from_account_id: 'cash' })]);
  assert.deepStrictEqual(problems(d, { ...income, deleted_at: 'x' }, income), ['not_enough']);
});

test('a state that is already wrong can still be put right', () => {
  const d = data([tx('expense', 15000, { from_account_id: 'cash' })]); // cash is -5000
  assert.deepStrictEqual(problems(d, tx('income', 100, { to_account_id: 'cash' })), []);
  assert.deepStrictEqual(problems(d, tx('expense', 1, { from_account_id: 'cash' })), ['not_enough']);
});

test('a person with an open loan cannot be closed', () => {
  const d = { ...data(), People: [{ id: 'p1' }] };
  d.Loans[0].opening_pt = 100;
  assert.deepStrictEqual(problems(d, { id: 'p1', closed: true }, { id: 'p1' }, 'People'), ['in_use']);
});

test('balances equal transactions over many random entries, and no limit is ever passed', () => {
  let seed = 1;
  const rnd = (max) => { seed = (seed * 48271) % 2147483647; return seed % max; };
  const d = data();
  const expected = { cash: 10000, bank: 50000, card: 2000 };
  const ids = Object.keys(expected);
  let accepted = 0;
  for (let i = 0; i < 1500; i++) {
    const from = ids[rnd(3)], to = ids[rnd(3)], amount = 1 + rnd(9000);
    const t = [
      tx('expense', amount, { from_account_id: from }),
      tx('income', amount, { to_account_id: from === 'card' ? 'bank' : from }),
      tx('transfer', amount, { from_account_id: from === 'card' ? 'bank' : from, to_account_id: to })
    ][rnd(3)];
    if (t.from_account_id === t.to_account_id || problems(d, t).length) continue;
    d.Transactions.push(t);
    accepted++;
    if (t.from_account_id) expected[t.from_account_id] += t.from_account_id === 'card' ? amount : -amount;
    if (t.to_account_id) expected[t.to_account_id] += t.to_account_id === 'card' ? -amount : amount;
    assert.ok(expected.cash >= 0 && expected.bank >= 0 && expected.card <= 30000);
  }
  assert.ok(accepted > 300);
  assert.deepStrictEqual({ ...ledger_(d).accounts }, expected);
});

test('stocks: cost until a value is typed, then money added and withdrawn moves it', () => {
  const data = (holding, moves) => ({ Accounts: [{ id: 'a', kind: 'debit', opening_pt: 100000 }], Loans: [],
    Holdings: [Object.assign({ id: 'h', type: 'stocks', opening_qty_e4: 0, opening_cost_pt: 0 }, holding)],
    Transactions: moves.map(([type, amount_pt, created], i) => Object.assign(
      { id: 't' + i, date: '2026-12-01', created, type, amount_pt, holding_id: 'h' },
      type === 'buy' ? { from_account_id: 'a' } : { to_account_id: 'a' })) });
  const at = (d) => ledger_(d).holdings.h;
  assert.deepStrictEqual([at(data({ manual_value_pt: '' }, [['buy', 5000, '2']])).value,
    at(data({ manual_value_pt: '' }, [['buy', 5000, '2']])).cost], [null, 5000]);
  const typed = { manual_value_pt: 20000, opening_cost_pt: 10000, updated: '5' };
  assert.strictEqual(at(data(typed, [['buy', 5000, '2']])).value, 20000); // already inside the typed value
  const later = at(data(typed, [['buy', 5000, '6'], ['sell', 12500, '7']]));
  assert.deepStrictEqual([later.value, later.cost], [12500, 7500]);
  const sale = (holding, amount) => moneyProblems_(data(holding, []), 'Transactions', null,
    { id: 'n', date: '2026-12-02', created: '9', type: 'sell', amount_pt: amount, holding_id: 'h', to_account_id: 'a' });
  assert.deepStrictEqual(sale(typed, 20000).map((p) => p.code), []);
  assert.deepStrictEqual(sale(typed, 20001).map((p) => p.code), ['more_than_held']);
  assert.deepStrictEqual(sale({ manual_value_pt: '', opening_cost_pt: 300 }, 301).map((p) => p.code), ['more_than_held']);
});
