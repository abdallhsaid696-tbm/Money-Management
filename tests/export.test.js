'use strict';
// Invented data only.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const core = {};
vm.createContext(core);
for (const f of ['balances.js', 'funds.js', 'export.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src/server/core', f), 'utf8'), core);
}

test('export: names instead of ids, pounds, deleted entries left out, formulas stay text', () => {
  const [entries, accounts] = core.exportFiles_({
    Accounts: [{ id: 'a', name: '=Bank', kind: 'debit', opening_pt: 100000 }],
    Categories: [{ id: 'c', name: 'Food' }], People: [], Holdings: [], Loans: [],
    Transactions: [
      { date: '2026-12-02', type: 'expense', amount_pt: 1250, from_account_id: 'a', category_id: 'c', title: '+SUM(1)', note: 'said "hi"\nتمام', automatic: true },
      { date: '2026-12-01', type: 'expense', amount_pt: 100, from_account_id: 'a', category_id: 'c', deleted_at: 'x' }
    ]
  });
  assert.ok(entries.text.startsWith('\uFEFF"Date"'));
  assert.strictEqual(entries.text.split('\r\n').length, 3);
  assert.ok(entries.text.includes('"2026-12-02","Expense","12.5","\'=Bank","","Food","\'+SUM(1)","said ""hi""\nتمام"'));
  assert.ok(accounts.text.includes('"\'=Bank","debit","987.5",""'));
  assert.ok(core.csv_([[-5]]).includes('"-5"')); // a number is not a formula
});
