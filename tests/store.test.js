const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { fakeBook } = require('./fake-book.js');

const server = path.join(__dirname, '..', 'src', 'server');
const read = (f) => fs.readFileSync(path.join(server, f), 'utf8');

function load() {
  const book = fakeBook();
  const state = { locked: false, errors: [] };
  const s = {
    console: { log: () => {}, error: (m) => state.errors.push(m) },
    Session: { getActiveUser: () => ({ getEmail: () => 'owner@example.com' }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (key) => key === 'OWNER_EMAIL' ? 'owner@example.com' : null }) },
    LockService: { getScriptLock: () => ({ tryLock: () => !state.locked, releaseLock: () => {} }) },
    SpreadsheetApp: { getActiveSpreadsheet: () => book, flush: () => {} }
  };
  vm.createContext(s);
  const files = ['core/access.js', 'core/schema.js', 'core/validate.js', 'core/balances.js', 'core/funds.js', 'core/holidays.js', 'access.js', 'data/setup.js', 'data/store.js', 'data/log.js'];
  vm.runInContext(files.map(read).join('\n'), s);
  s.setupSheet();
  const rows = (tab) => book.tabs.get(tab).rows.length - 1;
  const call = (fn) => JSON.parse(JSON.stringify(s.ownerCall_(() => fn(s))));
  return { book, state, rows, call };
}

let n = 0;
const request = () => 'request-000000000' + String(++n).padStart(4, '0');
const account = { name: 'Wallet', kind: 'cash', opening_pt: 0, opening_date: '2026-12-29' };

function withData() {
  const app = load();
  const wallet = app.call((s) => s.createRecord_('Accounts', { ...account, opening_pt: 100000 }, request())).data;
  const food = app.call((s) => s.createRecord_('Categories', { name: 'Food' }, request())).data;
  const input = { date: '2026-12-29', type: 'expense', amount_pt: 1500, from_account_id: wallet.id, category_id: food.id };
  const tx = app.call((s) => s.createRecord_('Transactions', input, request())).data;
  return { ...app, wallet, food, input, tx };
}

test('a repeated request adds one row, even after a later edit', () => {
  const app = load();
  const id = request();
  const first = app.call((s) => s.createRecord_('Accounts', account, id)).data;
  app.call((s) => s.updateRecord_('Accounts', first.id, 1, { ...account, name: 'Cash' }, request()));
  const again = app.call((s) => s.createRecord_('Accounts', account, id));
  assert.strictEqual(app.rows('Accounts'), 1);
  assert.strictEqual(again.data.name, 'Cash');
});

test('a refused value writes nothing and names the field', () => {
  const app = withData();
  const reply = app.call((s) => s.createRecord_('Transactions', { ...app.input, amount_pt: 0 }, request()));
  assert.deepStrictEqual(reply, { ok: false, error: 102, fields: [{ field: 'amount_pt', code: 'range' }] });
  assert.strictEqual(app.rows('Transactions'), 1);
});

test('an old copy cannot overwrite a newer one, and a retry is harmless', () => {
  const app = withData();
  const id = request();
  const edit = () => app.call((s) => s.updateRecord_('Transactions', app.tx.id, 1, { ...app.input, amount_pt: 2000 }, id));
  assert.strictEqual(edit().data.version, 2);
  assert.strictEqual(edit().data.version, 2);
  const stale = app.call((s) => s.updateRecord_('Transactions', app.tx.id, 1, { ...app.input, amount_pt: 9 }, request()));
  assert.deepStrictEqual(stale, { ok: false, error: 104 });
});

test('a busy lock refuses the save', () => {
  const app = load();
  app.state.locked = true;
  assert.deepStrictEqual(app.call((s) => s.createRecord_('Accounts', account, request())), { ok: false, error: 103 });
  assert.strictEqual(app.rows('Accounts'), 0);
});

test('text that looks like a formula is written with an apostrophe and reads back unchanged', () => {
  const app = load();
  const saved = app.call((s) => s.createRecord_('People', { name: '=1+1' }, request())).data;
  assert.ok(app.book.tabs.get('People').raw[1].includes("'=1+1"));
  const after = app.call((s) => s.updateRecord_('People', saved.id, 1, { name: '=1+1' }, request()));
  assert.strictEqual(after.data.name, '=1+1');
});

test('a deleted transaction stays in the Sheet and can be restored', () => {
  const app = withData();
  const gone = app.call((s) => s.removeRecord_('Transactions', app.tx.id, 1, request())).data;
  assert.ok(gone.deleted_at);
  assert.strictEqual(app.rows('Transactions'), 1);
  const edit = app.call((s) => s.updateRecord_('Transactions', app.tx.id, 2, app.input, request()));
  assert.strictEqual(edit.ok, false);
  assert.strictEqual(app.call((s) => s.restoreRecord_('Transactions', app.tx.id, 2, request())).data.deleted_at, '');
});

