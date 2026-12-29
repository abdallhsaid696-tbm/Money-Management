/*
 * Paying a bill is an expense under Bills, marked with the bill and the cycle it
 * pays for. The server works out both, and a bill is paid once per cycle.
 */
function apiPayBill(request) {
  return ownerCall_(function () {
    var r = only_(request, ['billId', 'accountId', 'amount_pt', 'requestId']);
    checkRequest_('Transactions', r.requestId);
    return withLock_(function (book) {
      var bill = readRecords_(book, 'Bills').filter(function (b) { return b.id === r.billId && b.closed !== true; })[0];
      if (!bill) refuse_('billId', 'missing_record');
      var category = readRecords_(book, 'Categories').filter(function (c) { return c.system === true; })[0];
      if (!category) refuse_('category_id', 'missing_record');
      var today = today_();
      return forPage_(createInBook_(book, 'Transactions', {
        date: today, type: 'expense', amount_pt: r.amount_pt, from_account_id: r.accountId,
        category_id: category.id, title: bill.name, bill_id: bill.id, cycle: currentCycle_(book, today).cycle
      }, r.requestId));
    });
  });
}

function currentCycle_(book, today) {
  var day = readRecords_(book, 'Settings').filter(function (s) { return s.key === 'salary_day'; })[0];
  return cycleAt_(today, day ? Number(day.value) : 25, readRecords_(book, 'PaydayExceptions'));
}
