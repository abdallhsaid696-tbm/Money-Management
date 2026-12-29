/**
 * The activity log (SECURITY I5, L1, L3): when, what kind of change and which
 * record. Never amounts, names, notes or message text. Rows older than 90 days
 * are removed. Call only while holding the lock.
 */
var LOG_DAYS_ = 90;

function writeLog_(book, action, tab, id) {
  try {
    var sheet = openTab_(book, 'Log');
    var now = new Date();
    writeRow_(sheet, tabColumns_().Log, sheet.getLastRow() + 1,
      { time: now.toISOString(), action: action, record_type: tab, record_id: id, result: 'ok' });
    trimLog_(sheet, new Date(now.getTime() - LOG_DAYS_ * 86400000).toISOString());
  } catch (e) {
    // The change is already saved, so the person must not be told it failed.
    console.error('log not written');
  }
}

/* Rows are in time order, so the old ones are at the top. */
function trimLog_(sheet, cutoff) {
  var count = sheet.getLastRow() - 1;
  if (count < 2) return;
  var times = sheet.getRange(2, 1, count, 1).getValues();
  var old = 0;
  while (old < count - 1 && String(times[old][0]) < cutoff) old++;
  if (old) sheet.deleteRows(2, old);
}
