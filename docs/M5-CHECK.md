# M5 final check, 29 December

Done in the main chat with invented data. There is no separate reviewer: the Owner decides.

## Milestone target
"Unknown messages always reach review; no duplicates" (PRD 11): met in tests. 134 tests, 134 pass, 0 fail; the two code-message gaps from M0 are closed.

The check found two gaps, fixed here:
1. A payment written without a currency word was ignored. Any sign of a payment now goes to review.
2. The review limit had no screen. It is in Settings, Shops.

## Checked by the Owner on his phone or Sheet
Full delete and restore; sharing warning; daily dollar, euro and gold prices matching his shop; reminder email; an invented message waiting for review, not added twice, then added by itself once the shop was remembered; hide amounts and hide again after 6 minutes; backup before adding a tab; export with Arabic.

## Screens
Layout checks at phone and desktop widths, dark and light, including the new screens: no sideways scroll, no small buttons or inputs, no low contrast, no page errors.

## Security
- No `innerHTML`, `eval`, `doPost` or framing setting. Logs hold error numbers, counts and record ids.
- Permissions, each approved by the Owner: own email address, this Sheet, files the app creates, sharing settings of Drive files, one outside address (`api.gramaty.app`), send mail, read mail, timers.
- Outside calls: the gold price request only. It carries nothing about the Owner.

## Not proven
1. **No real bank message has gone through the Shortcut.** The wording follows screenshots; a card purchase from HSBC was never seen, so it will go to review.
2. The daily price, reminder and mail timers were started by hand; a run by Google's timer has not been watched. `setupDailyPrices` was asked for but its log was not seen.
3. A second Google account being refused was last checked in M0.

## Limits to know
1. The app can read **all** mail in the main account (A2 not followed, Owner's choice). It asks only for `MM-bank`.
2. It cannot delete mail. D4 depends on the Owner deleting the message emails, also in Sent, after the Friday reminder.
3. A message containing a code word is dropped without a trace, even inside a shop name such as "BARCODE".
4. Two messages with exactly the same text count as one.
5. Messages over 1,000 characters, or older than 7 days when first read, are skipped.
6. A message still waiting keeps its text until decided.
7. A changed column in an existing tab is refused; there is no migration yet.
8. The export holds entries and accounts only.
9. The sharing check is monthly or by hand. Screen reader and speed on 4G not tested.

## Next: M6, release
Release checklist (SECURITY 13), set up the Shortcut for both banks, one week of use with test data, then a clean start.
