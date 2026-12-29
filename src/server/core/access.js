/**
 * Who may call the app, and the only error replies the page ever gets
 * (SECURITY B2, L1, L2). Pure functions only, see redact.js.
 */
var ERRORS_ = {
  NOT_OWNER: 101, // not the Owner, or the user cannot be identified
  REFUSED: 102, // a value failed the checks
  BUSY: 103, // another save is running
  OLD_COPY: 104, // the record changed since it was read
  LOCKED: 105, // a PIN is set and was not given
  UNEXPECTED: 199
};

/** True only when both addresses are present and equal. */
function sameOwner_(activeEmail, ownerEmail) {
  if (typeof activeEmail !== 'string' || typeof ownerEmail !== 'string') return false;
  var active = activeEmail.trim().toLowerCase();
  return active !== '' && active === ownerEmail.trim().toLowerCase();
}

/** An error the page may be told about. fields: [{ field, code }] from the checks. */
function appError_(number, fields) {
  var error = new Error('app error ' + number);
  error.appNumber = number;
  error.fields = fields;
  return error;
}

/** Turns anything thrown into a reply that carries a number and nothing private. */
function failureReply_(error) {
  var number = error && error.appNumber;
  var known = Object.keys(ERRORS_).some(function (k) { return ERRORS_[k] === number; });
  if (!known) return { ok: false, error: ERRORS_.UNEXPECTED };
  var reply = { ok: false, error: number };
  if (number === ERRORS_.REFUSED && Array.isArray(error.fields)) {
    reply.fields = error.fields.map(function (f) { return { field: String(f.field), code: String(f.code) }; });
  }
  return reply;
}

if (typeof module !== 'undefined') { module.exports = { ERRORS_, sameOwner_, appError_, failureReply_ }; }
