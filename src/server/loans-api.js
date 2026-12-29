/*
 * A loan that already existed: no money moves, so there is no transaction.
 * New lending and borrowing go through the Add screen (entry-api).
 */
function apiAddLoan(request) {
  return ownerCall_(function () {
    var r = only_(request, ['requestId', 'person_name', 'direction', 'amount_pt', 'due_date']);
    checkRequest_('Loans', r.requestId);
    if (!Number.isInteger(r.amount_pt) || r.amount_pt <= 0 || r.amount_pt > MAX_PT_) refuse_('amount_pt', 'range');
    return withLock_(function (book) {
      var loanId = idPrefixes_().Loans + '_' + r.requestId;
      var saved = readRecords_(book, 'Loans').filter(function (l) { return l.id === loanId; })[0];
      if (saved) return forPage_(saved); // a retry

      var links = readLinks_(book);
      var name = typeof r.person_name === 'string' ? r.person_name.trim() : '';
      var person = readRecords_(book, 'People').filter(function (p) {
        return p.closed !== true && p.name.toLowerCase() === name.toLowerCase();
      })[0];
      var personId = person ? person.id : idPrefixes_().People + '_' + r.requestId;
      if (!person) links.people[personId] = checked_('People', { name: name }, links);
      var input = { person_id: personId, direction: r.direction, opening_pt: r.amount_pt };
      if (r.due_date) input.due_date = r.due_date;
      checked_('Loans', input, links); // everything is valid before anything is written
      if (!person) createInBook_(book, 'People', { name: name }, r.requestId);
      return forPage_(createInBook_(book, 'Loans', input, r.requestId));
    });
  });
}
