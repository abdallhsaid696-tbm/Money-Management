# Milestone 1: security rules checked, 29 Dec 2026

Checked by Jarvis, who also wrote the code. **This is not an independent review** (SECURITY T5, PRD 11 "Shield passes M1 rules"): the Owner chose to work without other agents, so his review is the only other one.

Run on the day: 60 tests, 58 pass, 0 fail, 2 `todo` (bank message gaps, M5). A search of `src` found no `doPost`, `XFrameOptions`, `innerHTML`, `eval`, `GmailApp`, `MailApp`, `DriveApp`, `UrlFetchApp` or `openById`. A search of tracked files outside `design-pack` found no Gmail address, web app link or Google API key.

## Met
| Rule | How | Proof |
|---|---|---|
| B1 | Owner-only web app, runs as the Owner | `src/appsscript.json`, `tests/manifest.test.js` |
| B2, B3 | Public functions run the Owner check first and are listed; the backup timer is recognised by its trigger id | `tests/access.test.js`, `tests/backup.test.js`, `docs/SECURITY-REVIEW.md` |
| B4, B6 | No `doPost`, no framing setting | Search above |
| P1 | Permissions listed, each approved by the Owner | Manifest test |
| V1, V2, V6 | Every value checked on the server, unknown fields refused | `tests/validate.test.js` |
| V5 | Formula-like text stays text | Owner's run of `checkTextSafety`: 7 of 7, 0 formulas |
| D1, D2 | Full card numbers refused, last 4 digits only | `tests/validate.test.js` |
| I1, I2, I3 | Lock, version, request id, whole piastres | `tests/store.test.js` |
| I5, L1, L3 | Log without values, removed after 90 days | `tests/store.test.js` |
| L2 | The page gets error numbers only | `tests/access.test.js` |
| K1 (monthly part) | 12 backups kept | `tests/backup.test.js`; Owner's run of `setupMonthlyBackup` |
| K2 | A backup was read back and restored into temporary tabs | Owner's run of `checkBackup`: matches |

## Not met yet
| Rule | Gap | When |
|---|---|---|
| B5 | No monthly check that warns if the Sheet, script or backups become shared | Needs a design; `drive.file` may not be able to see the Sheet's sharing |
| K1 (structure changes) | No migration runner, so no automatic backup before a change of structure. The structure has not changed yet | Before the first change |
| K2 (full restore) | Restoring into an empty Sheet was tested with a pretend Sheet only | Before release |
| K5 | No "Delete all my data" | M2 or M6 |
| I4 | No check that totals add up: there are no totals yet | M3 |
| I6 | Screens and confirmation not built. Card statements, shop rules and payday exceptions are removed with no Undo | M2 |
| - | Removing a record does not check what depends on it, including an account that still holds money | M2 |

## For the Owner to confirm
| Rule | Question |
|---|---|
| A1 | Is 2-Step Verification on, with backup codes kept offline? |
| A3 | Does the phone have a passcode and Face ID? |
| A4 | Do you know how to sign a lost phone out from your Google account? |
