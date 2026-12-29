/**
 * Reads the bank messages the Owner's Shortcut emails to him (PRD 7.1). The
 * scope gmail.readonly changes nothing in the mail. Only the label MM-bank is
 * asked for, and only mail the Owner sent himself is accepted (SECURITY M2).
 * A message can only add a transaction or a row to review (M7). Its text is
 * never logged.
 *
 * Run setupMailReader once from the editor to start the run every 15 minutes.
 */
var MAIL_QUERY_ = 'label:MM-bank newer_than:7d';
var MAIL_PER_RUN_ = 50;
var MAIL_LONGEST_ = 1000;

function setupMailReader() {
  return report_(ownerCall_(function () {
    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (t.getHandlerFunction() === 'readBankMail') ScriptApp.deleteTrigger(t);
    });
    ScriptApp.newTrigger('readBankMail').timeBased().everyMinutes(15).create();
    return { scheduled: true };
  }));
}

/* The timer runs it; anyone else must pass the Owner check, as for monthlyBackup. */
function readBankMail(event) {
  if (!fromTimer_(event, 'readBankMail')) {
    return report_(ownerCall_(function () { return processMail_(); }));
  }
  try {
    return processMail_();
  } catch (e) {
    throw new Error('Money Manager mail reading failed');
  }
}

/* From the Owner's address, and either sent by his own account or proven by Google. */
function fromOwner_(message, owner) {
  var headers = {};
  (message.payload.headers || []).forEach(function (h) {
    var name = String(h.name).toLowerCase();
    if (!(name in headers)) headers[name] = String(h.value); // the first one is Google's
  });
  var from = /<([^<>]*)>\s*$/.exec(headers.from || '');
  if (String(from ? from[1] : headers.from || '').trim().toLowerCase() !== owner) return false;
  return (message.labelIds || []).indexOf('SENT') >= 0 ||
    /\bdmarc=pass\b/.test(headers['authentication-results'] || '');
}

function mailText_(payload) {
  function find(part, type) {
    if (part.mimeType === type && part.body && part.body.data) return part.body.data;
    var parts = part.parts || [];
    for (var i = 0; i < parts.length; i++) {
      var data = find(parts[i], type);
      if (data) return data;
    }
    return null;
  }
  var plain = find(payload, 'text/plain');
  var data = plain || find(payload, 'text/html');
  if (!data) return '';
  // Apps Script gives bytes; the raw API gives web-safe base64.
  var bytes = typeof data === 'string' ? Utilities.base64DecodeWebSafe(data) : data;
  var text = Utilities.newBlob(bytes).getDataAsString();
  if (!plain) text = text.replace(/<br\s*\/?>/gi, '\n').replace(/<[^<>]{0,200}>/g, ' ').replace(/&nbsp;/g, ' ');
  return text.replace(/\n\s*Sent from my iPhone\s*$/i, '').trim();
}

function sha256Hex_(text) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8)
    .map(function (b) { return ((b + 256) % 256 + 256).toString(16).slice(1); }).join('');
}

function processMail_() {
  var owner = String(PropertiesService.getScriptProperties().getProperty('OWNER_EMAIL') || '').trim().toLowerCase();
  var counts = { added: 0, review: 0, ignored: 0, codes: 0, refused: 0, repeats: 0 };
  var known = withLock_(function (book) {
    return readRecords_(book, 'Review').map(function (r) { return r.message_id; });
  });
  var list = Gmail.Users.Messages.list('me', { q: MAIL_QUERY_, maxResults: MAIL_PER_RUN_ }).messages || [];
  // Oldest first. The mail is fetched before the lock, so saves are not held up.
  var fetched = list.reverse().filter(function (m) { return known.indexOf(m.id) < 0; }).map(function (m) {
    return Gmail.Users.Messages.get('me', m.id, { format: 'full' });
  });
  var messages = [];
  fetched.forEach(function (message) {
    var text = fromOwner_(message, owner) ? mailText_(message.payload) : '';
    if (!text || text.length > MAIL_LONGEST_) { counts.refused++; return; }
    var summary = summariseMessage_(text, CODE_WORDS_, sha256Hex_);
    var read = readBankMessage_(text, summary.hasOtpWord);
    if (read.kind === 'code') { counts.codes++; return; } // never stored (D1)
    messages.push({ id: message.id, received: new Date(Number(message.internalDate)).toISOString(),
      text: text, fingerprint: summary.fingerprint, version: summary.fingerprintVersion, read: read });
  });
  if (messages.length) withLock_(function (book) { messages.forEach(function (m) { keep_(book, m, counts); }); });
  return counts;
}

/* One message: a transaction when everything is known, and always a row in Review. */
function keep_(book, message, counts) {
  var seen = readRecords_(book, 'Review');
  if (seen.some(function (r) { return r.fingerprint === message.fingerprint || r.message_id === message.id; })) {
    counts.repeats++;
    return;
  }
  var settings = {};
  readRecords_(book, 'Settings').forEach(function (s) { settings[s.key] = s.value; });
  var read = message.read;
  var verdict = judgeMessage_(read, { accounts: readRecords_(book, 'Accounts'), rules: readRecords_(book, 'Rules'),
    settings: settings, today: today_() });
  var guess = verdict.guess || { account_id: '', category_id: '' };
  var key = message.fingerprint.slice(0, 24);
  var transactionId = '';
  if (verdict.action === 'add') {
    try {
      transactionId = createInBook_(book, 'Transactions', { date: read.date, type: 'expense', amount_pt: read.amount_pt,
        from_account_id: guess.account_id, category_id: guess.category_id, title: read.shop.slice(0, 60) },
      'mail-' + key, { automatic: true, message_id: message.id }).id;
    } catch (e) {
      if (!e || !e.appNumber) throw e;
      verdict = { action: 'review', reason: 'refused' }; // for example, not enough money
    }
  }
  var now = new Date().toISOString();
  var pending = verdict.action === 'review';
  var sheet = openTab_(book, 'Review');
  writeRow_(sheet, tabColumns_().Review, sheet.getLastRow() + 1, {
    id: 'rv_' + key, request_id: 'mail-' + key, version: 1, created: now, updated: now,
    message_id: message.id, fingerprint: message.fingerprint, fingerprint_version: message.version,
    message_text: pending ? message.text : '', // kept only while it waits for the Owner (D4)
    received: message.received, reason: verdict.reason,
    status: pending ? 'pending' : transactionId ? 'automatic' : 'ignored', decided_at: pending ? '' : now,
    guess_amount_pt: read.amount_pt || '', guess_shop: read.shop.slice(0, 60), guess_date: read.date,
    guess_last4: read.last4, guess_account_id: guess.account_id, guess_category_id: guess.category_id,
    transaction_id: transactionId
  });
  counts[pending ? 'review' : transactionId ? 'added' : 'ignored']++;
}
