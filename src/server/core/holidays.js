/*
 * Reads Google's public calendar of Egyptian holidays. Pure, see redact.js.
 * The file is text from outside (SECURITY P5): only dates and a short plain
 * name are taken from it. Observances that are not days off are left out.
 */
function parseHolidays_(text, from, to) {
  var found = Object.create(null);
  String(text || '').replace(/\r?\n[ \t]/g, '').split('BEGIN:VEVENT').slice(1, 2000).forEach(function (event) {
    var start = /\nDTSTART;VALUE=DATE:(\d{4})(\d{2})(\d{2})/.exec(event);
    if (!start || /\nDESCRIPTION:Observance/i.test(event)) return;
    var end = /\nDTEND;VALUE=DATE:(\d{4})(\d{2})(\d{2})/.exec(event);
    var title = /\nSUMMARY:([^\r\n]*)/.exec(event);
    var name = (title ? title[1] : 'Holiday').replace(/\\(.)/g, '$1').replace(/[\u0000-\u001F\u007F]/g, ' ')
      .trim().slice(0, 60) || 'Holiday';
    var first = dayNumber_(start[1] + '-' + start[2] + '-' + start[3]);
    var after = end ? dayNumber_(end[1] + '-' + end[2] + '-' + end[3]) : first + 1;
    for (var day = first; day < Math.min(Math.max(after, first + 1), first + 10); day++) {
      var date = dayText_(day);
      if (date >= from && date <= to && !found[date]) found[date] = name;
    }
  });
  return Object.keys(found).sort().map(function (date) { return { date: date, name: found[date] }; });
}
