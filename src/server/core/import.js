/*
 * Reads the Owner's earlier budget workbook. Pure, see redact.js.
 *
 * A source tab is known by its title in B1 and by B2 ("Date" or "Month"). Its
 * columns run from there to the first empty header. Expenses has one row for
 * each day; the others one total for each month, dated the 25th of the month
 * before, when that pay cycle starts.
 */
var IMPORT_TABS_ = ['Expenses', 'Income', 'Bills', 'Debt', 'Sadakah'];
var IMPORT_MONTHS_ = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/*
 * tables: the cell values of every other tab of the Sheet. toDate turns a date
 * cell into 'yyyy-MM-dd' or ''. Returns { entries, found, problems }.
 */
function readBudget_(tables, toDate) {
  var sources = {};
  tables.forEach(function (rows) {
    var title = rows.length > 2 && rows[1].length > 2 ? String(rows[0][1]).trim() : '';
    if (IMPORT_TABS_.indexOf(title) >= 0 && /^(Date|Month)$/.test(String(rows[1][1]).trim())) sources[title] = rows;
  });
  var entries = [], problems = [], year = 0;

  function columns(rows, skip) {
    var list = [];
    for (var c = 2; c < rows[1].length; c++) {
      var name = String(rows[1][c]).trim();
      if (!name) break;
      if (skip.indexOf(name) < 0) list.push({ index: c, name: name.slice(0, 60) });
    }
    return list;
  }
  function add(source, row, column, type, date, value, category, title) {
    if (typeof value !== 'number' || !(value > 0)) return;
    entries.push({ key: source.toLowerCase() + '-' + (row + 1) + '-' + column, source: source, type: type, date: date,
      amount_pt: Math.round(value * 100), category: category, title: title });
  }

  var daily = sources.Expenses;
  if (daily) {
    var spentOn = columns(daily, ['Month']);
    daily.slice(2).forEach(function (cells, i) {
      var date = toDate(cells[1]);
      if (!date) return;
      if (!year) year = Number(date.slice(0, 4));
      spentOn.forEach(function (col) { add('Expenses', i + 2, col.index, 'expense', date, cells[col.index], col.name, ''); });
    });
  }
  if (!year) problems.push('no daily expenses found, so the year is not known');

  // Each rule: what kind of entry a column of a monthly tab becomes.
  var monthly = {
    Income: function (name) { return { type: 'income', category: '', title: name }; },
    Bills: function (name) { return { type: 'expense', category: 'Bills', title: name }; },
    Sadakah: function (name) { return { type: 'expense', category: 'Sadakah', title: name }; },
    // Borrowed money is added under Loans by the Owner.
    Debt: function (name) { return name === 'Credit Card' ? { type: 'expense', category: name, title: name } : null; }
  };
  Object.keys(monthly).forEach(function (source) {
    var rows = sources[source];
    if (!rows || !year) return;
    var list = columns(rows, ['Total']);
    rows.slice(2).forEach(function (cells, i) {
      var month = IMPORT_MONTHS_.indexOf(String(cells[1]).trim());
      if (month < 0) return;
      var date = (month === 0 ? year - 1 : year) + '-' + (month === 0 ? '12' : (month < 10 ? '0' : '') + month) + '-25';
      list.forEach(function (col) {
        var rule = monthly[source](col.name);
        if (rule) add(source, i + 2, col.index, rule.type, date, cells[col.index], rule.category, rule.title);
      });
    });
  });
  IMPORT_TABS_.forEach(function (tab) { if (!sources[tab]) problems.push('no tab found for ' + tab); });
  return { entries: entries, found: Object.keys(sources), problems: problems };
}
