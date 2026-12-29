/**
 * The only code that reads and writes records. Every function here ends with "_":
 * the page reaches it only through a public function wrapped in ownerCall_.
 *
 * - One lock around every change (I1).
 * - The id is made from the request id, so a repeated request adds nothing (I2).
 * - A change must name the version it read (I1).
 * - Values are checked by validateRecord_ and only known columns are written (V1, V6).
 * - A change that would break a money limit is refused, see core/balances.js.
 * - Every change is noted in the log without its values, see log.js.
 */
function idPrefixes_() {
  return {
    Transactions: 'tx', Accounts: 'ac', CardStatements: 'cs', Categories: 'ct', Bills: 'bl',
    Installments: 'in', People: 'pe', Loans: 'ln', Holdings: 'ho', Assets: 'as', Goals: 'gl',
    Rules: 'ru', PaydayExceptions: 'px', BillSkips: 'bs', FundRates: 'fr', Holidays: 'hd'
  };
}

/* Fields that other records depend on, so they never change after creation. */
function fixedFields_() {
  return { Accounts: ['kind'], Holdings: ['type'], Loans: ['direction'], Installments: ['card_account_id'] };
}

function withLock_(work) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw appError_(ERRORS_.BUSY);
  try {
    var result = work(SpreadsheetApp.getActiveSpreadsheet());
    SpreadsheetApp.flush(); // written before the next save may start
    return result;
  } finally {
    lock.releaseLock();
  }
}

/** The tab, only if its columns are the expected ones. */
function openTab_(book, tab) {
  var sheet = book.getSheetByName(tab);
  if (!sheet || readHeader_(sheet).join('\n') !== tabColumns_()[tab].join('\n')) {
    throw appError_(ERRORS_.UNEXPECTED);
  }
  return sheet;
}

/** Every record of a tab, each with its row number in "row_". */
function readRecords_(book, tab) {
  var sheet = openTab_(book, tab);
  var columns = tabColumns_()[tab];
  var count = sheet.getLastRow() - 1;
  if (count < 1) return [];
  return sheet.getRange(2, 1, count, columns.length).getValues().map(function (values, i) {
    var record = { row_: i + 2 };
    columns.forEach(function (name, c) { record[name] = values[c]; });
    return record;
  });
}

/*
 * A leading apostrophe makes the Sheet keep text as text, so it never runs as a
 * formula (V5). The Sheet does not return the apostrophe when the cell is read.
 */
function cell_(value) {
  if (value === undefined || value === null) return '';
  return typeof value === 'string' && /^[=+\-@'\t\r\n]/.test(value) ? "'" + value : value;
}

function writeRow_(sheet, columns, row, record) {
  if (row > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), row - sheet.getMaxRows());
  columns.forEach(function (name, i) {
    if (isTextColumn_(name)) sheet.getRange(row, i + 1).setNumberFormat('@');
  });
  sheet.getRange(row, 1, 1, columns.length).setValues([columns.map(function (name) { return cell_(record[name]); })]);
}

function publicRecord_(record) {
  var copy = {};
  Object.keys(record).forEach(function (k) { if (k !== 'row_') copy[k] = record[k]; });
  return copy;
}

/* Refuses a change that would break a limit of PRD 4. */
function checkMoney_(book, tab, before, after) {
  if (['Transactions', 'Accounts', 'Loans', 'Holdings', 'People', 'Installments'].indexOf(tab) < 0) return;
  var data = {};
  ['Accounts', 'Loans', 'Holdings', 'Transactions', 'Installments'].forEach(function (name) { data[name] = readRecords_(book, name); });
  ['FundRates', 'Holidays'].forEach(function (name) { data[name] = book.getSheetByName(name) ? readRecords_(book, name) : []; });
  var problems = moneyProblems_(data, tab, before, after);
  if (problems.length) throw appError_(ERRORS_.REFUSED, problems);
}

function readLinks_(book) {
  var sources = {
    accounts: 'Accounts', categories: 'Categories', bills: 'Bills', installments: 'Installments',
    loans: 'Loans', holdings: 'Holdings', people: 'People'
  };
  var links = {};
  Object.keys(sources).forEach(function (name) {
    var map = Object.create(null);
    readRecords_(book, sources[name]).forEach(function (r) {
      map[r.id] = Object.assign({}, r, { closed: r.closed === true });
    });
    links[name] = map;
  });
  return links;
}

/* An edit may keep pointing at a record that was closed after it was saved. */
function allowOwnReferences_(links, record) {
  Object.keys(links).forEach(function (name) {
    Object.keys(record).forEach(function (field) {
      var target = links[name][record[field]];
      if (/_id$/.test(field) && target) target.closed = false;
    });
  });
  return links;
}

function checkRequest_(tab, requestId) {
  if (!Object.prototype.hasOwnProperty.call(idPrefixes_(), tab)) throw appError_(ERRORS_.REFUSED, [{ field: 'tab', code: 'not_allowed' }]);
  if (typeof requestId !== 'string' || !/^[A-Za-z0-9-]{16,40}$/.test(requestId)) {
    throw appError_(ERRORS_.REFUSED, [{ field: 'request_id', code: 'type' }]);
  }
}

/* Settings the server keeps for itself, such as when something was last done. */
function writeServerSettings_(book, pairs) {
  var sheet = openTab_(book, 'Settings');
  var records = readRecords_(book, 'Settings');
  var next = sheet.getLastRow() + 1;
  pairs.forEach(function (pair) {
    var found = records.filter(function (r) { return r.key === pair[0]; })[0];
    writeRow_(sheet, tabColumns_().Settings, found ? found.row_ : next++, { key: pair[0], value: pair[1] });
  });
}

