const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..', 'src');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const client = fs.readdirSync(path.join(root, 'client')).filter((f) => f.endsWith('.html'));

test('screens never build HTML from data or load anything from outside (V3, V4, V7)', () => {
  for (const file of client) {
    const source = read('client/' + file).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(source, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/, file);
    assert.doesNotMatch(source.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, '')
      // a plain link the Owner may tap, to credit the gold price source; nothing is loaded
      .replace("'https://gramaty.app/prices'", ''), /https?:\/\/|@import|<link/, file);
  }
});

test('the page script parses', () => {
  new vm.Script(read('client/app.html').replace(/^<script>/, '').replace(/<\/script>\s*$/, ''));
});

test('typed amounts become whole piastres', () => {
  const s = {};
  vm.createContext(s);
  vm.runInContext(read('client/amount.html').replace(/<\/?script>/g, ''), s);
  const cases = { '0': 0, '12': 1200, '1,850.5': 185050, '0.07': 7, ' 19.99 ': 1999, '\u0661\u0662\u066B\u0665': 1250 };
  for (const [typed, piastres] of Object.entries(cases)) assert.strictEqual(s.parseAmount(typed), piastres, typed);
  for (const typed of ['', '-1', '1e9', 'NaN', '1.234', '.5', '12a']) assert.strictEqual(s.parseAmount(typed), null, typed);
});

test('typed quantities become whole ten-thousandths', () => {
  const s = {};
  vm.createContext(s);
  vm.runInContext(read('client/amount.html').replace(/<\/?script>/g, ''), s);
  assert.strictEqual(s.parseQuantity('1.5'), 15000);
  assert.strictEqual(s.parseQuantity('0.0001'), 1);
  for (const typed of ['', '-1', '1.23456', 'x']) assert.strictEqual(s.parseQuantity(typed), null, typed);
});

test('every script file parses', () => {
  for (const file of client) {
    const source = read('client/' + file);
    if (source.startsWith('<script>')) new vm.Script(source.replace(/<\/?script>/g, ''));
  }
});

test('only the Owner is sent the screens', () => {
  const made = [];
  const output = () => ({ setTitle() { return this; }, addMetaTag() { return this; } });
  const run = (user) => {
    const s = {
      console: { error: () => {} },
      Session: { getActiveUser: () => ({ getEmail: () => user }) },
      PropertiesService: { getScriptProperties: () => ({ getProperty: (key) => key === 'OWNER_EMAIL' ? 'owner@example.com' : null }) },
      HtmlService: {
        createHtmlOutput: (text) => { made.push(text); return output(); },
        createTemplateFromFile: (name) => { made.push(name); return { evaluate: output }; }
      }
    };
    vm.createContext(s);
    vm.runInContext(['server/core/access.js', 'server/access.js', 'server/web.js'].map(read).join('\n'), s);
    s.doGet();
  };
  run('other@example.com');
  run('owner@example.com');
  assert.deepStrictEqual(made, ['<p>Not available (error 101)</p>', 'client/index']);
});

test('hide amounts: digits are masked, and hidden again after 5 minutes away once used', () => {
  const s = {};
  vm.createContext(s);
  vm.runInContext(read('client/amount.html').replace(/<\/?script>/g, ''), s);
  const minute = 60000;
  for (const [saved, away, hidden] of [[null, 60, false], ['hidden', 0, true], ['shown', 4, false], ['shown', 6, true]]) {
    assert.strictEqual(s.hiddenAfter(saved, away ? 1000 * minute : 0, (1000 + away) * minute), hidden, saved + ' ' + away);
  }
  vm.runInContext('amountsHidden = true', s);
  assert.strictEqual(s.mask('1,000'), '\u2022\u2022\u2022');
  assert.strictEqual(s.maskDigits('EGP 12.5 و ٣'), 'EGP \u2022\u2022.\u2022 و \u2022');
});

test('a value the server leaves out is never compared with === null, or printed as NaN', () => {
  // google.script.run can drop an empty value, so these arrive as undefined.
  const fields = /(net_worth_pt|savings_rate|current_pt|spending_change_pt|holding_values\[[^\]]+\])\s*[!=]== null/;
  for (const file of client) assert.doesNotMatch(read('client/' + file), fields, file);
  assert.match(read('client/app.html'), /if \(!Number\.isFinite\(Number\(piastres\)\)\) return/);
});
