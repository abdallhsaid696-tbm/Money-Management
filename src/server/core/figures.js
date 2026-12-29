/*
 * The money rules of PRD 5, one function each. Every screen takes its figures
 * from moneyFigures_, so no rule is written twice. Pure: no Google calls.
 * Amounts are whole piastres. Balances come from ledger_ and the cycle from cycleAt_.
 *
 * data = records by tab name: Accounts, CardStatements, Categories, Bills,
 * Installments, Loans, Holdings, Assets, Transactions, PaydayExceptions, Prices,
 * plus Settings as { key: value }.
 */
function sum_(list, value) {
  return list.reduce(function (total, item) { return total + value(item); }, 0);
}

function open_(list) {
  return (list || []).filter(function (r) { return r.closed !== true; });
}

function balanceOfKinds_(accounts, ledger, kinds) {
  return sum_(accounts.filter(function (a) { return kinds.indexOf(a.kind) >= 0; }),
    function (a) { return ledger.accounts[a.id]; });
}

/* Bills not yet paid in this cycle, by an entry or marked as paid elsewhere. */
function unpaidBills_(bills, transactions, skips, cycle) {
  return open_(bills).filter(function (b) {
    function forThis(r) { return r.bill_id === b.id && r.cycle === cycle; }
    return !transactions.some(forThis) && !(skips || []).some(forThis);
  });
}

/* Months still to pay on one installment, and whether this cycle's month is paid. */
function installmentState_(item, transactions, cycle) {
  var left = installmentLeft_(item, transactions);
  var paidNow = transactions.some(function (t) { return t.installment_id === item.id && t.cycle === cycle; });
  return {
    id: item.id,
    left: left,
    paid_now: paidNow,
    remaining_pt: left * item.monthly_pt,
    due_pt: left > 0 && !paidNow && item.start_cycle <= cycle ? item.monthly_pt : 0
  };
}

/*
 * Last statement minus the payments made since its date; never below 0 or above
 * what is owed. Not tied to the cycle, so a paid statement stays paid after payday.
 */
function cardDue_(card, statements, transactions, owed) {
  var last = (statements || []).filter(function (s) { return s.account_id === card.id; })
    .sort(function (a, b) { return (a.statement_date + a.created).localeCompare(b.statement_date + b.created); }).pop();
  if (!last) return 0;
  var paid = sum_(transactions.filter(function (t) {
    return t.type === 'transfer' && t.to_account_id === card.id && t.date >= last.statement_date;
  }), function (t) { return t.amount_pt; });
  return Math.max(0, Math.min(last.amount_pt - paid, owed));
}

/*
 * The payday checklist (PRD 6.4). Each step ticks itself from the entries of
 * this cycle. A step that does not apply (no savings account, no bills) is left out.
 */
function checklist_(data, transactions, cycle, unpaid, installments) {
  function inCycle(t) { return t.date >= cycle.start && t.date <= cycle.end; }
  var savings = open_(data.Accounts).filter(function (a) { return a.kind === 'savings'; })
    .map(function (a) { return a.id; });
  var steps = [{ id: 'salary', done: transactions.some(function (t) {
    return t.type === 'income' && t.is_salary === true && inCycle(t);
  }) }];
  if (savings.length) {
    steps.push({ id: 'savings', done: transactions.some(function (t) {
      return t.type === 'transfer' && savings.indexOf(t.to_account_id) >= 0 && inCycle(t);
    }) });
  }
  var waiting = unpaid.length + installments.filter(function (i) { return i.due_pt > 0; }).length;
  var all = open_(data.Bills).length + installments.filter(function (i) { return i.due_pt > 0 || i.paid_now; }).length;
  if (all) steps.push({ id: 'bills', done: waiting === 0, unpaid: waiting });
  return steps;
}

function loansOpen_(loans, ledger, direction) {
  return open_(loans).filter(function (l) { return l.direction === direction && ledger.loans[l.id] > 0; });
}

