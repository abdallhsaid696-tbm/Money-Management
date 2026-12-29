/**
 * Every balance comes from the opening value plus the transactions (PRD 5, I3),
 * and the limits of PRD 4 are checked here. Each rule exists only in this file.
 * Pure functions only, see redact.js.
 *
 * data = { Accounts, Loans, Holdings, Transactions }: arrays of records.
 * A card balance is what is owed.
 *
 * Fixed-income funds grow by interest, worked out in funds.js up to data.Today,
 * or to the last entry when no day is given.
 *
 * Stocks have no quantity. Their value is what the Owner last typed, plus money
 * added and minus money withdrawn since then; until one is typed, it is the cost.
 */
function live_(records) {
  return records.filter(function (r) { return !r.deleted_at; });
}

function ledger_(data) {
  var result = { accounts: Object.create(null), loans: Object.create(null), holdings: Object.create(null) };
  var kind = Object.create(null);
  data.Accounts.forEach(function (a) { kind[a.id] = a.kind; result.accounts[a.id] = a.opening_pt || 0; });
  data.Loans.forEach(function (l) { result.loans[l.id] = l.opening_pt || 0; });
  data.Holdings.forEach(function (h) {
    if (h.type === 'fixed') {
      result.holdings[h.id] = fundLine_(h, live_(data.Transactions), data.FundRates, data.Holidays, data.Today);
      return;
    }
    var typed = h.type === 'stocks' && typeof h.manual_value_pt === 'number';
    var line = result.holdings[h.id] = { type: h.type, qty: h.opening_qty_e4 || 0, cost: h.opening_cost_pt || 0 };
    // over: money withdrawn beyond the cost of stocks that have no typed value.
    if (h.type === 'stocks') {
      Object.assign(line, { value: typed ? h.manual_value_pt : null, since: typed ? h.updated : null, over: 0 });
    }
  });

  function move(id, amount) { // amount > 0 puts money in
    if (id && id in result.accounts) result.accounts[id] += kind[id] === 'credit' ? -amount : amount;
  }

  // In date order, because the cost of what is sold depends on what was held then.
  live_(data.Transactions).slice().sort(function (a, b) {
    var x = a.date + ' ' + a.created, y = b.date + ' ' + b.created;
    return x < y ? -1 : x > y ? 1 : 0;
  }).forEach(function (t) {
    move(t.from_account_id, -t.amount_pt);
    move(t.to_account_id, t.amount_pt);
    if (t.loan_id && t.loan_id in result.loans) {
      result.loans[t.loan_id] += t.type === 'lend' || t.type === 'borrow' ? t.amount_pt : -t.amount_pt;
    }
    var h = t.holding_id && result.holdings[t.holding_id];
    if (!h || h.type === 'fixed') return;
    var stocks = h.type === 'stocks';
    var afterValue = stocks && h.value !== null && t.created > h.since;
    if (t.type === 'buy') {
      h.cost += t.amount_pt;
      if (!stocks) h.qty += t.qty_e4;
      if (afterValue) h.value += t.amount_pt;
    } else if (stocks) {
      if (afterValue) {
        // Cost goes down in proportion to the part of the value withdrawn.
        h.cost -= h.value > 0 ? Math.round(h.cost * Math.min(t.amount_pt, h.value) / h.value) : 0;
        h.value -= t.amount_pt;
      } else {
        if (h.value === null) h.over += Math.max(0, t.amount_pt - h.cost);
        h.cost = Math.max(0, h.cost - t.amount_pt);
      }
    } else {
      // Cost goes down in proportion to the quantity sold.
      h.cost -= h.qty > 0 ? Math.round(h.cost * Math.min(t.qty_e4, h.qty) / h.qty) : 0;
      h.qty -= t.qty_e4;
    }
  });
  return result;
}

/* Months still to pay on one installment. One place for this rule. */
function installmentLeft_(item, transactions) {
  var paid = live_(transactions).filter(function (t) { return t.installment_id === item.id; }).length;
  return Math.max(0, item.months - item.paid_before - paid);
}

/*
 * What the bank has already taken from a card for installments that are not yet
 * billed. It uses up the card limit but is not in the app's card balance.
 */
