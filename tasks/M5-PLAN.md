# M5 plan: prices, bank messages, review, reminders

Target (PRD 11): unknown messages always reach review; no duplicates.
Done in the main chat, one step at a time. Invented data only. Status: approved by the Owner on 29 December.

| Step | What | Done when | New permission |
|---|---|---|---|
| 1 | **Delete all my data** (K5): typed confirmation, clears every tab and the app's backups. Then a **full restore** (K2) | Tests; on the test Sheet the Owner makes a backup, empties it and gets the same totals back | None |
| 2 | **Sharing check** (B5): monthly, warns if the Sheet or backups become shared | First find the smallest way that works. If it needs a permission, ask; if refused, a monthly reminder to look by hand | Maybe |
| 3 | **Currency prices** daily with `GOOGLEFINANCE`; refuse a move over 15% (P5); warn when old | Tests for bad and jumping prices; the Owner sees today's USD and EUR | None expected |
| 4 | **Gold price** daily; 21K and 18K from 24K | A free source whose terms allow it is found and shown to the Owner first | Call outside sites, limited to named addresses (P3) |
| 5 | **Reminder email** for what is due today or tomorrow, without balances | Tests; the Owner receives one | Send email as the Owner |
| 6 | **Read bank messages** from the `MM-bank` label only: code messages dropped, fingerprint against duplicates, everything checked | Tests for fake sender, code, duplicate, hostile and unknown text | Read mail |
| 7 | **To review** screen and shop rules; delete message text within 7 days (D4) | Unknown, refund and over-limit messages reach review; confirm, edit and ignore work on the phone | Change mail, to delete the copies |
| 8 | **Hide amounts** (B7): hidden again after 5 minutes in the background; never called a lock | Tests; the Owner tries it on the phone | None |
| 9 | **Backup before any change of the data's structure** (K1) | Tests show a structure change cannot run without a fresh backup | None |
| 10 | **Export** my data as a file, only when asked, with a warning that it is not protected (K4); formulas stay text (V5) | Tests; the Owner opens the file | To decide when built |
| 11 | Final check: `docs/M5-CHECK.md` | Target met and gaps listed | None |

## Before step 6, from the Owner
1. Confirm 2-Step Verification is on with backup codes kept offline (A1), the phone has Face ID (A3), and how to sign a lost phone out (A4).
2. Sample messages from the bank **with every number, name and card digit changed** (Q5).
3. Decide again about the mail account. Bank messages now go to the main account, so reading and deleting them needs permission over **all** mail there. A separate free account (SECURITY A2) limits that to bank messages only.

## Also to close in step 6
The two known gaps in code-message detection (`todo` tests in `tests/redact.test.js`).
- 29 Dec: step 1 built (Settings, Delete all my data; optional one backup kept for the restore). Waiting for the Owner's restore test.
- Step 1 done: the Owner erased and restored the test data, net worth the same (K2, K5).
- Step 2 built: monthly sharing check with the Owner-approved `drive.metadata.readonly`, warning on Home. Waiting for the Owner's check on the real Sheet settings.
- Step 2 done: the Owner's check on his Sheet warned when shared.
- Step 3 built: daily dollar and euro from GOOGLEFINANCE in a `Rates` tab, refused if missing, out of range or more than 15% from the last price. No new permission. Waiting for the Owner's check.

## Decisions, 29 December
- The Owner confirmed 2-Step Verification with backup codes, Face ID and how to sign a lost phone out (A1, A3, A4).
- **Account (A2):** the Owner keeps his current main account and will not use a separate one. So at step 6 the mail permission covers all his mail; ask again then, with the choice of read-only mail and deleting the copies by hand (D4). `drive.metadata.readonly` also covers all his Drive.
- Step 4 done: the Owner confirmed the gold price matches.
- Gold source (step 4): the Owner chose `gramatyapp/egypt-gold-price-api`. Address `api.gramaty.app`, data CC BY 4.0. Built; its real reply has not been seen yet, so the field names for 24K and 18K are assumed.
- Step 3 done: the Owner saw the real dollar price.
- Accepted by the Owner: backups and the Sheet rely on the Google account; the sharing check is monthly or by hand.
- Step 5 built with the Owner-approved `script.send_mail`: a daily email of what is due today or tomorrow, names only. Waiting for the Owner to receive one.
- Step 6 built with `gmail.readonly` (the Owner's choice). The wording of the patterns follows the Owner's HSBC and Banque Misr messages; all values in tests are invented. Only a purchase with a known card and shop is added by itself.
- For step 7: link a debit card's digits to its account (setting `alias_<digits>`); shop rules; one card payment arrives as two messages and must be recorded once; review rows keep no transaction type, so read it again from the message; the Shortcut needs both bank senders and the Arabic code words; remind the Owner weekly to delete the message emails (D4).
- Step 7 built: To review screen (Home banner), confirm or ignore, remember shop and card, Settings → Shops, a same-amount warning, and a Friday line in the reminder email to delete the message emails. Waiting for the Owner's check.
- Step 7 done: the Owner confirmed a message and the next one was added by itself.
- Step 8 built: eye button in the Safe to spend card; kept on the phone; hidden again after 5 minutes away once used.
- Step 8 done: the Owner saw amounts hide, and hide again after 6 minutes.
- Step 9 built: `setupSheet` backs up and reads the file back before it adds anything to a Sheet that holds data. A changed column is still refused as a conflict; there is no migration yet.
- Step 9 done: the Owner's run showed created 1, backedUp true.
- Step 10 built: Settings, Export: entries and accounts as CSV in the Owner's Drive. The sharing check and delete all cover the export files. No new permission.
- Step 10 done: the Owner checked the exported files.
- Step 11 done: `docs/M5-CHECK.md`, with two gaps fixed. Waiting for the Owner to accept the milestone.
- 29 Dec: the Owner accepted milestone 5, with the limits listed in `docs/M5-CHECK.md`.
