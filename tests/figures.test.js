'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const at = (...p) => path.join(__dirname, '..', ...p);
const core = {};
vm.createContext(core);
for (const f of ['balances.js', 'funds.js', 'cycle.js', 'figures.js', 'insights.js']) vm.runInContext(fs.readFileSync(at('src/server/core', f), 'utf8'), core);

/* The design's own invented sample data, turned into this app's records. */
function sample() {
  const html = fs.readFileSync(at('design-pack/app/money-manager.html'), 'utf8');
  const script = html.slice(html.indexOf('const DAY='), html.indexOf('function emptyData'));
  const design = vm.runInNewContext(script + ';seed()', { DCLogic: class {} });
  const pt = (egp) => Math.round(egp * 100);
  const loans = [];
  const loanFor = (person, direction, due) => {
    let loan = loans.find((l) => l.person === person && l.direction === direction);
    if (!loan) loans.push(loan = { id: 'ln' + loans.length, person, direction, due_date: due || '', opening_pt: 0 });
    return loan.id;
  };
  const types = { repayIn: 'repay_in' };
  const transactions = design.tx.map((t, i) => {
    const r = { id: t.id, created: String(1000 + i), date: t.date, type: types[t.type] || t.type, amount_pt: pt(t.amt),
      from_account_id: t.from || '', to_account_id: t.to || '', category_id: t.cat || '' };
    if (t.person) r.loan_id = loanFor(t.person, t.type === 'borrow' ? 'i_owe' : 'owed_to_me', t.due);
    if (t.inv) Object.assign(r, { holding_id: t.inv, qty_e4: pt(t.qty) * 100 });
    return r;
  });
  const gold = { g24: 'gold24', g21: 'gold21', g18: 'gold18', usd: 'usd', eur: 'eur', fund: 'stocks' };
  const p = design.prices;
  return {
    Accounts: design.accounts.map((a) => ({ id: a.id, kind: a.kind, opening_pt: pt(a.opening) })),
    CardStatements: [{ account_id: 'visa', statement_date: '2026-12-18', created: '1', amount_pt: pt(design.accounts[3].statement) }],
    Categories: design.cats.map((c) => ({ id: c.name, cap_pt: pt(c.cap) })),
    Bills: design.bills.map((b) => ({ id: b.id, amount_pt: pt(b.amt) })),
    Installments: design.inst.map((i) => ({ id: i.id, monthly_pt: pt(i.monthly), months: i.months, paid_before: i.before,
      start_cycle: '2026-01' })),
    Loans: loans,
    Holdings: Object.keys(gold).map((k) => ({ id: k, type: gold[k], manual_value_pt: k === 'fund' ? pt(design.fundValue) : '' })),
    Assets: design.assets.map((a) => ({ value_pt: pt(a.value) })),
    Transactions: transactions,
    PaydayExceptions: [],
    Prices: [{ date: '2026-12-27', g24_pt: pt(p.g24), g21_pt: pt(p.g21), g18_pt: pt(p.g18), usd_e4: p.usd * 1e4, eur_e4: p.eur * 1e4 }],
    Settings: { salary_day: '25' }
  };
}

test('every reference number in PRD 5', () => {
  const f = core.moneyFigures_(sample(), '2026-12-27');
  const egp = (name) => f[name] / 100;
  assert.deepStrictEqual({
    cashAndDebit: egp('cash_debit_pt'), bills: egp('unpaid_bills_pt'), cardDue: egp('cards_due_pt'),
    loansDue: egp('loans_due_pt'), available: egp('available_pt'), days: f.cycle.days_left,
    perDay: egp('safe_per_day_pt'), used: f.budget.used_pt / 100, caps: f.budget.cap_pt / 100,
    percent: Math.round(100 * f.budget.used_pt / f.budget.cap_pt),
    owed: egp('total_owed_pt'), own: egp('own_pt'), net: egp('net_worth_pt')
  }, {
    cashAndDebit: 16450, bills: 8640, cardDue: 3400, loansDue: 2000, available: 2410, days: 29,
    perDay: 83, used: 4610, caps: 21000, percent: 22, owed: 21475, own: 659560, net: 638085
  });
  assert.strictEqual(f.unpriced_holding_ids.length, 0);
});

test('paying a bill or an installment moves it out of what is due', () => {
  const data = sample();
  const before = core.moneyFigures_(data, '2026-12-27');
  const pay = (extra) => data.Transactions.push(Object.assign({ id: 'p' + data.Transactions.length, created: '9', date: '2026-12-27',
    type: 'expense', from_account_id: 'bank', category_id: 'Bills', cycle: '2027-01' }, extra));
  pay({ bill_id: 'b1', amount_pt: 56000 });
  pay({ installment_id: 'i1', from_account_id: 'visa', amount_pt: 150000 });
  const after = core.moneyFigures_(data, '2026-12-27');
  assert.strictEqual(before.unpaid_bills_pt - after.unpaid_bills_pt, 56000 + 150000);
  // The bill left a bank account; the installment only moved from "still to bill" to the card.
  assert.strictEqual(after.total_owed_pt, before.total_owed_pt);
  assert.strictEqual(after.net_worth_pt, before.net_worth_pt - 56000);
});

