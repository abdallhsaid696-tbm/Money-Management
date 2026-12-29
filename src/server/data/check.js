/**
 * Run checkTextSafety by hand from the Apps Script editor. It proves in the real
 * Sheet that text which looks like a formula is stored and read back unchanged
 * (SECURITY V5). It uses a temporary tab and removes it.
 */
function checkTextSafety() {
  var reply = ownerCall_(function () {
    return withLock_(function (book) {
      var samples = ['=1+1', '+2', '-3', '@x', "'quoted", '2026-12-29', '0012'];
      var sheet = book.insertSheet('TempCheck');
      try {
        var range = sheet.getRange(1, 1, 1, samples.length);
        range.setNumberFormat('@');
        range.setValues([samples.map(cell_)]);
        SpreadsheetApp.flush();
        var values = range.getValues()[0];
        var formulas = range.getFormulas()[0];
        return {
          unchanged: samples.filter(function (s, i) { return values[i] === s; }).length,
          formulas: formulas.filter(Boolean).length,
          samples: samples.length
        };
      } finally {
        book.deleteSheet(sheet);
      }
    });
  });
  console.log(JSON.stringify(reply));
  return reply;
}
