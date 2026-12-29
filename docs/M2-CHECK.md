# M2 final check, 29 December

Done in the main chat with invented data. There is no separate reviewer: the Owner decides.

## Milestone target
"Balances equal transactions in all tests" (PRD 11): met. 86 tests, 84 pass, 0 fail, 2 marked "to do" (one-time-code gaps that belong to M5).

On the Owner's iPhone: setup, add, Undo, edit (amount and account), delete with Undo, balance correction and closing an account all behaved as expected.

## Screens
64 views at 375, 390, 768 and 1280 px, dark and light: no sideways scroll, no button or box under 44 px, no input text under 16 px, no text under 4.5:1 contrast, no page errors.

## Security rules
| Rule | Result | Proof |
|---|---|---|
| V3 text shown with textContent | pass | no innerHTML in `src`; a name holding HTML shows as text |
| V4 no eval or built HTML | pass | search of `src`; `<?!=` only includes our own files |
| V7 nothing from other sites | pass | search of `src` |
| B2 Owner check on the server | pass | tests fail if a public function lacks `ownerCall_` |
| I6 confirm delete and offer Undo | pass | tests and the Owner's phone |
| I5 log of add, edit, delete | pass | written by the store |

## Speed
With 5,000 entries: balances are summed in a few milliseconds and History opens in about 0.1 s on this test machine. Loading 5,000 rows from Google was NOT measured.

## Not met or not checked
1. Errors on Add and Edit entry show above the Save button, not next to the field (PRD 4). Setup shows them next to the field.
2. There is no Settings screen, so payday, salary, savings and budgets cannot be changed after setup, although setup says they can.
3. A closed account can be brought back only with the Undo shown right after closing.
4. Not tested with a screen reader or on a real 4G connection.
5. Not yet confirmed on the phone: the "not enough money" message, and refusal to close an account that holds money (both covered by tests).
6. The gaps in `docs/M1-SECURITY-CHECK.md` for sharing check, full restore and "delete all my data" are still open.

## Suggested for M3
Settings screen first (item 2), then item 1.
