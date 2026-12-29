/**
 * First-time setup: everything is checked first, then written under one lock.
 * A retry with the same request id adds nothing twice.
 */
function categoryNames_() {
  return ['Food', 'Uber', 'Transport', 'Outing', 'Gifts', 'Clothes', 'Health', 'Devices', 'Bills',
    'Sadakah', 'Others'];
}

function apiSetup(request) {
  return ownerCall_(function () {
    var r = only_(request, ['requestId', 'cash', 'debit', 'savings', 'card', 'salary_day',
      'expected_salary_pt', 'savings_amount_pt', 'caps']);
    if (typeof r.requestId !== 'string' || !/^[A-Za-z0-9-]{16,32}$/.test(r.requestId)) refuse_('request_id', 'type');
    var plan = planFirstSetup_(r, today_());
    if (plan.errors.length) throw appError_(ERRORS_.REFUSED, plan.errors);
    return withLock_(function (book) { return writeFirstSetup_(book, plan, r.requestId); });
  });
}

/* Checks every value and returns what to write. Errors name the box they belong to. */
function planFirstSetup_(r, today) {
  var plan = { accounts: [], statement: null, settings: [], categories: [], errors: [] };
  function fail(field, code) { plan.errors.push({ field: field, code: code }); }
  function check(tab, input, prefix, links) {
    var result = validateRecord_(tab, input, links || {});
    if (result.ok) return true;
    result.errors.forEach(function (e) { fail(prefix + '.' + e.field, e.code); });
    return false;
  }

  [['cash', 'cash'], ['debit', 'debit'], ['savings', 'savings'], ['card', 'credit']].forEach(function (pair) {
    var given = r[pair[0]];
    if (given === undefined) return;
    var keys = pair[0] === 'card'
      ? ['name', 'last4', 'opening_pt', 'limit_pt', 'due_day', 'statement_pt', 'statement_date']
      : ['name', 'last4', 'opening_pt'];
    if (!given || typeof given !== 'object' || Object.keys(given).some(function (k) { return keys.indexOf(k) < 0; })) {
      return fail(pair[0], 'unknown_field');
    }
    var input = { kind: pair[1], opening_date: today };
    ['name', 'last4', 'opening_pt', 'limit_pt', 'due_day'].forEach(function (k) {
      if (given[k] !== undefined) input[k] = given[k];
    });
    if (check('Accounts', input, pair[0])) {
      plan.accounts.push({ key: pair[0], input: input });
      if (pair[0] === 'card' && input.opening_pt > input.limit_pt) fail('card.opening_pt', 'over_limit');
    }
    var hasAmount = given.statement_pt !== undefined, hasDate = given.statement_date !== undefined;
    if (hasAmount !== hasDate) return fail(hasAmount ? 'card.statement_date' : 'card.statement_pt', 'required');
    if (hasAmount) {
      var statement = { account_id: 'new', statement_date: given.statement_date, amount_pt: given.statement_pt };
      var links = { accounts: { 'new': { kind: 'credit' } } };
      if (check('CardStatements', statement, 'card', links)) plan.statement = statement;
    }
  });
  if (!plan.accounts.length && !plan.errors.length) fail('cash.name', 'required');

  [['salary_day', true], ['expected_salary_pt', false], ['savings_amount_pt', false]].forEach(function (s) {
    if (r[s[0]] === undefined && !s[1]) return;
    var result = validateSetting_(s[0], r[s[0]]);
    if (result.ok) plan.settings.push(result.value);
    else fail(s[0], result.errors[0].code);
  });

  var names = categoryNames_();
  var caps = r.caps === undefined ? {} : r.caps;
  if (!caps || typeof caps !== 'object' || Object.keys(caps).some(function (k) { return names.indexOf(k) < 0; })) {
    fail('caps', 'unknown_field');
    caps = {};
  }
  names.forEach(function (name) {
    var input = { name: name };
    if (caps[name] !== undefined) input.cap_pt = caps[name];
    if (check('Categories', input, 'caps.' + name)) plan.categories.push(input);
  });
  return plan;
}

/* Accounts are written last: their presence is what marks setup as done. */
function writeFirstSetup_(book, plan, requestId) {
  var others = readRecords_(book, 'Accounts').filter(function (a) { return a.id.indexOf(requestId) < 0; });
  if (others.length) refuse_('setup', 'already_done');

  var existing = readRecords_(book, 'Categories').map(function (c) { return c.name; });
  plan.categories.forEach(function (input, i) {
    var id = requestId + '-c' + i;
    var mine = idPrefixes_().Categories + '_' + id;
    var taken = existing.indexOf(input.name) >= 0 &&
      !readRecords_(book, 'Categories').some(function (c) { return c.id === mine; });
    // "Bills" is the category paid bills and installments go to, so it cannot be removed.
    if (!taken) createInBook_(book, 'Categories', input, id, { system: input.name === 'Bills' });
  });
  plan.settings.forEach(function (s) { saveSettingInBook_(book, s.key, s.value); });
  var cardId = '';
  plan.accounts.forEach(function (a) {
    var saved = createInBook_(book, 'Accounts', a.input, requestId + '-' + a.key);
    if (a.key === 'card') cardId = saved.id;
  });
  if (plan.statement) {
    createInBook_(book, 'CardStatements', Object.assign({}, plan.statement, { account_id: cardId }),
      requestId + '-st');
  }
  return { done: true };
}
