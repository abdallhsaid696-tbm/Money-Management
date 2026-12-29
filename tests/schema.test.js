const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const { tabColumns_, isTextColumn_ } = require('../src/server/core/schema.js');

/** A pretend spreadsheet that counts every change made to it. */
function fakeBook() {
  const tabs = new Map();
  const book = { changes: 0, tabs };
  const sheet = () => {
    const s = { rows: [], formats: {} };
    s.getLastRow = () => s.rows.length;
    s.getLastColumn = () => (s.rows[0] || []).length;
    s.getMaxRows = () => 1000;
    s.getMaxColumns = () => 26;
    s.insertColumnsAfter = () => { book.changes++; };
    s.setFrozenRows = () => { book.changes++; };
    s.getRange = (row, col, n, width) => ({
      getValues: () => Array.from({ length: n }, (_, i) =>
        Array.from({ length: width }, (_, j) => (s.rows[row - 1 + i] || [])[col - 1 + j] ?? '')),
      setValues: (values) => { book.changes++; values.forEach((v, i) => { s.rows[row - 1 + i] = v.slice(); }); },
      setNumberFormat: (f) => { book.changes++; s.formats[col] = f; }
    });
    return s;
  };
  book.getSheetByName = (name) => tabs.get(name) || null;
  book.insertSheet = (name) => { book.changes++; tabs.set(name, sheet()); return tabs.get(name); };
  book.add = (name, rows) => { const s = sheet(); s.rows = rows; tabs.set(name, s); };
  return book;
}

function load(book, user = 'owner@example.com') {
  const sandbox = {
    console: { log: () => {} },
    Session: { getActiveUser: () => ({ getEmail: () => user }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (key) => key === 'OWNER_EMAIL' ? 'owner@example.com' : null }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    SpreadsheetApp: { getActiveSpreadsheet: () => book }
  };
  vm.createContext(sandbox);
  const files = ['core/access.js', 'core/schema.js', 'access.js', 'data/setup.js'];
  vm.runInContext(files.map((f) => read('src/server/' + f)).join('\n'), sandbox);
  return sandbox;
}
const run = (book, user) => JSON.parse(JSON.stringify(load(book, user).setupSheet()));

test('the columns are exactly those in docs/DATA-MODEL.md', () => {
  const doc = read('docs/DATA-MODEL.md').split('## Tabs')[1].split('## Transaction types')[0];
  const documented = {};
  for (const [, tab, list] of doc.matchAll(/^\| (\w+) \| (.+) \|$/gm)) {
    if (tab !== 'Tab') documented[tab] = list.replace(/ \([^)]*\)/g, '').split(', ');
  }
  const common = ['id', 'request_id', 'version', 'created', 'updated'];
  const actual = {};
  for (const [tab, columns] of Object.entries(tabColumns_())) actual[tab] = columns.filter((c) => !common.includes(c));
  assert.deepStrictEqual(actual, documented);
});

test('money is a number, everything typed as text is plain text', () => {
  assert.ok(!isTextColumn_('amount_pt') && !isTextColumn_('qty_e4'));
  for (const c of ['title', 'note', 'name', 'date', 'id', 'shop_text', 'value']) assert.ok(isTextColumn_(c), c);
});

test('setup creates every tab, and a second run changes nothing', () => {
  const book = fakeBook();
  assert.deepStrictEqual(run(book), { ok: true, data: { done: true, created: 20, filled: 0, backedUp: false } });
  assert.strictEqual(book.tabs.size, 20);
  assert.deepStrictEqual([...book.tabs.get('Settings').rows[1]], ['schema_version', '1']);
  const titleColumn = tabColumns_().Transactions.indexOf('title') + 1;
  assert.strictEqual(book.tabs.get('Transactions').formats[titleColumn], '@');
  const before = book.changes;
  assert.deepStrictEqual(run(book), { ok: true, data: { done: true, created: 0, filled: 0, backedUp: false } });
  assert.strictEqual(book.changes, before);
});

test('a tab with other content stops the whole run and is left alone', () => {
  const book = fakeBook();
  book.add('Bills', [['something', 'else']]);
  assert.deepStrictEqual(run(book), { ok: true, data: { done: false, conflicts: ['Bills'] } });
  assert.strictEqual(book.changes, 0);
});

test('someone else changes nothing', () => {
  const book = fakeBook();
  assert.deepStrictEqual(run(book, 'other@example.com'), { ok: false, error: 101 });
  assert.strictEqual(book.changes, 0);
});
