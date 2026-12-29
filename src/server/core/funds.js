/*
 * Fixed-income funds (such as savings "clouds"). Pure, see redact.js.
 *
 * Interest is added on each Egyptian working day (Friday, Saturday and holidays
 * are not) on the whole amount: rate / 365 for that day and for each day off
 * that follows it, so a Thursday also pays Friday and Saturday. Money added
 * earns from the next working day; money taken out stops the same day.
 *
 * FundRates rows: { holding_id, date, rate_e4 (0.20 is 2000), value_pt }.
 * A row with value_pt says what the fund held at that moment.
 */
function dayOfWeek_(number) { return (number + 4) % 7; } // 0 is Sunday; day 0 was a Thursday

function fundLine_(holding, transactions, rates, holidays, until) {
  function order(a, b) {
    var x = a.date + ' ' + a.created, y = b.date + ' ' + b.created;
    return x < y ? -1 : x > y ? 1 : 0;
  }
  var rows = (rates || []).filter(function (r) { return r.holding_id === holding.id; }).sort(order);
  var events = transactions.filter(function (t) { return t.holding_id === holding.id && !t.deleted_at; })
    .concat(rows.filter(function (r) { return typeof r.value_pt === 'number' && (!until || r.date <= until); })).sort(order);
  var off = Object.create(null);
  (holidays || []).forEach(function (h) { if (h.off === true) off[h.date] = true; });
  function working(number) {
    var day = dayOfWeek_(number);
    return day !== 5 && day !== 6 && !off[dayText_(number)];
  }
  function rateOn(date) {
    return rows.reduce(function (rate, r) { return r.date <= date ? r.rate_e4 : rate; }, 0);
  }

  var anchor = events.filter(function (e) { return !e.type; })[0];
  var line = { type: 'fixed', qty: 0, cost: holding.opening_cost_pt || 0, value: 0, earned: 0,
    rate_e4: rateOn(until || '9999') };
  if (!events.length) return line;
  var last = events[events.length - 1].date;
  var end = dayNumber_(until && until > last ? until : last);
  var accrueTo = until ? dayNumber_(until) : end;
  var started = false, next = 0;
  for (var day = dayNumber_(events[0].date); day <= end; day++) {
    var date = dayText_(day), addedToday = 0, takenToday = 0, stated = false;
    for (; next < events.length && events[next].date <= date; next++) {
      var e = events[next];
      if (!e.type) {
        line.value = e.value_pt;
        addedToday = takenToday = 0;
        started = stated = true;
      } else if (e.type === 'buy') {
        line.cost += e.amount_pt;
        // Before the first stated amount, the money is already inside it.
        if (started || !anchor) { line.value += e.amount_pt; addedToday += e.amount_pt; }
      } else {
        var held = line.value > 0 ? line.value : 0;
        line.cost -= held ? Math.round(line.cost * Math.min(e.amount_pt, held) / held) : 0;
        if (started || !anchor) { line.value -= e.amount_pt; takenToday += e.amount_pt; }
      }
    }
    // A stated amount already includes that day's interest.
    if (stated || !started || day > accrueTo || !working(day)) continue;
    var days = 1;
    while (days < 30 && !working(day + days)) days++;
    var rate = rateOn(date);
    function interest(amount) { return Math.round(Math.max(0, amount) * rate * days / 3650000); }
    // Taking out everything shown, today's interest included, is allowed.
    if (line.value < 0 && -line.value <= interest(line.value + takenToday - addedToday)) {
      line.earned -= line.value;
      line.value = 0;
    }
    var paid = interest(line.value - addedToday);
    line.value += paid;
    line.earned += paid;
  }
  return line;
}