test('refunds lower spending, and a shortfall is shown instead of a daily amount', () => {
  const data = sample();
  data.Transactions.push({ id: 'r', created: '9', date: '2026-12-27', type: 'refund', amount_pt: 10000,
    to_account_id: 'cash', category_id: 'Food' });
  assert.strictEqual(core.moneyFigures_(data, '2026-12-27').spending_pt, 451000);
  data.Bills.push({ id: 'big', amount_pt: 10000000 });
  const short = core.moneyFigures_(data, '2026-12-27');
  assert.strictEqual(short.safe_per_day_pt, 0);
  assert.strictEqual(short.short_pt, -short.available_pt);
});

test('a missing price leaves the holding out and names it; no data is all zeros', () => {
  const data = sample();
  data.Prices = [];
  assert.deepStrictEqual(Array.from(core.moneyFigures_(data, '2026-12-27').unpriced_holding_ids).sort(),
    ['eur', 'g21', 'g24', 'usd']);
  const empty = { Accounts: [], Loans: [], Holdings: [], Transactions: [], Settings: {} };
  const f = core.moneyFigures_(empty, '2026-12-27');
  assert.deepStrictEqual([f.net_worth_pt, f.safe_per_day_pt, f.savings_rate], [0, 0, null]);
});

test('card due: only payments since the statement count, also after a new cycle starts', () => {
  const data = sample();
  const due = (today) => core.moneyFigures_(data, today).cards_due_pt;
  const pay = (date, amount_pt) => data.Transactions.push(
    { id: 'c' + date, created: '9', date, type: 'transfer', amount_pt, from_account_id: 'bank', to_account_id: 'visa' });
  pay('2026-12-17', 100000); // before the statement of 18 December, so already inside it
  assert.strictEqual(due('2026-12-27'), 340000);
  pay('2026-12-20', 340000);
  assert.strictEqual(due('2026-12-23'), 0);
  assert.strictEqual(due('2026-12-27'), 0);
});

test('the payday checklist ticks itself and gives the real reason for the date', () => {
  const data = sample();
  data.Transactions = data.Transactions.filter((t) => t.date < '2026-12-24');
  data.Accounts.forEach((a) => { if (a.id === 'save') a.closed = false; });
  const steps = () => Array.from(core.moneyFigures_(data, '2026-12-27').checklist, (s) => [s.id, s.done]);
  assert.strictEqual(core.moneyFigures_(data, '2026-12-27').payday_reason, 'friday');
  assert.deepStrictEqual(steps(), [['salary', false], ['savings', false], ['bills', false]]);
  const add = (extra) => data.Transactions.push(Object.assign(
    { id: 'k' + data.Transactions.length, created: '9', date: '2026-12-24', amount_pt: 100, cycle: '2027-01' }, extra));
  add({ type: 'income', is_salary: true, to_account_id: 'bank' });
  add({ type: 'transfer', from_account_id: 'bank', to_account_id: 'save' });
  data.Bills.forEach((b) => add({ type: 'expense', from_account_id: 'bank', category_id: 'Bills', bill_id: b.id }));
  data.Installments.forEach((i) => add({ type: 'expense', from_account_id: 'visa', category_id: 'Bills', installment_id: i.id }));
  assert.deepStrictEqual(steps(), [['salary', true], ['savings', true], ['bills', true]]);
  data.Bills = []; data.Installments = []; data.Accounts = data.Accounts.filter((a) => a.id !== 'save');
  assert.deepStrictEqual(steps().map((s) => s[0]), ['salary']);
  assert.strictEqual(core.moneyFigures_(data, '2027-01-26').payday_reason, '');
});

test('Wealth totals add up to the same net worth as Home', () => {
  const f = core.moneyFigures_(sample(), '2026-12-27');
  assert.strictEqual(f.investments_pt / 100, 113410);
  assert.strictEqual(f.cash_debit_pt + f.savings_pt + f.investments_pt + f.assets_pt + f.owed_to_me_pt, f.own_pt);
  assert.strictEqual(f.cards_pt + f.installments_pt + f.i_owe_pt, f.total_owed_pt);
  assert.strictEqual(f.own_pt - f.total_owed_pt, f.net_worth_pt);
  assert.strictEqual(Object.values(f.holding_values).reduce((s, v) => s + (v || 0), 0), f.investments_pt);
});
