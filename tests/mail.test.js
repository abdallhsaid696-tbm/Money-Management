'use strict';
// Invented data only.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { fakeBook } = require('./fake-book.js');

const server = path.join(__dirname, '..', 'src', 'server');
const OWNER = 'owner@example.com';
const purchase = (amount, shop, card = '1111') =>
  `شكرًا لاستخدامك بطاقة بنك مصر ***${card}، تم الآن خصم ${amount} EGPعند ${shop} يوم 03/02/2030 ، الرصيد`;

function load() {
  const book = fakeBook();
  const mail = [];
  const s = {
    console: { log: () => {}, error: () => {} },
    Session: { getActiveUser: () => ({ getEmail: () => OWNER }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => OWNER }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    SpreadsheetApp: { getActiveSpreadsheet: () => book, flush: () => {} },
    Utilities: {
      formatDate: () => '2030-02-04',
      computeDigest: (a, text) => [...crypto.createHash('sha256').update(text, 'utf8').digest()].map((b) => (b > 127 ? b - 256 : b)),
      DigestAlgorithm: {}, Charset: {},
      newBlob: (bytes) => ({ getDataAsString: () => Buffer.from(bytes).toString('utf8') })
    },
    Gmail: { Users: { Messages: {
      list: (who, options) => { assert.strictEqual(options.q, 'label:MM-bank newer_than:7d'); return { messages: mail.map((m) => ({ id: m.id })).reverse() }; },
      get: (who, id) => mail.find((m) => m.id === id)
    } } }
  };
  vm.createContext(s);
  const files = ['core/access.js', 'core/schema.js', 'core/validate.js', 'core/balances.js', 'core/funds.js', 'core/holidays.js', 'core/redact.js', 'core/bank.js',
    'access.js', 'lock-api.js', 'data/setup.js', 'data/store.js', 'data/log.js', 'data/backup.js', 'api.js', 'mail-api.js'];
  vm.runInContext(files.map((f) => fs.readFileSync(path.join(server, f), 'utf8')).join('\n'), s);
  s.setupSheet();
  const send = (text, extra) => mail.push(Object.assign({ id: 'm' + (mail.length + 1), internalDate: '1896300000000',
    labelIds: ['SENT'], payload: { mimeType: 'text/plain', headers: [{ name: 'From', value: `Me <${OWNER}>` }],
      body: { data: [...Buffer.from(text, 'utf8')] } } }, extra));
  const run = () => JSON.parse(JSON.stringify(s.readBankMail())).data;
  const records = (tab) => JSON.parse(JSON.stringify(s.readRecords_(book, tab)));
  return { s, book, send, run, records };
}

function ready() {
  const app = load();
  const bank = app.s.createRecord_('Accounts', { name: 'Bank', kind: 'debit', last4: '1111', opening_pt: 100000,
    opening_date: '2030-01-01' }, 'request-account-000001');
  const category = app.s.createRecord_('Categories', { name: 'Rides' }, 'request-category-0001');
  app.s.createRecord_('Rules', { shop_text: 'Test Cab', category_id: category.id }, 'request-rule-00000001');
  return Object.assign(app, { bank, category });
}

test('a known purchase is added once; the rest waits for review; text is kept only while waiting', () => {
  const app = ready();
  app.send(purchase('12.34', 'Test Cab'));
  app.send(purchase('12.34', 'Test Cab')); // the same message again
  app.send(purchase('5.00', 'New Place'));
  app.send('Your verification code is 000000');
  app.send('Transaction EGP 200.00 on Card ending *** 5555 was declined due to invalid PIN.');
  app.send(purchase('9999.00', 'Test Cab')); // more than the account holds
  assert.deepStrictEqual(app.run(), { added: 1, review: 2, ignored: 1, codes: 1, refused: 0, repeats: 1 });
  const [added] = app.records('Transactions');
  assert.deepStrictEqual([app.records('Transactions').length, added.amount_pt, added.from_account_id, added.automatic, added.date],
    [1, 1234, app.bank.id, true, '2030-02-03']);
  const rows = app.records('Review');
  assert.deepStrictEqual(rows.map((r) => [r.status, r.reason, r.message_text !== '']),
    [['automatic', '', false], ['pending', 'unknown_shop', true], ['ignored', 'declined', false], ['pending', 'refused', true]]);
  assert.ok(!JSON.stringify(app.records('Log')).includes('12.34'));
  assert.deepStrictEqual(app.run(), { added: 0, review: 0, ignored: 0, codes: 1, refused: 0, repeats: 1 });
  assert.strictEqual(app.records('Review').length, 4);
});

test('mail that is not from the Owner himself, or too long, is refused', () => {
  const app = ready();
  const text = purchase('1.00', 'Test Cab');
  const body = { data: [...Buffer.from(text, 'utf8')] };
  app.send(text, { payload: { mimeType: 'text/plain', headers: [{ name: 'From', value: 'bank@example.org' }], body } });
  app.send(text, { labelIds: ['INBOX'] }); // claims to be the Owner, with no proof
  app.send(text + 'x'.repeat(1000));
  assert.strictEqual(app.run().refused, 3);
  assert.strictEqual(app.records('Review').length + app.records('Transactions').length, 0);
});

test('a formula in a message stays text', () => {
  const app = ready();
  app.send(purchase('1.00', '=HYPERLINK(1)'));
  app.run();
  assert.strictEqual(app.records('Review')[0].guess_shop, '=HYPERLINK(1)');
  assert.ok(app.book.tabs.get('Review').raw[1].every((v) => !String(v).startsWith('=')));
});
