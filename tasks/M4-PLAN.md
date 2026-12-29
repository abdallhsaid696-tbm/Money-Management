# M4 plan: Wealth and Insights

Finished when: totals on Wealth and Insights match Home everywhere (PRD 11), and the Owner has used both on his iPhone with invented data.

The main chat does the work; the Owner reviews each step before it is pushed. Screens follow `design-pack` (read only). No new permission and no outside chart library; if either is ever needed, work stops and the Owner is asked.

| Step | What gets built | How it is proven |
|---|---|---|
| 1 | The two M3 gaps: a bill already paid elsewhere can be marked as paid; a wrong card statement can be deleted | Tests and Owner's phone. Needs one new tab, BillSkips: back up first, then run setupSheet once |
| 2 | Wealth: the summary slides and the lists, using the same figures as Home; date of the prices and a warning when old | Tests that the totals equal Home's |
| 3 | Gold, currency and stocks: add what you already own, buy, sell, withdraw, stock value, edit | Tests (cost goes down in proportion) and Owner's phone |
| 4 | Assets and goals | Tests and Owner's phone |
| 5 | Insights, Overview and Spending: compared with the same number of days last cycle, by category, trend, tap to see entries | Tests with invented history |
| 6 | Insights, Wealth: net worth over time, what it is made of, gains and losses | Tests; a month with no data is shown as missing, never guessed |
| 7 | Final check | `docs/M4-CHECK.md` |

## Notes
- Every total comes from `moneyFigures_` or a function beside it. No screen adds up money itself.
- Past net worth needs past prices. Only prices typed or fetched from now on exist.
- Before any real data: the sharing check, a full restore and "delete all my data" must be done (`docs/M1-SECURITY-CHECK.md`). They are not part of M4.

## Progress
- 29 Dec: the Owner approved the plan. Step 1 built. A new tab replaced the planned new column, so no existing tab changes.
- Step 1 pushed; the Owner backed up, ran setupSheet and checked both buttons.
- Step 2 built: the Wealth screen. Prices older than 7 days are flagged.
- Step 2 pushed; the Owner checked it on his iPhone.
- Step 3 built: add what you own, buy, sell, withdraw and stock values. Stocks count at cost until a value is typed, then money added or withdrawn afterwards moves that value.
- Step 3 pushed; the Owner checked it on his iPhone.
- Step 4 built: assets and goals on Wealth.
- Step 4 pushed; the Owner checked it on his iPhone.
- Step 5 built: Insights Overview and Spending, up to six cycles. Caps shown are today's, also for earlier cycles.
- Step 5 pushed; the Owner checked it on his iPhone.
- Step 6 built: Insights Wealth. Past net worth counts each thing from the day it was added; a point with a missing price or value shows as not known.
- Step 6 pushed; the Owner checked it. Step 7 done: `docs/M4-CHECK.md`. Waiting for the Owner to accept the milestone.
- 29 Dec: the Owner accepted milestone 4, with the limits listed in `docs/M4-CHECK.md`.
