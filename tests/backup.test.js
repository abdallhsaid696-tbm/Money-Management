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
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => 'owner@example.com' }) },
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
      newTrigger: (name) => ({ timeBased: () => ({ onMonthDay: () => ({ atHour: () => ({
        create: () => triggers.push({ getHandlerFunction: () => name, getUniqueId: () => 'trigger-1' })
      }) }) }) })
    }
  };
  vm.createContext(s);
  const sources = ['core/access.js', 'core/schema.js', 'core/validate.js', 'core/balances.js', 'core/backup.js', 'access.js',
    'data/setup.js', 'data/store.js', 'data/log.js', 'data/backup.js', 'data/sharing.js', 'api.js', 'erase-api.js'];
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
  app.s.monthlyBackup({ triggerUid: 'trigger-1' });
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
