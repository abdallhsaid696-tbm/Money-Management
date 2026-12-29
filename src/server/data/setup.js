/**
 * Creates the tabs in the Sheet this script is attached to. Safe to run again:
 * a finished Sheet is left as it is. The script can open no other spreadsheet
 * (scope spreadsheets.currentonly).
 *
 * Run setupSheet by hand from the Apps Script editor. It prints tab names only.
 */
function setupSheet() {
  var reply = ownerCall_(function () { return createTabs_(); });
  console.log(JSON.stringify(reply));
  return reply;
}

function createTabs_() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw appError_(ERRORS_.BUSY);
  try {
    var book = SpreadsheetApp.getActiveSpreadsheet();
    var wanted = tabColumns_();
    var headers = {};
    Object.keys(wanted).forEach(function (tab) {
      var sheet = book.getSheetByName(tab);
      if (sheet) headers[tab] = readHeader_(sheet);
    });
    var plan = planSetup_(headers);
    // Nothing is changed while any tab holds something unexpected.
    if (plan.conflicts.length) return { done: false, conflicts: plan.conflicts };

    var changing = plan.create.concat(plan.fill);
    var backedUp = changing.length > 0 && holdsData_(book, headers);
    if (backedUp) backUpBeforeChange_(book); // throws, and nothing changes, if it cannot

    changing.forEach(function (tab) {
      var sheet = book.getSheetByName(tab) || book.insertSheet(tab);
      var columns = wanted[tab];
      if (sheet.getMaxColumns() < columns.length) {
        sheet.insertColumnsAfter(sheet.getMaxColumns(), columns.length - sheet.getMaxColumns());
      }
      // Format before the header: a run that stops half way is then repeated in full.
      columns.forEach(function (name, i) {
        if (isTextColumn_(name)) sheet.getRange(1, i + 1, sheet.getMaxRows(), 1).setNumberFormat('@');
      });
      sheet.getRange(1, 1, 1, columns.length).setValues([columns]);
      sheet.setFrozenRows(1);
    });
    writeSchemaVersion_(book.getSheetByName('Settings'));
    return { done: true, created: plan.create.length, filled: plan.fill.length, backedUp: backedUp };
  } finally {
    lock.releaseLock();
  }
}

/* True when the Owner has recorded anything. Settings alone, as on a first run, does not count. */
function holdsData_(book, headers) {
  return Object.keys(headers).some(function (tab) {
    return tab !== 'Settings' && tab !== 'Log' && headers[tab].length > 0 &&
      book.getSheetByName(tab).getLastRow() > 1;
  });
}

function readHeader_(sheet) {
  if (sheet.getLastRow() === 0) return [];
  return sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
}

function writeSchemaVersion_(settings) {
  var rows = settings.getLastRow();
  var keys = settings.getRange(1, 1, rows, 1).getValues().map(function (r) { return r[0]; });
  if (keys.indexOf('schema_version') < 0) {
    settings.getRange(rows + 1, 1, 1, 2).setValues([['schema_version', String(SCHEMA_VERSION_)]]);
  }
}
