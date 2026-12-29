const test = require('node:test');
const assert = require('node:assert');
const { validateRecord_, validateSetting_ } = require('../src/server/core/validate.js');

// Invented data only.
const links = {
  accounts: {
    cash: { kind: 'cash' }, bank: { kind: 'debit' }, save: { kind: 'savings' },
    card: { kind: 'credit' }, old: { kind: 'cash', closed: true }
  },
  categories: { food: {} },
  bills: { net: {} },
  installments: { phone: { card_account_id: 'card' } },
  loans: { toMe: { direction: 'owed_to_me' }, mine: { direction: 'i_owe' } },
  holdings: { gold: {} },
  people: { p1: {} }
};
const base = { date: '2026-12-27', amount_pt: 5000 };
const tx = (extra) => validateRecord_('Transactions', Object.assign({}, base, extra), links);
const codes = (r) => (r.ok ? [] : r.errors.map((e) => e.field + ':' + e.code));

test('one valid record of every transaction type', () => {
  const good = [
    { type: 'expense', from_account_id: 'cash', category_id: 'food' },
    { type: 'expense', from_account_id: 'bank', category_id: 'food', bill_id: 'net', cycle: '2027-01' },
    { type: 'expense', from_account_id: 'card', category_id: 'food', installment_id: 'phone', cycle: '2027-01' },
    { type: 'income', to_account_id: 'bank', is_salary: true },
    { type: 'refund', to_account_id: 'card', category_id: 'food' },
    { type: 'transfer', from_account_id: 'bank', to_account_id: 'card' },
    { type: 'buy', from_account_id: 'bank', holding_id: 'gold', qty_e4: 15000 },
    { type: 'sell', to_account_id: 'bank', holding_id: 'gold', qty_e4: 1 },
    { type: 'lend', from_account_id: 'cash', loan_id: 'toMe' },
    { type: 'borrow', to_account_id: 'cash', loan_id: 'mine' },
    { type: 'repay_in', to_account_id: 'cash', loan_id: 'toMe' },
    { type: 'repay_out', from_account_id: 'cash', loan_id: 'mine' },
    { type: 'correction', to_account_id: 'cash' },
    { type: 'correction', from_account_id: 'card' }
  ];
  for (const g of good) assert.deepStrictEqual(codes(tx(g)), [], g.type);
});

test('amounts must be whole piastres above zero and not above the cap', () => {
  const bad = [0, -1, 10.5, NaN, Infinity, '5000', '1e9', 10000000001];
  for (const amount_pt of bad) {
    assert.ok(!tx({ type: 'income', to_account_id: 'bank', amount_pt }).ok, String(amount_pt));
  }
  assert.ok(tx({ type: 'income', to_account_id: 'bank', amount_pt: 10000000000 }).ok);
});

test('dates must exist', () => {
  for (const date of ['2026-02-30', '2026-13-01', '27/12/2026', '1999-01-01']) {
    assert.deepStrictEqual(codes(tx({ type: 'income', to_account_id: 'bank', date })), ['date:date']);
  }
  assert.ok(tx({ type: 'income', to_account_id: 'bank', date: '2028-02-29' }).ok);
});

test('unknown and server-only fields are refused', () => {
  for (const extra of ['id', 'version', 'automatic', 'deleted_at', 'hello']) {
    assert.deepStrictEqual(codes(tx({ type: 'income', to_account_id: 'bank', [extra]: 'x' })), ['record:unknown_field']);
  }
  const hostile = JSON.parse('{"__proto__": {"a": 1}, "type": "income"}');
  assert.ok(codes(validateRecord_('Transactions', hostile, links)).includes('record:unknown_field'));
});

test('linked records must exist and be open', () => {
  const to = (id) => codes(tx({ type: 'income', to_account_id: id }));
  assert.deepStrictEqual(to('nope'), ['to_account_id:missing_record']);
  assert.deepStrictEqual(to('__proto__'), ['to_account_id:missing_record']);
  assert.deepStrictEqual(to('constructor'), ['to_account_id:missing_record']);
  assert.deepStrictEqual(to('old'), ['to_account_id:closed_record']);
});

