# M6 plan: release

Target (PRD 11): release checks pass; the Owner has used the app for one week with test data, then a clean start. PRD also names sign-off by Shield, Tats and Treka. The Owner works without other agents, so **there is no independent sign-off**: the Owner's own checks are the only second look.

Done in the main chat, one step at a time. Status: approved by the Owner on 29 December.

| Step | What | Who does it | Done when |
|---|---|---|---|
| 1 | Release checklist (SECURITY 13): every line that code or a search can prove, written into `docs/SECURITY-REVIEW.md` with proof. Includes the repository and its history having no secrets or real data | Here | Each line passed, failed or left to the Owner |
| 2 | The lines only the Owner can prove: another Google account and a signed-out browser are refused; harmful text shows as plain text; `=1+1` stays text in Sheet and export | Owner, with exact steps | His results are written down |
| 3 | Shortcut for HSBC and Banque Misr: by sender, code messages filtered on the phone (English and Arabic words), sent to himself, labelled `MM-bank` | Owner, with `docs/M6-SHORTCUT.md` | An invented code message sends nothing; an invented purchase arrives |
| 4 | One week of use with invented data, including the timers running on their own | Owner | A list of what went wrong or felt wrong |
| 5 | Fix what the week found | Here | Tests pass; the Owner checks each fix |
| 6 | Clean start: delete all test data and test emails, Shortcut on for real messages, enter real balances | Owner | Home matches his banks |

## Things to settle
- **Real messages during the week.** Once the Shortcut is on, real bank messages arrive in a test Sheet. Keep it off until step 6, apart from the invented test in step 3.
- **Real data never comes to this chat** from step 6 on: no screenshots with balances, names or digits. Report problems with invented numbers or with them hidden (the eye button).
- **Test and real use.** SECURITY C4 asks for a separate Sheet and script for testing. At the clean start this Sheet becomes the real one, so later changes are tried on a second, test copy first. Decide before step 6.
- From the clean start, `clasp push` changes the real app: push only after tests pass, with a fresh backup.
- Step 1 done: checklist in `docs/SECURITY-REVIEW.md`.
- Gaps I4 and I6 fixed after step 1. Waiting for the Owner's check.
- Step 2 done: the Owner passed all five checks.
- Step 3: steps written in `docs/M6-SHORTCUT.md`.
- Step 3 done: the four invented messages passed, both banks could be chosen; the automation is off until step 6.
- Step 4 started 29 December: one week with invented data.
- Asked for during the week: PIN lock with Face ID, and a launch animation (option 1, light edge). PIN lock and animation built; Face ID waits for the test on the iPhone (Settings, Face ID test, temporary). Not yet checked by the Owner.
- Face ID test on the iPhone: blocked (NotAllowedError), so no Face ID in the app; the test is removed. Launch made faster at the Owner's request.
- Asked for during the week: fixed-income funds with daily interest on working days. Built; needs `setupSheet` once. Not yet checked by the Owner. The holiday calendar could not be reached from the build machine, so its reading is untested against the real file.
- Importer for the Owner's earlier budget built (dated; savings and borrowed left out). Not yet run by the Owner; to be run after the clean start.
- Readable error messages added after the Owner hit error 199 saving a fund. The cause of the 199 is not yet found: it does not happen in tests; waiting for the line in the Apps Script log.
