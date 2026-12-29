'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const core = {};
vm.createContext(core);
for (const f of ['balances.js', 'funds.js', 'cycle.js', 'figures.js', 'insights.js', 'reminders.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src/server/core', f), 'utf8'), core);
}

const data = () => ({
  Settings: { salary_day: '25' },
  Accounts: [{ id: 'c', kind: 'credit', name: 'Test card', due_day: 28, opening_pt: 9000, opening_date: '2026-12-01' }],
  CardStatements: [{ account_id: 'c', amount_pt: 5000, statement_date: '2026-12-25', created: '1' }],
  Bills: [{ id: 'b', name: 'Internet', due_day: 28, amount_pt: 56000 },
    { id: 'later', name: 'Water', due_day: 3, amount_pt: 100 }],
  Installments: [{ id: 'i', item: 'Phone', card_account_id: 'c', due_day: 27, monthly_pt: 700, months: 12, paid_before: 0, start_cycle: '2026-12' }],
  Loans: [{ id: 'l', person_id: 'p', direction: 'i_owe', opening_pt: 4000, due_date: '2026-12-28' }],
  People: [{ id: 'p', name: 'Invented Person' }],
  Holdings: [], Assets: [], Transactions: [], PaydayExceptions: [], Prices: []
});

test('lists what is due today and tomorrow, without amounts or people', () => {
  const items = core.dueSoon_(data(), '2026-12-27');
  assert.deepStrictEqual(Array.from(items, (i) => i.date.slice(8) + ' ' + i.what), [
    '27 Installment: Phone', '28 Bill: Internet', '28 Card payment: Test card', '28 A loan you have to pay back']);
  const mail = core.reminderMail_(items, '2026-12-27');
  assert.strictEqual(mail.subject, 'Money Manager: 4 to pay soon');
  assert.doesNotMatch(mail.subject + mail.body, /Invented Person|\d{3}/);
  assert.match(mail.body, /Due today\n- Installment: Phone\n\nDue tomorrow\n- Bill: Internet/);
});

test('a paid bill is left out, and nothing due means no email', () => {
  const d = data();
  d.Transactions.push({ type: 'expense', bill_id: 'b', cycle: '2027-01', date: '2026-12-26', amount_pt: 56000, from_account_id: 'c' });
  assert.ok(!core.dueSoon_(d, '2026-12-27').some((i) => i.what === 'Bill: Internet'));
  assert.strictEqual(core.reminderMail_(core.dueSoon_(data(), '2027-01-10'), '2027-01-10'), null);
});

test('on Fridays after bank messages, asks the Owner to delete the emails', () => {
  const rows = [{ received: '2026-12-28T10:00:00Z' }];
  assert.strictEqual(core.tidyMail_(rows, '2027-01-01'), true); // a Friday
  assert.strictEqual(core.tidyMail_(rows, '2027-01-02'), false);
  assert.strictEqual(core.tidyMail_(rows, '2027-01-08'), false);
  assert.match(core.reminderMail_([], '2027-01-01', true).body, /also in Sent/);
});
