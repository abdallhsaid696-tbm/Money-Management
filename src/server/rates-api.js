/**
 * Dollar and euro prices, once a day, from GOOGLEFINANCE inside the Owner's own
 * Sheet. Nothing about the Owner is sent anywhere (SECURITY P4). Gold is carried
 * over from the last row, and gold_price_date remembers how old it is.
 *
 * Run setupDailyPrices once from the editor to start the daily run.
 */
var RATES_SHEET_ = 'Rates';
var RATE_PAIRS_ = [['usd_e4', 'CURRENCY:USDEGP'], ['eur_e4', 'CURRENCY:EUREGP']];

function setupDailyPrices() {
  return report_(ownerCall_(function () {
    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (t.getHandlerFunction() === 'dailyPrices') ScriptApp.deleteTrigger(t);
    });
    ScriptApp.newTrigger('dailyPrices').timeBased().everyDays(1).atHour(8).create();
    return { scheduled: true };
  }));
}

/* The timer runs it; anyone else must pass the Owner check, as for monthlyBackup. */
function dailyPrices(event) {
  if (!fromTimer_(event, 'dailyPrices')) {
    return report_(ownerCall_(function () { return updatePrices_(true); }));
  }
  var result;
  try {
    result = updatePrices_(false);
  } catch (e) {
    result = null;
  }
  if (!result || !result.updated && !result.kept) throw new Error('Money Manager price update failed');
  return result;
}

/* The Owner asking now also replaces currency prices typed today. */
function apiFetchPrices() {
  return report_(ownerCall_(function () { return updatePrices_(true); }));
}

/* What the two formulas show. A cell that is still loading gives text. */
function readRates_() {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book.getSheetByName(RATES_SHEET_) || book.insertSheet(RATES_SHEET_);
  var range = sheet.getRange(1, 1, RATE_PAIRS_.length, 1);
  range.setFormulas(RATE_PAIRS_.map(function (p) { return ['=GOOGLEFINANCE("' + p[1] + '")']; }));
  var values = [];
  for (var attempt = 0; attempt < 5; attempt++) {
    SpreadsheetApp.flush();
    values = range.getValues().map(function (r) { return r[0]; });
    if (values.every(function (v) { return typeof v === 'number'; })) break;
    Utilities.sleep(2000);
  }
  return values;
}

function updatePrices_(askedNow) {
  var values = readRates_(); // before the lock: it can take seconds
  return withLock_(function (book) {
    var today = today_();
    var rows = readRecords_(book, 'Prices').sort(function (a, b) { return a.date.localeCompare(b.date); });
    var last = rows[rows.length - 1];
    var found = rows.filter(function (p) { return p.date === today; })[0];
    if (!askedNow && found && found.source === 'typed') return { updated: false, kept: true, refused: [] };

    var next = { date: today, source: 'google' };
    ['g24_pt', 'g21_pt', 'g18_pt'].forEach(function (k) { if (last && last[k]) next[k] = last[k]; });
    var refused = [], fresh = 0;
    RATE_PAIRS_.forEach(function (pair, i) {
      var key = pair[0];
      var checked = acceptRate_(values[i], last && last[key]);
      if (checked.e4) { next[key] = checked.e4; fresh++; return; }
      refused.push({ unit: key.slice(0, 3), problem: checked.problem });
      if (last && last[key]) next[key] = last[key];
    });

    var settings = [['price_warning', refused.map(function (r) { return r.unit; }).join(',')]];
    var updated = fresh > 0 && !!next.usd_e4 && !!next.eur_e4;
    if (updated) {
      var sheet = openTab_(book, 'Prices');
      var value = checked_('Prices', next, {});
      writeRow_(sheet, tabColumns_().Prices, found ? found.row_ : sheet.getLastRow() + 1, value);
      var goldDated = readRecords_(book, 'Settings').some(function (s) { return s.key === 'gold_price_date' && s.value; });
      if (!goldDated && last && last.g24_pt) settings.push(['gold_price_date', last.date]);
      writeLog_(book, 'setting', 'Prices', today);
    }
    writeServerSettings_(book, settings);
    return { updated: updated, kept: false, refused: refused };
  });
}
