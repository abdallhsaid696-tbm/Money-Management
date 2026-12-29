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
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => 'owner@example.com' }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    SpreadsheetApp: { getActiveSpreadsheet: () => book, flush: () => {} },
    Utilities: { formatDate: () => '2026-12-29' }
  };
  vm.createContext(s);
  const files = ['core/access.js', 'core/schema.js', 'core/validate.js', 'core/balances.js', 'access.js',
    'data/setup.js', 'data/store.js', 'data/log.js', 'api.js', 'setup-api.js'];
  vm.runInContext(files.map(read).join('\n'), s);
  s.setupSheet();
  // As google.script.run does, only plain data goes in and out.
  const call = (name, arg) => JSON.parse(JSON.stringify(s[name](arg === undefined ? undefined : JSON.parse(JSON.stringify(arg)))));
  return { book, state, call };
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
