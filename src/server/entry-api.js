/**
 * The Add screen. A loan or an investment also needs a person, a loan or a
 * holding record: everything is checked first, then written under one lock.
 */
function apiAddEntry(request) {
  return ownerCall_(function () {
    var r = only_(request, ['requestId', 'input', 'person_name', 'due_date', 'holding_type']);
    checkRequest_('Transactions', r.requestId);
    if (!r.input || typeof r.input !== 'object' || Array.isArray(r.input)) refuse_('record', 'type');
    return withLock_(function (book) { return addEntry_(book, r); });
  });
}

function addEntry_(book, r) {
  var id = idPrefixes_().Transactions + '_' + r.requestId;
  var saved = readRecords_(book, 'Transactions').filter(function (t) { return t.id === id; })[0];
  if (saved) {
    // A retry. If something was changed since the first try, say so instead of losing it.
    var changed = ['date', 'type', 'amount_pt', 'from_account_id', 'to_account_id', 'category_id'].some(function (k) {
      return (r.input[k] || '') !== (saved[k] || '');
    });
    if (changed) refuse_('requestId', 'already_saved');
    return forPage_(saved);
  }

  var input = Object.assign({}, r.input);
  var links = readLinks_(book);
  var extras = [];
  var lending = input.type === 'lend' || input.type === 'borrow';

  if (lending) {
    var name = typeof r.person_name === 'string' ? r.person_name.trim() : '';
    var person = readRecords_(book, 'People').filter(function (p) {
      return p.closed !== true && p.name.toLowerCase() === name.toLowerCase();
    })[0];
    var personId = person ? person.id : idPrefixes_().People + '_' + r.requestId;
    if (!person) {
      var newPerson = checked_('People', { name: name }, links);
      extras.push(['People', newPerson]);
      links.people[personId] = newPerson;
    }
    var loan = {
      person_id: personId, direction: input.type === 'lend' ? 'owed_to_me' : 'i_owe', opening_pt: 0
    };
    if (r.due_date) loan.due_date = r.due_date;
    links.loans[idPrefixes_().Loans + '_' + r.requestId] = checked_('Loans', loan, links);
    extras.push(['Loans', loan]);
    input.loan_id = idPrefixes_().Loans + '_' + r.requestId;
  }

  if (input.type === 'buy' && r.holding_type !== undefined) {
    var holding = readRecords_(book, 'Holdings').filter(function (h) {
      return h.closed !== true && h.type === r.holding_type;
    })[0];
    input.holding_id = holding ? holding.id : idPrefixes_().Holdings + '_' + r.requestId;
    if (!holding) {
      var newHolding = checked_('Holdings', {
        type: r.holding_type, name: holdingNames_()[r.holding_type] || '', opening_qty_e4: 0, opening_cost_pt: 0
      }, links);
      extras.push(['Holdings', { type: newHolding.type, name: newHolding.name, opening_qty_e4: 0, opening_cost_pt: 0 }]);
      links.holdings[input.holding_id] = newHolding;
    }
  }

  // Nothing is written unless the entry itself is valid and breaks no limit.
  var value = checked_('Transactions', input, links);
  checkMoney_(book, 'Transactions', null, Object.assign(value, { id: id, created: new Date().toISOString() }));
  extras.forEach(function (e) { createInBook_(book, e[0], e[1], r.requestId); });
  return forPage_(createInBook_(book, 'Transactions', input, r.requestId));
}

function holdingNames_() {
  return { gold24: '24K gold', gold21: '21K gold', gold18: '18K gold', usd: 'US dollars', eur: 'Euros', stocks: 'Stocks' };
}
