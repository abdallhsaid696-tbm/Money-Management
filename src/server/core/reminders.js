/*
 * What is due today or tomorrow (PRD 7.3): names only, never an amount or a
 * balance, and never the name of a person. Pure; uses cycle.js and figures.js.
 */
function dueSoon_(data, today) {
  var items = [];
  [today, dayText_(dayNumber_(today) + 1)].forEach(function (date) {
    // Worked out as of that day, so a date just after payday belongs to the new cycle.
    var figures = moneyFigures_(data, date);
    var transactions = live_(data.Transactions);
    function onDay(day) { return dueDate_(day, figures.cycle.start, figures.cycle.end) === date; }
    function add(what) { items.push({ date: date, what: what }); }

    open_(data.Bills).forEach(function (b) {
      if (figures.unpaid_bill_ids.indexOf(b.id) >= 0 && onDay(b.due_day)) add('Bill: ' + b.name);
    });
    open_(data.Installments).forEach(function (i) {
      if (installmentState_(i, transactions, figures.cycle.cycle).due_pt > 0 && onDay(i.due_day)) add('Installment: ' + i.item);
    });
    figures.card_dues.forEach(function (c) {
      var card = data.Accounts.filter(function (a) { return a.id === c.id; })[0];
      if (c.due_pt > 0 && onDay(card.due_day)) add('Card payment: ' + card.name);
    });
    var ledger = ledger_(data);
    loansOpen_(data.Loans, ledger, 'i_owe').forEach(function (l) {
      if (l.due_date === date) add('A loan you have to pay back');
    });
  });
  return items;
}

/* The email, as plain text; null when nothing is due. */
function reminderMail_(items, today) {
  if (!items.length) return null;
  function part(title, list) {
    return list.length ? [title].concat(list.map(function (i) { return '- ' + i.what; }), ['']) : [];
  }
  return {
    subject: 'Money Manager: ' + items.length + ' to pay soon',
    body: part('Due today', items.filter(function (i) { return i.date === today; }))
      .concat(part('Due tomorrow', items.filter(function (i) { return i.date !== today; })),
        ['Open the app to see the amounts.']).join('\n')
  };
}
