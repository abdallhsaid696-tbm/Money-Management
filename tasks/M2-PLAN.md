# M2 plan: add, edit, delete, history, accounts, setup

Finished when: balances equal transactions in all tests (PRD 11), and the Owner has added, edited and deleted entries on his iPhone with invented data.

The main chat does the work; the Owner reviews each step before it is pushed. Screens follow `design-pack` (read only). No new permission is expected; if one is needed, work stops and the Owner is asked.

| Step | What gets built | How it is proven |
|---|---|---|
| 1 | Balances calculated from transactions, and the PRD 4 limits (no negative cash, card limit, not more than owed or held). Saves, edits, deletes and restores are refused when they would break them. An account closes only at zero; a record in use is not removed | Node tests, including "balances equal transactions" over many invented entries |
| 2 | The server functions the screens call: load, save, edit, delete, undo. Each goes through the Owner check | Node tests; the public list is updated |
| 3 | The page frame: colours, bottom bar, dark and light, text shown with `textContent` only | Screenshots here; Owner checks banner and bottom edge on his iPhone before more screens |
| 4 | Setup: accounts, payday, budgets. Starts empty (G1, G3, G9) | Screenshots; Owner runs it in the test Sheet |
| 5 | Add screen: expense, income, refund, transfer, invest, lend, borrow | Tests and Owner's phone |
| 6 | History: search, filters, edit (including the account, G12), delete with confirmation and Undo (I6, G8) | Tests and Owner's phone |
| 7 | Money screen: add, edit, correct balance, close account (G6) | Tests and Owner's phone |
| 8 | Check at 375, 390, 768 and 1280 px, dark and light; security rules V3, V4, V7, B2, I6 | Screenshots and a written check |

Home, bills, installments, cards and loans lists are M3.

## Owner decisions, 29 Dec
1. Font: the phone's own font. No download.
2. A refund button is added to the Add screen.

## Progress, 29 Dec
- Steps 1 to 3 done and pushed. The Owner checked step 3 on his iPhone: it loads and saves; no banner covers the page.
- Step 4 done and pushed. The Owner completed setup with invented numbers and the Money screen showed them.
- Step 5 done and pushed. The Owner saved an entry and undid it on his iPhone.
- Steps 6 and 7 done and pushed; the Owner checked both on his iPhone.
- Step 8 done: `docs/M2-CHECK.md`. Waiting for the Owner to accept the milestone.
- 29 Dec: the Owner accepted milestone 2, with the gaps listed in `docs/M2-CHECK.md`.
