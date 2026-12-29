/*
 * One-off import of the Owner's earlier budget (run from the editor). He loads
 * the workbook into this Sheet as extra tabs; nothing leaves his account.
 *
 *   previewOldBudget  says what would be added, and changes nothing
 *   importOldBudget   backs up, then adds what is not there yet
 *   removeOldBudget   takes everything imported out again
 *
 * The entries belong to a closed account, "Old budget", that ends at zero, so no
 * balance of today changes. The log and the replies hold counts, no amounts.
 */
var OLD_ACCOUNT_ID_ = 'ac_old-budget';
var OLD_PREFIX_ = 'tx_old-';

function readOldBudget_(book) {
  var own = tabColumns_();
  var tables = book.getSheets().filter(function (s) { return !Object.prototype.hasOwnProperty.call(own, s.getName()); })
    .map(function (s) { return s.getDataRange().getValues(); });
  var zone = book.getSpreadsheetTimeZone();
  return readBudget_(tables, function (value) {
    if (Object.prototype.toString.call(value) === '[object Date]') return Utilities.formatDate(value, zone, 'yyyy-MM-dd');
    return isDate_(value) ? value : '';
  });
}

function countBySource_(entries) {
  var counts = {};
  entries.forEach(function (e) { counts[e.source] = (counts[e.source] || 0) + 1; });
  return counts;
}

function previewOldBudget() {
  return report_(ownerCall_(function () {
    var read = withLock_(readOldBudget_);
    var dates = read.entries.map(function (e) { return e.date; }).sort();
    return { entries: countBySource_(read.entries), from: dates[0] || '', to: dates[dates.length - 1] || '', problems: read.problems };
  }));
}

function importOldBudget() {
  return report_(ownerCall_(function () {
    return withLock_(function (book) {
      var read = readOldBudget_(book);
      if (read.found.length !== IMPORT_TABS_.length || !read.entries.length) {
        return { added: 0, problems: read.problems };
      }
      var present = Object.create(null);
      var existing = readRecords_(book, 'Transactions');
      existing.forEach(function (t) { present[t.id] = true; });
      var fresh = read.entries.filter(function (e) { return !present['tx_old-' + e.key]; });
      if (!fresh.length) return { added: 0, alreadyThere: read.entries.length };
      backUpBeforeChange_(book);

      var now = new Date().toISOString();
      var categories = oldCategories_(book, fresh, now);
      var links = readLinks_(book);
      links.accounts[OLD_ACCOUNT_ID_] = { id: OLD_ACCOUNT_ID_, kind: 'cash', closed: false };
      var records = fresh.map(function (e) {
        var input = { date: e.date, type: e.type, amount_pt: e.amount_pt, title: e.title };
        if (e.type === 'income') input.to_account_id = OLD_ACCOUNT_ID_;
        else {
          input.from_account_id = OLD_ACCOUNT_ID_;
          input.category_id = categories[e.category.toLowerCase()];
        }
        return Object.assign(checked_('Transactions', input, links), { id: OLD_PREFIX_ + e.key,
          request_id: OLD_PREFIX_ + e.key, version: 1, created: now, updated: now, automatic: false, deleted_at: '' });
      });
      appendRecords_(book, 'Transactions', records);
      balanceOldAccount_(book, existing.concat(records), now);
      writeLog_(book, 'add', 'Transactions', 'old-budget');
      return { added: records.length, bySource: countBySource_(fresh) };
    });
  }));
}

/* Category ids by lower-case name; those missing are added. The caller holds the lock. */
function oldCategories_(book, entries, now) {
  var ids = Object.create(null);
  readRecords_(book, 'Categories').forEach(function (c) { if (c.closed !== true) ids[String(c.name).toLowerCase()] = c.id; });
  var missing = [];
  entries.forEach(function (e) {
    var key = e.category.toLowerCase();
    if (!e.category || ids[key]) return;
    var id = 'ct_old-' + (missing.length + 1) + '-' + now.replace(/\D/g, '');
    ids[key] = id;
    missing.push({ id: id, name: e.category, cap_pt: '', system: false, closed: false, request_id: id, version: 1,
      created: now, updated: now });
  });
  appendRecords_(book, 'Categories', missing);
  return ids;
}

