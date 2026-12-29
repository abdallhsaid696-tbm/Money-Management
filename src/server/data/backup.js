/**
 * Monthly backup to the Owner's Drive and restore from it (SECURITY K1, K2).
 * The scope drive.file reaches only files this app created, and new files are
 * private to the Owner.
 *
 * Run by hand from the editor:
 *   setupMonthlyBackup  once, to start the monthly run
 *   checkBackup         proves a backup can be written, read and restored
 *   restoreLatestBackup only into a Sheet whose tabs are empty
 */
function setupMonthlyBackup() {
  return report_(ownerCall_(function () {
    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (t.getHandlerFunction() === 'monthlyBackup') ScriptApp.deleteTrigger(t);
    });
    ScriptApp.newTrigger('monthlyBackup').timeBased().onMonthDay(1).atHour(3).create();
    return { scheduled: true };
  }));
}

/*
 * Google's timer calls this with the id of its trigger. The page never learns
 * that id, so anything else must pass the Owner check.
 */
function monthlyBackup(event) {
  if (!fromTimer_(event, 'monthlyBackup')) return report_(ownerCall_(function () { return createBackup_(); }));
  var result;
  try {
    result = createBackup_();
  } catch (e) {
    throw new Error('Money Manager backup failed'); // Google then emails the Owner
  }
  try {
    checkSharing_(); // after the backup, so the new file is checked too
  } catch (e) {
    throw new Error('Money Manager sharing check failed');
  }
  return result;
}

function fromTimer_(event, handler) {
  return !!event && ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === handler && t.getUniqueId() === String(event.triggerUid);
  });
}

function checkBackup() {
  return report_(ownerCall_(function () { return checkBackup_(); }));
}

function restoreLatestBackup() {
  return report_(ownerCall_(function () {
    var newest = listBackups_()[0];
    if (!newest) refuse_('restore', 'no_backup');
    var data = readBackup_(newest.id);
    return withLock_(function (book) { return restoreInto_(book, data, ''); });
  }));
}

/* Prints counts only. */
function report_(reply) {
  console.log(JSON.stringify(reply));
  return reply;
}

function listBackups_() {
  var files = Drive.Files.list({
    q: "trashed = false and name contains 'money-manager-backup-'",
    orderBy: 'name desc', pageSize: 100, fields: 'files(id,name)'
  }).files || [];
  return files.filter(function (f) { return BACKUP_NAME_.test(f.name); });
}

function snapshot_(book, now) {
  var data = { app: 'money-manager', schema_version: SCHEMA_VERSION_, created: now, tabs: {} };
  backupTabs_().forEach(function (tab) {
    var columns = tabColumns_()[tab];
    var sheet = book.getSheetByName(tab);
    var records = sheet && sheet.getLastRow() > 0 ? readRecords_(book, tab) : []; // not made yet
    data.tabs[tab] = { columns: columns, rows: records.map(function (r) { return backupValues_(columns, r); }) };
  });
  return data;
}

function writeBackupFile_(data) {
  var name = backupName_(data.created);
  var blob = Utilities.newBlob(JSON.stringify(data), 'application/json', name);
  return Drive.Files.create({ name: name, mimeType: 'application/json' }, blob).id;
}

function readBackup_(id) {
  var content = Drive.Files.get(id, { alt: 'media' });
  if (content && typeof content.getDataAsString === 'function') content = content.getDataAsString();
  var data = typeof content === 'string' ? JSON.parse(content) : content;
  if (!isUsableBackup_(data)) refuse_('restore', 'unusable_file');
  return data;
}

function createBackup_() {
  return withLock_(function (book) {
    var now = new Date().toISOString();
    writeBackupFile_(snapshot_(book, now));
    var old = filesToPrune_(listBackups_());
    old.forEach(function (f) { Drive.Files.remove(f.id); });
    var sheet = openTab_(book, 'Settings');
    var found = readRecords_(book, 'Settings').filter(function (r) { return r.key === 'last_backup_at'; })[0];
    writeRow_(sheet, tabColumns_().Settings, found ? found.row_ : sheet.getLastRow() + 1,
      { key: 'last_backup_at', value: now });
    writeLog_(book, 'backup', 'Backup', '');
    return { backedUp: true, removedOld: old.length };
  });
}

/*
 * A backup before an update changes the Sheet's structure (SECURITY K1). It is
 * read back, so a file that cannot be restored stops the change. The caller
 * holds the lock.
 */
function backUpBeforeChange_(book) {
  readBackup_(writeBackupFile_(snapshot_(book, new Date().toISOString())));
  filesToPrune_(listBackups_()).forEach(function (f) { Drive.Files.remove(f.id); });
}

/* Writes the backup into the tabs named prefix + tab, which must hold no records. */
function restoreInto_(book, data, prefix) {
  var tabs = backupTabs_();
  var busy = tabs.filter(function (tab) {
    var sheet = book.getSheetByName(prefix + tab);
    return !sheet || (tab !== 'Settings' && sheet.getLastRow() > 1);
  });
  if (busy.length) refuse_('restore', 'not_empty');
  var rows = 0;
  tabs.forEach(function (tab) {
    var columns = tabColumns_()[tab];
    var sheet = book.getSheetByName(prefix + tab);
    var saved = data.tabs[tab] ? data.tabs[tab].rows : [];
    saved.forEach(function (values, i) {
      var record = {};
      columns.forEach(function (name, c) { record[name] = values[c]; });
      writeRow_(sheet, columns, i + 2, record);
      rows++;
    });
  });
  return { restored: rows };
}

/*
 * Adds one invented row, backs up, restores the file into temporary tabs,
 * compares them with the real ones, then removes everything it made.
 */
function checkBackup_() {
  var sample = createRecord_('PaydayExceptions', { cycle: '2099-01', date: '2098-12-24' },
    'backup-check-' + Date.now());
  try {
    return withLock_(function (book) {
      var wanted = snapshot_(book, new Date().toISOString());
      var fileId = writeBackupFile_(wanted);
      var made = [];
      try {
        var data = readBackup_(fileId);
        backupTabs_().forEach(function (tab) {
          var sheet = book.insertSheet('TMP_' + tab);
          made.push(sheet);
          var columns = tabColumns_()[tab];
          if (sheet.getMaxColumns() < columns.length) {
            sheet.insertColumnsAfter(sheet.getMaxColumns(), columns.length - sheet.getMaxColumns());
          }
          sheet.getRange(1, 1, 1, columns.length).setValues([columns]);
        });
        var result = restoreInto_(book, data, 'TMP_');
        SpreadsheetApp.flush();
        var different = backupTabs_().filter(function (tab) {
          var columns = tabColumns_()[tab];
          var sheet = book.getSheetByName('TMP_' + tab);
          var count = sheet.getLastRow() - 1;
          var got = count < 1 ? [] : sheet.getRange(2, 1, count, columns.length).getValues();
          return JSON.stringify(got) !== JSON.stringify(wanted.tabs[tab].rows);
        });
        return { matches: !different.length, different: different, rows: result.restored };
      } finally {
        made.forEach(function (sheet) { book.deleteSheet(sheet); });
        Drive.Files.remove(fileId);
      }
    });
  } finally {
    removeRecord_('PaydayExceptions', sample.id, 1, 'backup-clean-' + Date.now());
  }
}
