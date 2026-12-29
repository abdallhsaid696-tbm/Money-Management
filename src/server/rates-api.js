/**
 * Today's prices, once a day. Dollar and euro come from GOOGLEFINANCE inside the
 * Owner's own Sheet; gold from api.gramaty.app (data CC BY 4.0, so the app
 * credits it). Egypt's holidays, for the interest of fixed-income funds, come
 * from Google's public calendar. Neither request carries anything about the
 * Owner (SECURITY P3, P4).
 *
 * Run setupDailyPrices once from the editor to start the daily run.
 */
var RATES_SHEET_ = 'Rates';
var HOLIDAYS_URL_ = 'https://calendar.google.com/calendar/ical/en.eg%23holiday%40group.v.calendar.google.com/public/basic.ics';
var GOLD_URL_ = 'https://api.gramaty.app/v1/latest.json';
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
  return report_(pageCall_(function () { return updatePrices_(true); }));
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

/*
 * Adds holidays not listed yet, from a month back to a year ahead. A day the
 * Owner switched off stays off. Returns how many were added, or -1 when the
 * calendar could not be read; prices do not depend on it.
 */
function updateHolidays_() {
  try {
    var text = readText_(HOLIDAYS_URL_);
    if (text === null) return -1;
    var now = dayNumber_(today_());
    var list = parseHolidays_(text, dayText_(now - 31), dayText_(now + 370));
    return withLock_(function (book) {
      var known = Object.create(null);
      readRecords_(book, 'Holidays').forEach(function (h) { known[h.date] = true; });
      var sheet = openTab_(book, 'Holidays'), added = 0;
      list.filter(function (h) { return !known[h.date]; }).slice(0, 100).forEach(function (h) {
        var stamp = new Date().toISOString();
        writeRow_(sheet, tabColumns_().Holidays, sheet.getLastRow() + 1,
          { id: 'hd_google-' + h.date, date: h.date, name: h.name, off: true, request_id: '', version: 1, created: stamp, updated: stamp });
        added++;
      });
      if (added) writeLog_(book, 'add', 'Holidays', today_());
      return added;
    });
  } catch (e) {
    return -1;
  }
}

/* The reply as text, or null when the source cannot be reached. */
function readText_(url) {
  try {
    var reply = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: false });
    return reply.getResponseCode() === 200 ? reply.getContentText() : null;
  } catch (e) {
    return null;
  }
}

function updatePrices_(askedNow) {
  var holidays = updateHolidays_();
  var values = readRates_(); // both before the lock: they can take seconds
  var gold = readText_(GOLD_URL_);
  return withLock_(function (book) {
    var today = today_();
    var rows = readRecords_(book, 'Prices').sort(function (a, b) { return a.date.localeCompare(b.date); });
    var last = rows[rows.length - 1];
    var found = rows.filter(function (p) { return p.date === today; })[0];
    if (!askedNow && found && found.source === 'typed') return { updated: false, kept: true, refused: [] };

    var next = { date: today, source: 'auto' };
    ['g24_pt', 'g21_pt', 'g18_pt'].forEach(function (k) { if (last && last[k]) next[k] = last[k]; });
    var refused = [], fresh = 0;
    RATE_PAIRS_.forEach(function (pair, i) {
      var key = pair[0];
      var checked = acceptRate_(values[i], last && last[key]);
      if (checked.e4) { next[key] = checked.e4; fresh++; return; }
      refused.push({ unit: key.slice(0, 3), problem: checked.problem });
      if (last && last[key]) next[key] = last[key];
    });

    var currencies = fresh;
    var checkedGold = acceptGold_(gold, last, today);
    if (checkedGold.prices) {
      Object.assign(next, checkedGold.prices);
      fresh++;
    } else refused.push({ unit: 'gold', problem: checkedGold.problem });

    var settings = [['price_warning', refused.map(function (r) { return r.unit; }).join(',')]];
    var updated = fresh > 0 && !!next.usd_e4 && !!next.eur_e4;
    if (updated) {
      var sheet = openTab_(book, 'Prices');
      var value = checked_('Prices', next, {});
      writeRow_(sheet, tabColumns_().Prices, found ? found.row_ : sheet.getLastRow() + 1, value);
      // When a part was not refreshed, its own date says how old it is.
      var saved = {};
      readRecords_(book, 'Settings').forEach(function (r) { saved[r.key] = r.value; });
      if (checkedGold.prices) settings.push(['gold_price_date', today], ['gold_price_source', 'gramaty']);
      else if (!saved.gold_price_date && last && last.g24_pt) settings.push(['gold_price_date', last.date]);
      if (currencies === RATE_PAIRS_.length) settings.push(['currency_price_date', today]);
      else if (!saved.currency_price_date && last) settings.push(['currency_price_date', last.date]);
      writeLog_(book, 'setting', 'Prices', today);
    }
    writeServerSettings_(book, settings);
    return { updated: updated, kept: false, refused: refused, holidays: holidays };
  });
}
