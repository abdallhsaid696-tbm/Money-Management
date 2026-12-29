'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { paydayOf_, cycleAt_ } = require('../src/server/core/cycle.js');

test('the three paydays in PRD 3', () => {
  assert.strictEqual(paydayOf_('2027-01', 25), '2026-12-24'); // Friday
  assert.strictEqual(paydayOf_('2027-02', 25), '2027-01-25'); // Monday
  assert.strictEqual(paydayOf_('2027-10', 25), '2027-09-23'); // Saturday
});

test('PRD 5: 29 days to payday from 27 December 2026', () => {
  assert.deepStrictEqual(cycleAt_('2026-12-27', 25, []), {
    cycle: '2027-01', start: '2026-12-24', end: '2027-01-24', next_payday: '2027-01-25', days_left: 29
  });
});

test('payday itself starts the new cycle, and the day before has 1 day left', () => {
  assert.strictEqual(cycleAt_('2026-12-23', 25).days_left, 1);
  assert.strictEqual(cycleAt_('2026-12-23', 25).cycle, '2026-12');
  assert.strictEqual(cycleAt_('2026-12-24', 25).cycle, '2027-01');
});

test('an exception replaces the date and moves the end of the cycle before it', () => {
  const special = [{ cycle: '2027-02', date: '2027-01-20' }];
  assert.strictEqual(cycleAt_('2026-12-27', 25, special).end, '2027-01-19');
  assert.strictEqual(cycleAt_('2027-01-20', 25, special).cycle, '2027-02');
});

test('short months, early salary days and every day of two years', () => {
  assert.strictEqual(paydayOf_('2027-03', 31), '2027-02-28'); // a Sunday
  assert.strictEqual(paydayOf_('2027-03', 1), '2027-03-01');
  assert.strictEqual(paydayOf_('2027-01', 1), '2026-12-31'); // 1 January 2027 is a Friday
  for (const salaryDay of [1, 15, 16, 25, 31]) {
    for (let n = 0; n < 730; n++) {
      const today = new Date(Date.UTC(2027, 0, 1 + n)).toISOString().slice(0, 10);
      const c = cycleAt_(today, salaryDay);
      assert.ok(c.start <= today && today <= c.end && c.days_left >= 1 && c.days_left <= 40, today + ' ' + salaryDay);
    }
  }
});

test('a due day lands inside the cycle', () => {
  const { dueDate_ } = require('../src/server/core/cycle.js');
  assert.strictEqual(dueDate_(28, '2026-12-24', '2027-01-24'), '2026-12-28');
  assert.strictEqual(dueDate_(3, '2026-12-24', '2027-01-24'), '2027-01-03');
  assert.strictEqual(dueDate_(31, '2027-02-25', '2027-03-24'), '2027-02-28');
});