/* All rows in one write, which is far quicker than one at a time. */
function appendRecords_(book, tab, records) {
  if (!records.length) return;
  var sheet = openTab_(book, tab), columns = tabColumns_()[tab];
  var first = sheet.getLastRow() + 1, last = first + records.length - 1;
  if (last > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), last - sheet.getMaxRows());
  columns.forEach(function (name, i) {
    if (isTextColumn_(name)) sheet.getRange(first, i + 1, records.length, 1).setNumberFormat('@');
  });
  sheet.getRange(first, 1, records.length, columns.length).setValues(records.map(function (r) {
    return columns.map(function (name) { return cell_(r[name]); });
  }));
}

/*
 * The closed account ends at zero: more spent than earned is its opening money;
 * more earned than spent is taken out by a balance correction.
 */
function balanceOldAccount_(book, transactions, now) {
  var balance = 0, lastDate = '', correction = null;
  transactions.forEach(function (t) {
    if (t.deleted_at) return;
    if (t.id === OLD_PREFIX_ + 'balance') { correction = t; return; }
    var change = (t.to_account_id === OLD_ACCOUNT_ID_ ? t.amount_pt : 0) - (t.from_account_id === OLD_ACCOUNT_ID_ ? t.amount_pt : 0);
    if (!change) return;
    balance += change;
    if (t.date > lastDate) lastDate = t.date;
  });
  var sheet = openTab_(book, 'Accounts'), columns = tabColumns_().Accounts;
  var found = readRecords_(book, 'Accounts').filter(function (a) { return a.id === OLD_ACCOUNT_ID_; })[0];
  writeRow_(sheet, columns, found ? found.row_ : sheet.getLastRow() + 1, {
    id: OLD_ACCOUNT_ID_, name: 'Old budget', kind: 'cash', last4: '', opening_pt: Math.max(0, -balance),
    opening_date: found ? found.opening_date : today_(), limit_pt: '', due_day: '', closed: true,
    request_id: OLD_ACCOUNT_ID_, version: found ? found.version + 1 : 1, created: found ? found.created : now, updated: now
  });
  if (correction) removeRows_(book, 'Transactions', function (t) { return t.id === correction.id; });
  if (balance > 0) {
    appendRecords_(book, 'Transactions', [{ id: OLD_PREFIX_ + 'balance', date: lastDate, type: 'correction', amount_pt: balance,
      from_account_id: OLD_ACCOUNT_ID_, to_account_id: '', category_id: '', title: '', note: '', loan_id: '', holding_id: '',
      qty_e4: '', bill_id: '', installment_id: '', cycle: '', is_salary: '', automatic: false, message_id: '', deleted_at: '',
      request_id: OLD_PREFIX_ + 'balance', version: 1, created: now, updated: now }]);
  }
}

function removeRows_(book, tab, match) {
  var sheet = openTab_(book, tab);
  var rows = readRecords_(book, tab).filter(match).map(function (r) { return r.row_; });
  rows.reverse().forEach(function (row) { sheet.deleteRow(row); });
  return rows.length;
}

/* The categories it added stay; they can be closed in Settings. */
function removeOldBudget() {
  return report_(ownerCall_(function () {
    return withLock_(function (book) {
      backUpBeforeChange_(book);
      var removed = removeRows_(book, 'Transactions', function (t) { return String(t.id).indexOf(OLD_PREFIX_) === 0; });
      removeRows_(book, 'Accounts', function (a) { return a.id === OLD_ACCOUNT_ID_; });
      writeLog_(book, 'remove', 'Transactions', 'old-budget');
      return { removed: removed };
    });
  }));
}
