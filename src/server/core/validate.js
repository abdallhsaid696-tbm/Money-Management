/**
 * Checks every value before it is saved (SECURITY V1, V2, V6, D1, D2).
 * Shapes and rules come from docs/DATA-MODEL.md.
 *
 * validateRecord_(tab, input, links) returns
 *   { ok: true, value }          value holds every column of the tab, '' when empty
 *   { ok: false, errors }        [{ field, code }], never the rejected value (L1)
 *
 * input holds only the columns a person may type. id, version, request_id,
 * created, updated, deleted_at, automatic, message_id and system are set by the
 * server, so sending them is refused as an unknown field.
 *
 * links holds the existing records by id: accounts, categories, bills,
 * installments, loans, holdings, people.
 *
 * Balance limits (PRD 4: no negative cash, card limit) need totals and are not here.
 * Text that looks like a formula is allowed: the Sheet stores it as plain text (V5).
 *
 * Pure functions only, see redact.js for the rule of this folder.
 */
var MAX_PT_ = 10000000000; // 100,000,000 EGP in piastres
var MAX_E4_ = 10000000000;

function has_(map, key) {
  return !!map && Object.prototype.hasOwnProperty.call(map, key);
}

function isEmpty_(v) {
  return v === undefined || v === null || v === '';
}

/** True when the text holds a 13 to 19 digit number that passes the card check. */
function looksLikeCardNumber_(text) {
  var western = text.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, function (c) {
    return String(c.charCodeAt(0) & 15);
  });
  var runs = western.match(/\d(?:[ -]?\d){12,}/g) || [];
  return runs.some(function (run) {
    var digits = run.replace(/\D/g, '');
    if (digits.length > 19) return false;
    var sum = 0;
    for (var i = 0; i < digits.length; i++) {
      var d = Number(digits.charAt(digits.length - 1 - i));
      if (i % 2) { d *= 2; if (d > 9) d -= 9; }
      sum += d;
    }
    return sum % 10 === 0;
  });
}

function isDate_(v) {
  var m = typeof v === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m || m[1] < '2000' || m[1] > '2100') return false;
  var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

/* Field kinds. Each returns { value } or { code }. */
function text_(max, multiline) {
  return function (v) {
    if (typeof v !== 'string') return { code: 'type' };
    var s = v.trim();
    var bad = multiline ? /[\u0000-\u0008\u000B-\u001F\u007F]/ : /[\u0000-\u001F\u007F]/;
    if (bad.test(s)) return { code: 'characters' };
    if (s.length > max) return { code: 'too_long' };
    if (looksLikeCardNumber_(s)) return { code: 'card_number' };
    return { value: s };
  };
}

/** Whole numbers only. Text such as "1e9" and NaN are refused. */
function int_(min, max) {
  return function (v) {
    if (typeof v !== 'number' || !Number.isInteger(v)) return { code: 'type' };
    return v < min || v > max ? { code: 'range' } : { value: v };
  };
}

function oneOf_(list) {
  return function (v) {
    return list.indexOf(v) >= 0 ? { value: v } : { code: 'not_allowed' };
  };
}

function date_(v) {
  return isDate_(v) ? { value: v } : { code: 'date' };
}

function cycle_(v) {
  return typeof v === 'string' && /^20\d{2}-(0[1-9]|1[0-2])$/.test(v) ? { value: v } : { code: 'cycle' };
}

function bool_(v) {
  return typeof v === 'boolean' ? { value: v } : { code: 'type' };
}

function last4_(v) {
  return typeof v === 'string' && /^\d{4}$/.test(v) ? { value: v } : { code: 'last4' };
}

/** The id of an existing record that is not closed. */
function ref_(name) {
  return function (v, links) {
    if (typeof v !== 'string' || !has_(links[name], v)) return { code: 'missing_record' };
    return links[name][v].closed ? { code: 'closed_record' } : { value: v };
  };
}

var AMOUNT_ = int_(1, MAX_PT_);
var AMOUNT_OR_ZERO_ = int_(0, MAX_PT_);
var QTY_ = int_(1, MAX_E4_);
var NAME_ = text_(60);
var DAY_ = int_(1, 31);
var ACCOUNT_ = ref_('accounts');
var TYPES_ = ['expense', 'income', 'refund', 'transfer', 'buy', 'sell', 'lend', 'borrow',
  'repay_in', 'repay_out', 'correction'];
var HOLDING_TYPES_ = ['gold24', 'gold21', 'gold18', 'usd', 'eur', 'stocks', 'fixed'];

