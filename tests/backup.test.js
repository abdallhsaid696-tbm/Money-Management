const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { fakeBook } = require('./fake-book.js');

const server = path.join(__dirname, '..', 'src', 'server');
const read = (f) => fs.readFileSync(path.join(server, f), 'utf8');

function load(user = 'owner@example.com') {
  const book = fakeBook();
  const files = new Map();
  const triggers = [];
  const state = { user, nextId: 0 };
  const s = {
    console: { log: () => {}, error: () => {} },
    Session: { getActiveUser: () => ({ getEmail: () => state.user }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (key) => key === 'OWNER_EMAIL' ? 'owner@example.com' : null }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    SpreadsheetApp: { getActiveSpreadsheet: () => book, flush: () => {} },
    Utilities: { newBlob: (text) => ({ text }) },
    Drive: {
      Files: {
        create: (meta, blob) => { const id = 'f' + (++state.nextId); files.set(id, { name: meta.name, text: blob.text }); return { id }; },
        get: (id, options) => (options.fields ? { shared: false } : files.get(id).text),
        list: () => ({ files: [...files].map(([id, f]) => ({ id, name: f.name })).sort((a, b) => b.name.localeCompare(a.name)) }),
        remove: (id) => files.delete(id)
      }
    },
    ScriptApp: {
      getProjectTriggers: () => [...triggers],
      deleteTrigger: (t) => triggers.splice(triggers.indexOf(t), 1),
      newTrigger: (name) => {
        const at = { atHour: () => ({
          create: () => triggers.push({ getHandlerFunction: () => name, getUniqueId: () => 'trigger-' + name })
        }) };
        return { timeBased: () => ({ onMonthDay: () => at, everyDays: () => at }) };
      }
    }
  };
  vm.createContext(s);
  const sources = ['core/access.js', 'core/schema.js', 'core/validate.js', 'core/balances.js', 'core/funds.js', 'core/holidays.js', 'core/backup.js', 'access.js', 'lock-api.js',
    'data/setup.js', 'data/store.js', 'data/log.js', 'data/backup.js', 'data/sharing.js', 'api.js', 'erase-api.js',
    'core/rates.js', 'prices-api.js', 'rates-api.js',
    'core/export.js', 'export-api.js', 'core/import.js', 'import-api.js', 'core/cycle.js', 'core/figures.js', 'core/insights.js', 'core/reminders.js', 'reminders-api.js'];
  vm.runInContext(sources.map(read).join('\n'), s);
  s.setupSheet();
  const run = (fn) => JSON.parse(JSON.stringify(fn(s) ?? null));
  return { s, book, files, triggers, state, run };
}
const rows = (app, tab) => app.book.tabs.get(tab).rows.slice(1);
const addPerson = (app, name) => app.s.createRecord_('People', { name }, 'request-person-' + String(name.length).padStart(6, '0'));

test('a backup restored into empty tabs gives the same data', () => {
  const app = load();
  addPerson(app, '=Friend');
  assert.strictEqual(app.run((s) => s.monthlyBackup()).data.backedUp, true);
  const saved = JSON.stringify(rows(app, 'People'));
  app.book.tabs.get('People').rows.splice(1);
  assert.strictEqual(app.run((s) => s.restoreLatestBackup()).ok, true);
  assert.strictEqual(JSON.stringify(rows(app, 'People')), saved);
});

test('restore refuses to write over existing records', () => {
  const app = load();
  addPerson(app, 'Friend');
  app.s.monthlyBackup();
  const reply = app.run((s) => s.restoreLatestBackup());
  assert.deepStrictEqual(reply.fields, [{ field: 'restore', code: 'not_empty' }]);
  assert.strictEqual(rows(app, 'People').length, 1);
});

test('checkBackup matches and leaves nothing behind', () => {
  const app = load();
  addPerson(app, 'Friend');
  const reply = app.run((s) => s.checkBackup());
  assert.deepStrictEqual(reply.data.different, []);
  assert.strictEqual(reply.data.matches, true);
  assert.strictEqual(app.files.size, 0);
  assert.strictEqual(rows(app, 'PaydayExceptions').length, 0);
  assert.ok(![...app.book.tabs.keys()].some((t) => t.startsWith('TMP_')));
});

test('only the newest 12 backups are kept, and other files are left alone', () => {
  const app = load();
  for (let i = 10; i < 24; i++) app.files.set('old' + i, { name: `money-manager-backup-2020-01-${i}T000000Z.json`, text: '' });
  app.files.set('mine', { name: 'money-manager-backup-notes.txt', text: '' });
  app.s.monthlyBackup();
  assert.strictEqual(app.files.size, 13);
  assert.ok(app.files.has('mine') && !app.files.has('old10'));
});

test('bank message text and the log stay out of the file', () => {
  const app = load();
  const columns = app.s.tabColumns_().Review;
  app.book.tabs.get('Review').rows.push(columns.map((c) => (c === 'message_text' ? 'secret words' : 'x')));
  app.s.monthlyBackup();
  const data = JSON.parse([...app.files.values()][0].text);
  assert.ok(!JSON.stringify(data).includes('secret words'));
  assert.ok(!('Log' in data.tabs));
});

test('the timer may run it, a stranger may not', () => {
  const app = load();
  app.s.setupMonthlyBackup();
  app.s.setupMonthlyBackup();
  assert.strictEqual(app.triggers.length, 1);
  app.state.user = '';
  app.s.monthlyBackup({ triggerUid: 'guess' });
  assert.strictEqual(app.files.size, 0);
  app.s.monthlyBackup({ triggerUid: 'trigger-monthlyBackup' });
  assert.strictEqual(app.files.size, 1);
  app.state.user = 'other@example.com';
  assert.deepStrictEqual(app.run((s) => s.restoreLatestBackup()), { ok: false, error: 101 });
});

test('delete all needs the typed word, then clears every tab and every backup', () => {
  const app = load();
  addPerson(app, 'Friend');
  app.s.monthlyBackup();
  app.files.set('mine', { name: 'holiday.json', text: '' });
  for (const input of [{}, { confirm: 'delete' }, { confirm: 'DELETE', extra: 1 }]) {
    assert.strictEqual(app.run((s) => s.apiDeleteAll(input)).ok, false);
  }
  assert.strictEqual(rows(app, 'People').length, 1);
  const reply = app.run((s) => s.apiDeleteAll({ confirm: 'DELETE' }));
  assert.deepStrictEqual(reply.data, { erased: true, backupsRemoved: 1, backupKept: false });
  assert.deepStrictEqual([...app.files.keys()], ['mine']);
  assert.strictEqual(rows(app, 'People').length, 0);
  assert.deepStrictEqual(rows(app, 'Settings').map((r) => r[0]), ['schema_version']);
  assert.deepStrictEqual(rows(app, 'Log').map((r) => r[1]), ['erase']);
});

test('delete all can keep one backup, and it restores everything', () => {
  const app = load();
  addPerson(app, 'Friend');
  const before = JSON.stringify(rows(app, 'People'));
  assert.strictEqual(app.run((s) => s.apiDeleteAll({ confirm: 'DELETE', keepBackup: true })).data.backupKept, true);
  assert.strictEqual(rows(app, 'People').length, 0);
  assert.strictEqual(app.run((s) => s.restoreLatestBackup()).ok, true);
  assert.strictEqual(JSON.stringify(rows(app, 'People')), before);
});

test('only the Owner can delete all', () => {
  const app = load();
  addPerson(app, 'Friend');
  app.state.user = 'someone@example.com';
  assert.strictEqual(app.run((s) => s.apiDeleteAll({ confirm: 'DELETE' })).ok, false);
  assert.strictEqual(rows(app, 'People').length, 1);
});

test('sharing check: the Sheet, its link and the backups; only yes or no is kept', () => {
  const app = load();
  app.s.monthlyBackup();
  const shared = new Set();
  app.s.Drive.Files.get = (id) => ({ shared: shared.has(id),
    permissions: [{ role: 'owner' }].concat(shared.has(id) ? [{ role: 'reader' }] : []) });
  app.book.getId = () => 'sheet';
  const check = () => app.run((s) => s.apiCheckSharing()).data.warning;
  const saved = () => Object.fromEntries(rows(app, 'Settings')).sharing_warning;
  assert.strictEqual(check(), '');
  shared.add('sheet');
  assert.deepStrictEqual([check(), saved()], ['sheet', 'sheet']);
  shared.add('f1');
  assert.strictEqual(check(), 'both');
  shared.delete('sheet');
  assert.strictEqual(check(), 'backups');
  shared.clear();
  assert.deepStrictEqual([check(), saved()], ['', '']);
  assert.strictEqual(rows(app, 'Settings').filter((r) => r[0] === 'sharing_checked_at').length, 1);
  app.state.user = 'someone@example.com';
  assert.strictEqual(app.run((s) => s.apiCheckSharing()).ok, false);
});

test('daily prices: bad or jumping values are refused, gold and typed rows are kept', () => {
  const app = load();
  let rates = [50, 55];
  app.s.Utilities.sleep = () => {};
  let gold = null; // no reply from the gold source
  app.s.UrlFetchApp = { fetch: () => ({ getResponseCode: () => (gold === null ? 500 : 200), getContentText: () => gold }) };
  app.s.Utilities.formatDate = () => '2026-12-29';
  const insert = app.book.insertSheet;
  app.book.insertSheet = (name) => (name === 'Rates'
    ? { getRange: () => ({ setFormulas: () => {}, getValues: () => rates.map((v) => [v]) }) }
    : insert(name));
  const prices = () => app.s.readRecords_(app.book, 'Prices').map((p) => [p.date, p.g24_pt, p.usd_e4, p.eur_e4, p.source]);
  const settings = () => Object.fromEntries(rows(app, 'Settings'));
  const fetch = () => app.run((s) => s.apiFetchPrices()).data;
  app.s.writeRow_(app.book.tabs.get('Prices'), app.s.tabColumns_().Prices, 2,
    { date: '2026-12-20', g24_pt: 500000, usd_e4: 490000, eur_e4: 540000, source: 'typed' });

  assert.strictEqual(fetch().updated, true);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(prices()[1])), ['2026-12-29', 500000, 500000, 550000, 'auto']);
  assert.strictEqual(settings().gold_price_date, '2026-12-20');

  rates = [60, '#N/A']; // a 20% jump and a missing value
  assert.deepStrictEqual(fetch().refused.map((r) => r.problem), ['jump', 'missing', 'missing']);
  assert.strictEqual(prices()[1][2], 500000);
  assert.strictEqual(settings().price_warning, 'usd,eur,gold');

  rates = [0.5, 55];
  assert.deepStrictEqual(fetch().refused.map((r) => r.problem), ['range', 'missing']);

  const reply = (k24, k21, k18, checked_at = '2026-12-29T10:00:00Z') => JSON.stringify({ currency: 'EGP', unit: 'gram', checked_at,
    prices: { 24: { buy: 1, sell: k24 }, 21: { buy: 1, sell: k21 }, 18: { buy: 1, sell: k18 } } });
  rates = [50, 55];
  const goldOnly = () => fetch().refused.map((r) => r.problem);
  for (const [text, problem] of [['<html>', 'missing'], [reply(5100, 4400, '3800'), 'missing'],
    [reply(6000, 5250, 4500), 'jump'], [reply(4400, 5100, 3800), 'range'],
    [reply(5100, 4400, 3800, '2026-12-01T10:00:00Z'), 'stale']]) {
    gold = text;
    assert.deepStrictEqual(goldOnly(), [problem], text);
  }
  assert.strictEqual(prices()[1][1], 500000);
  gold = reply(5100, 4462.5, 3825);
  assert.deepStrictEqual(goldOnly(), []);
  assert.deepStrictEqual(prices()[1].slice(1, 3), [510000, 500000]);
  assert.strictEqual(settings().gold_price_date, '2026-12-29');
  assert.strictEqual(settings().gold_price_source, 'gramaty');
  gold = null;

  assert.strictEqual(app.run((s) => s.apiSavePrices({ usd_e4: 480000, eur_e4: 530000 })).ok, true);
  assert.strictEqual(settings().price_warning, '');
  rates = [50, 55];
  app.s.setupDailyPrices();
  app.state.user = '';
  app.s.dailyPrices({ triggerUid: 'trigger-dailyPrices' });
  app.state.user = 'owner@example.com';
  assert.strictEqual(prices()[1][4], 'typed'); // the timer leaves what was typed today
  app.state.user = 'someone@example.com';
  assert.strictEqual(app.run((s) => s.dailyPrices({ triggerUid: 'other' })).ok, false);
});

