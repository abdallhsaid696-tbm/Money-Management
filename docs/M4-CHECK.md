# M4 final check, 29 December

Done in the main chat with invented data. There is no separate reviewer: the Owner decides.

## Milestone target
"Totals match Home everywhere" (PRD 11): met. A test adds up the Wealth totals against Home's net worth with the design's sample data, and Insights uses the same figures. 113 tests, 111 pass, 0 fail, 2 marked "to do" (one-time-code gaps that belong to M5).

On the Owner's iPhone, with invented data: the two M3 fixes, Wealth, buying and selling, assets, goals and all three Insights views behaved as expected. The backup ran before the new BillSkips tab was added.

## Screens
336 views at 375, 390, 768 and 1280 px, dark and light: no sideways scroll, no button or box under 44 px, no input text under 16 px, no text under 4.5:1 contrast, no page errors.

## Security
- No `innerHTML`, `eval` or built HTML; nothing loaded from other sites.
- The manifest is unchanged since M1: no new permission.

## Speed
With 5,000 entries all figures take about 40 ms on this test machine. Every load sends the whole history to the phone (about 640 KB at 5,000 entries). Reading from Google and the 4 second target on 4G (PRD 10) were NOT measured.

## Limits to know
1. Past net worth uses today's asset values; the app keeps no history of them.
2. Past net worth counts each thing from the day it was added, so adding one late looks like a jump.
3. Earlier cycles are compared with today's budget limits.
4. A holding cannot be deleted; once all of it is sold or set to 0 it leaves the lists.
5. Not tested with a screen reader.
6. Still open from before: sharing check, full restore, "delete all my data" (`M1-SECURITY-CHECK.md`); reopening a closed account later.

## Next: M5
Prices, bank messages, review and reminders. It will need new permissions (reading mail, and calling price websites). Each is asked for before it is added.
