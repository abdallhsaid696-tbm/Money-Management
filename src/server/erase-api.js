/**
 * "Delete all my data" (SECURITY K5). Empties every tab and deletes the app's
 * backups and export files. The Owner may keep one fresh backup, to bring the data back with
 * restoreLatestBackup.
 */
function apiDeleteAll(request) {
  return ownerCall_(function () {
    var r = only_(request, ['confirm', 'keepBackup']);
    if (r.confirm !== 'DELETE') refuse_('confirm', 'type');
    var keep = r.keepBackup === true;
    if (keep) {
      createBackup_();
      readBackup_(listBackups_()[0].id); // nothing is erased unless it reads back
    }
    return withLock_(function (book) {
      var removed = keep ? 0 : removeBackups_();
      eraseTabs_(book);
      writeLog_(book, 'erase', 'All', '');
      return { erased: true, backupsRemoved: removed, backupKept: keep };
    });
  });
}

function removeBackups_() {
  var removed = 0;
  [listBackups_, listExports_].forEach(function (list) {
    var files = list();
    while (files.length) { // the list comes in pages
      files.forEach(function (f) { Drive.Files.remove(f.id); });
      removed += files.length;
      files = list();
    }
  });
  return removed;
}

/* Rows are cleared, not deleted: Google refuses to delete the last free row. */
function eraseTabs_(book) {
  var columns = tabColumns_();
  Object.keys(columns).forEach(function (tab) {
    var left = book.getSheetByName('TMP_' + tab); // from a backup check that stopped half way
    if (left) book.deleteSheet(left);
    var sheet = openTab_(book, tab);
    var count = sheet.getLastRow() - 1;
    if (count > 0) sheet.getRange(2, 1, count, columns[tab].length).clearContent();
  });
  writeSchemaVersion_(book.getSheetByName('Settings'));
}