/* [field, check, required] */
function schema_() {
  var req = true;
  return {
    Transactions: [['date', date_, req], ['type', oneOf_(TYPES_), req], ['amount_pt', AMOUNT_, req],
      ['from_account_id', ACCOUNT_], ['to_account_id', ACCOUNT_], ['category_id', ref_('categories')],
      ['title', text_(100)], ['note', text_(500, true)], ['loan_id', ref_('loans')],
      ['holding_id', ref_('holdings')], ['qty_e4', QTY_], ['bill_id', ref_('bills')],
      ['installment_id', ref_('installments')], ['cycle', cycle_], ['is_salary', bool_]],
    Accounts: [['name', NAME_, req], ['kind', oneOf_(['cash', 'debit', 'savings', 'credit']), req],
      ['last4', last4_], ['opening_pt', AMOUNT_OR_ZERO_, req], ['opening_date', date_, req],
      ['limit_pt', AMOUNT_], ['due_day', DAY_]],
    CardStatements: [['account_id', ACCOUNT_, req], ['statement_date', date_, req],
      ['amount_pt', AMOUNT_OR_ZERO_, req]],
    Categories: [['name', NAME_, req], ['cap_pt', AMOUNT_OR_ZERO_]],
    Bills: [['name', NAME_, req], ['amount_pt', AMOUNT_, req], ['due_day', DAY_, req],
      ['account_id', ACCOUNT_]],
    Installments: [['item', NAME_, req], ['card_account_id', ACCOUNT_, req], ['monthly_pt', AMOUNT_, req],
      ['months', int_(1, 120), req], ['paid_before', int_(0, 120), req], ['due_day', DAY_, req],
      ['start_cycle', cycle_, req]],
    People: [['name', NAME_, req]],
    Loans: [['person_id', ref_('people'), req], ['direction', oneOf_(['owed_to_me', 'i_owe']), req],
      ['due_date', date_], ['opening_pt', AMOUNT_OR_ZERO_, req]],
    Holdings: [['type', oneOf_(HOLDING_TYPES_), req], ['name', NAME_, req],
      ['opening_qty_e4', int_(0, MAX_E4_), req], ['opening_cost_pt', AMOUNT_OR_ZERO_, req],
      ['manual_value_pt', AMOUNT_OR_ZERO_]],
    Assets: [['name', NAME_, req], ['value_pt', AMOUNT_OR_ZERO_, req]],
    Goals: [['name', NAME_, req], ['target_pt', AMOUNT_, req],
      ['link_type', oneOf_(['account', 'holding']), req], ['link_id', text_(64), req]],
    Rules: [['shop_text', text_(100), req], ['category_id', ref_('categories'), req]],
    PaydayExceptions: [['cycle', cycle_, req], ['date', date_, req]],
    BillSkips: [['bill_id', ref_('bills'), req], ['cycle', cycle_, req]],
    FundRates: [['holding_id', ref_('holdings'), req], ['date', date_, req], ['rate_e4', int_(0, 10000), req],
      ['value_pt', AMOUNT_OR_ZERO_]],
    Holidays: [['date', date_, req], ['name', NAME_, req], ['off', bool_, req]],
    Prices: [['date', date_, req], ['g24_pt', AMOUNT_], ['g21_pt', AMOUNT_], ['g18_pt', AMOUNT_],
      ['usd_e4', QTY_, req], ['eur_e4', QTY_, req], ['source', text_(60)]]
  };
}

/* What each transaction type needs. Anything else in OPTIONAL_BY_TYPE_ must be empty. */
function typeRules_() {
  return {
    expense: { need: ['from_account_id', 'category_id'], may: ['bill_id', 'installment_id', 'cycle'] },
    income: { need: ['to_account_id'], may: ['is_salary'] },
    refund: { need: ['to_account_id', 'category_id'], may: [] },
    transfer: { need: ['from_account_id', 'to_account_id'], may: [] },
    buy: { need: ['from_account_id', 'holding_id', 'qty_e4'], may: [] },
    sell: { need: ['to_account_id', 'holding_id', 'qty_e4'], may: [] },
    lend: { need: ['from_account_id', 'loan_id'], may: [], direction: 'owed_to_me' },
    borrow: { need: ['to_account_id', 'loan_id'], may: [], direction: 'i_owe' },
    repay_in: { need: ['to_account_id', 'loan_id'], may: [], direction: 'owed_to_me' },
    repay_out: { need: ['from_account_id', 'loan_id'], may: [], direction: 'i_owe' },
    correction: { need: [], may: ['from_account_id', 'to_account_id'] }
  };
}

var OPTIONAL_BY_TYPE_ = ['from_account_id', 'to_account_id', 'category_id', 'loan_id', 'holding_id',
  'qty_e4', 'bill_id', 'installment_id', 'cycle', 'is_salary'];

