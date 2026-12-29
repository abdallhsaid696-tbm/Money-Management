'use strict';
// Release checklist (SECURITY 13): every public server function, called by someone else.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { fakeBook } = require('./fake-book.js');

const server = path.join(__dirname, '..', 'src', 'server');
const files = fs.readdirSync(server, { recursive: true }).filter((f) => f.endsWith('.js')).sort();
const publicNames = files.flatMap((f) => [...fs.readFileSync(path.join(server, f), 'utf8')
  .matchAll(/^function ([A-Za-z0-9]+)\(/gm)].map((m) => m[1])).filter((n) => !n.endsWith('_') && n !== 'doGet');

test('someone else is refused by every public function, and nothing is touched', () => {
  const book = fakeBook();
  const touched = [];
  const never = new Proxy({}, { get: (t, name) => () => { touched.push(String(name)); } });
  const s = {
    console: { log: () => {}, error: () => {} },
    Session: { getActiveUser: () => ({ getEmail: () => 'other@example.com' }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (key) => key === 'OWNER_EMAIL' ? 'owner@example.com' : null }) },
    ScriptApp: { getProjectTriggers: () => [] },
    SpreadsheetApp: never, LockService: never, Drive: never, Gmail: never, MailApp: never, UrlFetchApp: never, Utilities: never
  };
  vm.createContext(s);
  vm.runInContext(files.map((f) => fs.readFileSync(path.join(server, f), 'utf8')).join('\n'), s);
  assert.ok(publicNames.length > 25, String(publicNames.length));
  for (const name of publicNames) {
    assert.deepStrictEqual(JSON.parse(JSON.stringify(s[name]({}))), { ok: false, error: 101 }, name);
  }
  assert.deepStrictEqual(touched, []);
  assert.strictEqual(book.tabs.size, 0);
});

test('every public function is written down in docs/SECURITY-REVIEW.md (B3)', () => {
  const doc = fs.readFileSync(path.join(__dirname, '..', 'docs', 'SECURITY-REVIEW.md'), 'utf8');
  assert.deepStrictEqual(publicNames.filter((n) => !new RegExp('\\b' + n + '\\b').test(doc)), []);
});
