/*
 * The PIN lock. With a PIN set, every function that reads or changes data for
 * the page answers "locked" unless it comes through apiRun with a session that
 * a right PIN opened. So no data reaches the phone before the PIN.
 *
 * It locks the app only: the Sheet itself opens with the Google account.
 * A forgotten PIN is removed by deleting PIN_HASH in Project Settings, Script
 * properties. There is on purpose no function for that: the page could call it.
 */
var PIN_TRIES_ = 5;
var PIN_WAIT_MS_ = 2 * 60 * 1000;
var SESSION_SECONDS_ = 30 * 60; // renewed by each call
var UNLOCKED_ = false; // for this one run only

/* What the page may ask for through apiRun. */
function pageFunctions_() {
  return {
    apiLoad: apiLoad, apiSave: apiSave, apiRemove: apiRemove, apiRestore: apiRestore, apiSaveSetting: apiSaveSetting,
    apiCorrectBalance: apiCorrectBalance, apiSetup: apiSetup, apiAddEntry: apiAddEntry, apiPayBill: apiPayBill,
    apiPayInstallment: apiPayInstallment, apiAddLoan: apiAddLoan, apiSavePrices: apiSavePrices,
    apiDeleteAll: apiDeleteAll, apiCheckSharing: apiCheckSharing, apiFetchPrices: apiFetchPrices,
    apiConfirmReview: apiConfirmReview, apiDeleteHolding: apiDeleteHolding, apiIgnoreReview: apiIgnoreReview, apiExport: apiExport
  };
}

/* ownerCall_ for a function that touches data for the page. */
function pageCall_(work) {
  return ownerCall_(function () {
    if (!UNLOCKED_ && pinProperties_().getProperty('PIN_HASH')) throw appError_(ERRORS_.LOCKED);
    return work();
  });
}

function pinProperties_() { return PropertiesService.getScriptProperties(); }

function pinHash_(salt, text) {
  return Utilities.base64Encode(Utilities.computeHmacSha256Signature(text, salt));
}

/* The key changes with the salt, so a new PIN ends every session. */
function sessionKey_(token) {
  return 'session_' + pinHash_(pinProperties_().getProperty('PIN_SALT') || '-', String(token));
}

function newSession_() {
  var token = Utilities.getUuid() + Utilities.getUuid();
  CacheService.getScriptCache().put(sessionKey_(token), '1', SESSION_SECONDS_);
  return token;
}

function sessionOk_(token) {
  if (typeof token !== 'string' || !token) return false;
  var cache = CacheService.getScriptCache(), key = sessionKey_(token);
  if (cache.get(key) !== '1') return false;
  cache.put(key, '1', SESSION_SECONDS_);
  return true;
}

/* One guess at a time, and a wait after too many. Throws unless the PIN is right. */
function checkPin_(pin) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw appError_(ERRORS_.BUSY);
  try {
    var props = pinProperties_();
    var fails = JSON.parse(props.getProperty('PIN_FAILS') || '{"count":0,"until":0}');
    if (fails.until > Date.now()) refuse_('pin', 'wait');
    if (pinHash_(props.getProperty('PIN_SALT'), String(pin)) === props.getProperty('PIN_HASH')) {
      props.deleteProperty('PIN_FAILS');
      return;
    }
    var count = fails.count + 1;
    var wait = count >= PIN_TRIES_;
    props.setProperty('PIN_FAILS', JSON.stringify({ count: wait ? 0 : count, until: wait ? Date.now() + PIN_WAIT_MS_ : 0 }));
    refuse_('pin', wait ? 'wait' : 'left' + (PIN_TRIES_ - count));
  } finally {
    lock.releaseLock();
  }
}

function apiLockState() {
  return ownerCall_(function () { return { locked: !!pinProperties_().getProperty('PIN_HASH') }; });
}

function apiUnlock(request) {
  return ownerCall_(function () {
    var r = only_(request, ['pin']);
    checkPin_(r.pin);
    // The figures come in the same reply, which saves the phone a second wait.
    return { token: newSession_(), data: withLock_(loadAll_) };
  });
}

/* Sets, changes or (with an empty pin) removes the PIN. A set PIN is asked for again. */
function apiSetPin(request) {
  return ownerCall_(function () {
    var r = only_(request, ['pin', 'current']);
    var props = pinProperties_();
    if (r.pin !== '' && !/^\d{6}$/.test(r.pin)) refuse_('pin', 'six_digits');
    if (props.getProperty('PIN_HASH')) checkPin_(r.current);
    if (r.pin === '') {
      props.deleteProperty('PIN_HASH');
      props.deleteProperty('PIN_SALT');
      return { locked: false, token: '' };
    }
    var salt = Utilities.getUuid();
    props.setProperty('PIN_SALT', salt);
    props.setProperty('PIN_HASH', pinHash_(salt, r.pin));
    props.deleteProperty('PIN_FAILS');
    return { locked: true, token: newSession_() };
  });
}

/* Ends a session when the app locks itself. */
function apiLock(token) {
  return ownerCall_(function () {
    if (typeof token === 'string' && token) CacheService.getScriptCache().remove(sessionKey_(token));
    return { locked: true };
  });
}

/* Every other call of the page. */
function apiRun(token, name, request) {
  var gate = ownerCall_(function () {
    var list = pageFunctions_();
    if (!Object.prototype.hasOwnProperty.call(list, name)) refuse_('name', 'not_allowed');
    UNLOCKED_ = sessionOk_(token);
    return true;
  });
  return gate.ok ? pageFunctions_()[name](request === null ? undefined : request) : gate;
}
