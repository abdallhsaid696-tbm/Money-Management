'use strict';
// SECURITY I4. Invented data only.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const core = {};
vm.createContext(core);
for (const f of ['cycle.js', 'balances.js', 'funds.js', 'figures.js', 'insights.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src/server/core', f), 'utf8'), core);
}

function figures(kind) {
  return core.moneyFigures_({
    Accounts: [{ id: 'a', kind: 'debit', opening_pt: 500 }, { id: 'b', kind: kind, opening_pt: 700 }],
    CardStatements: [], Categories: [], Bills: [], Installments: [], Loans: [], Holdings: [], Assets: [],
    PaydayExceptions: [], Prices: [], Goals: [], Settings: { salary_day: '25' },
    Transactions: [{ date: '2026-12-28', created: '2026-12-28T00:00:00Z', type: 'expense', amount_pt: 100,
      from_account_id: 'a', category_id: 'c' }]
  }, '2026-12-29');
}

test('totals: parts that add up pass; money that is in no total is flagged', () => {
  assert.strictEqual(figures('savings').mismatch, false);
  assert.strictEqual(figures('something_else').mismatch, true);
});
