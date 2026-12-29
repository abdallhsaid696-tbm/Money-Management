/**
 * Temporary status page, replaced by the real screens in M2. It proves that the
 * web app can reach its own Sheet. It shows numbers only, never Sheet content.
 */
function doGet() {
  var reply = ownerCall_(function () {
    var book = SpreadsheetApp.getActiveSpreadsheet();
    var tabs = Object.keys(tabColumns_());
    var found = tabs.filter(function (tab) { return !!book.getSheetByName(tab); });
    return { found: found.length, wanted: tabs.length };
  });
  var text = reply.ok
    ? 'Sheet connected: ' + reply.data.found + ' of ' + reply.data.wanted + ' tabs'
    : 'Not available (error ' + reply.error + ')';
  return HtmlService.createHtmlOutput('<p>' + text + '</p>').setTitle('Money Manager');
}
