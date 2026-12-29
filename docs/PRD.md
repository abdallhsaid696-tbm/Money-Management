# Money Manager: product requirements (PRD)

Version 1.0 · 24 December 2026
Design source: `design-pack/app/money-manager.html`

## 1. Summary

A private web app for one person, used mainly on an iPhone. It replaces a yearly budget spreadsheet. It shows where the money is, what is safe to spend, what is due, and how savings and investments grow.

**Main goal:** adding an expense takes a few seconds, and most entries arrive by themselves from bank messages.

**Success looks like**
- Every total equals the transactions behind it.
- An expense can be saved in 4 taps plus the amount.
- After setup, most card purchases need no typing.
- Running cost is zero.

**Not in version 1:** more than one user, connecting to bank accounts, moving real money, receipt photos, an App Store app, investment advice, spending in foreign currency.

## 2. Platform

| Part | Choice |
|---|---|
| Server | Google Apps Script |
| Storage | One private Google Sheet |
| Screens | HTML, CSS and plain JavaScript served by Apps Script |
| Access | Only the Owner's Google account |
| Code upload | `clasp` (Google's command-line tool) |
| Tests | Node's built-in test runner for the money logic |
| Main currency | EGP; also holds USD and EUR |
| Time zone | Africa/Cairo |

The app needs an internet connection. Offline use is not in version 1.

## 3. Payday and budget cycle

- Default payday is the **25th**. The day can be changed in Settings.
- If payday falls on a **Friday or Saturday**, it moves to the **Thursday before**.
- A payday exception set for a month replaces the calculated date.
- A cycle runs from payday to the day before the next payday.
- It is named after the month it pays for: the 24 December 2026 payday starts **January 2027**.

| Month | 25th falls on | Payday |
|---|---|---|
| Dec 2026 | Friday | Thu 24 Dec |
| Jan 2027 | Monday | Mon 25 Jan |
| Sep 2027 | Saturday | Thu 23 Sep |

## 4. Transactions

| Type | Effect | Counts as spending |
|---|---|---|
| Expense | Leaves an account or adds to a card balance | Yes |
| Income | Enters an account | No |
| Transfer | Between accounts, or pays a card | No |
| Buy | Account to gold, currency or stocks | No |
| Sell | Gold, currency or stocks to account | No |
| Lend / borrow | Between an account and a person | No |
| Repayment in / out | Closes part or all of a loan | No |
| Correction | Matches an account to its real balance | No |

A paid bill and a monthly installment are expenses in the Bills category.

**Checks on saving**
- Amount is above zero.
- Cash, debit and savings cannot go below zero. A card cannot pass its limit.
- A card payment, repayment or sale cannot be more than what is owed or held.
- A transfer needs two different accounts.
- An error says what is wrong and how to fix it, next to the field.

## 5. Money rules

Each rule exists in one function that every screen uses.

| Number | Rule |
|---|---|
| Account balance | Opening balance + its transactions |
| Card balance | What is owed on the card, excluding installments tracked separately |
| Card amount due now | Last statement − card payments dated on or after the statement; never below 0 or above the card balance |
| Available to spend | Cash + debit − unpaid bills and installments − card amount due now − loans I must repay before next payday |
| Safe to spend per day | Available ÷ days until next payday, rounded down; 0 if available is negative |
| Days until payday | Next payday − today, at least 1 |
| Spending | Sum of expenses |
| Total owed | Card balances + remaining installments + what I owe people |
| Net worth | Cash, debit and savings + investments + assets + owed to me − total owed |
| Investment value | Quantity × latest price; stocks use the value the Owner enters |
| Investment cost | Goes down in proportion to the quantity sold |
| Savings rate | (Income − spending) ÷ income; "No income yet" when income is 0 |
| Budget used | Category spending in the cycle ÷ category cap |

If available is negative, Home says how much is missing instead of showing a daily amount.

**Installments:** the item's full price is not recorded as spending. Each monthly payment is. This matches the approved design.

### Reference numbers

The design's sample data must produce these exactly, with today set to 27 December 2026. Tats keeps them as automatic tests.

| Item | Expected (EGP) |
|---|---|
| Cash and debit | 16,450 |
| Unpaid bills and installments | 8,640 |
| Card amount due now | 3,400 |
| Loans due before payday | 2,000 |
| Available to spend | 2,410 |
| Days until payday | 29 |
| Safe to spend per day | 83 |
| Budget used / total | 4,610 / 21,000 (22%) |
| Total owed | 21,475 |
| What I own | 659,560 |
| Net worth | 638,085 |

## 6. Screens

The layout, colors and wording follow the design. Dark and light modes are both required, as is the desktop layout from 1,000 px.

### 6.1 Home
- Reminder when a bill is due today, tomorrow or overdue, with **Pay**
- Count of bank messages to check, with **Review**
- Safe to spend per day with its full breakdown, net worth and total owed
- Add expense, Add income
- Payday checklist progress
- Due before payday: bills, installments and cards, by date, each with **Pay**
- Loans, with overdue ones marked
- Budget used, then the five categories closest to or over their cap

### 6.2 Add
- One form for expense, income, transfer, invest, lend and borrow, showing only the fields needed
- Amount typed with the phone's number keyboard, then category and account buttons; date and note are optional
- Lend and borrow have an optional due date
- Gold and currency use quantity and today's price. The Owner can change the total paid, since shops charge a different price.

### 6.3 To review
- Shows the reason, the original message and the app's best guess
- Confirm, edit details or ignore; "Remember this category for this shop" is offered
- If the card is unknown, the Owner must choose the account. No account is chosen in advance.

### 6.4 Payday checklist
1. Record salary
2. Move money to savings
3. Pay bills and installments

Each step ticks itself when the matching transaction exists.

### 6.5 Money
- Accounts grouped as cash, debit, savings and credit cards
- Cards show owed, due day, limit and what is free
- Add, edit, correct the balance, or close an account
- Installments: monthly amount, months paid, amount left, **Pay**

### 6.6 Wealth
- Slideshow: net worth, cash and bank, investments, assets, owed to me, what I owe
- Savings including USD and EUR, investments, assets, goals, people who owe me, people I owe
- Buy, sell, add, withdraw, edit, delete and partial repayments
- Date of the last price update, and a warning when prices are old

### 6.7 Insights
- **Overview:** income, spending, savings rate, compared with the same number of days last cycle
- **Spending:** by category against budget, trend over cycles, tap a category to see its transactions
- **Wealth:** net worth over time, what it is made of, gains and losses
- Each view opens with one plain sentence

### 6.8 History
Search, filters (all, expenses, income, moves, loans, automatic), edit and delete.

### 6.9 Settings
Categories and caps, bills, payday and exceptions, usual salary and savings amounts, prices, zakat date, shop rules, backup, export, appearance, setup again.

### 6.10 Setup
Three steps: accounts, payday, budgets. It starts with an empty app, never with sample data.

### 6.11 States
Loading, empty, error with **Try again**, saving, success with **Undo**, over budget, overdue, not enough money, old prices, delete confirmation.

## 7. Automations

### 7.1 Bank messages
An iPhone web app cannot read SMS. The planned route:

1. The bank sends an SMS.
2. An iPhone Shortcuts automation, limited to the bank's sender and purchase wording, emails the text to a mailbox used only for this app.
3. A timed script reads new emails and finds amount, shop, date and last 4 digits.
4. The last 4 digits pick the account, and a saved shop rule picks the category.
5. Everything known: the transaction is added and marked **Automatic**. Anything unknown: it goes to **To review**.

- One-time codes, declined payments and adverts are ignored.
- The same message is never added twice.
- A refund or reversal always goes to review.
- Cash spending has no message and is entered by hand.

This route must be proven on the Owner's phone before anything is built on it (milestone 0).

### 7.2 Prices
- Gold 24K, 21K, 18K, USD and EUR are updated daily.
- Gold comes from Gramaty (`api.gramaty.app`, data CC BY 4.0, credited in the app), using the price a shop pays you.
- USD and EUR can use the free `GOOGLEFINANCE` function in the Sheet, if testing shows it is reliable.
- The gold source is chosen and tested in milestone 5, including whether its terms allow it.
- If an update fails or a price moves more than 15% in a day, the last price stays and a warning shows.
- Prices can be entered by hand.

### 7.3 Reminders and backup
- Email reminder for bills, installments, cards and loans due today or tomorrow. The email holds no balances.
- The new cycle starts by itself on payday.
- A private backup copy is saved monthly, and the last 12 are kept.
- The app never pays anything. "Pay" records a payment the Owner made.

## 8. Data

One Sheet tab each. Archy confirms the final columns in `docs/DATA-MODEL.md`.

| Tab | Main columns |
|---|---|
| Transactions | id, date, type, amount, from, to, category, title, note, loan id, holding id, quantity, bill id, installment id, automatic, message id, created, updated |
| Accounts | id, name, kind, last 4, opening balance, limit, due day, statement amount, statement date, closed |
| Categories | id, name, cap, closed |
| Bills | id, name, amount, due day, account, closed |
| Installments | id, item, card, monthly, months, paid before, due day, start cycle, closed |
| Loans | id, person, direction, due date, closed |
| Holdings | id, type, name, manual value |
| Assets | id, name, value |
| Goals | id, name, target, account or holding |
| Rules | id, shop text, category id |
| Review | id, message, reason, guess, received, status |
| Prices | date, 24K, USD, EUR, source |
| Settings | key, value |
| Log | time, action, record id, result (no amounts, no message text) |

- Amounts are whole piastres. Quantities keep up to 4 decimals.
- Records that history depends on are closed, not deleted.
- Two saves at the same moment cannot overwrite each other.

## 9. Prototype gaps to fix

The prototype is a demo. These would give wrong results in the real app:

| # | In the prototype | Required |
|---|---|---|
| G1 | A new card has no field for its statement, so "due now" stays 0 | Add statement amount and date to the account form |
| G2 | New installments always use day 20 and one card | Let the Owner choose the card and due day |
| G3 | Setup asks for the payday, but the 25th is fixed in the code | Use the saved payday |
| G4 | Loans are grouped by name, so two loans to one person merge and lose a due date | One record per loan |
| G5 | Salary is found by its title, "Salary" | Mark salary income with its own flag |
| G6 | Deleting an account removes its balance from totals without a trace | Close the account; require a zero balance or a correction first |
| G7 | Unknown card messages preselect the main bank account | Owner must choose |
| G8 | Undo restores a full copy of all data | Undo only the last change |
| G9 | Finishing setup loads sample data | Start empty |
| G10 | The checklist always says "because the 25th was a Friday" | Show the real reason, or none |
| G11 | Expected salary and savings amounts are fixed | Read them from Settings |
| G12 | An account change on a transaction is not possible when editing | Allow it |
| G13 | Amounts are decimal numbers | Whole piastres |

## 10. Quality

- Home usable within 4 seconds on a normal 4G connection
- Saving shows a response at once, and a failure keeps what was typed
- Tap targets of at least 44 px, input text 16 px, text contrast 4.5:1
- Works with a keyboard and a screen reader; color is never the only signal
- Tested at 375, 390, 768 and 1,280 px, in dark and light
- At least 5,000 transactions without breaking the time limit above

## 11. Milestones

| # | Goal | Finished when |
|---|---|---|
| M0 | Prove the risky parts | A test page opens from the iPhone home screen with Owner-only access; a Shortcut delivers a fake bank message without a tap; both results are written down |
| M1 | Data and security base | Sheet, access checks and backup work; Shield passes M1 rules |
| M2 | Add, edit, delete, history, accounts, setup | Balances equal transactions in all tests |
| M3 | Home, cycle, budgets, bills, checklist, cards, installments, loans | All reference numbers in section 5 match |
| M4 | Wealth and Insights | Totals match Home everywhere |
| M5 | Prices, bank messages, review, reminders | Unknown messages always reach review; no duplicates |
| M6 | Release | Shield, Tats and Treka sign off; Owner has used it for one week with test data, then a clean start |

## 12. Decisions for the Owner

| # | Question | Used until answered |
|---|---|---|
| Q1 | Does the bank already include the whole installment in the card balance it shows? | No; card balance and installments are kept separate |
| Q2 | May the app use a separate, free Google account? | Yes, recommended in SECURITY |
| Q3 | Import the 2026 spreadsheet history? | No; start fresh with opening balances |
| Q4 | Which gold price: buy or sell? | Buy-back price, what a shop would pay |
| Q5 | Sample bank messages, with numbers and names changed | Needed before M5 |

## Added 29 December: fixed-income funds (Owner's decisions)

An investment that earns interest, such as a savings "cloud". Interest is the yearly rate (after fees and tax) / 365, added each Egyptian working day on the whole amount; a working day also pays for the days off after it. Friday, Saturday and holidays are off. Money added earns from the next working day; money taken out stops the same day. A rate has a start date; the balance can be corrected. Interest raises the investment and net worth, not income. Holidays come from Google's public calendar and can be removed or added in Settings.
