/**
 * The tabs and columns of docs/DATA-MODEL.md, and what setup must do to reach them.
 * Pure functions only, see redact.js. tests/schema.test.js compares this with the document.
 */
var SCHEMA_VERSION_ = 1;

function tabColumns_() {
  // Tabs the app writes carry the common columns.
  function row(columns) {
    return ['id'].concat(columns, ['request_id', 'version', 'created', 'updated']);
  }
  return {
    Transactions: row(['date', 'type', 'amount_pt', 'from_account_id', 'to_account_id', 'category_id', 'title',
      'note', 'loan_id', 'holding_id', 'qty_e4', 'bill_id', 'installment_id', 'cycle', 'is_salary',
      'automatic', 'message_id', 'deleted_at']),
    Accounts: row(['name', 'kind', 'last4', 'opening_pt', 'opening_date', 'limit_pt', 'due_day', 'closed']),
    CardStatements: row(['account_id', 'statement_date', 'amount_pt']),
    Categories: row(['name', 'cap_pt', 'system', 'closed']),
    Bills: row(['name', 'amount_pt', 'due_day', 'account_id', 'closed']),
    Installments: row(['item', 'card_account_id', 'monthly_pt', 'months', 'paid_before', 'due_day',
      'start_cycle', 'closed']),
    People: row(['name', 'closed']),
    Loans: row(['person_id', 'direction', 'due_date', 'opening_pt', 'closed']),
    Holdings: row(['type', 'name', 'opening_qty_e4', 'opening_cost_pt', 'manual_value_pt', 'closed']),
    Assets: row(['name', 'value_pt', 'closed']),
    Goals: row(['name', 'target_pt', 'link_type', 'link_id', 'closed']),
    Rules: row(['shop_text', 'category_id']),
    Review: row(['message_id', 'fingerprint', 'fingerprint_version', 'message_text', 'received', 'reason',
      'status', 'decided_at', 'guess_amount_pt', 'guess_shop', 'guess_date', 'guess_last4',
      'guess_account_id', 'guess_category_id', 'transaction_id']),
    PaydayExceptions: row(['cycle', 'date']),
    BillSkips: row(['bill_id', 'cycle']),
    FundRates: row(['holding_id', 'date', 'rate_e4', 'value_pt']),
    Holidays: row(['date', 'name', 'off']),
    Prices: ['date', 'g24_pt', 'g21_pt', 'g18_pt', 'usd_e4', 'eur_e4', 'source'],
    Settings: ['key', 'value'],
    Log: ['time', 'action', 'record_type', 'record_id', 'result']
  };
}

/** Text columns are formatted as plain text, so nothing runs as a formula (V5). */
function isTextColumn_(name) {
  if (/_(pt|e4)$/.test(name)) return false;
  return ['version', 'due_day', 'months', 'paid_before', 'fingerprint_version',
    'is_salary', 'automatic', 'system', 'closed', 'off'].indexOf(name) < 0;
}

/**
 * headers: { tabName: [first row] } for the tabs that exist. An empty tab has [].
 * Returns { create, fill, conflicts }. A tab that holds anything other than the
 * expected columns is a conflict and is never touched.
 */
function planSetup_(headers) {
  var wanted = tabColumns_();
  var plan = { create: [], fill: [], conflicts: [] };
  Object.keys(wanted).forEach(function (tab) {
    if (!Object.prototype.hasOwnProperty.call(headers, tab)) plan.create.push(tab);
    else if (!headers[tab].length) plan.fill.push(tab);
    else if (headers[tab].join('\n') !== wanted[tab].join('\n')) plan.conflicts.push(tab);
  });
  return plan;
}

if (typeof module !== 'undefined') { module.exports = { SCHEMA_VERSION_, tabColumns_, isTextColumn_, planSetup_ }; }
