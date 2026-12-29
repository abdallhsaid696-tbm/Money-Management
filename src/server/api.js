/**
 * Everything the page can ask for. Each function checks the Owner first
 * (ownerCall_) and returns { ok, data } or { ok: false, error, fields }.
 * What the page sends is never trusted: unknown keys are refused here and the
 * values are checked again when saved.
 */
function apiLoad() {
  return pageCall_(function () { return withLock_(loadAll_); });
}

/** { tab, input, requestId } adds. With id and version it changes that record. */
function apiSave(request) {
  return pageCall_(function () {
    var r = only_(request, ['tab', 'input', 'requestId', 'id', 'version']);
    var saved = r.id === undefined
      ? (r.tab === 'CardStatements' ? addStatement_(r.input, r.requestId) : createRecord_(r.tab, r.input, r.requestId))
      : updateRecord_(r.tab, r.id, r.version, r.input, r.requestId);
    return forPage_(saved);
  });
}

/** Delete or close. */
function apiRemove(request) {
  return pageCall_(function () {
    var r = only_(request, ['tab', 'id', 'version', 'requestId']);
    return forPage_(r.tab === 'CardStatements' ? removeStatement_(r.id, r.version, r.requestId)
      : removeRecord_(r.tab, r.id, r.version, r.requestId));
  });
}

/**
 * Deletes an investment added by mistake, with its rates. Refused while History
 * holds money moved in or out of it, because an account's balance depends on it.
 */
function apiDeleteHolding(request) {
  return pageCall_(function () {
    var r = only_(request, ['id', 'version']);
    return withLock_(function (book) {
      var record = readRecords_(book, 'Holdings').filter(function (h) { return h.id === r.id; })[0];
      if (!record) return { removed: true }; // already gone: a repeated request
      if (record.version !== r.version) throw appError_(ERRORS_.OLD_COPY);
      var entries = readRecords_(book, 'Transactions').filter(function (t) { return t.holding_id === record.id; });
      if (entries.some(function (t) { return !t.deleted_at; })) refuse_('id', 'has_entries');
      if (book.getSheetByName('FundRates')) removeRows_(book, 'FundRates', function (f) { return f.holding_id === record.id; });
      // A deleted entry can still be restored, so then the record stays, closed and empty.
      if (entries.length) {
        var empty = Object.assign(publicRecord_(record), { opening_qty_e4: 0, opening_cost_pt: 0, closed: true,
          version: record.version + 1, updated: new Date().toISOString() });
        if (record.type === 'stocks') empty.manual_value_pt = 0;
        writeRow_(openTab_(book, 'Holdings'), tabColumns_().Holdings, record.row_, empty);
      } else {
        openTab_(book, 'Holdings').deleteRow(record.row_);
      }
      writeLog_(book, 'remove', 'Holdings', record.id);
      return { removed: true };
    });
  });
}

/** Undo of apiRemove. */
function apiRestore(request) {
  return pageCall_(function () {
    var r = only_(request, ['tab', 'id', 'version', 'requestId']);
    return forPage_(restoreRecord_(r.tab, r.id, r.version, r.requestId));
  });
}

function apiSaveSetting(request) {
  return pageCall_(function () {
    var r = only_(request, ['key', 'value']);
    return saveSetting_(r.key, r.value);
  });
}

/*
 * The person says what an account really holds (what is owed, for a card) and
 * the difference is saved as a correction.
 */
function apiCorrectBalance(request) {
  return pageCall_(function () {
    var r = only_(request, ['accountId', 'balance_pt', 'requestId']);
    if (!Number.isInteger(r.balance_pt) || r.balance_pt < 0 || r.balance_pt > MAX_PT_) refuse_('balance_pt', 'range');
    checkRequest_('Transactions', r.requestId);
    return withLock_(function (book) {
      var accounts = readRecords_(book, 'Accounts');
      var account = accounts.filter(function (a) { return a.id === r.accountId && a.closed !== true; })[0];
      if (!account) refuse_('accountId', 'missing_record');
      var data = {
        Accounts: accounts, Loans: [], Holdings: [], Transactions: readRecords_(book, 'Transactions'),
        Installments: readRecords_(book, 'Installments')
      };
      var target = r.balance_pt - (account.kind === 'credit' ? unbilled_(data, account.id) : 0);
      if (target < 0) refuse_('balance_pt', 'below_installments');
      var difference = target - ledger_(data).accounts[account.id];
      if (difference === 0) return { changed: false };
      var adds = account.kind === 'credit' ? difference < 0 : difference > 0; // money goes in
      var input = { date: today_(), type: 'correction', amount_pt: Math.abs(difference) };
      input[adds ? 'to_account_id' : 'from_account_id'] = account.id;
      createInBook_(book, 'Transactions', input, r.requestId);
      return { changed: true };
    });
  });
}

