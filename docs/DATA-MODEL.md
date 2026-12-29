# Data model (schema version 1)

One Google Sheet, one tab per table, first row holds the column names. PRD 8 is the base; SECURITY wins over PRD, PRD over the design.

## Rules for every tab

| Topic | Rule |
|---|---|
| Money | Whole piastres, columns end in `_pt`. 0 to 10,000,000,000 (SECURITY V2) |
| Quantities and exchange rates | Whole ten-thousandths, columns end in `_e4` (1.5 g is stored as 15000) |
| Ids | Short prefix plus random letters and digits. Never reused, never a row number |
| Dates | Text `YYYY-MM-DD` (Cairo). Times: ISO text in UTC |
| Cycle | Text `YYYY-MM`, the month the cycle pays for |
| Text columns | Formatted as plain text, so nothing runs as a formula (V5) |
| Common columns | `id`, `request_id`, `created`, `updated`, `version` on every tab the app writes, except Settings, Prices, Log |
| Double save | A `request_id` already present is not added again (I2) |
| Old copy | A save must send the `version` it read; a mismatch is refused (I1) |
| Removing | Records that history depends on get `closed`. Transactions get `deleted_at`, so Undo can bring them back |
| Calculated numbers | Never stored: balances, totals, "safe to spend", loan remaining, holding quantity and cost |

## Tabs

Common columns are not repeated below.

| Tab | Columns |
|---|---|
| Transactions | date, type, amount_pt, from_account_id, to_account_id, category_id, title, note, loan_id, holding_id, qty_e4, bill_id, installment_id, cycle, is_salary, automatic, message_id, deleted_at |
| Accounts | name, kind (cash, debit, savings, credit), last4, opening_pt, opening_date, limit_pt, due_day, closed |
| CardStatements | account_id, statement_date, amount_pt |
| Categories | name, cap_pt, system, closed |
| Bills | name, amount_pt, due_day, account_id, closed |
| Installments | item, card_account_id, monthly_pt, months, paid_before, due_day, start_cycle, closed |
| People | name (a nickname is fine, D5), closed |
| Loans | person_id, direction (owed_to_me, i_owe), due_date, opening_pt, closed |
| Holdings | type (gold24, gold21, gold18, usd, eur, stocks, fixed), name, opening_qty_e4, opening_cost_pt, manual_value_pt, closed |
| Assets | name, value_pt, closed |
| Goals | name, target_pt, link_type (account, holding), link_id, closed |
| Rules | shop_text, category_id |
| Review | message_id, fingerprint, fingerprint_version, message_text, received, reason, status (pending, automatic, confirmed, ignored), decided_at, guess_amount_pt, guess_shop, guess_date, guess_last4, guess_account_id, guess_category_id, transaction_id |
| PaydayExceptions | cycle, date |
| BillSkips | bill_id, cycle |
| FundRates | holding_id, date, rate_e4, value_pt |
| Holidays | date, name, off |
| Prices | date, g24_pt, g21_pt, g18_pt, usd_e4, eur_e4, source |
| Settings | key, value |
| Log | time, action, record_type, record_id, result |

## Transaction types

"Yes" means required. A column not listed for a type must be empty.

| type | from | to | Also required | Also allowed |
|---|---|---|---|---|
| expense | Yes | | category_id | bill_id or installment_id (then cycle) |
| income | | Yes | | is_salary |
| refund | | Yes | category_id | |
| transfer | Yes | Yes, different | | |
| buy | Yes | | holding_id, qty_e4 | |
| sell | | Yes | holding_id, qty_e4 | |
| lend | Yes | | loan_id | |
| borrow | | Yes | loan_id | |
| repay_in | | Yes | loan_id | |
| repay_out | Yes | | loan_id | |
| correction | One of the two | | | |

`date`, `amount_pt` (above 0), `title` and `note` apply to all types.

- A **card** balance is what is owed. Money "from" a card raises it, money "to" a card lowers it.
- A card can be "from" only for an expense or a correction, and "to" only for a transfer (a payment), a refund or a correction.
- A **refund** is money coming back for a purchase. It is not income: it lowers spending in its category. Spending = expenses − refunds.
- A **correction** follows the same direction: "to" adds money (on a card, lowers what is owed), "from" removes it. No amount is ever negative.
- Stocks have no quantity price: `qty_e4` is 10000 and their value is `manual_value_pt`.

## Installments on a card

The bank takes the whole installment amount from the card when the item is bought. The app keeps the two apart, so nothing is counted twice:

- App card balance = the bank's card balance − installment amounts not yet billed. "Correct balance" asks for the bank's figure and does this subtraction.
- Free limit = limit − card balance − installment amounts not yet billed.
- Each month the installment is recorded as an expense **from the card** (with `installment_id` and `cycle`). This moves one month's amount from "not yet billed" into the card balance.
- It is then paid as part of the card payment, not separately.
- Entering a card statement records that month's installments, so the same amount is never in both "unpaid installments" and "card due now".

Example with invented numbers: an item of 12,000 over 12 months. The bank shows 12,000 more owed at once. The app shows 12,000 as remaining installments and 0 on the card, then each month moves 1,000 from one to the other. Total owed matches the bank.

## Settings keys

`schema_version`, `salary_day` (25), `expected_salary_pt`, `savings_amount_pt`, `zakat_date`, `review_limit_pt`, `last_backup_at`, `theme`.

Email addresses, the Sheet id and the mail label are **not** in the Sheet. They are Script Properties.

## Other rules

- A due day of 29, 30 or 31 falls on the last day of a shorter month.
- Gold 21K and 18K prices are calculated from 24K unless typed by hand in `g21_pt` or `g18_pt`.
- Every processed bank message gets a Review row, so its fingerprint stops duplicates even when ignored. `message_text` is cleared within 7 days after the decision (D4). One-time-code messages are not stored at all.
- Log rows hold no amounts, names or message text (I5, L1) and are deleted after 90 days (L3).
- A change to this structure raises `schema_version`, makes a backup first (K1) and runs a migration that is safe to run twice.

## Where this differs from PRD 8

| Change | Why |
|---|---|
| New tabs People, CardStatements, PaydayExceptions | One person can have several loans; statements and exceptions need history |
| Card statement columns moved out of Accounts | Same reason |
| New tab BillSkips (M4) | A bill already paid outside the app counts as paid without moving money. A new tab, so no existing tab changes |
| `request_id`, `version`, `deleted_at`, `cycle`, `is_salary` added | I1, I2, Undo, paying bills once per cycle, G5 |
| New type `refund` | Owner: a refund is not income |
| Monthly installment is charged to the card, not paid from an account | Owner: the bank has already taken the installment from the card |
| No import columns | Owner decided to start fresh (Q3) |

## Owner decisions, 29 Dec

| # | Question | Answer |
|---|---|---|
| 1 | USD and EUR owned | Holdings bought with EGP, not spending accounts |
| 2 | Refund to a card | Not income |
| 3 | Installments and the card (PRD Q1) | The bank has already deducted the whole installment from the card |
