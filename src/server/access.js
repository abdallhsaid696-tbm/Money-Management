/**
 * Every function the page can call is one line of the form
 *   function saveSomething(input) { return ownerCall_(function () { ... }); }
 * so the Owner check runs before anything else (SECURITY B2).
 * tests/access.test.js fails if a public function does not do this.
 */
function ownerCall_(work) {
  var allowed = false;
  try {
    allowed = sameOwner_(
      Session.getActiveUser().getEmail(),
      PropertiesService.getScriptProperties().getProperty('OWNER_EMAIL'));
  } catch (e) {
    allowed = false; // cannot identify: refuse
  }
  if (!allowed) return { ok: false, error: ERRORS_.NOT_OWNER };
  try {
    return { ok: true, data: work() };
  } catch (e) {
    var reply = failureReply_(e); // the error text is never sent or printed
    if (reply.error === ERRORS_.UNEXPECTED) console.error('error ' + reply.error + ' ' + errorPlace_(e));
    return reply;
  }
}

/* Where it happened: only lines that name a file and line number, never the message (L1, L2). */
function errorPlace_(error) {
  return String(error && error.stack).split('\n')
    .filter(function (line) { return /^\s+at [\w.$<> ]*\(?[\w./-]+:\d+:\d+\)?$/.test(line); })
    .slice(0, 3).join(' | ').replace(/\s+/g, ' ');
}