/* Expenses minus refunds in the cycle, by category id. */
function spendingByCategory_(transactions, cycle) {
  var result = Object.create(null);
  transactions.forEach(function (t) {
    if (t.date < cycle.start || t.date > cycle.end) return;
    var sign = t.type === 'expense' ? 1 : t.type === 'refund' ? -1 : 0;
    if (sign) result[t.category_id] = (result[t.category_id] || 0) + sign * t.amount_pt;
  });
  return result;
}

/* Used and total cap, over the categories that have a cap. */
function budget_(categories, spent) {
  var capped = open_(categories).filter(function (c) { return c.cap_pt > 0; });
  return {
    used_pt: sum_(capped, function (c) { return spent[c.id] || 0; }),
    cap_pt: sum_(capped, function (c) { return c.cap_pt; })
  };
}

/*
 * Today's value of one holding, or null when there is no price for it.
 * held is the holding's line from ledger_.
 */
function holdingValue_(holding, held, price) {
  if (holding.type === 'fixed') return Math.max(0, held.value);
  if (holding.type === 'stocks') return Math.max(0, held.value === null ? held.cost : held.value);
  var qty = held.qty;
  if (qty <= 0) return 0;
  var gold = { gold24: 'g24_pt', gold21: 'g21_pt', gold18: 'g18_pt' }[holding.type];
  if (gold) return price && price[gold] > 0 ? Math.round(qty * price[gold] / 10000) : null;
  var rate = price && price[holding.type === 'usd' ? 'usd_e4' : 'eur_e4'];
  return rate > 0 ? Math.round(qty * rate / 1000000) : null;
}

/* What each goal has so far: a savings balance or a holding's value. null when it cannot be told. */
function goals_(goals, accounts, ledger, values) {
  return open_(goals).map(function (g) {
    var current = null;
    if (g.link_type === 'account') {
      var account = accounts.filter(function (a) { return a.id === g.link_id && a.closed !== true; })[0];
      if (account) current = ledger.accounts[account.id];
    } else if (g.link_id in values) current = values[g.link_id];
    return { id: g.id, current_pt: current };
  });
}

/* Rounded down to whole pounds; nothing when there is nothing to spend. */
function safePerDay_(available, days) {
  return available > 0 ? Math.floor(available / days / 100) * 100 : 0;
}

/* (income - spending) / income, or null when there is no income yet. */
function savingsRate_(income, spending) {
  return income > 0 ? (income - spending) / income : null;
}

