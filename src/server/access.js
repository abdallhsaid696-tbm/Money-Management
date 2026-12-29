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
    return failureReply_(e); // the error text is never sent or printed
  }
}
