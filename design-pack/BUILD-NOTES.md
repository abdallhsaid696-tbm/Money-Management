# Build notes

## Look
Font: IBM Plex Sans (400, 500, 600, 700).

| Token | Dark | Light |
|---|---|---|
| background | #0F172A | #F1F5F9 |
| card | #192134 | #FFFFFF |
| sunk (inputs, tracks) | #101A34 | #E8EEF7 |
| text | #FFFFFF | #0F172A |
| muted text | #A8B5C9 | #475569 |
| main button (white text) | #2563EB | #1D4ED8 |
| selected tint | #1E3A6E | #DBEAFE |
| button outline | #64748B | #64748B |
| good / warning / bad | #34D399 / #FBBF24 / #FCA5A5 | #047857 / #92400E / #B91C1C |

Buttons: solid blue = main action. Outlined = second action. Tint plus tick or bold = selected.
Red outline, then solid red = delete. Color is never the only signal.
iPhone: tap targets 44px or more, inputs 16px, safe-area padding top and bottom.

## Money rules
- **Payday:** the 25th; if it is a Friday or Saturday, the Thursday before. Settings can override a month.
- **Cycle:** payday to the day before the next payday, named after the month it pays for.
- **Available to spend** = cash + debit − unpaid bills and installments − card amount due now
  − your loans due before next payday.
- **Safe per day** = available ÷ days until payday (0 if available is negative).
- **Card amount due now** = last statement − payments this cycle, never more than the card balance.
- **Spending** = expenses only (including paid bills and monthly installments).
  Transfers, card payments, savings, investing and lending are not spending.
- **Total owed** = card balances + remaining installments + what you owe people.
- **Net worth** = cash, debit and savings + investments + assets + owed to you − total owed.
- **Investment cost** on selling drops in proportion to the quantity sold.

## Data (one Google Sheet tab each)
| Tab | Columns |
|---|---|
| Transactions | id, date, type (income, expense, transfer, buy, sell, lend, borrow, repayments), amount, from, to, category, title, person, due, asset, quantity, bill id, installment id, automatic |
| Accounts | id, name, kind (cash, debit, savings, credit), last 4, opening balance, limit, due day, statement |
| Categories | name, budget cap |
| Bills | id, name, amount, due day |
| Installments | id, item, card, monthly, months, paid before |
| Assets | name, value |
| Goals | name, target |
| Rules | shop, category |
| Prices | date, 24K, 21K, 18K, USD, EUR, source |
| Settings | salary day, payday exceptions, zakat date, last backup |

Balances are never typed into a cell: they are opening balance plus transactions.
Check the prototype code for exact field names before building.

## Suggested build order in Apps Script (free)
1. Sheet tabs, then add, edit and delete for transactions.
2. Home numbers and the payday cycle.
3. Cards, bills, installments, loans.
4. Wealth and insights.
5. Bank messages. An iPhone web app cannot read SMS itself; an iPhone Shortcuts automation
   that sends the bank's message to your script is one route to test.
6. Daily price fetch (pick a source first) and monthly backup.

## Differs from the original brief
- The Wealth screen now shows a slideshow of your own wealth instead of the market price list.
  Gold, USD and EUR prices are still used in the calculations, but are no longer listed there.
- The demo data is invented; no real balances are in it.
