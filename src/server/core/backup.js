/**
 * What goes into a backup file and how old files are chosen (SECURITY K1, D4).
 * Pure functions only, see redact.js.
 */
var BACKUPS_KEPT_ = 12;
var ADDED_TABS_ = ['BillSkips', 'FundRates', 'Holidays']; // added later: an older backup may not have them
var BACKUP_NAME_ = /^money-manager-backup-\d{4}-\d{2}-\d{2}T\d{6}Z\.json$/;

function backupName_(isoTime) {
  return 'money-manager-backup-' + isoTime.slice(0, 19).replace(/:/g, '') + 'Z.json';
}

/** Every tab except the activity log. */
function backupTabs_() {
  return Object.keys(tabColumns_()).filter(function (tab) { return tab !== 'Log'; });
}

/* Bank message text is deleted within 7 days (D4), so it never goes into a backup. */
function backupValues_(columns, record) {
  return columns.map(function (name) { return name === 'message_text' ? '' : record[name]; });
}

/** The files to delete: our own backups beyond the newest 12. */
function filesToPrune_(files) {
  return files
    .filter(function (f) { return BACKUP_NAME_.test(f.name); })
    .sort(function (a, b) { return a.name < b.name ? 1 : -1; })
    .slice(BACKUPS_KEPT_);
}

/** True when the file has exactly the tabs and columns of this version. */
function isUsableBackup_(data) {
  if (!data || data.app !== 'money-manager' || data.schema_version !== SCHEMA_VERSION_ || !data.tabs) return false;
  var columns = tabColumns_();
  return backupTabs_().every(function (tab) {
    var saved = data.tabs[tab];
    if (!saved) return ADDED_TABS_.indexOf(tab) >= 0;
    return Array.isArray(saved.columns) && saved.columns.join('\n') === columns[tab].join('\n') &&
      Array.isArray(saved.rows) && saved.rows.every(function (row) {
        return Array.isArray(row) && row.length === columns[tab].length &&
          row.every(function (v) { return ['string', 'number', 'boolean'].indexOf(typeof v) >= 0; });
      });
  });
}

if (typeof module !== 'undefined') { module.exports = { backupName_, filesToPrune_ }; }
