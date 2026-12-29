/**
 * "Export" (SECURITY K4): only when the Owner asks. The files go to his own
 * Drive (scope drive.file) and are not protected, which the page says.
 */
function apiExport() {
  return ownerCall_(function () {
    var files = withLock_(function (book) { return exportFiles_(readData_(book)); });
    var stamp = new Date().toISOString().slice(0, 19).replace(/:/g, '') + 'Z';
    var made = files.map(function (file) {
      var name = 'money-manager-export-' + stamp + '-' + file.part + '.csv';
      Drive.Files.create({ name: name, mimeType: 'text/csv' }, Utilities.newBlob(file.text, 'text/csv', name));
      return name;
    });
    withLock_(function (book) { writeLog_(book, 'export', 'All', ''); });
    return { files: made };
  });
}

/* The export files still in the Drive, one page at a time. */
function listExports_() {
  var files = Drive.Files.list({
    q: "trashed = false and name contains 'money-manager-export-'",
    pageSize: 100, fields: 'files(id,name)'
  }).files || [];
  return files.filter(function (f) { return EXPORT_NAME_.test(f.name); });
}
