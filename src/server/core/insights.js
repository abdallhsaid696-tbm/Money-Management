/*
 * Figures for Insights (PRD 6.7). Pure; uses cycle.js and figures.js, so a
 * cycle and "spending" mean the same here as on Home.
 */
var TREND_CYCLES_ = 6;

function incomeIn_(transactions, range) {
  return sum_(transactions.filter(function (t) {
    return t.type === 'income' && t.date >= range.start && t.date <= range.end;
  }), function (t) { return t.amount_pt; });
}

function totals_(transactions, range) {
  var byCategory = spendingByCategory_(transactions, range);
  var spending = sum_(Object.keys(byCategory), function (id) { return byCategory[id]; });
  var income = incomeIn_(transactions, range);
  return { spending_pt: spending, income_pt: income, savings_rate: savingsRate_(income, spending), by_category: byCategory };
}

/* The category with the most spending, or '' when nothing was spent. */
function biggest_(byCategory) {
  return Object.keys(byCategory).reduce(function (top, id) {
    return byCategory[id] > 0 && (!top || byCategory[id] > byCategory[top]) ? id : top;
  }, '');
}

/*
 * cycles: the last six, oldest first, but none before the first entry.
 * before: the previous cycle up to the same day number as today, or null when
 * there was no entry that early.
 */
function insights_(data, today) {
  var transactions = live_(data.Transactions);
  var day = Number(data.Settings.salary_day) || 25;
  var first = transactions.reduce(function (min, t) { return !min || t.date < min ? t.date : min; }, '');
  var current = cycleAt_(today, day, data.PaydayExceptions);
  var list = [current];
  while (list.length < TREND_CYCLES_) {
    var earlier = cycleAt_(dayText_(dayNumber_(list[0].start) - 1), day, data.PaydayExceptions);
    if (!first || earlier.end < first) break;
    list.unshift(earlier);
  }
  var cycles = list.map(function (c) {
    var t = totals_(transactions, c);
    return Object.assign({ cycle: c.cycle, start: c.start, end: c.end, top_category_id: biggest_(t.by_category) }, t);
  });

  var elapsed = dayNumber_(today) - dayNumber_(current.start) + 1;
  var before = null;
  if (list.length > 1) {
    var previous = list[list.length - 2];
    var until = dayText_(Math.min(dayNumber_(previous.start) + elapsed - 1, dayNumber_(previous.end)));
    before = totals_(transactions, { start: previous.start, end: until });
  }
  var now = cycles[cycles.length - 1];
  return {
    day_of_cycle: elapsed,
    cycles: cycles,
    before: before,
    // More than at this point last cycle is positive.
    spending_change_pt: before ? now.spending_pt - before.spending_pt : null
  };
}

/*
 * The records as they stood at the end of a past day. Each thing counts from the
 * day it was added to the app, or from its first entry if that is earlier; a
 * value nobody gave the app is never filled in.
 */
function asOf_(data, date) {
  var transactions = live_(data.Transactions).filter(function (t) { return t.date <= date; });
  function known(key) {
    return function (r) {
      return String(r.created || '').slice(0, 10) <= date ||
        (key && transactions.some(function (t) { return t[key] === r.id; }));
    };
  }
  return Object.assign({}, data, {
    Transactions: transactions,
    Accounts: data.Accounts.filter(function (a) { return a.opening_date <= date; }),
    Loans: data.Loans.filter(known('loan_id')),
    Holdings: data.Holdings.filter(known('holding_id')),
    Assets: (data.Assets || []).filter(known()),
    Installments: (data.Installments || []).filter(known('installment_id')),
    Prices: (data.Prices || []).filter(function (p) { return p.date <= date; })
  });
}

/*
 * Net worth at the end of each cycle shown, oldest first; the last one is today's
 * and equals Home. net_worth_pt is null when it cannot be told.
 */
function netWorthHistory_(data, cycles, today) {
  var start = data.Accounts.reduce(function (min, a) {
    return !min || a.opening_date < min ? a.opening_date : min;
  }, '');
  return cycles.map(function (c, index) {
    var now = index === cycles.length - 1;
    var date = now ? today : c.end;
    var value = null;
    if (start && date >= start) {
      var then = now ? data : asOf_(data, date);
      var figures = moneyFigures_(then, date);
      // A stock value typed after that day says nothing about that day.
      var typedLater = !now && open_(then.Holdings).some(function (h) {
        return h.type === 'stocks' && typeof h.manual_value_pt === 'number' && String(h.updated).slice(0, 10) > date;
      });
      if (!figures.unpriced_holding_ids.length && !typedLater) value = figures.net_worth_pt;
    }
    return { cycle: c.cycle, date: date, net_worth_pt: value };
  });
}