test('the reminder goes only to the Owner, from the timer or the Owner', () => {
  const app = load();
  const sent = [];
  app.s.MailApp = { sendEmail: (m) => sent.push(m) };
  app.s.Utilities.formatDate = () => '2026-12-27';
  assert.deepStrictEqual(app.run((s) => s.dailyReminder()).data, { sent: false, items: 0 });
  app.s.writeRow_(app.book.tabs.get('Loans'), app.s.tabColumns_().Loans, 2,
    { id: 'l', person_id: 'p', direction: 'i_owe', opening_pt: 4000, due_date: '2026-12-28' });
  app.s.setupReminders();
  app.state.user = '';
  app.s.dailyReminder({ triggerUid: 'trigger-dailyReminder' });
  assert.strictEqual(sent.length, 1);
  assert.strictEqual(sent[0].to, 'owner@example.com');
  app.state.user = 'someone@example.com';
  assert.strictEqual(app.run((s) => s.dailyReminder({ triggerUid: 'other' })).ok, false);
  assert.strictEqual(sent.length, 1);
});

test('a change of structure backs up first, and does not happen if the backup fails', () => {
  const app = load();
  assert.strictEqual(app.files.size, 0); // a first set-up has nothing to save
  addPerson(app, 'Friend');
  app.book.tabs.delete('Goals');
  const create = app.s.Drive.Files.create;
  app.s.Drive.Files.create = () => { throw new Error('Drive is away'); };
  assert.strictEqual(app.run((s) => s.setupSheet()).ok, false);
  assert.ok(!app.book.tabs.has('Goals'));
  app.s.Drive.Files.create = create;
  assert.strictEqual(app.run((s) => s.setupSheet()).data.backedUp, true);
  assert.ok(app.book.tabs.has('Goals'));
  assert.ok([...app.files.values()][0].text.includes('Friend'));
  assert.strictEqual(app.run((s) => s.setupSheet()).data.backedUp, false); // nothing to change
  assert.strictEqual(app.files.size, 1);
});