/* Rules that involve more than one field. v holds valid values; add(field, code) reports. */
function crossChecks_(tab, v, links, add) {
  function isCard(id) { return id !== '' && links.accounts[id].kind === 'credit'; }

  if (tab === 'Transactions') {
    var rule = typeRules_()[v.type];
    rule.need.forEach(function (f) { if (v[f] === '') add(f, 'required'); });
    OPTIONAL_BY_TYPE_.forEach(function (f) {
      if (v[f] !== '' && v[f] !== false && rule.need.indexOf(f) < 0 && rule.may.indexOf(f) < 0) add(f, 'not_for_type');
    });
    if (v.from_account_id !== '' && v.from_account_id === v.to_account_id) add('to_account_id', 'same_account');
    if (v.type === 'correction' && (v.from_account_id === '') === (v.to_account_id === '')) {
      add('to_account_id', 'one_account');
    }
    // A card is paid from only by buying something, and receives only payments and refunds.
    if (isCard(v.from_account_id) && v.type !== 'expense' && v.type !== 'correction') add('from_account_id', 'no_card');
    if (isCard(v.to_account_id) && ['transfer', 'refund', 'correction'].indexOf(v.type) < 0) add('to_account_id', 'no_card');
    if (v.loan_id !== '' && rule.direction && links.loans[v.loan_id].direction !== rule.direction) {
      add('loan_id', 'wrong_direction');
    }
    if (v.bill_id !== '' && v.installment_id !== '') add('installment_id', 'one_of_two');
    var paysSomething = v.bill_id !== '' || v.installment_id !== '';
    if (paysSomething && v.cycle === '') add('cycle', 'required');
    if (!paysSomething && v.cycle !== '') add('cycle', 'not_for_type');
    if (v.installment_id !== '' && v.from_account_id !== links.installments[v.installment_id].card_account_id) {
      add('from_account_id', 'installment_card');
    }
  }
  if (tab === 'Accounts') {
    if (v.kind === 'credit') {
      if (v.limit_pt === '') add('limit_pt', 'required');
      if (v.due_day === '') add('due_day', 'required');
    } else {
      if (v.limit_pt !== '') add('limit_pt', 'not_for_type');
      if (v.due_day !== '') add('due_day', 'not_for_type');
    }
  }
  if (tab === 'CardStatements' && !isCard(v.account_id)) add('account_id', 'card_only');
  if (tab === 'PaydayExceptions') {
    // The salary for a month arrives in that month or the one before; anything else is a typing slip.
    var gap = (v.cycle.slice(0, 4) - v.date.slice(0, 4)) * 12 + (v.cycle.slice(5, 7) - v.date.slice(5, 7));
    if (gap !== 0 && gap !== 1) add('date', 'far_from_month');
  }
  if (tab === 'Installments') {
    if (!isCard(v.card_account_id)) add('card_account_id', 'card_only');
    if (v.paid_before > v.months) add('paid_before', 'range');
  }
  if (tab === 'Holdings' && v.type !== 'stocks' && v.manual_value_pt !== '') add('manual_value_pt', 'not_for_type');
  if (tab === 'Goals') {
    var map = v.link_type === 'account' ? links.accounts : links.holdings;
    if (!has_(map, v.link_id) || map[v.link_id].closed) add('link_id', 'missing_record');
    else if (v.link_type === 'account' && map[v.link_id].kind !== 'savings') add('link_id', 'savings_only');
  }
}

function validateRecord_(tab, input, links) {
  var schema = schema_();
  if (!has_(schema, tab)) return { ok: false, errors: [{ field: 'tab', code: 'not_allowed' }] };
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, errors: [{ field: 'record', code: 'type' }] };
  }
  var known = links || {};
  var errors = [];
  var value = {};
  function add(field, code) { errors.push({ field: field, code: code }); }

  var fields = schema[tab].map(function (f) { return f[0]; });
  // The unknown name itself is not echoed back: it is text from outside.
  if (Object.keys(input).some(function (k) { return fields.indexOf(k) < 0; })) add('record', 'unknown_field');

  schema[tab].forEach(function (f) {
    var name = f[0];
    var raw = has_(input, name) ? input[name] : undefined;
    if (typeof raw === 'string' && raw.trim() === '') raw = '';
    value[name] = '';
    if (isEmpty_(raw)) {
      if (f[2]) add(name, 'required');
      return;
    }
    var result = f[1](raw, known);
    if (result.code) add(name, result.code);
    else value[name] = result.value;
  });

  // Cross checks read the values, so they run only when every field is valid on its own.
  if (!errors.length) crossChecks_(tab, value, known, add);
  return errors.length ? { ok: false, errors: errors } : { ok: true, value: value };
}

/* Settings a person may change. schema_version and last_backup_at belong to the server. */
function validateSetting_(key, raw) {
  var checks = {
    salary_day: DAY_,
    expected_salary_pt: AMOUNT_OR_ZERO_,
    savings_amount_pt: AMOUNT_OR_ZERO_,
    zakat_date: date_,
    review_limit_pt: AMOUNT_OR_ZERO_,
    theme: oneOf_(['system', 'light', 'dark'])
  };
  if (typeof key !== 'string' || !has_(checks, key)) return { ok: false, errors: [{ field: 'key', code: 'not_allowed' }] };
  // These may be emptied again; the payday and theme always have a value.
  var optional = ['expected_salary_pt', 'savings_amount_pt', 'zakat_date', 'review_limit_pt'];
  var result = raw === '' && optional.indexOf(key) >= 0 ? { value: '' } : checks[key](raw);
  return result.code
    ? { ok: false, errors: [{ field: key, code: result.code }] }
    : { ok: true, value: { key: key, value: result.value } };
}

if (typeof module !== 'undefined') { module.exports = { validateRecord_, validateSetting_ }; }
