/**
 * The daily reminder email. It goes only to the Owner's own address, from his
 * own account (scope script.send_mail, which cannot read any mail).
 *
 * Run setupReminders once from the editor to start the daily run.
 */
function setupReminders() {
  return report_(ownerCall_(function () {
    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (t.getHandlerFunction() === 'dailyReminder') ScriptApp.deleteTrigger(t);
    });
    ScriptApp.newTrigger('dailyReminder').timeBased().everyDays(1).atHour(9).create();
    return { scheduled: true };
  }));
}

/* The timer runs it; anyone else must pass the Owner check, as for monthlyBackup. */
function dailyReminder(event) {
  if (!fromTimer_(event, 'dailyReminder')) {
    return report_(ownerCall_(function () { return sendReminder_(); }));
  }
  try {
    return sendReminder_();
  } catch (e) {
    throw new Error('Money Manager reminder failed');
  }
}

function sendReminder_() {
  var data = withLock_(function (book) {
    var read = readData_(book);
    read.Settings = {};
    readRecords_(book, 'Settings').forEach(function (s) { read.Settings[s.key] = s.value; });
    read.Review = readRecords_(book, 'Review');
    return read;
  });
  var today = today_();
  var items = dueSoon_(data, today);
  var mail = reminderMail_(items, today, tidyMail_(data.Review, today));
  if (mail) {
    MailApp.sendEmail({ to: PropertiesService.getScriptProperties().getProperty('OWNER_EMAIL'),
      subject: mail.subject, body: mail.body });
  }
  return { sent: !!mail, items: items.length };
}