function checked_(tab, input, links) {
  var result = validateRecord_(tab, input, links);
  if (!result.ok) throw appError_(ERRORS_.REFUSED, result.errors);
  return result.value;
}

function createRecord_(tab, input, requestId) {
  checkRequest_(tab, requestId);
  return withLock_(function (book) { return createInBook_(book, tab, input, requestId); });
}

/* The work of createRecord_, for callers that already hold the lock. */
function createInBook_(book, tab, input, requestId, serverFields) {
  var id = idPrefixes_()[tab] + '_' + requestId;
  var records = readRecords_(book, tab);
  var existing = records.filter(function (r) { return r.id === id; })[0];
  if (existing) return publicRecord_(existing);

  var columns = tabColumns_()[tab];
  var now = new Date().toISOString();
  var record = Object.assign(checked_(tab, input, readLinks_(book)),
    { id: id, request_id: requestId, version: 1, created: now, updated: now });
  ['closed', 'system', 'automatic'].forEach(function (name) {
    if (columns.indexOf(name) >= 0) record[name] = false;
  });
  Object.assign(record, serverFields);
  checkMoney_(book, tab, null, record);
  var sheet = openTab_(book, tab);
  writeRow_(sheet, columns, sheet.getLastRow() + 1, record);
  writeLog_(book, 'add', tab, id);
  return record;
}

/*
 * Finds the record, checks the version and writes what change(record, book) returns.
 * A repeat of the last request returns the saved record without writing.
 */
function changeRecord_(action, tab, id, version, requestId, change) {
  checkRequest_(tab, requestId);
  return withLock_(function (book) {
    var record = readRecords_(book, tab).filter(function (r) { return r.id === id; })[0];
    if (!record) throw appError_(ERRORS_.REFUSED, [{ field: 'id', code: 'missing_record' }]);
    if (record.request_id === requestId) return publicRecord_(record);
    if (record.version !== version) throw appError_(ERRORS_.OLD_COPY);

    var next = Object.assign(publicRecord_(record), change(record, book),
      { request_id: requestId, version: record.version + 1, updated: new Date().toISOString() });
    checkMoney_(book, tab, record, next);
    writeRow_(openTab_(book, tab), tabColumns_()[tab], record.row_, next);
    writeLog_(book, action, tab, id);
    return next;
  });
}

function refuse_(field, code) {
  throw appError_(ERRORS_.REFUSED, [{ field: field, code: code }]);
}

/** input holds every field a person may type, not only the changed ones. */
function updateRecord_(tab, id, version, input, requestId) {
  return changeRecord_('edit', tab, id, version, requestId, function (record, book) {
    if (record.closed === true || record.deleted_at) refuse_('id', 'closed_record');
    var value = checked_(tab, input, allowOwnReferences_(readLinks_(book), record));
    // Bills and installments are filed under this category, so it keeps its name.
    if (record.system === true && value.name !== record.name) refuse_('name', 'cannot_change');
    (fixedFields_()[tab] || []).forEach(function (name) {
      if (value[name] !== record[name]) refuse_(name, 'cannot_change');
    });
    return value;
  });
}

/*
 * Transactions are marked deleted and can be restored. Records that history
 * depends on are closed. Whether an account still holds money is checked in M2.
 */
function removeRecord_(tab, id, version, requestId) {
  checkRequest_(tab, requestId);
  var columns = tabColumns_()[tab];
  var flag = columns.indexOf('deleted_at') >= 0 ? 'deleted_at' : columns.indexOf('closed') >= 0 ? 'closed' : '';
  if (flag) {
    return changeRecord_('remove', tab, id, version, requestId, function (record) {
      if (record.system === true) refuse_('id', 'system_record');
      var change = {};
      change[flag] = flag === 'closed' ? true : new Date().toISOString();
      return change;
    });
  }
  return withLock_(function (book) {
    var record = readRecords_(book, tab).filter(function (r) { return r.id === id; })[0];
    if (!record) return { id: id, removed: true }; // already gone: a repeated request
    if (record.version !== version) throw appError_(ERRORS_.OLD_COPY);
    openTab_(book, tab).deleteRow(record.row_);
    writeLog_(book, 'remove', tab, id);
    return { id: id, removed: true };
  });
}

/* Takes out every record that matches. The caller holds the lock. */
function removeRows_(book, tab, match) {
  var sheet = openTab_(book, tab);
  var rows = readRecords_(book, tab).filter(match).map(function (r) { return r.row_; });
  rows.reverse().forEach(function (row) { sheet.deleteRow(row); });
  return rows.length;
}

/** Undo for removeRecord_. */
function restoreRecord_(tab, id, version, requestId) {
  return changeRecord_('restore', tab, id, version, requestId, function (record) {
    if (record.deleted_at) return { deleted_at: '' };
    if (record.closed === true) return { closed: false };
    return refuse_('id', 'not_removed');
  });
}

function saveSetting_(key, raw) {
  var result = validateSetting_(key, raw);
  if (!result.ok) throw appError_(ERRORS_.REFUSED, result.errors);
  return withLock_(function (book) {
    saveSettingInBook_(book, key, result.value.value);
    return result.value;
  });
}

/* For a value already checked, by a caller that holds the lock. */
function saveSettingInBook_(book, key, value) {
  var sheet = openTab_(book, 'Settings');
  var found = readRecords_(book, 'Settings').filter(function (r) { return r.key === key; })[0];
  writeRow_(sheet, tabColumns_().Settings, found ? found.row_ : sheet.getLastRow() + 1,
    { key: key, value: String(value) });
  writeLog_(book, 'setting', 'Settings', key);
}