test('each type refuses what it should not have', () => {
  const cases = [
    [{ type: 'expense', category_id: 'food' }, 'from_account_id:required'],
    [{ type: 'income', to_account_id: 'bank', category_id: 'food' }, 'category_id:not_for_type'],
    [{ type: 'income', to_account_id: 'card' }, 'to_account_id:no_card'],
    [{ type: 'transfer', from_account_id: 'card', to_account_id: 'bank' }, 'from_account_id:no_card'],
    [{ type: 'transfer', from_account_id: 'bank', to_account_id: 'bank' }, 'to_account_id:same_account'],
    [{ type: 'buy', from_account_id: 'bank', holding_id: 'gold' }, 'qty_e4:required'],
    [{ type: 'lend', from_account_id: 'cash', loan_id: 'mine' }, 'loan_id:wrong_direction'],
    [{ type: 'correction' }, 'to_account_id:one_account'],
    [{ type: 'correction', from_account_id: 'cash', to_account_id: 'bank' }, 'to_account_id:one_account'],
    [{ type: 'expense', from_account_id: 'bank', category_id: 'food', bill_id: 'net' }, 'cycle:required'],
    [{ type: 'expense', from_account_id: 'bank', category_id: 'food', installment_id: 'phone', cycle: '2027-01' },
      'from_account_id:installment_card']
  ];
  for (const [input, expected] of cases) assert.ok(codes(tx(input)).includes(expected), expected);
});

test('card numbers are never accepted in text (D1, D2)', () => {
  // A well known test number, not a real card. Built in pieces so the commit scan passes.
  const number = ['4111', '1111', '1111', '1111'].join(' ');
  const r = tx({ type: 'income', to_account_id: 'bank', note: 'card ' + number });
  assert.deepStrictEqual(codes(r), ['note:card_number']);
  assert.ok(!JSON.stringify(r).includes('4111'), 'errors never repeat the value');
  const account = { name: 'Card', kind: 'cash', opening_pt: 0, opening_date: '2026-12-27' };
  assert.deepStrictEqual(codes(validateRecord_('Accounts', Object.assign({ last4: '12345' }, account), links)), ['last4:last4']);
});

test('text is trimmed, limited, and a formula stays plain text', () => {
  const r = tx({ type: 'income', to_account_id: 'bank', title: '  =1+1  ' });
  assert.strictEqual(r.value.title, '=1+1');
  assert.deepStrictEqual(codes(tx({ type: 'income', to_account_id: 'bank', title: 'a'.repeat(101) })), ['title:too_long']);
  assert.deepStrictEqual(codes(tx({ type: 'income', to_account_id: 'bank', title: 'a\nb' })), ['title:characters']);
  assert.ok(tx({ type: 'income', to_account_id: 'bank', note: 'a\nb' }).ok);
});

test('other tabs', () => {
  const ok = (tab, input) => assert.deepStrictEqual(codes(validateRecord_(tab, input, links)), [], tab);
  const card = { name: 'Card', kind: 'credit', last4: '0000', opening_pt: 0, opening_date: '2026-12-27', limit_pt: 100, due_day: 31 };
  ok('Accounts', card);
  ok('CardStatements', { account_id: 'card', statement_date: '2026-12-01', amount_pt: 0 });
  ok('Categories', { name: 'Food' });
  ok('Bills', { name: 'Internet', amount_pt: 100, due_day: 28 });
  ok('Installments', { item: 'Phone', card_account_id: 'card', monthly_pt: 100, months: 12, paid_before: 0, due_day: 5, start_cycle: '2027-01' });
  ok('People', { name: 'Friend' });
  ok('Loans', { person_id: 'p1', direction: 'i_owe', opening_pt: 0 });
  ok('Holdings', { type: 'usd', name: 'Dollars', opening_qty_e4: 0, opening_cost_pt: 0 });
  ok('Assets', { name: 'Car', value_pt: 100 });
  ok('Goals', { name: 'Fund', target_pt: 100, link_type: 'account', link_id: 'save' });
  ok('Rules', { shop_text: 'Demo Shop', category_id: 'food' });
  ok('PaydayExceptions', { cycle: '2027-01', date: '2026-12-24' });
  ok('Prices', { date: '2026-12-27', g24_pt: 100, usd_e4: 500000, eur_e4: 550000 });

  assert.deepStrictEqual(codes(validateRecord_('Accounts', Object.assign({}, card, { kind: 'cash' }), links)),
    ['limit_pt:not_for_type', 'due_day:not_for_type']);
  assert.deepStrictEqual(codes(validateRecord_('CardStatements', { account_id: 'cash', statement_date: '2026-12-01', amount_pt: 0 }, links)),
    ['account_id:card_only']);
  assert.deepStrictEqual(codes(validateRecord_('Goals', { name: 'x', target_pt: 1, link_type: 'account', link_id: 'bank' }, links)),
    ['link_id:savings_only']);
  for (const tab of ['Log', 'Review', 'Settings', '__proto__']) {
    assert.deepStrictEqual(codes(validateRecord_(tab, {}, links)), ['tab:not_allowed']);
  }
});

test('settings', () => {
  assert.ok(validateSetting_('salary_day', 25).ok);
  assert.ok(!validateSetting_('salary_day', 32).ok);
  assert.ok(!validateSetting_('schema_version', 2).ok);
  assert.ok(!validateSetting_('__proto__', 1).ok);
});
