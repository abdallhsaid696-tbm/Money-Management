# M3 final check, 29 December

Done in the main chat with invented data. There is no separate reviewer: the Owner decides.

## Milestone target
"All reference numbers in section 5 match" (PRD 11): met, using the design's sample data, today 27 December 2026. 105 tests, 103 pass, 0 fail, 2 marked "to do" (one-time-code gaps that belong to M5).

On the Owner's iPhone, with invented data: Settings, bills, installments, loans, Home, paying from Home and the payday checklist behaved as expected.

## Screens
232 views at 375, 390, 768 and 1280 px, dark and light: no sideways scroll, no button or box under 44 px, no input text under 16 px, no text under 4.5:1 contrast, no page errors.

## Security
- No `innerHTML`, `eval` or built HTML; nothing loaded from other sites.
- Every new server function checks the Owner first (tests fail otherwise). The list is in `SECURITY-REVIEW.md`.
- No new permission.

## Speed
With 5,000 entries the money figures take about 20 ms on this test machine. Reading them from Google, and the 4 second target for Home on 4G (PRD 10), were NOT measured.

## Not met or not checked
1. A bill already paid before it was added cannot be marked as paid without recording a payment, which lowers a balance. Installments do not have this problem: they can start next cycle.
2. A card statement typed wrongly cannot be deleted; a newer one replaces it. Installments it recorded must be deleted in History.
3. Only loans with a due date before payday are taken off "safe to spend" (as PRD 5 says).
4. Settings has no shop rules (M5), export, backup button or "setup again".
5. Not tested with a screen reader.
6. Still open from before: sharing check, full restore, "delete all my data" (`M1-SECURITY-CHECK.md`); reopening a closed account later (`M2-CHECK.md`).

## Suggested first in M4
Items 1 and 2.