function moneyFigures_(data, today) {
  var transactions = live_(data.Transactions);
  var ledger = ledger_(Object.assign({}, data, { Today: today }));
  var cycle = cycleAt_(today, Number(data.Settings.salary_day), data.PaydayExceptions);
  var accounts = data.Accounts;
  var cards = accounts.filter(function (a) { return a.kind === 'credit'; });

  var cash = balanceOfKinds_(accounts, ledger, ['cash', 'debit']);
  var bills = unpaidBills_(data.Bills, transactions, data.BillSkips, cycle.cycle);
  var installments = open_(data.Installments).map(function (i) {
    return installmentState_(i, transactions, cycle.cycle);
  });
  var billsDue = sum_(bills, function (b) { return b.amount_pt; }) +
    sum_(installments, function (i) { return i.due_pt; });
  var cardDues = cards.map(function (c) {
    return { id: c.id, due_pt: cardDue_(c, data.CardStatements, transactions, ledger.accounts[c.id]) };
  });
  var cardsDue = sum_(cardDues, function (c) { return c.due_pt; });

  function remaining(loan) { return ledger.loans[loan.id]; }
  var iOwe = loansOpen_(data.Loans, ledger, 'i_owe');
  var loansDue = sum_(iOwe.filter(function (l) { return l.due_date && l.due_date < cycle.next_payday; }), remaining);
  var available = cash - billsDue - cardsDue - loansDue;

  var price = (data.Prices || []).slice().sort(function (a, b) { return a.date.localeCompare(b.date); }).pop();
  var unpriced = [];
  var values = Object.create(null);
  var investmentsCost = 0; // only what also has a value, so the two can be compared
  var investments = sum_(open_(data.Holdings), function (h) {
    var value = holdingValue_(h, ledger.holdings[h.id], price);
    values[h.id] = value;
    if (value === null) unpriced.push(h.id);
    else if (value) investmentsCost += ledger.holdings[h.id].cost;
    return value || 0;
  });
  var assets = sum_(open_(data.Assets), function (a) { return a.value_pt; });
  var owedToMe = sum_(loansOpen_(data.Loans, ledger, 'owed_to_me'), remaining);
  var onCards = sum_(cards, function (c) { return ledger.accounts[c.id]; });
  var onInstallments = sum_(installments, function (i) { return i.remaining_pt; });
  var toPeople = sum_(iOwe, remaining);
  var totalOwed = onCards + onInstallments + toPeople;
  var savings = balanceOfKinds_(accounts, ledger, ['savings']);
  var own = cash + savings + investments + assets + owedToMe;

  var spent = spendingByCategory_(transactions, cycle);
  var spending = sum_(Object.keys(spent), function (id) { return spent[id]; });
  var income = incomeIn_(transactions, cycle);

  var figures = {
    cycle: cycle,
    payday_reason: paydayReason_(cycle.cycle, Number(data.Settings.salary_day) || 25, data.PaydayExceptions),
    checklist: checklist_(data, transactions, cycle, bills, installments),
    cash_debit_pt: cash,
    unpaid_bills_pt: billsDue,
    cards_due_pt: cardsDue,
    loans_due_pt: loansDue,
    available_pt: available,
    safe_per_day_pt: safePerDay_(available, cycle.days_left),
    short_pt: Math.max(0, -available),
    spending_pt: spending,
    income_pt: income,
    savings_rate: savingsRate_(income, spending),
    budget: budget_(data.Categories, spent),
    spent_by_category: spent,
    total_owed_pt: totalOwed,
    savings_pt: savings,
    investments_pt: investments,
    investments_cost_pt: investmentsCost,
    holding_values: values,
    goals: goals_(data.Goals, accounts, ledger, values),
    assets_pt: assets,
    owed_to_me_pt: owedToMe,
    cards_pt: onCards,
    installments_pt: onInstallments,
    i_owe_pt: toPeople,
    own_pt: own,
    net_worth_pt: own - totalOwed,
    unpriced_holding_ids: unpriced, // left out of own and net worth: say so on screen
    unpaid_bill_ids: bills.map(function (b) { return b.id; }),
    installments: installments,
    card_dues: cardDues
  };
  figures.mismatch = !addsUp_(figures, accounts, ledger, transactions);
  return figures;
}

/*
 * SECURITY I4: the totals added up a second way, from the parts themselves. An
 * account of an unknown kind, say, would be in no total and is caught here.
 */
function addsUp_(f, accounts, ledger, transactions) {
  var held = sum_(accounts.filter(function (a) { return a.kind !== 'credit'; }),
    function (a) { return ledger.accounts[a.id]; });
  var spent = sum_(transactions.filter(function (t) { return t.date >= f.cycle.start && t.date <= f.cycle.end; }),
    function (t) { return t.type === 'expense' ? t.amount_pt : t.type === 'refund' ? -t.amount_pt : 0; });
  return f.available_pt === f.cash_debit_pt - f.unpaid_bills_pt - f.cards_due_pt - f.loans_due_pt &&
    f.own_pt === held + f.investments_pt + f.assets_pt + f.owed_to_me_pt &&
    f.total_owed_pt === f.cards_pt + f.installments_pt + f.i_owe_pt &&
    f.net_worth_pt === f.own_pt - f.total_owed_pt &&
    f.spending_pt === spent;
}