test('a closed account takes nothing new, but old entries can still be edited', () => {
  const app = withData();
  const empty = { date: '2026-12-29', type: 'correction', amount_pt: 98500, from_account_id: app.wallet.id };
  app.call((s) => s.createRecord_('Transactions', empty, request()));
  assert.strictEqual(app.call((s) => s.removeRecord_('Accounts', app.wallet.id, 1, request())).ok, true);
  const fresh = app.call((s) => s.createRecord_('Transactions', app.input, request()));
  assert.deepStrictEqual(fresh.fields, [{ field: 'from_account_id', code: 'closed_record' }]);
  const edit = app.call((s) => s.updateRecord_('Transactions', app.tx.id, 1, { ...app.input, title: 'Lunch' }, request()));
  assert.strictEqual(edit.data.title, 'Lunch');
});

test('the kind of an account never changes', () => {
  const app = withData();
  const reply = app.call((s) => s.updateRecord_('Accounts', app.wallet.id, 1, { ...account, kind: 'savings' }, request()));
  assert.deepStrictEqual(reply.fields, [{ field: 'kind', code: 'cannot_change' }]);
});

test('log, review and server columns cannot be written', () => {
  const app = load();
  for (const tab of ['Log', 'Review', 'Settings', '__proto__']) {
    assert.strictEqual(app.call((s) => s.createRecord_(tab, {}, request())).error, 102, tab);
  }
  const reply = app.call((s) => s.createRecord_('Accounts', { ...account, version: 9 }, request()));
  assert.deepStrictEqual(reply.fields, [{ field: 'record', code: 'unknown_field' }]);
});

test('a setting is added once and then replaced; a plain record is removed', () => {
  const app = load();
  app.call((s) => s.saveSetting_('salary_day', 25));
  app.call((s) => s.saveSetting_('salary_day', 26));
  assert.strictEqual(app.rows('Settings'), 2); // schema_version and salary_day
  const rule = app.call((s) => s.createRecord_('PaydayExceptions', { cycle: '2027-01', date: '2026-12-24' }, request())).data;
  app.call((s) => s.removeRecord_('PaydayExceptions', rule.id, 1, request()));
  assert.strictEqual(app.rows('PaydayExceptions'), 0);
});

const logOf = (app) => app.book.tabs.get('Log').rows.slice(1);

test('each change is logged once, with no amounts, names or notes', () => {
  const app = withData();
  const id = request();
  const input = { ...app.input, amount_pt: 98765, note: 'private words' };
  app.call((s) => s.updateRecord_('Transactions', app.tx.id, 1, input, id));
  app.call((s) => s.updateRecord_('Transactions', app.tx.id, 1, input, id)); // retry
  app.call((s) => s.removeRecord_('Transactions', app.tx.id, 2, request()));
  app.call((s) => s.restoreRecord_('Transactions', app.tx.id, 3, request()));
  app.call((s) => s.saveSetting_('expected_salary_pt', 555555));
  assert.deepStrictEqual(logOf(app).map((r) => r[1]), ['add', 'add', 'add', 'edit', 'remove', 'restore', 'setting']);
  assert.doesNotMatch(JSON.stringify(logOf(app)), /98765|555555|private|Wallet|Food/);
});

test('log rows older than 90 days are removed', () => {
  const app = load();
  const old = ['2020-01-01T00:00:00.000Z', 'add', 'People', 'pe_old', 'ok'];
  app.book.tabs.get('Log').rows.push([...old], [...old]);
  app.call((s) => s.createRecord_('People', { name: 'Friend' }, request()));
  assert.strictEqual(logOf(app).length, 1);
});

test('a broken log does not undo or fail a save', () => {
  const app = load();
  app.book.tabs.delete('Log');
  assert.strictEqual(app.call((s) => s.createRecord_('People', { name: 'Friend' }, request())).ok, true);
  assert.strictEqual(app.rows('People'), 1);
  assert.deepStrictEqual(app.state.errors, ['log not written']);
});

test('an unexpected error records where it happened, not what it said', () => {
  const app = load();
  app.call(() => { throw new Error('balance 4242\n    at secret 4242'); });
  assert.strictEqual(app.state.errors.length, 1);
  assert.match(app.state.errors[0], /^error 199 /);
  assert.doesNotMatch(app.state.errors[0], /balance|secret|4242/);
});

test('money limits are enforced on save, edit, delete and close', () => {
  const app = withData(); // wallet 1,000.00 with one expense of 15.00
  const codes = (r) => (r.ok ? [] : r.fields.map((f) => f.code));
  const spend = (amount_pt) => app.call((s) => s.createRecord_('Transactions', { ...app.input, amount_pt }, request()));
  assert.deepStrictEqual(codes(spend(98501)), ['not_enough']);
  assert.strictEqual(app.rows('Transactions'), 1);
  assert.strictEqual(spend(98500).ok, true);
  assert.deepStrictEqual(codes(app.call((s) => s.updateRecord_('Transactions', app.tx.id, 1, { ...app.input, amount_pt: 1501 }, request()))), ['not_enough']);
  assert.strictEqual(app.call((s) => s.removeRecord_('Accounts', app.wallet.id, 1, request())).ok, true); // balance is 0
  assert.deepStrictEqual(codes(app.call((s) => s.removeRecord_('Transactions', app.tx.id, 1, request()))), ['not_empty']);
});
