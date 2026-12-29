const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { fakeBook } = require('./fake-book.js');

const server = path.join(__dirname, '..', 'src', 'server');
const read = (f) => fs.readFileSync(path.join(server, f), 'utf8');

function load() {
  const state = { user: 'owner@example.com' };
  const book = fakeBook();
  const s = {
    console: { log: () => {}, error: () => {} },
    Session: { getActiveUser: () => ({ getEmail: () => state.user }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (key) => key === 'OWNER_EMAIL' ? 'owner@example.com' : null }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    SpreadsheetApp: { getActiveSpreadsheet: () => book, flush: () => {} },
    Utilities: { formatDate: () => '2026-12-29' }
  };
  vm.createContext(s);
  const files = ['core/access.js', 'core/schema.js', 'core/validate.js', 'core/balances.js', 'core/funds.js', 'core/holidays.js', 'core/cycle.js', 'core/figures.js', 'core/insights.js', 'core/bank.js', 'review-api.js', 'access.js', 'lock-api.js',
    'data/setup.js', 'data/store.js', 'data/log.js', 'api.js', 'setup-api.js', 'entry-api.js', 'bills-api.js', 'loans-api.js', 'prices-api.js'];
  vm.runInContext(files.map(read).join('\n'), s);
  s.setupSheet();
  // As google.script.run does, only plain data goes in and out.
  const call = (name, arg) => JSON.parse(JSON.stringify(s[name](arg === undefined ? undefined : JSON.parse(JSON.stringify(arg)))));
  return { book, state, call, s };
}

let n = 0;
const requestId = () => 'request-api-' + String(++n).padStart(8, '0');
const add = (app, tab, input) => app.call('apiSave', { tab, input, requestId: requestId() });
const account = (kind, extra) => Object.assign({ name: kind, kind, opening_pt: 1000, opening_date: '2026-12-29' }, extra);

test('add, load, change, delete and undo', () => {
  const app = load();
  const cash = add(app, 'Accounts', account('cash')).data;
  const food = add(app, 'Categories', { name: 'Food' }).data;
  const input = { date: '2026-12-29', type: 'expense', amount_pt: 300, from_account_id: cash.id, category_id: food.id };
  const tx = add(app, 'Transactions', input).data;
  let data = app.call('apiLoad').data;
  assert.strictEqual(data.accounts[0].balance_pt, 700);
  assert.strictEqual(data.transactions.length, 1);
  assert.ok(!('request_id' in data.accounts[0]) && !('row_' in data.accounts[0]));

  app.call('apiSave', { tab: 'Transactions', id: tx.id, version: 1, input: { ...input, amount_pt: 400 }, requestId: requestId() });
  assert.strictEqual(app.call('apiLoad').data.accounts[0].balance_pt, 600);
  app.call('apiRemove', { tab: 'Transactions', id: tx.id, version: 2, requestId: requestId() });
  data = app.call('apiLoad').data;
  assert.deepStrictEqual([data.accounts[0].balance_pt, data.transactions.length], [1000, 0]);
  app.call('apiRestore', { tab: 'Transactions', id: tx.id, version: 3, requestId: requestId() });
  assert.strictEqual(app.call('apiLoad').data.accounts[0].balance_pt, 600);
});

test('correcting a balance, for money held and for a card', () => {
  const app = load();
  const cash = add(app, 'Accounts', account('cash')).data;
  const card = add(app, 'Accounts', account('credit', { limit_pt: 9000, due_day: 1 })).data;
  const fix = (accountId, balance_pt, id = requestId()) => app.call('apiCorrectBalance', { accountId, balance_pt, requestId: id });
  const id = requestId();
  assert.deepStrictEqual(fix(cash.id, 250, id), { ok: true, data: { changed: true } });
  fix(cash.id, 250, id); // a retry adds nothing
  fix(card.id, 4000);
  const data = app.call('apiLoad').data;
  assert.deepStrictEqual(data.accounts.map((a) => a.balance_pt), [250, 4000]);
  assert.strictEqual(data.transactions.length, 2);
  assert.strictEqual(fix(cash.id, 250).data.changed, false);
  assert.strictEqual(fix(cash.id, -1).error, 102);
  assert.strictEqual(fix('ac_missing', 1).error, 102);
});

test('extra keys and wrong shapes are refused', () => {
  const app = load();
  for (const arg of [undefined, null, 'x', [], { tab: 'Accounts', input: {}, requestId: requestId(), extra: 1 }]) {
    assert.strictEqual(app.call('apiSave', arg).error, 102, JSON.stringify(arg));
  }
});

test('a stranger gets nothing and changes nothing', () => {
  const app = load();
  app.state.user = 'other@example.com';
  for (const name of ['apiLoad', 'apiSave', 'apiRemove', 'apiRestore', 'apiSaveSetting', 'apiCorrectBalance']) {
    assert.deepStrictEqual(app.call(name, {}), { ok: false, error: 101 }, name);
  }
});

test('a setting is saved and loaded', () => {
  const app = load();
  app.call('apiSaveSetting', { key: 'salary_day', value: 25 });
  assert.strictEqual(app.call('apiLoad').data.settings.salary_day, '25');
});

const first = () => ({
  requestId: 'setup-000000000001',
  cash: { name: 'Wallet', opening_pt: 5000 },
  card: { name: 'Card', opening_pt: 100, limit_pt: 9000, due_day: 8, statement_pt: 100, statement_date: '2026-12-10' },
  salary_day: 25, caps: { Food: 4000 }
});

test('setup writes accounts, statement, categories and payday, once', () => {
  const app = load();
  assert.strictEqual(app.call('apiSetup', first()).ok, true);
  assert.strictEqual(app.call('apiSetup', first()).ok, true); // a retry
  const data = app.call('apiLoad').data;
  assert.deepStrictEqual(data.accounts.map((a) => a.balance_pt), [5000, 100]);
  assert.strictEqual(data.categories.length, 11);
  assert.deepStrictEqual(data.categories.filter((c) => c.system === true).map((c) => c.name), ['Bills']);
  assert.strictEqual(data.categories[0].cap_pt, 4000);
  assert.strictEqual(data.settings.salary_day, '25');
  assert.strictEqual(app.book.tabs.get('CardStatements').rows.length, 2);
  const again = app.call('apiSetup', { ...first(), requestId: 'setup-000000000002' });
  assert.deepStrictEqual(again.fields, [{ field: 'setup', code: 'already_done' }]);
});

test('setup writes nothing when any value is wrong', () => {
  const app = load();
  const bad = first();
  bad.card.opening_pt = 9001;
  bad.salary_day = 40;
  delete bad.card.statement_date;
  const reply = app.call('apiSetup', bad);
  assert.deepStrictEqual(reply.fields.map((f) => f.field), ['card.opening_pt', 'card.statement_date', 'salary_day']);
  assert.strictEqual(app.call('apiLoad').data.categories.length, 0);
  assert.strictEqual(app.call('apiSetup', { requestId: 'setup-000000000003', salary_day: 25 }).error, 102);
});

const ready = () => {
  const app = load();
  app.call('apiSetup', { requestId: 'setup-000000000001', debit: { name: 'Bank', opening_pt: 100000 }, salary_day: 25 });
  const bank = app.call('apiLoad').data.accounts[0];
  const entry = (extra, more, id = requestId()) => app.call('apiAddEntry',
    Object.assign({ requestId: id, input: Object.assign({ date: '2026-12-29', amount_pt: 1000 }, extra) }, more));
  return { app, bank, entry, data: () => app.call('apiLoad').data };
};

test('lending makes the person and the loan once, and reuses the person', () => {
  const { bank, entry, data } = ready();
  const lend = { type: 'lend', from_account_id: bank.id };
  assert.strictEqual(entry(lend, { person_name: 'Friend', due_date: '2027-01-10' }).ok, true);
  entry(lend, { person_name: ' friend ' });
  const d = data();
  assert.deepStrictEqual([d.people.length, d.loans.length, d.transactions.length], [1, 2, 2]);
  assert.deepStrictEqual(d.loans.map((l) => l.remaining_pt), [1000, 1000]);
  assert.strictEqual(d.accounts[0].balance_pt, 98000);
});

test('investing makes one holding for each thing and counts it', () => {
  const { bank, entry, data } = ready();
  const buy = { type: 'buy', from_account_id: bank.id, qty_e4: 20000 };
  entry(buy, { holding_type: 'gold21' });
  entry(buy, { holding_type: 'gold21' });
  const d = data();
  assert.deepStrictEqual(d.holdings.map((h) => [h.name, h.qty_e4, h.cost_pt]), [['21K gold', 40000, 2000]]);
});

test('a refused entry leaves no person, loan or holding behind', () => {
  const { bank, entry, data } = ready();
  const big = { from_account_id: bank.id, amount_pt: 100001 };
  assert.strictEqual(entry({ type: 'lend', ...big }, { person_name: 'Friend' }).fields[0].code, 'not_enough');
  assert.strictEqual(entry({ type: 'buy', qty_e4: 1, ...big }, { holding_type: 'usd' }).ok, false);
  assert.strictEqual(entry({ type: 'lend', from_account_id: bank.id }, { person_name: '  ' }).ok, false);
  assert.strictEqual(entry({ type: 'buy', from_account_id: bank.id, qty_e4: 1 }, { holding_type: 'silver' }).ok, false);
  const d = data();
  assert.deepStrictEqual([d.people.length, d.loans.length, d.holdings.length, d.transactions.length], [0, 0, 0, 0]);
});

test('a retry adds nothing, and a changed retry is not silently dropped', () => {
  const { bank, entry, data } = ready();
  const input = { type: 'lend', from_account_id: bank.id };
  entry(input, { person_name: 'Friend' }, 'entry-0000000000001');
  assert.strictEqual(entry(input, { person_name: 'Friend' }, 'entry-0000000000001').ok, true);
  const changed = entry({ ...input, amount_pt: 2000 }, { person_name: 'Friend' }, 'entry-0000000000001');
  assert.strictEqual(changed.fields[0].code, 'already_saved');
  assert.strictEqual(data().transactions.length, 1);
});

test('statements are loaded, and an account closes only when empty and can be reopened', () => {
  const { app, bank, data } = ready();
  const card = add(app, 'Accounts', account('credit', { limit_pt: 9000, due_day: 1 })).data;
  add(app, 'CardStatements', { account_id: card.id, statement_date: '2026-12-10', amount_pt: 500 });
  assert.deepStrictEqual(data().statements.map((s) => s.amount_pt), [500]);
  const close = (version) => app.call('apiRemove', { tab: 'Accounts', id: bank.id, version, requestId: requestId() });
  assert.strictEqual(close(1).fields[0].code, 'not_empty');
  app.call('apiCorrectBalance', { accountId: bank.id, balance_pt: 0, requestId: requestId() });
  assert.strictEqual(close(1).data.closed, true);
  assert.strictEqual(app.call('apiRestore', { tab: 'Accounts', id: bank.id, version: 2, requestId: requestId() }).data.closed, false);
});

test('settings: exceptions are loaded, optional amounts clear, the Bills name stays', () => {
  const { app, data } = ready();
  add(app, 'PaydayExceptions', { cycle: '2027-01', date: '2027-01-20' });
  assert.deepStrictEqual(data().exceptions.map((e) => e.cycle), ['2027-01']);
  const set = (key, value) => app.call('apiSaveSetting', { key, value });
  assert.strictEqual(set('expected_salary_pt', 500000).ok, true);
  assert.strictEqual(set('expected_salary_pt', '').ok, true);
  assert.strictEqual(data().settings.expected_salary_pt, '');
  assert.strictEqual(set('salary_day', '').ok, false);
  const bills = data().categories.find((c) => c.name === 'Bills');
  const edit = (input) => app.call('apiSave',
    { tab: 'Categories', id: bills.id, version: bills.version, input, requestId: requestId() });
  assert.strictEqual(edit({ name: 'Other name' }).fields[0].code, 'cannot_change');
  assert.strictEqual(edit({ name: 'Bills', cap_pt: 1000 }).ok, true);
});

test('a payday exception must be near the month it is for', () => {
  const { app } = ready();
  const save = (date) => app.call('apiSave',
    { tab: 'PaydayExceptions', input: { cycle: '2027-01', date }, requestId: requestId() });
  assert.strictEqual(save('2026-12-20').ok, true);
  assert.strictEqual(save('2027-02-01').fields[0].code, 'far_from_month');
  assert.strictEqual(save('2026-11-30').ok, false);
});

test('a bill is paid once per cycle, as an expense under Bills', () => {
  const { app, bank, data } = ready();
  const bill = add(app, 'Bills', { name: 'Internet', amount_pt: 500, due_day: 1 }).data;
  const pay = (id = requestId()) => app.call('apiPayBill', { billId: bill.id, accountId: bank.id, amount_pt: 500, requestId: id });
  assert.strictEqual(data().bills[0].paid, false);
  const first = pay('bill-00000000000001');
  assert.strictEqual(pay('bill-00000000000001').data.id, first.data.id); // a retry
  assert.strictEqual(pay().fields[0].code, 'already_paid');
  let d = data();
  assert.deepStrictEqual([d.transactions.length, d.bills[0].paid, d.accounts[0].balance_pt], [1, true, 99500]);
  assert.strictEqual(d.categories.find((c) => c.id === d.transactions[0].category_id).name, 'Bills');

  // Delete the payment, pay again, then Undo the delete: refused, or it would be paid twice.
  const gone = app.call('apiRemove', { tab: 'Transactions', id: first.data.id, version: 1, requestId: requestId() }).data;
  assert.strictEqual(data().bills[0].paid, false);
  pay();
  const back = app.call('apiRestore', { tab: 'Transactions', id: gone.id, version: gone.version, requestId: requestId() });
  assert.strictEqual(back.fields[0].code, 'already_paid');
});

test('installments use the card limit, move to the card month by month, and are never counted twice', () => {
  const { app, data } = ready();
  const card = add(app, 'Accounts', account('credit', { opening_pt: 0, limit_pt: 10000, due_day: 1 })).data;
  const cycle = data().cycle.cycle;
  const item = (extra) => add(app, 'Installments', Object.assign(
    { item: 'Fridge', card_account_id: card.id, monthly_pt: 1000, months: 6, paid_before: 0, due_day: 5, start_cycle: cycle }, extra));
  assert.strictEqual(item({ monthly_pt: 2000 }).fields[0].code, 'over_limit'); // 12,000 on a 10,000 limit
  const fridge = item().data;
  const shown = () => data().accounts.find((a) => a.id === card.id);
  assert.deepStrictEqual([shown().balance_pt, shown().unbilled_pt], [0, 6000]);
  assert.strictEqual(app.call('apiRemove', { tab: 'Accounts', id: card.id, version: 1, requestId: requestId() }).fields[0].code, 'not_empty');

  // A statement records this month once; paying by hand afterwards is refused.
  const statement = (id) => app.call('apiSave',
    { tab: 'CardStatements', input: { account_id: card.id, statement_date: data().today, amount_pt: 1000 }, requestId: id });
  statement('statement-00000001');
  statement('statement-00000001');
  assert.deepStrictEqual([shown().balance_pt, shown().unbilled_pt, data().transactions.length], [1000, 5000, 1]);
  const pay = app.call('apiPayInstallment', { installmentId: fridge.id, requestId: requestId() });
  assert.strictEqual(pay.fields[0].code, 'already_paid');

  // The bank's figure includes what is not billed yet.
  app.call('apiCorrectBalance', { accountId: card.id, balance_pt: 7000, requestId: requestId() });
  assert.strictEqual(shown().balance_pt, 2000);
  const low = app.call('apiCorrectBalance', { accountId: card.id, balance_pt: 4000, requestId: requestId() });
  assert.strictEqual(low.fields[0].code, 'below_installments');
});

test('an installment cannot be paid for more months than it has', () => {
  const { app, data } = ready();
  const card = add(app, 'Accounts', account('credit', { opening_pt: 0, limit_pt: 10000, due_day: 1 })).data;
  const done = add(app, 'Installments', { item: 'Phone', card_account_id: card.id, monthly_pt: 100, months: 3,
    paid_before: 3, due_day: 5, start_cycle: data().cycle.cycle }).data;
  const pay = app.call('apiPayInstallment', { installmentId: done.id, requestId: requestId() });
  assert.strictEqual(pay.fields[0].code, 'all_paid');
});

test('an old loan moves no money, repayments reduce one loan only, never below zero', () => {
  const { app, bank, data } = ready();
  const loan = (extra, id = requestId()) => app.call('apiAddLoan',
    Object.assign({ requestId: id, person_name: 'Friend', direction: 'owed_to_me', amount_pt: 3000 }, extra));
  assert.strictEqual(loan({}, 'oldloan-000000001').ok, true);
  loan({}, 'oldloan-000000001'); // a retry
  loan({ amount_pt: 500, due_date: '2027-01-10' });
  assert.strictEqual(loan({ person_name: ' ' }).ok, false);
  assert.strictEqual(loan({ direction: 'other', person_name: 'Else' }).ok, false);
  let d = data();
  assert.deepStrictEqual([d.people.length, d.loans.length, d.transactions.length, d.accounts[0].balance_pt], [1, 2, 0, 100000]);

  const first = d.loans[0];
  const repay = (amount_pt) => app.call('apiSave', { tab: 'Transactions', requestId: requestId(),
    input: { date: d.today, type: 'repay_in', amount_pt, loan_id: first.id, to_account_id: bank.id } });
  assert.strictEqual(repay(3001).fields[0].code, 'more_than_owed');
  assert.strictEqual(repay(1000).ok, true);
  d = data();
  assert.deepStrictEqual(d.loans.map((l) => l.remaining_pt), [2000, 500]);
  assert.strictEqual(d.accounts[0].balance_pt, 101000);
});

test('Home figures come with the load, and typed prices value the gold', () => {
  const { app, bank, data } = ready();
  app.call('apiAddEntry', { requestId: requestId(), holding_type: 'gold21',
    input: { date: '2026-12-29', type: 'buy', amount_pt: 50000, from_account_id: bank.id, qty_e4: 20000 } });
  let d = data();
  assert.strictEqual(d.figures.cash_debit_pt, 50000);
  assert.strictEqual(d.figures.unpriced_holding_ids.length, 1);
  assert.strictEqual(d.prices, null);
  const prices = { g24_pt: 40000, g21_pt: 30000, usd_e4: 500000, eur_e4: 550000 };
  assert.strictEqual(app.call('apiSavePrices', prices).ok, true);
  assert.strictEqual(app.call('apiSavePrices', Object.assign({}, prices, { g21_pt: 35000 })).ok, true);
  assert.strictEqual(app.call('apiSavePrices', { g24_pt: -1, usd_e4: 1, eur_e4: 1 }).ok, false);
  d = data();
  assert.deepStrictEqual([d.figures.unpriced_holding_ids.length, d.figures.net_worth_pt], [0, 50000 + 70000]);
});

test('a bill paid elsewhere counts as paid without moving money, and can be unmarked', () => {
  const { app, data } = ready();
  const bill = add(app, 'Bills', { name: 'Internet', amount_pt: 500, due_day: 1 }).data;
  const skip = add(app, 'BillSkips', { bill_id: bill.id, cycle: data().cycle.cycle }).data;
  let d = data();
  assert.deepStrictEqual([d.bills[0].paid, d.figures.unpaid_bills_pt, d.transactions.length, d.accounts[0].balance_pt],
    [true, 0, 0, 100000]);
  app.call('apiRemove', { tab: 'BillSkips', id: skip.id, version: 1, requestId: requestId() });
  d = data();
  assert.deepStrictEqual([d.bills[0].paid, d.figures.unpaid_bills_pt], [false, 500]);
  assert.strictEqual(add(app, 'BillSkips', { bill_id: 'bl_nothing', cycle: '2027-01' }).ok, false);
});

test('deleting a statement also removes the installment months it recorded, and only those', () => {
  const { app, data } = ready();
  const card = add(app, 'Accounts', account('credit', { opening_pt: 0, limit_pt: 10000, due_day: 1 })).data;
  const item = add(app, 'Installments', { item: 'Fridge', card_account_id: card.id, monthly_pt: 1000, months: 6,
    paid_before: 0, due_day: 5, start_cycle: data().cycle.cycle }).data;
  add(app, 'Transactions', { date: data().today, type: 'expense', amount_pt: 200, from_account_id: card.id,
    category_id: data().categories[0].id });
  add(app, 'CardStatements', { account_id: card.id, statement_date: data().today, amount_pt: 1200 });
  const statement = data().statements[0];
  assert.strictEqual(data().transactions.length, 2);
  const gone = app.call('apiRemove', { tab: 'CardStatements', id: statement.id, version: 1, requestId: requestId() });
  assert.strictEqual(gone.ok, true);
  const d = data();
  const shown = d.accounts.find((a) => a.id === card.id);
  assert.deepStrictEqual([d.statements.length, d.transactions.length, shown.balance_pt, shown.unbilled_pt, shown.due_pt],
    [0, 1, 200, 6000, 0]);
  assert.strictEqual(d.installments.find((i) => i.id === item.id).left, 6);
});

test('assets count in net worth; a goal follows a savings account or a holding, never another account', () => {
  const { app, bank, data } = ready();
  const saved = add(app, 'Accounts', account('savings', { opening_pt: 30000 })).data;
  const car = add(app, 'Assets', { name: 'Car', value_pt: 500000 }).data;
  assert.strictEqual(data().figures.net_worth_pt, 630000);
  assert.strictEqual(add(app, 'Goals', { name: 'Trip', target_pt: 60000, link_type: 'account', link_id: saved.id }).ok, true);
  assert.strictEqual(add(app, 'Goals', { name: 'No', target_pt: 1, link_type: 'account', link_id: bank.id }).ok, false);
  assert.strictEqual(data().goals[0].current_pt, 30000);
  const gone = app.call('apiRemove', { tab: 'Assets', id: car.id, version: 1, requestId: requestId() }).data;
  assert.strictEqual(data().figures.net_worth_pt, 130000);
  app.call('apiRestore', { tab: 'Assets', id: car.id, version: gone.version, requestId: requestId() });
  assert.strictEqual(data().figures.net_worth_pt, 630000);
});

test('to review: confirm once, the text goes, the shop and card are remembered; ignore deletes the text', () => {
  const { app, bank, data } = ready();
  const category = data().categories[0] || add(app, 'Categories', { name: 'Rides' }).data;
  const waiting = (n, text) => app.s.writeRow_(app.book.tabs.get('Review'), app.s.tabColumns_().Review, n + 1, {
    id: 'rv_' + n, version: 1, message_id: 'm' + n, fingerprint: 'f' + n, message_text: text, status: 'pending',
    reason: 'unknown_shop', received: '2026-12-27T10:00:00Z', guess_amount_pt: 500, guess_shop: 'Test Cab', guess_last4: '9999' });
  waiting(1, 'invented message one');
  waiting(2, 'invented message two');
  assert.strictEqual(data().review.length, 2);
  const request = { id: 'rv_1', version: 1, requestId: requestId(), type: 'expense', amount_pt: 500, date: data().today,
    from_account_id: bank.id, category_id: category.id, title: 'Test Cab', remember_shop: true, remember_card: true };
  assert.strictEqual(app.call('apiConfirmReview', Object.assign({}, request, { amount_pt: 999999999 })).ok, false);
  assert.strictEqual(data().review.length, 2); // nothing changes when the entry is refused
  const first = app.call('apiConfirmReview', request);
  assert.strictEqual(first.ok, true);
  assert.strictEqual(app.call('apiConfirmReview', request).data.id, first.data.id); // a retry adds nothing
  assert.strictEqual(app.call('apiConfirmReview', Object.assign({}, request, { requestId: requestId() })).ok, false);
  let now = data();
  assert.deepStrictEqual([now.transactions.length, now.transactions[0].automatic, now.review.length], [1, true, 1]);
  assert.deepStrictEqual([now.rules[0].shop_text, now.settings.alias_9999], ['Test Cab', bank.id]);
  assert.strictEqual(app.call('apiIgnoreReview', { id: 'rv_2', version: 1 }).ok, true);
  assert.strictEqual(data().review.length, 0);
  assert.ok(!JSON.stringify(app.book.tabs.get('Review').rows).includes('invented message'));
});

test('an investment added by mistake is deleted with its rates, but not one that money moved through', () => {
  const app = load();
  const bank = add(app, 'Accounts', account('cash')).data.id;
  const fund = (name) => add(app, 'Holdings', { type: 'fixed', name, opening_qty_e4: 0, opening_cost_pt: 500 }).data;
  const wrong = fund('Demo wrong'), used = fund('Demo used');
  assert.ok(add(app, 'FundRates', { holding_id: wrong.id, date: '2026-12-29', rate_e4: 2000, value_pt: 500 }).ok);
  const buy = add(app, 'Transactions', { date: '2026-12-29', type: 'buy', amount_pt: 100, holding_id: used.id, qty_e4: 10000,
    from_account_id: bank }).data;

  assert.strictEqual(app.call('apiDeleteHolding', { id: used.id, version: used.version }).fields[0].code, 'has_entries');
  assert.strictEqual(app.call('apiDeleteHolding', { id: wrong.id, version: 9 }).error, 104);
  assert.ok(app.call('apiDeleteHolding', { id: wrong.id, version: wrong.version }).ok);
  let data = app.call('apiLoad').data;
  assert.deepStrictEqual(data.holdings.map((h) => h.id), [used.id]);

  // Its only entry deleted: it can go, but stays as a closed record so that entry can be restored.
  assert.ok(app.call('apiRemove', { tab: 'Transactions', id: buy.id, version: buy.version, requestId: requestId() }).ok);
  assert.ok(app.call('apiDeleteHolding', { id: used.id, version: used.version }).ok);
  data = app.call('apiLoad').data;
  assert.deepStrictEqual(data.holdings.filter((h) => h.closed !== true), []);
});