function unbilled_(data, cardId) {
  return (data.Installments || []).reduce(function (total, i) {
    if (i.card_account_id !== cardId || i.closed === true) return total;
    return total + installmentLeft_(i, data.Transactions) * i.monthly_pt;
  }, 0);
}

/**
 * What a change would break. A limit is refused only when the change makes it
 * worse, so a wrong state can always be put right.
 *   tab, before, after: the record being changed (before is null when added,
 *   after is null when removed from the Sheet).
 */
function moneyProblems_(data, tab, before, after) {
  var changed = {};
  changed[tab] = (data[tab] || []).filter(function (r) { return !before || r.id !== before.id; })
    .concat(after ? [after] : []);
  var next = Object.assign({}, data, changed);
  var was = ledger_(data), now = ledger_(next);
  var problems = [];
  function add(field, code) {
    if (!problems.some(function (p) { return p.code === code; })) problems.push({ field: field, code: code });
  }

  // A bill or an installment is paid once in a cycle, also after an edit or an Undo.
  if (tab === 'Transactions' && after && !after.deleted_at) {
    ['bill_id', 'installment_id'].forEach(function (key) {
      var twice = after[key] && live_(data.Transactions).some(function (t) {
        return t.id !== after.id && t[key] === after[key] && t.cycle === after.cycle;
      });
      if (twice) add(key, 'already_paid');
    });
  }

  next.Accounts.forEach(function (a) {
    var b = now.accounts[a.id];
    var p = a.id in was.accounts ? was.accounts[a.id] : 0;
    if (a.closed === true) {
      if ((b !== 0 || unbilled_(next, a.id) > 0) && (b !== p || !closedBefore_(data.Accounts, a.id))) {
        add('amount_pt', 'not_empty');
      }
    } else if (a.kind === 'credit') {
      var used = b + unbilled_(next, a.id);
      if (used > a.limit_pt && used > p + unbilled_(data, a.id)) add('amount_pt', 'over_limit');
      // Paying a card more than is owed. A refund may leave the card in credit.
      if (b < 0 && b < p && tab === 'Transactions' && after && !after.deleted_at &&
          after.type === 'transfer' && after.to_account_id === a.id) add('amount_pt', 'more_than_owed');
    } else if (b < 0 && b < p) {
      add('amount_pt', 'not_enough');
    }
  });

  next.Loans.forEach(function (l) {
    var b = now.loans[l.id];
    var p = l.id in was.loans ? was.loans[l.id] : 0;
    if (l.closed === true) {
      if (b !== 0 && (b !== p || !closedBefore_(data.Loans, l.id))) add('amount_pt', 'not_empty');
    } else if (b < 0 && b < p) {
      add('amount_pt', 'more_than_owed');
    }
  });

  next.Holdings.forEach(function (h) {
    // Stocks are held in money: their typed value, or their cost when none is typed.
    function held(x) { return !x ? 0 : h.type === 'fixed' ? x.value : h.type !== 'stocks' ? x.qty : x.value === null ? x.cost - x.over : x.value; }
    var b = held(now.holdings[h.id]);
    var p = held(was.holdings[h.id]);
    if (h.closed === true) {
      if (b !== 0 && (b !== p || !closedBefore_(data.Holdings, h.id))) add('qty_e4', 'not_empty');
    } else if (b < 0 && b < p) {
      add('qty_e4', 'more_than_held');
    }
  });

  (next.Installments || []).forEach(function (i) {
    var recorded = live_(next.Transactions).filter(function (t) { return t.installment_id === i.id; }).length;
    var before = live_(data.Transactions).filter(function (t) { return t.installment_id === i.id; }).length;
    var changed = tab === 'Installments' && after && after.id === i.id;
    if (i.paid_before + recorded > i.months && (recorded > before || changed)) add('months', 'all_paid');
  });

  if (tab === 'People' && after && after.closed === true &&
      data.Loans.some(function (l) { return l.person_id === after.id && l.closed !== true && was.loans[l.id] !== 0; })) {
    add('id', 'in_use');
  }
  return problems;
}

function closedBefore_(records, id) {
  return records.some(function (r) { return r.id === id && r.closed === true; });
}

if (typeof module !== 'undefined') { module.exports = { ledger_, moneyProblems_ }; }