function only_(request, keys) {
  var plain = !!request && typeof request === 'object' && !Array.isArray(request);
  if (!plain || Object.keys(request).some(function (k) { return keys.indexOf(k) < 0; })) {
    refuse_('record', 'unknown_field');
  }
  return request;
}

function today_() {
  return Utilities.formatDate(new Date(), 'Africa/Cairo', 'yyyy-MM-dd');
}

/* The page does not need the server's own columns. */
function forPage_(record) {
  var copy = {};
  Object.keys(record).forEach(function (k) {
    if (['row_', 'request_id', 'updated', 'message_id'].indexOf(k) < 0) copy[k] = record[k];
  });
  return copy;
}

/* Every tab the figures are worked out from. */
function readData_(book) {
  var data = {};
  // A tab added by an update is empty until setupSheet has been run once.
  var later = ['BillSkips', 'FundRates', 'Holidays'];
  ['Accounts', 'CardStatements', 'Categories', 'PaydayExceptions', 'Bills', 'Installments', 'BillSkips', 'People', 'Loans', 'Holdings', 'Assets', 'Goals', 'Prices', 'Transactions', 'FundRates', 'Holidays'].forEach(function (tab) {
    data[tab] = later.indexOf(tab) >= 0 && !book.getSheetByName(tab) ? [] : readRecords_(book, tab);
  });
  return data;
}

function loadAll_(book) {
  var data = readData_(book);
  var ledger = ledger_(Object.assign({}, data, { Today: today_() }));
  var settings = {};
  readRecords_(book, 'Settings').forEach(function (s) { settings[s.key] = s.value; });
  function list(tab, add) {
    return data[tab].map(function (r) { return Object.assign(forPage_(r), add ? add(r) : {}); });
  }
  var today = today_();
  var cycle = cycleAt_(today, Number(settings.salary_day) || 25, data.PaydayExceptions);
  var figures = moneyFigures_(Object.assign({}, data, { Settings: settings }), today);
  var cardDue = {};
  figures.card_dues.forEach(function (c) { cardDue[c.id] = c.due_pt; });
  var prices = data.Prices.slice().sort(function (a, b) { return a.date.localeCompare(b.date); }).pop();
  var everything = Object.assign({}, data, { Settings: settings });
  var insights = insights_(everything, today);
  insights.net_worth = netWorthHistory_(everything, insights.cycles, today);
  return {
    review: reviewList_(book),
    rules: readRecords_(book, 'Rules').map(forPage_),
    insights: insights,
    figures: figures,
    prices: prices ? forPage_(prices) : null,
    today: today,
    cycle: cycle,
    bills: list('Bills', function (b) {
      function forThis(r) { return !r.deleted_at && r.bill_id === b.id && r.cycle === cycle.cycle; }
      var skip = data.BillSkips.filter(forThis)[0];
      return { paid: !!skip || data.Transactions.some(forThis), skip: skip ? forPage_(skip) : null, due_date: dueDate_(b.due_day, cycle.start, cycle.end) };
    }),
    settings: settings,
    accounts: list('Accounts', function (a) {
      var shown = { balance_pt: ledger.accounts[a.id], unbilled_pt: unbilled_(data, a.id) };
      if (a.kind === 'credit') {
        shown.due_pt = cardDue[a.id] || 0;
        shown.due_date = dueDate_(a.due_day, cycle.start, cycle.end);
      }
      return shown;
    }),
    installments: list('Installments', function (i) {
      var state = installmentState_(i, live_(data.Transactions), cycle.cycle);
      var card = data.Accounts.filter(function (a) { return a.id === i.card_account_id; })[0];
      return { left: state.left, remaining_pt: state.remaining_pt, due_pt: state.due_pt,
        due_date: dueDate_(i.due_day, cycle.start, cycle.end), card_name: card ? card.name : '' };
    }),
    statements: list('CardStatements'),
    categories: list('Categories'),
    exceptions: list('PaydayExceptions'),
    holidays: list('Holidays').filter(function (h) { return h.date >= today; })
      .sort(function (a, b) { return a.date.localeCompare(b.date); }),
    people: list('People'),
    loans: list('Loans', function (l) { return { remaining_pt: ledger.loans[l.id] }; }),
    assets: list('Assets'),
    goals: list('Goals', function (g) {
      var line = figures.goals.filter(function (x) { return x.id === g.id; })[0];
      return { current_pt: line ? line.current_pt : null };
    }),
    holdings: list('Holdings', function (h) {
      var held = ledger.holdings[h.id];
      return { qty_e4: held.qty, cost_pt: held.cost, rate_e4: held.rate_e4, earned_pt: held.earned };
    }),
    transactions: list('Transactions').filter(function (t) { return !t.deleted_at; })
  };
}
