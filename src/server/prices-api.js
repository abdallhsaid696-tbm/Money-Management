/* Prices the Owner types. Currencies are also fetched daily (rates-api.js). One row for each day. */
function apiSavePrices(request) {
  return ownerCall_(function () {
    var r = only_(request, ['g24_pt', 'g21_pt', 'g18_pt', 'usd_e4', 'eur_e4']);
    return withLock_(function (book) {
      var today = today_();
      var value = checked_('Prices', Object.assign({ date: today, source: 'typed' }, r), {});
      var found = readRecords_(book, 'Prices').filter(function (p) { return p.date === today; })[0];
      var sheet = openTab_(book, 'Prices');
      writeRow_(sheet, tabColumns_().Prices, found ? found.row_ : sheet.getLastRow() + 1, value);
      writeServerSettings_(book, [['price_warning', ''], ['currency_price_date', today]]
        .concat(value.g24_pt ? [['gold_price_date', today], ['gold_price_source', 'typed']] : []));
      writeLog_(book, 'setting', 'Prices', today);
      return value;
    });
  });
}
