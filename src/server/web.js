/**
 * The web page. Only the Owner is sent the screens; anyone else gets a number.
 * The template includes only our own static files, never stored data (V4).
 */
function doGet() {
  var reply = ownerCall_(function () { return true; });
  if (!reply.ok) {
    return HtmlService.createHtmlOutput('<p>Not available (error ' + Number(reply.error) + ')</p>')
      .setTitle('Money Manager');
  }
  return HtmlService.createTemplateFromFile('client/index').evaluate()
    .setTitle('Money Manager')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .addMetaTag('apple-mobile-web-app-capable', 'yes');
}

function include_(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}
