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

/* This month's part of an installment: an expense from its card, under Bills. */
function apiPayInstallment(request) {
  return ownerCall_(function () {
    var r = only_(request, ['installmentId', 'requestId']);
    checkRequest_('Transactions', r.requestId);
    return withLock_(function (book) {
      var item = readRecords_(book, 'Installments')
        .filter(function (i) { return i.id === r.installmentId && i.closed !== true; })[0];
      if (!item) refuse_('installmentId', 'missing_record');
      var today = today_();
      var cycle = currentCycle_(book, today).cycle;
      if (item.start_cycle > cycle) refuse_('installmentId', 'not_started');
      return forPage_(recordInstallment_(book, item, today, cycle, r.requestId));
    });
  });
}

function recordInstallment_(book, item, date, cycle, requestId) {
  var category = readRecords_(book, 'Categories').filter(function (c) { return c.system === true; })[0];
  if (!category) refuse_('category_id', 'missing_record');
  return createInBook_(book, 'Transactions', {
    date: date, type: 'expense', amount_pt: item.monthly_pt, from_account_id: item.card_account_id,
    category_id: category.id, title: item.item, installment_id: item.id, cycle: cycle
  }, requestId);
}

/*
 * A card statement already holds that month's installments, so entering it
 * records them; the same amount is then never counted twice.
 */
function addStatement_(input, requestId) {
  checkRequest_('CardStatements', requestId);
  return withLock_(function (book) {
    var statement = createInBook_(book, 'CardStatements', input, requestId);
    var cycle = currentCycle_(book, statement.statement_date).cycle;
    var number = 0;
    readRecords_(book, 'Installments').forEach(function (item) {
      if (item.card_account_id !== statement.account_id || item.closed === true || item.start_cycle > cycle) return;
      var transactions = readRecords_(book, 'Transactions');
      var done = transactions.some(function (t) { return !t.deleted_at && t.installment_id === item.id && t.cycle === cycle; });
      if (done || !installmentLeft_(item, transactions)) return;
      number += 1;
      recordInstallment_(book, item, statement.statement_date, cycle, requestId + '-' + number);
    });
    return statement;
  });
}

/*
 * Deletes a statement entered by mistake, with the installment entries it
 * recorded: their ids come from the statement's own request.
 */
function removeStatement_(id, version, requestId) {
  checkRequest_('CardStatements', requestId);
  return withLock_(function (book) {
    var statement = readRecords_(book, 'CardStatements').filter(function (s) { return s.id === id; })[0];
    if (!statement) return { id: id, removed: true }; // already gone: a repeated request
    if (statement.version !== version) throw appError_(ERRORS_.OLD_COPY);
    var made = idPrefixes_().Transactions + '_' + statement.request_id + '-';
    var now = new Date().toISOString();
    var columns = tabColumns_().Transactions;
    var sheet = openTab_(book, 'Transactions');
    readRecords_(book, 'Transactions').forEach(function (t) {
      if (t.id.indexOf(made) !== 0 || t.deleted_at) return;
      writeRow_(sheet, columns, t.row_, Object.assign(publicRecord_(t),
        { deleted_at: now, updated: now, version: t.version + 1, request_id: requestId }));
      writeLog_(book, 'remove', 'Transactions', t.id);
    });
    openTab_(book, 'CardStatements').deleteRow(statement.row_);
    writeLog_(book, 'remove', 'CardStatements', id);
    return { id: id, removed: true };
  });
}