test('export makes two files that the sharing check and delete all also cover', () => {
  const app = load();
  assert.strictEqual(app.run((s) => s.apiExport()).data.files.length, 2);
  app.s.monthlyBackup();
  assert.strictEqual(app.files.size, 3);
  const exported = [...app.files].find(([, f]) => f.name.endsWith('entries.csv'))[0];
  app.s.Drive.Files.get = (id) => ({ shared: id === exported, permissions: [] });
  app.book.getId = () => 'sheet';
  assert.strictEqual(app.run((s) => s.apiCheckSharing()).data.warning, 'backups');
  assert.strictEqual(app.run((s) => s.apiDeleteAll({ confirm: 'DELETE' })).data.backupsRemoved, 3);
  assert.strictEqual(app.files.size, 0);
  app.state.user = 'someone@example.com';
  assert.strictEqual(app.run((s) => s.apiExport()).ok, false);
});

test('the old budget is imported once, dated, into a closed account that ends at zero, and can be removed', () => {
  const app = load();
  app.s.Utilities.formatDate = () => '2026-12-29';
  const tab = (name, title, header, rows) => app.book.insertSheet(name).getRange(1, 1, rows.length + 2, header.length + 1)
    .setValues([['', title], ['', ...header], ...rows.map((r) => ['', ...r])]);
  tab('Expenses', 'Expenses', ['Date', 'Month', 'Food', '=Odd', '', 'Total'], [['2026-02-26', 'Feb', 10.5, 0, '', 999]]);
  tab('Income', 'Income', ['Month', 'Job', 'Total'], [['Jan', 100, 100]]);
  tab('Bills1', 'Bills', ['Month', 'Internet', 'Total'], [['Mar', 4, 4]]);
  tab('Debt', 'Debt', ['Month', 'Credit Card', 'Borrowed', 'Total'], [['Apr', 5, 7, 12]]);
  app.book.insertSheet('Sadakah'); // not loaded yet
  assert.strictEqual(app.run((s) => s.importOldBudget()).data.added, 0);
  app.book.tabs.delete('Sadakah');
  tab('Sadakah', 'Sadakah', ['Month', 'Sadaka', 'Total'], [['Dec', 2, 2]]);

  assert.deepStrictEqual(app.run((s) => s.previewOldBudget()).data.entries,
    { Expenses: 1, Income: 1, Bills: 1, Sadakah: 1, Debt: 1 });
  assert.strictEqual(app.run((s) => s.importOldBudget()).data.added, 5);
  assert.strictEqual(app.run((s) => s.importOldBudget()).data.added, 0);

  const read = (tab) => app.run((s) => s.readRecords_(app.book, tab));
  const accounts = read('Accounts'), transactions = read('Transactions');
  const ledger = app.run((s) => s.ledger_({ Accounts: accounts, Loans: [], Holdings: [], Transactions: transactions }));
  const old = accounts.filter((a) => a.name === 'Old budget')[0];
  assert.deepStrictEqual([old.closed, ledger.accounts[old.id]], [true, 0]);
  assert.deepStrictEqual(transactions.filter((t) => t.type !== 'correction').map((t) => t.date + ' ' + t.amount_pt).sort(),
    ['2025-12-25 10000', '2026-02-25 400', '2026-02-26 1050', '2026-03-25 500', '2026-11-25 200']);
  const names = read('Categories').map((c) => c.name);
  assert.ok(names.includes('Sadakah') && names.includes('Food') && !names.includes('=Odd')); // no entry, no category

  assert.strictEqual(app.run((s) => s.removeOldBudget()).data.removed, 6);
  assert.strictEqual(app.book.tabs.get('Transactions').rows.length, 1);
});
