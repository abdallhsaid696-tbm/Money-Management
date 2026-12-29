# M1 plan: data and security base

Finished when: the test Sheet works, the access check covers every call, backup restores, and the SECURITY rules for M1 are checked one by one.

Since 29 Dec the main chat does the work with no other agents. The Owner reviews each step before it is committed (SECURITY T5). Invented data only, in a separate test Sheet (C4). The details to settle are listed under M1 in `tasks/PLAN.md`.

| Step | What gets built | How it is proven | New permission |
|---|---|---|---|
| 1 | `docs/DATA-MODEL.md`: every tab and column in PRD 8, ids, money as whole piastres, versions, schema version | Owner reads it; each PRD 8 item and each M1 item in PLAN.md is mapped to a column | None |
| 2 | Checking of every value before it is saved (pure functions) | Node tests with good, bad and hostile input | None |
| 3 | Owner check and error numbers used by every server call | Node tests; a wrong account is refused | None |
| 4 | Creating the tabs in the test Sheet | Run twice: the second run changes nothing | Sheets access |
| 5 | Reading and writing: lock, request id against double saves, version against overwriting | Node tests; a repeated request adds one row | None beyond step 4 |
| 6 | Log without private values | Tests show no amounts or names in it | None |
| 7 | Monthly backup and restore | Restore into an empty Sheet and compare | Decided before building; asked first |

Adding, editing and deleting on screen is M2.

## Owner decision, 29 Dec
No import of the 2026 spreadsheet (PRD Q3): the app starts fresh with opening balances.

## Progress, 29 Dec
| Step | State |
|---|---|
| 1 to 3 | Done and pushed |
| 4 | Done. Proven by the Owner in Google: `setupSheet` finished and the web page showed 17 of 17 tabs, so `spreadsheets.currentonly` works in the web app. A second run was not tried in Google (tested with a pretend Sheet only) |
| 5 | Done. Proven by the Owner in Google: `checkTextSafety` returned unchanged 7 of 7, formulas 0, so formula-like text stays text (V5) |
| 6 | Done. Tested with a pretend Sheet |
| 7 | Done. Proven by the Owner in Google: `checkBackup` matched and `setupMonthlyBackup` scheduled. Gaps are in `docs/M1-SECURITY-CHECK.md` |

## Accepted
29 Dec: the Owner accepted M1 with the gaps in `docs/M1-SECURITY-CHECK.md`, and confirmed A1 (2-Step Verification, backup codes), A3 (passcode, Face ID) and A4 (signing a lost phone out).
