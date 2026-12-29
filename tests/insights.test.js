'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const core = {};
vm.createContext(core);
for (const f of ['balances.js', 'cycle.js', 'figures.js', 'insights.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src/server/core', f), 'utf8'), core);
}

const spend = (date, amount_pt, category_id = 'food', type = 'expense') => ({ date, amount_pt, category_id, type });
const run = (Transactions, today = '2026-12-27') => core.insights_({ Transactions, Settings: { salary_day: '25' } }, today);

test('compares with the same number of days of the last cycle', () => {
  // This cycle started 24 December (day 4 on the 27th); the one before started 25 November.
  const i = run([spend('2026-11-25', 1000), spend('2026-11-28', 2000), spend('2026-11-29', 50000),
    spend('2026-12-24', 4000), spend('2026-12-26', 500, 'uber'), spend('2026-12-27', 500, 'uber', 'refund'),
    { date: '2026-12-24', amount_pt: 10000, type: 'income' }]);
  const now = i.cycles[i.cycles.length - 1];
  assert.deepStrictEqual([i.day_of_cycle, now.spending_pt, i.before.spending_pt, i.spending_change_pt], [4, 4000, 3000, 1000]);
  assert.deepStrictEqual([now.savings_rate, i.before.savings_rate, now.top_category_id], [0.6, null, 'food']);
  assert.deepStrictEqual(Array.from(i.cycles, (c) => [c.cycle, c.spending_pt]), [['2026-12', 53000], ['2027-01', 4000]]);
});

test('shows at most six cycles, and nothing to compare before the first entry', () => {
  const many = run([spend('2025-01-01', 1), spend('2026-12-24', 1)]);
  assert.strictEqual(many.cycles.length, 6);
  const fresh = run([spend('2026-12-24', 700)]);
  assert.deepStrictEqual([fresh.cycles.length, fresh.before, fresh.spending_change_pt], [1, null, null]);
  assert.strictEqual(run([]).cycles.length, 1);
});
