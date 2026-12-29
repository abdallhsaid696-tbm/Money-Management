/*
 * Reads the text of a bank message (PRD 7.1). Pure, see redact.js. The text is
 * only data (SECURITY M3): it is matched against fixed wording and nothing in it
 * picks a function, a file or an address. Patterns have bounded repeats, and the
 * caller limits the length (M6).
 */
var CODE_WORDS_ = ['OTP', 'code', 'verification', 'password', 'one time', 'passcode',
  'رمز', 'كود', 'كلمة المرور', 'كلمة السر', 'الرقم السري'];
var MONTHS_ = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
var MONEY_ = '([0-9][0-9,]{0,12}(?:\\.[0-9]{1,2})?)';
var CURRENCY_ = '(EGP|USD|EUR|SAR|AED|GBP|جم|جنيه)';

/* Whole piastres, or 0 when it is not a usable amount. */
function bankAmount_(text) {
  var pt = Math.round(Number(String(text).replace(/,/g, '')) * 100);
  return pt > 0 && pt <= 10000000000 ? pt : 0;
}

/* 'YYYY-MM-DD' from 23/12/2026, 23-12-2026, 24DEC26 or 24-DEC-2026; '' when there is none. */
function bankDate_(text) {
  var day, month, year, m = /\b(\d{1,2})[\/-](\d{1,2})[\/-](20\d{2})\b/.exec(text);
  if (m) {
    day = Number(m[1]);
    month = Number(m[2]);
    year = Number(m[3]);
  } else {
    m = /\b(\d{1,2})-?(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)-?(20\d{2}|\d{2})\b/i.exec(text);
    if (!m) return '';
    day = Number(m[1]);
    month = MONTHS_.indexOf(m[2].toUpperCase()) + 1;
    year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  }
  var date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return '';
  return date.toISOString().slice(0, 10);
}

/* The wording of each kind. Groups are named by their position in "take". */
function bankShapes_() {
  var A = MONEY_, C = CURRENCY_;
  return [
    { kind: 'declined', find: /\b(was declined|has been declined)\b|تم رفض/i },
    { kind: 'login', find: /تم تسجيل الدخول/ },
    { kind: 'purchase', take: ['last4', 'amount', 'currency', 'shop'],
      find: new RegExp('بطاقة [^*]{0,40}\\*{2,8}(\\d{4})[^0-9]{0,40}خصم\\s{0,3}' + A + '\\s{0,3}' + C + '\\s{0,3}عند\\s{0,3}(.{1,60}?)\\s{1,8}يوم') },
    { kind: 'purchase', take: ['last4', 'currency', 'amount', 'shop'],
      find: new RegExp('credit card\\s{0,3}\\*{2,8}(\\d{4}) now debited by\\s{0,3}' + C + '\\s{0,3}' + A + ' at (.{1,60}?)\\s{1,12}on ', 'i') },
    { kind: 'refund', take: ['currency', 'amount', 'last4', 'shop'],
      find: new RegExp('إعادة قيد[^0-9A-Z]{0,30}' + C + '\\s{0,3}' + A + '[^*]{0,60}\\*{2,8}(\\d{4})[\\s\\S]{0,30}?عند\\s{0,3}(.{1,60}?)\\s{0,8}[،,.]') },
    { kind: 'card_payment', take: ['currency', 'amount', 'last4'],
      find: new RegExp('Deposit of\\s{0,3}' + C + '\\s{0,3}' + A + ' was made to [^*]{0,40}card ending\\s{0,3}\\*{2,8}(\\d{4})', 'i') },
    { kind: 'card_payment', take: ['amount', 'currency', 'last4'],
      find: new RegExp('تم تحويل(?: مبلغ)?\\s{0,3}' + A + '\\s{0,3}' + C + '[\\s\\S]{0,30}?x{2,4}(\\d{4})[\\s\\S]{0,30}?كارت ائتمان') },
    { kind: 'transfer_out', take: ['last4', 'amount', 'currency', 'shop'],
      find: new RegExp('تحويل لحظي من حساب[^x*]{0,20}[x*]{2,8}(\\d{4}) بمبلغ\\s{0,3}' + A + '\\s{0,3}' + C + '\\s{0,3}(?:إلى|الى)\\s{0,3}(.{1,60}?)\\s{0,3}رقم مرجعي') },
    { kind: 'transfer_in', take: ['last4', 'amount', 'currency', 'shop'],
      find: new RegExp('تحويل لحظي (?:ل|إلى |الى )حساب[^x*]{0,20}[x*]{2,8}(\\d{4}) بمبلغ\\s{0,3}' + A + '\\s{0,3}' + C + '\\s{0,3}من\\s{0,3}(.{1,60}?)(?:\\s{0,3}رقم|$)') },
    { kind: 'transfer_out', take: ['last4', 'currency', 'amount', 'shop'],
      find: new RegExp('Account\\s{0,3}\\*{2,12}(\\d{4}) was debited with [^.]{0,40}?transfer for\\s{0,3}' + C + '\\s{0,3}' + A + '[\\s\\S]{0,40}? to (.{1,60}?) with reference', 'i') },
    { kind: 'transfer_in', take: ['last4', 'currency', 'amount', 'shop'],
      find: new RegExp('Account\\s{0,3}\\*{2,12}(\\d{4}) was credited with [^.]{0,40}?transfer for\\s{0,3}' + C + '\\s{0,3}' + A + '[\\s\\S]{0,40}? from (.{1,60}?) with reference', 'i') },
    { kind: 'salary', take: ['currency', 'amount'],
      find: new RegExp('\\bSalary to [0-9*-]{1,20}\\s{0,3}' + C + '\\s{0,3}' + A + '\\+', 'i') },
    { kind: 'cash_withdrawal', take: ['currency', 'amount'],
      find: new RegExp('Cash Withdrawal from [0-9*-]{1,20}\\s{0,3}' + C + '\\s{0,3}' + A + '-', 'i') }
  ];
}

