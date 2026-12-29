/**
 * Is the Sheet or a backup shared with anyone? (SECURITY B5). The script is part
 * of the Sheet, so it is shared exactly when the Sheet is. Only "yes" or "no" is
 * kept, never who it is shared with.
 *
 * The scope drive.metadata.readonly lets this read the Sheet's sharing setting.
 * Nothing but the Sheet and the app's own backups is ever asked about.
 */
function checkSharing_() {
  var sheetShared = isShared_(Drive.Files.get(SpreadsheetApp.getActiveSpreadsheet().getId(),
    { fields: 'shared,permissions(role)' }));
  var backupsShared = listBackups_().concat(listExports_()).some(function (f) {
    return isShared_(Drive.Files.get(f.id, { fields: 'shared,permissions(role)' }));
  });
  var warning = sheetShared && backupsShared ? 'both' : sheetShared ? 'sheet' : backupsShared ? 'backups' : '';
  return withLock_(function (book) {
    writeServerSettings_(book, [['sharing_warning', warning], ['sharing_checked_at', new Date().toISOString()]]);
    return { warning: warning };
  });
}

/* Anyone besides the owner, including "anyone with the link". */
function isShared_(file) {
  return file.shared === true || (file.permissions || []).some(function (p) { return p.role !== 'owner'; });
}

function apiCheckSharing() {
  return report_(ownerCall_(function () { return checkSharing_(); }));
}
