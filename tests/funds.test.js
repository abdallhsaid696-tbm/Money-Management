'use strict';
// Invented data only. 2026-12-31 is a Thursday, 2027-01-03 a Sunday.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const core = {};
vm.createContext(core);
for (const f of ['cycle.js', 'funds.js', 'holidays.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src/server/core', f), 'utf8'), core);
}
const fund = { id: 'f', type: 'fixed', opening_cost_pt: 1000000 };
const start = (date, extra) => Object.assign({ holding_id: 'f', date, created: date + 'T08', rate_e4: 2000, value_pt: 1000000 }, extra);
const move = (type, date, amount_pt) => ({ holding_id: 'f', type, date, amount_pt, created: date + 'T09' });
const line = (until, moves = [], rows = [start('2026-12-30')], holidays = []) =>
  core.fundLine_(fund, moves, rows, holidays, until);

test('a working day pays one day; Thursday also pays Friday and Saturday; interest compounds', () => {
  assert.strictEqual(line('2026-12-30').value, 1000000); // the stated day is already in it
  assert.strictEqual(line('2026-12-31').value, 1000000 + 1644);
  assert.strictEqual(line('2027-01-02').value, 1001644);
  assert.strictEqual(line('2027-01-03').value, 1001644 + 549);
  assert.strictEqual(line('2027-01-03').earned, 2193);
});

test('a holiday is paid on the working day before; a switched-off one is not a holiday', () => {
  const holiday = [{ date: '2027-01-03', off: true }];
  assert.strictEqual(line('2027-01-03', [], undefined, holiday).value, 1000000 + 2192); // four days on Thursday
  assert.strictEqual(line('2027-01-03', [], undefined, [{ date: '2027-01-03', off: false }]).value, 1002193);
});

test('money added earns from the next working day; money taken out stops the same day', () => {
  const added = line('2027-01-03', [move('buy', '2026-12-31', 1000000)]);
  assert.strictEqual(added.value, 2000000 + 1644 + Math.round(2001644 * 2000 / 3650000));
  assert.strictEqual(added.cost, 2000000);
  const taken = line('2026-12-31', [move('sell', '2026-12-31', 500000)]);
  assert.strictEqual(taken.value, 500000 + 822);
  assert.strictEqual(taken.cost, 500000);
});

test('everything shown can be taken out; more than that cannot', () => {
  const shown = line('2026-12-31').value;
  assert.strictEqual(line('2026-12-31', [move('sell', '2026-12-31', shown)]).value, 0);
  assert.ok(line('2026-12-31', [move('sell', '2026-12-31', shown + 100)]).value < 0);
});

test('a new rate counts from its date and a stated amount replaces the sum', () => {
  const rows = [start('2026-12-30'), { holding_id: 'f', date: '2027-01-03', created: 'x', rate_e4: 1000, value_pt: '' }];
  assert.strictEqual(line('2027-01-03', [], rows).value, 1001644 + 274);
  assert.strictEqual(line('2027-01-03', [], rows).rate_e4, 1000);
  const corrected = [start('2026-12-30'), start('2027-01-03', { value_pt: 1200000 })];
  assert.strictEqual(line('2027-01-03', [], corrected).value, 1200000);
});

test('holidays are read from the calendar file; observances are left out', () => {
  const ics = ['BEGIN:VCALENDAR',
    'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20270107', 'DTEND;VALUE=DATE:20270108', 'DESCRIPTION:Public holiday',
    'SUMMARY:Invented Day\\, one', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20270321', 'DESCRIPTION:Observance\\nTo hide', 'SUMMARY:Not a day off', 'END:VEVENT',
    'END:VCALENDAR'].join('\r\n');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(core.parseHolidays_(ics, '2027-01-01', '2027-12-31'))),
    [{ date: '2027-01-07', name: 'Invented Day, one' }]);
  assert.strictEqual(core.parseHolidays_('<html>no', '2027-01-01', '2027-12-31').length, 0);
});
