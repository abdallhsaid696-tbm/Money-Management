# M3 plan: Home, cycle, budgets, bills, checklist, cards, installments, loans

Finished when: every reference number in PRD 5 matches in an automatic test (PRD 11), and the Owner has used Home on his iPhone with invented data.

The main chat does the work; the Owner reviews each step before it is pushed. Screens follow `design-pack` (read only). No new permission is expected; if one is needed, work stops and the Owner is asked.

| Step | What gets built | How it is proven |
|---|---|---|
| 1 | Settings screen: payday and monthly exceptions, usual salary and savings, categories and caps, zakat date. Errors on Add and Edit move next to their box | Tests and Owner's phone |
| 2 | Payday and cycle rules (PRD 3): Friday and Saturday move to Thursday, exceptions, cycle names | Tests, including the three dates in PRD 3 |
| 3 | The money rules of PRD 5, one function each | Tests with the design's sample data: every reference number, today 27 Dec 2026 |
| 4 | Bills: add, edit, pay, close | Tests and Owner's phone |
| 5 | Installments: add with chosen card and due day (G2), pay, progress | Tests and Owner's phone |
| 6 | Loans: list, part and full repayment, due dates, one record per loan (G4) | Tests and Owner's phone |
| 7 | Home: safe to spend with its breakdown, what is due, loans, budgets, Add buttons | Screenshots and Owner's phone |
| 8 | Payday checklist, ticking itself (G5, G10, G11) | Tests and Owner's phone |
| 9 | Final check, as in M2 step 8 | `docs/M3-CHECK.md` |

## Notes
- Money rules live in `src/server/core/` so Node can test them. Screens only show the results.
- Net worth needs prices. Until M5 fetches them, Settings in step 1 or Home in step 7 lets the Owner type them; an investment with no price is named on screen, never guessed.
- "Count of bank messages to check" on Home waits for M5.
- Selling investments, assets and goals are M4.

## Progress
- 29 Dec: the Owner approved the plan. Step 1 built: Settings screen, and errors beside their box on Add and Edit entry.
- Step 1 pushed; the Owner checked it on his iPhone.
- Step 2 built: `src/server/core/cycle.js`. A salary day after the 15th counts for the following month.
- Step 2 pushed.
- Step 3 built: `src/server/core/figures.js`; every PRD 5 reference number matches. Screens use it from step 7.
- Step 5 must also: subtract not-yet-billed installments from a card's free limit (Money screen and limit check), and record the month's installments when a statement is entered (DATA-MODEL).
- 29 Dec, Owner: card amount due counts payments since the last statement date, not "this cycle". PRD 5 updated.
- Step 4 built: bills in Settings, with Pay. A bill or installment can be paid once per cycle.
- 29 Dec, Owner asked for clearer Settings: it is now a short menu that opens one section at a time.
- Step 4 pushed; the Owner paid a bill on his iPhone.
- Step 5 built: installments on Money, free limit allows for them, and a statement records the month's installments. "Correct balance" on a card now asks for the bank's figure (DATA-MODEL).
- Step 5 pushed; the Owner checked it on his iPhone.
- Step 6 built: loans on Money with repayments, due dates, overdue marks and old loans that move no money.
- Step 6 pushed; the Owner checked it on his iPhone.
- Step 7 built: Home, and typed gold and currency prices in Settings. The app opens on Home.
- Step 7 pushed; the Owner checked it on his iPhone.
- Step 8 built: payday checklist on Home.
- Step 8 pushed; the Owner checked it. Step 9 done: `docs/M3-CHECK.md`. Waiting for the Owner to accept the milestone.
- 29 Dec: the Owner accepted milestone 3, with the gaps listed in `docs/M3-CHECK.md`.
