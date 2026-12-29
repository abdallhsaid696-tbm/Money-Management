/**
 * "To review" (PRD 6.3): bank messages the app would not add by itself. The
 * Owner confirms or ignores each one, and its text is then deleted (D4).
 */
var REVIEW_TYPES_ = ['expense', 'income', 'refund', 'transfer'];

/* The waiting messages, newest first, each read again from its text. */
function reviewList_(book) {
  return readRecords_(book, 'Review').filter(function (r) { return r.status === 'pending'; })
    .sort(function (a, b) { return String(b.received).localeCompare(String(a.received)); })
    .map(function (r) {
      var read = readBankMessage_(r.message_text, false);
      return { id: r.id, version: r.version, received: r.received, reason: r.reason, text: r.message_text,
        kind: read.kind, currency: read.currency, amount_pt: r.guess_amount_pt, shop: r.guess_shop,
        date: r.guess_date, last4: r.guess_last4, account_id: r.guess_account_id, category_id: r.guess_category_id };
    });
}

function findReview_(book, id) {
  var row = readRecords_(book, 'Review').filter(function (r) { return r.id === id; })[0];
  if (!row) refuse_('id', 'missing');
  return row;
}

/* The text goes as soon as there is a decision; the fingerprint stays. */
function decide_(book, row, status, transactionId) {
  var now = new Date().toISOString();
  writeRow_(openTab_(book, 'Review'), tabColumns_().Review, row.row_, Object.assign({}, row, {
    status: status, message_text: '', decided_at: now, updated: now, version: row.version + 1,
    transaction_id: transactionId
  }));
  writeLog_(book, 'change', 'Review', row.id);
}

function apiConfirmReview(request) {
  return ownerCall_(function () {
    var r = only_(request, ['id', 'version', 'requestId', 'type', 'amount_pt', 'date', 'from_account_id',
      'to_account_id', 'category_id', 'title', 'is_salary', 'remember_shop', 'remember_card']);
    checkRequest_('Transactions', r.requestId);
    if (REVIEW_TYPES_.indexOf(r.type) < 0) refuse_('type', 'not_allowed');
    return withLock_(function (book) {
      var row = findReview_(book, r.id);
      if (row.status !== 'pending') {
        if (row.transaction_id === 'tx_' + r.requestId) return { id: row.transaction_id, version: 1 }; // a retry
        throw appError_(ERRORS_.OLD_COPY);
      }
      if (row.version !== r.version) throw appError_(ERRORS_.OLD_COPY);
      var input = { date: r.date, type: r.type, amount_pt: r.amount_pt };
      ['from_account_id', 'to_account_id', 'category_id', 'title', 'is_salary'].forEach(function (k) {
        if (r[k]) input[k] = r[k];
      });
      var saved = createInBook_(book, 'Transactions', input, r.requestId, { automatic: true, message_id: row.message_id });
      decide_(book, row, 'confirmed', saved.id);
      if (r.remember_shop === true && r.type === 'expense') rememberShop_(book, row.guess_shop, r.category_id, r.requestId);
      if (r.remember_card === true && row.guess_last4) {
        var card = r.type === 'refund' ? r.to_account_id : r.from_account_id;
        var account = readRecords_(book, 'Accounts').filter(function (a) { return a.id === card; })[0];
        if (account && account.last4 !== row.guess_last4) {
          writeServerSettings_(book, [['alias_' + row.guess_last4, account.id]]);
        }
      }
      return { id: saved.id, version: saved.version };
    });
  });
}

/* A shop name the checks refuse is simply not remembered; the entry is already saved. */
function rememberShop_(book, shop, categoryId, requestId) {
  var name = String(shop || '').trim();
  if (!name || !categoryId) return;
  var old = readRecords_(book, 'Rules').filter(function (x) {
    return String(x.shop_text).toLowerCase() === name.toLowerCase();
  })[0];
  if (old) {
    writeRow_(openTab_(book, 'Rules'), tabColumns_().Rules, old.row_, Object.assign({}, old,
      { category_id: categoryId, version: old.version + 1, updated: new Date().toISOString() }));
    return;
  }
  try {
    createInBook_(book, 'Rules', { shop_text: name, category_id: categoryId }, requestId);
  } catch (e) {
    if (!e || !e.appNumber) throw e;
  }
}

function apiIgnoreReview(request) {
  return ownerCall_(function () {
    var r = only_(request, ['id', 'version']);
    return withLock_(function (book) {
      var row = findReview_(book, r.id);
      if (row.status !== 'pending') return { id: row.id }; // a repeated request
      if (row.version !== r.version) throw appError_(ERRORS_.OLD_COPY);
      decide_(book, row, 'ignored', '');
      return { id: row.id };
    });
  });
}