/* A hidden card or account number, a figure with piastres, or a payment word beside a number. */
function looksLikePayment_(flat) {
  var digit = '[0-9\u0660-\u0669]';
  return new RegExp('[*x]{2,12}\\s?' + digit + '{3,4}', 'i').test(flat) ||
    new RegExp(digit + '[.\u066B]' + digit + '{2}(?!' + digit + '|[./-])').test(flat) ||
    (new RegExp(digit).test(flat) && /خصم|مبلغ|سحب|إيداع|ايداع|تحويل|debit|credit|charg|withdr|transfer|purchase|paid/i.test(flat));
}

/*
 * { kind, amount_pt, currency, last4, shop, date }. kind is 'code', 'declined',
 * 'login' or 'other' (nothing to record: not an amount of money), 'unknown'
 * (money in wording not seen before), or one of the kinds above.
 */
function readBankMessage_(text, hasCodeWord) {
  var result = { kind: 'other', amount_pt: 0, currency: '', last4: '', shop: '', date: '' };
  if (hasCodeWord) {
    result.kind = 'code';
    return result;
  }
  var flat = String(text).replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ').trim();
  result.date = bankDate_(flat);
  var shapes = bankShapes_();
  for (var i = 0; i < shapes.length; i++) {
    var found = shapes[i].find.exec(flat);
    if (!found) continue;
    result.kind = shapes[i].kind;
    (shapes[i].take || []).forEach(function (name, n) {
      var value = found[n + 1];
      if (name === 'amount') result.amount_pt = bankAmount_(value);
      else if (name === 'currency') result.currency = value === 'جم' || value === 'جنيه' ? 'EGP' : value.toUpperCase();
      else result[name] = value.trim();
    });
    return result;
  }
  // Wording not seen before must reach the Owner (M5), so any sign of a payment counts.
  if (looksLikePayment_(flat)) result.kind = 'unknown';
  var money = new RegExp(CURRENCY_ + '\\s{0,3}' + MONEY_ + '|' + MONEY_ + '\\s{0,3}' + CURRENCY_).exec(flat);
  if (money) {
    result.kind = 'unknown';
    result.currency = money[1] || money[4];
    if (result.currency === 'جم' || result.currency === 'جنيه') result.currency = 'EGP';
    result.amount_pt = bankAmount_(money[2] || money[3]);
  }
  return result;
}

/*
 * What to do with a read message. Only a purchase whose card and shop are both
 * known is added by itself; everything else with money goes to review, with the
 * reason (SECURITY M5). context: { accounts, rules, settings, today }.
 */
function judgeMessage_(read, context) {
  if (read.kind === 'code') return { action: 'drop' };
  if (read.kind === 'declined' || read.kind === 'login' || read.kind === 'other') return { action: 'ignore', reason: read.kind };

  var open = context.accounts.filter(function (a) { return a.closed !== true; });
  var alias = read.last4 ? context.settings['alias_' + read.last4] : '';
  var matches = read.last4 ? open.filter(function (a) { return a.last4 === read.last4 || a.id === alias; }) : [];
  var account = matches.length === 1 ? matches[0] : null;
  var shop = read.shop.toLowerCase();
  var rule = shop ? context.rules.filter(function (r) {
    return r.shop_text && shop.indexOf(String(r.shop_text).toLowerCase()) >= 0;
  })[0] : null;
  var guess = { account_id: account ? account.id : '', category_id: rule ? rule.category_id : '' };
  function review(reason) { return { action: 'review', reason: reason, guess: guess }; }

  if (read.kind === 'unknown') return review('unknown_format');
  if (read.kind !== 'purchase') return review(read.kind);
  if (read.currency !== 'EGP') return review('foreign_currency');
  if (!read.amount_pt) return review('unknown_format');
  if (!account) return review('unknown_card');
  if (!rule) return review('unknown_shop');
  var limit = Number(context.settings.review_limit_pt) || 0;
  if (limit && read.amount_pt > limit) return review('over_limit');
  var age = read.date ? (Date.parse(context.today) - Date.parse(read.date)) / 86400000 : -1;
  if (!(age >= 0 && age <= 7)) return review('odd_date');
  return { action: 'add', reason: '', guess: guess };
}
