'use strict';
// Every number, card, name and shop here is invented (SECURITY C4). Only the wording follows real messages.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const core = {};
vm.createContext(core);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src/server/core/bank.js'), 'utf8'), core);
const read = (text) => Object.assign({}, core.readBankMessage_(text, false));
const pick = (text) => { const r = read(text); return [r.kind, r.amount_pt, r.currency, r.last4, r.shop, r.date]; };

test('reads each kind of message seen from the two banks', () => {
  for (const [text, wanted] of [
    ['شكرًا لاستخدامك بطاقة بنك مصر ***1111، تم الآن خصم 12.34 EGPعند Test Cab يوم 03/02/2030 ، الرصيد المتاح EGP 500.00 لمزيد',
      ['purchase', 1234, 'EGP', '1111', 'Test Cab', '2030-02-03']],
    ['Thank you for using BM credit card*****2222 now debited by USD1.50 at V_test      on 03/02/2030, available now EGP900.00',
      ['purchase', 150, 'USD', '2222', 'V_test', '2030-02-03']],
    ['تم إعادة قيد معاملتك لـ EGP 2.00 التي تمت على البطاقة ***1111يوم 03/02/2030 عندTest Cab ، لمزيد من المعلومات',
      ['refund', 200, 'EGP', '1111', 'Test Cab', '2030-02-03']],
    ['تم تنفيذ تحويل لحظي من حسابكم رقم xxx3333 بمبلغ 50 جم إلى SOME P*** رقم مرجعي 000000000000 يوم 03-02-2030 الساعه 11:00',
      ['transfer_out', 5000, 'EGP', '3333', 'SOME P***', '2030-02-03']],
    ['تم إضافة تحويل لحظي لحسابكم رقم xxx3333 بمبلغ 700 جم من SOME PERSON رقم مرجعي 000000000000 يوم 03-02-2030',
      ['transfer_in', 70000, 'EGP', '3333', 'SOME PERSON', '2030-02-03']],
    ['تم تحويل مبلغ 40.50EGP من حساب رقم xxx3333 الى كارت ائتمان / مسبق الدفع فى 03-FEB-2030',
      ['card_payment', 4050, 'EGP', '3333', '', '2030-02-03']],
    ['Deposit of EGP 40.50 was made to BM credit card ending ****2222 at BM-Online on 03/02/2030.Your current balance is EGP 1.00.',
      ['card_payment', 4050, 'EGP', '2222', '', '2030-02-03']],
    ['Your HSBC Account ********4444 was debited with IPN outward transfer for EGP 1,020.00 on 03-02-2030 12:00 to TEST CO S*** with reference abc123. For details',
      ['transfer_out', 102000, 'EGP', '4444', 'TEST CO S***', '2030-02-03']],
    ['Your HSBC Account ********4444 was credited with IPN inward transfer for EGP 10.50 on 03-02-2030 12:00 from SOME PERSON with reference abc123.',
      ['transfer_in', 1050, 'EGP', '4444', 'SOME PERSON', '2030-02-03']],
    ['From HSBC: 03FEB30 Salary to 000-000***-000 EGP 1,000.18+ Your available balance is EGP 1,002.00',
      ['salary', 100018, 'EGP', '', '', '2030-02-03']],
    ['From HSBC: 03FEB30 Cash Withdrawal from 000-000***-000 EGP 200.00- Your available balance is EGP 1.00',
      ['cash_withdrawal', 20000, 'EGP', '', '', '2030-02-03']],
    ['Transaction EGP 200.00 on Card ending *** 5555 was declined due to invalid PIN.', ['declined', 0, '', '', '', '']],
    ['تم تسجيل الدخول علي حساب الانترنت البنكي الخاص بكم 2030-02-03 12:00:00', ['login', 0, '', '', '', '']],
    ['Enjoy our new app, download it today', ['other', 0, '', '', '', '']],
    ['A new fee of EGP 15.00 applies', ['unknown', 1500, 'EGP', '', '', '']]
  ]) assert.deepStrictEqual(pick(text), wanted, text);
});

test('a payment in new wording reaches review even without a currency; adverts do not', () => {
  for (const text of ['Your card ***1234 was charged 50.00 at TEST', 'Purchase of 50 at TEST',
    'خصم من البطاقة ***1234 مبلغ ٥٠', 'Balance moved 7.25']) assert.strictEqual(read(text).kind, 'unknown', text);
  for (const text of ['Enjoy 20% off this weekend', 'Call 19888 for our new offers']) {
    assert.strictEqual(read(text).kind, 'other', text);
  }
});

test('only a fully known purchase is added by itself', () => {
  const context = { today: '2030-02-04', accounts: [{ id: 'a', last4: '1111' }], settings: {},
    rules: [{ shop_text: 'cab', category_id: 'uber' }] };
  const judge = (change, more) => core.judgeMessage_(Object.assign({ kind: 'purchase', amount_pt: 1234, currency: 'EGP',
    last4: '1111', shop: 'Test Cab', date: '2030-02-03' }, change), Object.assign({}, context, more));
  const verdict = (change, more) => { const v = judge(change, more); return v.reason || v.action; };
  assert.strictEqual(verdict({}), 'add');
  assert.deepStrictEqual([judge({}).guess.account_id, judge({}).guess.category_id], ['a', 'uber']);
  assert.strictEqual(verdict({ last4: '9999' }), 'unknown_card');
  assert.strictEqual(verdict({ last4: '9999' }, { settings: { alias_9999: 'a' } }), 'add');
  assert.strictEqual(verdict({ shop: 'New Place' }), 'unknown_shop');
  assert.strictEqual(verdict({ currency: 'USD' }), 'foreign_currency');
  assert.strictEqual(verdict({}, { settings: { review_limit_pt: '1000' } }), 'over_limit');
  assert.strictEqual(verdict({ date: '2030-03-01' }), 'odd_date');
  assert.strictEqual(verdict({ kind: 'refund' }), 'refund');
  assert.strictEqual(verdict({ kind: 'declined' }), 'declined');
  assert.strictEqual(judge({ kind: 'code' }).action, 'drop');
});

test('long hostile text finishes quickly (M6)', () => {
  const start = Date.now();
  for (const text of ['بطاقة '.repeat(200), 'Account ' + '*'.repeat(1000), 'EGP '.repeat(250), '1,'.repeat(500)]) read(text.slice(0, 1000));
  assert.ok(Date.now() - start < 1000);
});
