const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const server = path.join(__dirname, '..', 'src', 'server');
const read = (f) => fs.readFileSync(path.join(server, f), 'utf8');

/** Loads the two files as Apps Script would, with pretend Google services. */
function load({ active, owner, breaks }) {
  const sandbox = {
    Session: { getActiveUser: () => ({ getEmail: () => { if (breaks) throw new Error('x'); return active; } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => owner }) }
  };
  vm.createContext(sandbox);
  vm.runInContext(read('core/access.js') + read('access.js'), sandbox);
  return sandbox;
}
// Objects made inside the sandbox are copied so they can be compared.
const plain = (v) => JSON.parse(JSON.stringify(v));
const owner = 'owner@example.com';

test('the owner gets through, whatever the letter case', () => {
  const s = load({ active: ' Owner@Example.com ', owner });
  assert.deepStrictEqual(plain(s.ownerCall_(() => 5)), { ok: true, data: 5 });
});

test('anyone else is refused and the work never runs', () => {
  const cases = [
    { active: 'other@example.com', owner },
    { active: '', owner },
    { active: '', owner: '' },
    { active: '', owner: null },
    { active: owner, owner: null },
    { active: owner, owner, breaks: true }
  ];
  for (const c of cases) {
    let ran = false;
    const reply = load(c).ownerCall_(() => { ran = true; });
    assert.deepStrictEqual(plain(reply), { ok: false, error: 101 }, JSON.stringify(c));
    assert.strictEqual(ran, false);
  }
});

test('errors reach the page as a number, never as text', () => {
  const s = load({ active: owner, owner });
  const fail = (make) => plain(s.ownerCall_(() => { throw make(); }));
  assert.deepStrictEqual(fail(() => new Error('balance 5000 of Friend')), { ok: false, error: 199 });
  assert.deepStrictEqual(fail(() => s.appError_(104)), { ok: false, error: 104 });
  assert.deepStrictEqual(fail(() => s.appError_(12345)), { ok: false, error: 199 });
  assert.deepStrictEqual(
    fail(() => s.appError_(102, [{ field: 'amount_pt', code: 'range', value: 'secret' }])),
    { ok: false, error: 102, fields: [{ field: 'amount_pt', code: 'range' }] });
});

test('every public server function goes through the owner check', () => {
  const files = fs.readdirSync(server, { recursive: true }).filter((f) => f.endsWith('.js'));
  for (const file of files) {
    const source = read(file);
    const names = [...source.matchAll(/^(?:async\s+)?function\s+([A-Za-z0-9_$]+)|^(?:var|let|const)\s+([A-Za-z0-9_$]+)\s*=\s*(?:function|\([^)]*\)\s*=>)/gm)];
    for (const match of names) {
      const name = match[1] || match[2];
      if (name.endsWith('_') || name === 'doGet') continue;
      const body = source.slice(match.index).split(/\n}/)[0];
      assert.match(body, /(owner|page)Call_\(/, `${file}: ${name} is public and skips the owner check`);
    }
  }
});
