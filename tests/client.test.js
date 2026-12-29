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
    assert.doesNotMatch(source.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, ''), /https?:\/\/|@import|<link/, file);
  }
});

test('the page script parses', () => {
  new vm.Script(read('client/app.html').replace(/^<script>/, '').replace(/<\/script>\s*$/, ''));
});

test('only the Owner is sent the screens', () => {
  const made = [];
  const output = () => ({ setTitle() { return this; }, addMetaTag() { return this; } });
  const run = (user) => {
    const s = {
      console: { error: () => {} },
      Session: { getActiveUser: () => ({ getEmail: () => user }) },
      PropertiesService: { getScriptProperties: () => ({ getProperty: () => 'owner@example.com' }) },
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
