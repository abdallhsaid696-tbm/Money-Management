'use strict';
// Invented data only.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const server = path.join(__dirname, '..', 'src', 'server');
const files = fs.readdirSync(server, { recursive: true }).filter((f) => f.endsWith('.js')).sort();

function load() {
  const props = new Map([['OWNER_EMAIL', 'owner@example.com']]);
  const cache = new Map();
  let id = 0;
  const s = {
    console: { log: () => {}, error: () => {} },
    Session: { getActiveUser: () => ({ getEmail: () => 'owner@example.com' }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props.get(k) || null,
      setProperty: (k, v) => props.set(k, v), deleteProperty: (k) => props.delete(k) }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) || null, put: (k, v) => cache.set(k, v),
      remove: (k) => cache.delete(k) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    Utilities: { getUuid: () => 'uuid-' + (++id), base64Encode: (b) => Buffer.from(b).toString('base64'),
      computeHmacSha256Signature: (text, key) => [...crypto.createHmac('sha256', key).update(text).digest()] }
  };
  vm.createContext(s);
  vm.runInContext(files.map((f) => fs.readFileSync(path.join(server, f), 'utf8')).join('\n'), s);
  // Each call is its own run in Apps Script, so the unlocked mark starts false.
  const call = (name, ...args) => {
    s.UNLOCKED_ = false;
    return JSON.parse(JSON.stringify(s[name](...args)));
  };
  // A page function that needs no Sheet stands in for all of them.
  s.apiCheckSharing = () => s.pageCall_(() => 'data');
  s.withLock_ = (work) => work();
  s.loadAll_ = () => 'figures';
  return { s, props, cache, call };
}

test('without a PIN the app works as before', () => {
  const app = load();
  assert.deepStrictEqual(app.call('apiLockState').data, { locked: false });
  assert.strictEqual(app.call('apiRun', '', 'apiCheckSharing', null).data, 'data');
});

test('with a PIN, data needs a session, directly or through apiRun', () => {
  const app = load();
  const token = app.call('apiSetPin', { pin: '246810', current: '' }).data.token;
  assert.ok(![...app.props.values()].includes('246810'));
  assert.strictEqual(app.call('apiCheckSharing').error, 105);
  for (const bad of ['', 'guess', null]) assert.strictEqual(app.call('apiRun', bad, 'apiCheckSharing', null).error, 105);
  assert.strictEqual(app.call('apiRun', token, 'apiCheckSharing', null).data, 'data');
  app.call('apiLock', token);
  assert.strictEqual(app.call('apiRun', token, 'apiCheckSharing', null).error, 105);
  const wrong = app.call('apiUnlock', { pin: '000000' });
  assert.ok(!('data' in wrong));
  const unlocked = app.call('apiUnlock', { pin: '246810' }).data;
  assert.strictEqual(unlocked.data, 'figures'); // only with the right PIN
  const again = unlocked.token;
  assert.strictEqual(app.call('apiRun', again, 'apiCheckSharing', null).data, 'data');
});

test('apiRun reaches only the listed functions, and every data function is listed', () => {
  const app = load();
  for (const name of ['apiSetPin', 'toString', 'restoreLatestBackup', 'nothing']) {
    assert.strictEqual(app.call('apiRun', '', name, null).error, 102, name);
  }
  const wrapped = files.flatMap((f) => [...fs.readFileSync(path.join(server, f), 'utf8')
    .matchAll(/^function (api\w+)\([^)]*\) \{\n  return (?:report_\()?pageCall_\(/gm)].map((m) => m[1])).sort();
  assert.deepStrictEqual(Object.keys(app.s.pageFunctions_()).sort(), wrapped);
});

test('five wrong PINs make even the right one wait', () => {
  const app = load();
  app.call('apiSetPin', { pin: '246810', current: '' });
  const codes = [1, 2, 3, 4, 5].map(() => app.call('apiUnlock', { pin: '000000' }).fields[0].code);
  assert.deepStrictEqual(codes, ['left4', 'left3', 'left2', 'left1', 'wait']);
  assert.strictEqual(app.call('apiUnlock', { pin: '246810' }).fields[0].code, 'wait');
  app.props.set('PIN_FAILS', JSON.stringify({ count: 0, until: 1 })); // the wait is over
  assert.strictEqual(app.call('apiUnlock', { pin: '246810' }).ok, true);
});

test('changing or removing the PIN needs the current one and ends old sessions', () => {
  const app = load();
  assert.strictEqual(app.call('apiSetPin', { pin: '123', current: '' }).fields[0].code, 'six_digits');
  const token = app.call('apiSetPin', { pin: '246810', current: '' }).data.token;
  assert.strictEqual(app.call('apiSetPin', { pin: '', current: '111111' }).ok, false);
  app.call('apiSetPin', { pin: '135790', current: '246810' });
  assert.strictEqual(app.call('apiRun', token, 'apiCheckSharing', null).error, 105);
  assert.strictEqual(app.call('apiSetPin', { pin: '', current: '135790' }).data.locked, false);
  assert.strictEqual(app.call('apiCheckSharing').data, 'data');
});
