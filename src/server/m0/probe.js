// Throwaway M0 probe. Deleted in T-022.
// Pasted into the Apps Script editor as m0_probe.gs.
// The page may call m0Ping() only. Everything else except doGet ends with "_".
// Error numbers: 101 page refused, 102 call refused, 103 page could not be built.

function doGet() {
  if (!isOwner_()) {
    return HtmlService.createHtmlOutput('<p>Not available (error 101)</p>');
  }
  try {
    var page = HtmlService.createHtmlOutputFromFile('client/m0/probe').setTitle('M0 probe');
    addMetaTags_(page);
    return page;
  } catch (e) {
    console.error('M0 probe error 103');
    return HtmlService.createHtmlOutput('<p>Not available (error 103)</p>');
  }
}

function m0Ping() {
  if (!isOwner_()) {
    throw new Error('Not available (error 102)');
  }
  var result = {
    ok: true,
    who: 'owner',
    when: new Date().toISOString(),
    meta: { viewport: false, appleCapable: false }
  };
  // The meta check is extra: its failure must never hide the access answer.
  try {
    result.meta = addMetaTags_(HtmlService.createHtmlOutput(''));
  } catch (e) {
    // Keep the fallback set above.
  }
  return result;
}

// Refuses unless both addresses are present and equal. Any failure refuses.
function isOwner_() {
  try {
    var user = normaliseAddress_(Session.getActiveUser().getEmail());
    var owner = normaliseAddress_(PropertiesService.getScriptProperties().getProperty('OWNER_EMAIL'));
    return user !== '' && owner !== '' && user === owner;
  } catch (e) {
    return false;
  }
}

function normaliseAddress_(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

// Each tag is tried on its own, so a refused one cannot break the page.
function addMetaTags_(output) {
  var accepted = { viewport: false, appleCapable: false };
  try {
    output.addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
    accepted.viewport = true;
  } catch (e) {
    accepted.viewport = false;
  }
  try {
    output.addMetaTag('apple-mobile-web-app-capable', 'yes');
    accepted.appleCapable = true;
  } catch (e) {
    accepted.appleCapable = false;
  }
  return accepted;
}
