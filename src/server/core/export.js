/*
 * The export files (SECURITY K4, V5). Pure, see redact.js; uses balances.js.
 * Amounts are written in pounds. Text that a spreadsheet would read as a formula
 * gets an apostrophe in front.
 */
var EXPORT_NAME_ = /^money-manager-export-\d{4}-\d{2}-\d{2}T\d{6}Z-(entries|accounts)\.csv$/;
var EXPORT_WORDS_ = { expense: 'Expense', income: 'Income', refund: 'Refund', transfer: 'Transfer', buy: 'Invested',
  sell: 'Sold', lend: 'Lent', borrow: 'Borrowed', repay_in: 'Repaid to you', repay_out: 'You repaid',
  correction: 'Balance correction' };

function csvCell_(value) {
  var text = value === null || value === undefined ? '' : String(value);
  if (typeof value !== 'number' && /^[=+\-@\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

/* The mark at the start makes Excel read Arabic correctly. */
function csv_(rows) {
  return '\uFEFF' + rows.map(function (row) { return row.map(csvCell_).join(','); }).join('\r\n') + '\r\n';
}

function exportFiles_(data) {
  var names = Object.create(null), loanPerson = Object.create(null);
  data.Accounts.concat(data.Categories, data.People, data.Holdings).forEach(function (r) { names[r.id] = r.name; });
  data.Loans.forEach(function (l) { loanPerson[l.id] = names[l.person_id]; });

  var entries = [['Date', 'Type', 'Amount (EGP)', 'From', 'To', 'Category', 'Title', 'Note', 'Person', 'Investment',
    'Quantity', 'From a bank message']];
  data.Transactions.filter(function (t) { return !t.deleted_at; })
    .sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); })
    .forEach(function (t) {
      entries.push([t.date, EXPORT_WORDS_[t.type] || t.type, t.amount_pt / 100, names[t.from_account_id],
        names[t.to_account_id], names[t.category_id], t.title, t.note, loanPerson[t.loan_id], names[t.holding_id],
        t.holding_id && t.qty_e4 ? t.qty_e4 / 10000 : '', t.automatic === true ? 'Yes' : '']);
    });

  var ledger = ledger_(data);
  var accounts = [['Name', 'Kind', 'Balance or amount owed (EGP)', 'Closed']];
  data.Accounts.forEach(function (a) {
    accounts.push([a.name, a.kind, ledger.accounts[a.id] / 100, a.closed === true ? 'Yes' : '']);
  });
  return [{ part: 'entries', text: csv_(entries) }, { part: 'accounts', text: csv_(accounts) }];
}
