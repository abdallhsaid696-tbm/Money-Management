/*
 * Payday and budget cycle (PRD 3). Pure: dates are 'YYYY-MM-DD' text and a
 * cycle is the 'YYYY-MM' month it pays for. One place for these rules.
 */

function dayNumber_(date) { return Date.parse(date + 'T00:00:00Z') / 86400000; }
function dayText_(number) { return new Date(number * 86400000).toISOString().slice(0, 10); }

function addMonths_(cycle, count) {
  var total = Number(cycle.slice(0, 4)) * 12 + Number(cycle.slice(5, 7)) - 1 + count;
  return Math.floor(total / 12) + '-' + (101 + total % 12).toString().slice(1);
}

/*
 * The payday that starts a cycle. A salary day after the 15th is paid at the end
 * of the month before the one it is for. Friday and Saturday move to Thursday.
 * An exception for that cycle replaces the date. exceptions: [{cycle, date}].
 */
function paydayOf_(cycle, salaryDay, exceptions) {
  var special = (exceptions || []).filter(function (e) { return e.cycle === cycle; }).pop();
  if (special) return special.date;
  var month = salaryDay > 15 ? addMonths_(cycle, -1) : cycle;
  var length = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  var day = dayNumber_(month + '-' + (100 + Math.min(salaryDay, length)).toString().slice(1));
  var weekday = new Date(day * 86400000).getUTCDay(); // 5 Friday, 6 Saturday
  return dayText_(day - (weekday === 5 ? 1 : weekday === 6 ? 2 : 0));
}

/* Why a cycle's payday is not the usual day: 'exception', 'friday', 'saturday' or ''. */
function paydayReason_(cycle, salaryDay, exceptions) {
  if ((exceptions || []).some(function (e) { return e.cycle === cycle; })) return 'exception';
  var usual = paydayOf_(cycle, salaryDay, []);
  var month = salaryDay > 15 ? addMonths_(cycle, -1) : cycle;
  var length = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  var moved = dayNumber_(month + '-' + (100 + Math.min(salaryDay, length)).toString().slice(1)) - dayNumber_(usual);
  return moved === 1 ? 'friday' : moved === 2 ? 'saturday' : '';
}

/*
 * The cycle that holds today: {cycle, start, end, next_payday, days_left}.
 * It runs from its payday to the day before the next one; days_left is at least 1.
 */
function cycleAt_(today, salaryDay, exceptions) {
  var day = salaryDay >= 1 && salaryDay <= 31 ? salaryDay : 25;
  var starts = [];
  for (var i = -2; i <= 3; i++) {
    var cycle = addMonths_(today.slice(0, 7), i);
    starts.push({ cycle: cycle, date: paydayOf_(cycle, day, exceptions) });
  }
  starts.sort(function (a, b) { return a.date.localeCompare(b.date); });
  var current = starts.filter(function (s) { return s.date <= today; }).pop();
  var next = starts.filter(function (s) { return s.date > today; })[0];
  return {
    cycle: current.cycle,
    start: current.date,
    end: dayText_(dayNumber_(next.date) - 1),
    next_payday: next.date,
    days_left: Math.max(1, dayNumber_(next.date) - dayNumber_(today))
  };
}

/* The date inside a cycle that falls on a day of the month; a short month uses its last day. */
function dueDate_(day, start, end) {
  for (var n = dayNumber_(start); n <= dayNumber_(end); n++) {
    var date = dayText_(n);
    var last = new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0)).getUTCDate();
    if (Number(date.slice(8)) === Math.min(day, last)) return date;
  }
  return end;
}

if (typeof module !== 'undefined') { module.exports = { paydayOf_: paydayOf_, dueDate_: dueDate_, paydayReason_: paydayReason_, cycleAt_: cycleAt_, addMonths_: addMonths_ }; }
