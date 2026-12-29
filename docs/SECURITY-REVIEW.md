# Security review log

Shield records reviews here. Checklist: docs/SECURITY.md section 13.

## Plan review, T-003 (25 December 2026)

Reviewed: `tasks/PLAN.md` (whole file, milestone 0 in detail) against `docs/SECURITY.md` and
`docs/PRD.md` 2, 7, 11, 12. No code exists yet (`src/` holds only `.gitkeep`), so nothing was tested.

**Verdict: PASS WITH NOTES.** No MUST rule is broken by the plan. T-012, T-013, T-016 and T-017
must be amended as below before they are assigned; the code itself is still reviewed in T-015 and T-020.

### Approved manifest for the M0 web app (T-012)

Exactly these keys and this one scope. No Gmail, no Drive, no `script.external_request`, and no
`urlFetchWhitelist` key at all (P1, P3). `exceptionLogging` is left out so the default applies and
no extra promise is made about stack traces (L1).

```json
{
  "timeZone": "Africa/Cairo",
  "runtimeVersion": "V8",
  "webapp": { "executeAs": "USER_DEPLOYING", "access": "MYSELF" },
  "oauthScopes": ["https://www.googleapis.com/auth/userinfo.email"]
}
```

The Gmail probe project (T-017) keeps its own manifest with `gmail.readonly` only, plus the
`enabledAdvancedServices` entry for Gmail, no `webapp` block and no `doGet`/`doPost`.

### Findings (full text in the T-003 report to Jarvis)

1. T-012 "Done when" is ambiguous about the single scope — replace with the block above (P1, P3).
2. T-017 does not forbid `GmailApp`; it must name the advanced Gmail service (P2).
3. T-017 must read the expected sender and label from Script Properties, never from code (C1, C2).
4. "The Owner" is two addresses once Q2 is yes: `OWNER_EMAIL` (may open the app, B2) and
   `EXPECTED_FROM` (may send mail, M2). The plan does not separate them.
5. T-016 check 4 proves B1 only; add the OWNER_EMAIL-mismatch and OWNER_EMAIL-unset refusals (B2).
6. T-016 has no test that an invented OTP message is dropped by the Shortcut (M1).
7. T-013 should use `createHtmlOutputFromFile`, not a template, while no data is interpolated (V4).
8. T-018 `fingerprintInput` would return the message text under another name (L1, D4).
9. T-017 is blocked unless Q2 is answered yes; `gmail.readonly` on a personal mailbox needs a new ruling (P2, C4).
10. Drive-folder fallback (section 2) costs `drive.readonly` or wider over the account that also holds
    the Sheet and the 12 backups, plus a shared drop folder. Ruled: last resort, after the one-tap
    fallback, and only with a fresh Shield review (P1, B5, K1).
11. Paste over clasp is accepted for M0 (C2, C3, T2); add a paste-matches-review check to T-011.

## Code review, T-012 and T-018 (25 December 2026)

Reviewed: `src/appsscript.json`, `src/server/core/redact.js`, `tests/redact.test.js` against B1, B3,
B4, P1-P3, M1, M3, M4, M6, D1, D4, L1, C1, C4, T3. Ran `node --test "tests/**/*.test.js"` (11 pass)
and my own probes with invented text only.

**T-012 manifest: PASS.** Byte-for-byte the approved M0 set above (checked by deep compare); one
scope `userinfo.email`, `access: MYSELF`, `executeAs: USER_DEPLOYING` (B1), no Gmail, Drive,
`script.external_request`, `urlFetchWhitelist` or `exceptionLogging` (P1-P3). No `doPost` in `src/`
(B4). Parses as JSON.

**T-018 `summariseMessage_`: PASS WITH NOTES.** Pure, no Google calls, no text in the return value
or in any thrown error (L1, D4). Only name in the file ends with `_`, so the page cannot call it
(B3). Message text picks nothing (M3). 1,000,000 characters of hostile whitespace finish in 82 ms,
no backtracking (M6). No secret, address, id or real data in the three files (C1, C4).

1. **M1, `src/server/core/redact.js` line 37 and 39 — medium, fix before M5.** The OTP check only
   collapses tab, LF, CR, space and U+00A0, so `o\u200Btp`, `one\u202Ftime\u202Fpassword`, U+2007,
   U+3000, U+000B, U+000C, U+0085, U+2028, tatweel and fullwidth all give `hasOtpWord: false` (all
   13 probes but one missed). A sender who can shape the message gets a one-time code past the server
   filter, and its unkeyed fingerprint is then a brute-forcible copy of a short code (D1). Smallest
   fix: derive `lower` through an extra pass that strips U+200B-U+200D, U+FEFF, U+0640 and collapses
   the other separators; leave the fingerprint steps untouched so version 1 stays valid.
2. **M4, same file line 46 — low now, decide before M5 (known).** Two genuine identical purchases
   (same amount, shop, day, no time or reference) share one fingerprint, so the second is dropped as
   a duplicate. Fix in M5's caller: include the message id or arrival time in the stored key.
3. **D4, same file line 46 — note for M5 (as T-020).** Store an HMAC keyed from a Script Property,
   not a bare SHA-256; short bank templates are guessable.
4. **M1, caller note.** An empty string in `otpWords` flags every message; an OTP word list read from
   a Script Property must drop empty entries.

Not checked: nothing is deployed, so B1/B2 were read, not tested; `src/server/m0/` and
`src/client/m0/` do not exist yet (T-013, T-014, T-015); no Gmail scope, sender check or Sheet exists
(T-017, T-020); git history was not scanned beyond the files of these two tasks.

## M0 code review, T-015 (25 December 2026)

Reviewed: `src/appsscript.json`, `src/server/m0/probe.js`, `src/client/m0/probe.html` against B1, B2,
B3, B4, B6, P1, V3, V4, V7, L1, L2, C1, C4, T2. `src/server/core/redact.js` is being fixed and is out
of scope here. Nothing is deployed, so every rule below was read and reasoned, plus a Node harness
with invented addresses for the Owner check (13 cases, all as expected).

**Verdict: PASS WITH NOTES. The Owner may paste and deploy** (T2: his own yes, each time), once
`OWNER_EMAIL` is set as described in note 2.

### Callable surface (B3)

Exactly two functions, both in `src/server/m0/probe.js`: **`doGet`** (line 5, the page) and
**`m0Ping`** (line 19, the only `google.script.run` target). Everything else ends with `_` and the
page cannot reach it: `isOwner_` (32), `normaliseAddress_` (42), `addMetaTags_` (47). `redact.js`
adds no callable name (`summariseMessage_`, `cleanForOtpMatch_`). Nothing else in `src/server/`.

### Rule by rule

| Rule | Verdict | Proof |
|---|---|---|
| B1 | PASS | `appsscript.json` deep-compares byte-for-byte with the T-003 approved block: `access: MYSELF`, `executeAs: USER_DEPLOYING`, no `ANYONE*`. |
| B2 | PASS | `doGet` (6) and `m0Ping` (20) both call `isOwner_()` first, before any other work. `isOwner_` (32-40) refuses unless both addresses are non-empty strings and equal, and its `catch` returns `false`, so an unidentifiable user is refused. Harness: different account, empty user, unset or blank `OWNER_EMAIL`, non-string values and a throwing `getEmail()` all refuse; only an exact match after trim and lowercase passes. |
| B3 | PASS | See the surface above. |
| B4 | PASS | No `doPost` anywhere in `src/`; `doGet` takes no event parameter, so there is no query-string surface. |
| B6 | PASS | `setXFrameOptionsMode` is never called, so the default sandbox applies; `ALLOWALL` appears nowhere in `src/`. The page also reports `window.top !== window.self` for information only. |
| P1 | PASS | One scope, `userinfo.email`, which is what `Session.getActiveUser().getEmail()` needs. `PropertiesService`, `HtmlService` and `console` need none. No Gmail, Drive, `script.external_request` or `urlFetchWhitelist`. |
| V3 | PASS | Every value reaches the page through `cell.textContent = String(value)` (probe.html 84). No `innerHTML`, `outerHTML`, `insertAdjacentHTML` or `document.write` in `src/`. |
| V4 | PASS | No `eval`, `new Function` or `<?!= ?>`; the page is served with `createHtmlOutputFromFile`, and the two refusal pages are fixed literal strings (probe.js 7, 15) with no data joined in. |
| V7 | PASS | No `src=`, `href=`, `@import`, `url()`, `fetch` or `XMLHttpRequest` in probe.html; system font stack only; styles and script are inline in the one file. |
| L1 | PASS | The only log line is `console.error('M0 probe error 103')` (probe.js 14) — a number and no exception, address, id or value. `m0Ping` throws `'Not available (error 102)'` with nothing attached. The returned `who: 'owner'` is a constant, not the address, and the page never shows it. |
| L2 | PASS | Refusals are "Not available (error 101/102/103)" server side and errors 1, 2, 3 in the page (probe.html 150-157, 170, 179), each a plain sentence with a number. |
| C1 | PASS | No address, Sheet id, script id, token or real datum in the three files; `OWNER_EMAIL` is read from Script Properties, never written in code (C2). |
| C4 | PASS | The probe opens no Sheet and holds no Sheet id. Condition: paste into a **new standalone** script, not one bound to any Sheet. |
| T2 | PASS | Nothing has been uploaded, deployed or installed by any agent. The paste, the deploy and the home-screen install are the Owner's own actions. |

**`isOwner_` comparison (asked):** correct. `normaliseAddress_` (42-44) trims and lowercases both
sides and maps any non-string, including `null` from an unset property, to `''`, which then fails the
non-empty test. It fails closed in every path. It is deliberately strict: a Gmail dot-variant or
`+alias` form of the same mailbox is refused, which is the safe direction for M0.

**"Copy results" (asked):** safe to paste. The text is built from the row labels and their
`textContent` (probe.html 183-187). Every row is a browser measurement (standalone, safe-area insets,
viewport sizes, pixel ratio, colour scheme, iframe, scale, tap count) plus `access ok`, the ISO
timestamp from `m0Ping`, and the two `meta` booleans. No address, amount, name, message or token can
enter it, and no server value other than the timestamp and the booleans.

### Notes (none blocks the deploy)

1. **P1, deploy check.** Apps Script derives the consent screen itself. At the first run the Owner
   should confirm it asks only to "see your primary Google Account email address". Anything wider
   means the pasted code differs from this review — stop and report it (add to T-016 check 4).
2. **B2, before the first open.** Set `OWNER_EMAIL` in Script Properties first. If it is missing the
   app correctly shows error 101 for everyone; the fix is the property, never a literal in the code
   (C1, C2).
3. **L2, `src/server/m0/probe.js` line 14 — low, no fix needed for a throwaway.** The exception is
   dropped, so error 103 leaves no private detail to debug with. Safer than leaking; if it ever
   matters, log `e && e.name` only, never `e.message`.
4. **B3, paste integrity.** `doGet` expects the page file to be named `client_m0_probe`; a different
   name shows error 103. The T-011 paste-matches-review check should cover the file names too.

Not checked: nothing is deployed, so B1, B2 and B6 were not tested against a live URL, a second
Google account or a signed-out browser — that is T-016 check 4. iOS behaviour was not reproduced.
`src/server/core/redact.js` and `tests/` were out of scope. Git history was not scanned.

## Re-check after fixes, T-013, T-014, T-018 (25 December 2026)

Reviewed the changes to `src/server/m0/probe.js`, `src/client/m0/probe.html`,
`src/server/core/redact.js`, `tests/redact.test.js`, `tests/manifest.test.js` against B1-B4, B6, P1,
V3, V4, V7, M1, M3, M4, M6, D1, D4, L1, L2, C1, C4, T2. Ran `node --test "tests/**/*.test.js"`
(19 pass, 2 todo) and 16 invented-text probes of `summariseMessage_`.

**T-013 PASS. T-014 PASS. T-018 PASS WITH NOTES. The Owner may still paste and deploy** (T2).

- B2 unchanged: `isOwner_()` is still the first statement of `doGet` (7) and `m0Ping` (21); the new
  meta `try/catch` (probe.js 31-35) sits after it, is silent, and touches a throwaway `HtmlOutput`,
  so a failed tag cannot hide or change the access answer and logs nothing (L1).
- L2, B3: numbers are now server 101-103, page 201-203, no overlap. The `server message` row
  (probe.html 186) prints the message only when it matches `/^Not available \(error \d{3}\)$/`,
  else the constant `other error`, and goes in through `textContent` (V3). No stack, address or
  value can reach the page or "Copy results"; the row adds nothing private to the copied text.
- P1/B1: `src/appsscript.json` is still the approved set and `tests/manifest.test.js` now deep-equals
  it, so a later widening fails the suite. No `doPost`, `ALLOWALL`, `innerHTML`, `eval` or `<?!=`
  anywhere in `src/` (B4, B6, V4).
- M1, D1 — `redact.js` 68-75, medium, M5 blocker, agreed. The new `cleanForOtpMatch_` closes 11 of
  my 13 earlier misses (`o\u200Btp`, fullwidth, U+2007, U+3000, U+000B, U+0085, U+2028, U+202F,
  tatweel, Arabic marks). Still missed: soft hyphen U+00AD, word joiner U+2060, the bidi isolates
  U+2066-U+2069 and U+061C, U+034F, and a phrase whose only separator is a zero-width space
  (`one\u200Btime\u200Bpassword`, because the marks are stripped and the words join). A sender who
  shapes the message still gets a code past the filter. Smallest fix, before M5 processes any real
  message: add U+00AD, U+034F, U+061C, U+180E, U+2060-U+2064, U+2066-U+2069, U+FE00-U+FE0F to the
  strip class, and match each needle a second time against a space-free copy of the haystack. False
  positives only send a message to review, which is the safe direction (M5).
- Fixed from the T-018 review: an empty or whitespace-only OTP word no longer matches (`''`,
  `' '`, `'\u200B'` all give `hasOtpWord: false`), and a wrong hash shape now throws a message with
  no text in it (uppercase, non-hex, 65 chars and `null` all refused). M4: the fingerprint is
  untouched by the OTP cleaning (own test, and my probes agree). M6: 1,000,000 hostile characters
  in 69-73 ms, all new patterns being plain character classes.
- C1, C4: no address, id, token, real name or card digit in the five files; the probe opens no Sheet.

Not checked: still nothing deployed, so B1, B2, B6 and the consent screen were read, not tested
(T-016 check 4); iOS and clipboard behaviour not reproduced; git history not scanned; the M5 OTP
word list, the Gmail route and the HMAC fingerprint (T-019, T-020) are out of scope.

## T-014 rescue re-check, failure handler (25 December 2026)

**T-014 PASS.** `src/client/m0/probe.html` 182-191: the `server message` row now takes group 1 of
`/^(?:Error: )?(Not available \(error \d{3}\))$/`, so the shown text is the page's own pattern with
at most three server digits, the `Error: ` prefix stripped, and anything else the constant
`other error` (13 invented messages checked, including a stack suffix, `Exception:`/`ScriptError:`
prefixes, a trailing newline, a four-digit number and an `<img onerror>` tail — all fail closed to
`other error`). L2 holds: no stack, address or value can reach the page or "Copy results". V3: the
row goes in through `cell.textContent` (84). V4, V7: no `innerHTML`, `eval`, `new Function`, `<?!=`,
`src=`, `href=`, `@import`, `url(`, `fetch` or `XMLHttpRequest` anywhere in `src/`. `appsscript.json`
is unchanged and still the approved set (B1, P1); no secret or real datum in `src/client/`(C1).
Note (low, no fix needed): a refusal delivered as a bare string, or with any other prefix, shows
`other error` instead of its number — cosmetic only, and the safe direction.

## T-011 deploy steps, docs/M0-DEPLOY.md (25 December 2026)

**PASS WITH NOTES.** B1: step 4 pins Execute as Me, Only myself and warns off "Anyone"; matches the
approved `src/appsscript.json` (`USER_DEPLOYING` / `MYSELF`, `userinfo.email` only, unchanged).
B2 is proven by check 4b (wrong `OWNER_EMAIL`, then none, both refused), B4: no `doPost` anywhere,
B6: nothing sets `ALLOWALL`, T2: every deploy step is the Owner's own hand. Notes, no MUST broken:
B5 is prevented ("do not press Share", line 39) but never verified - add "open Share once, confirm
only you and no link, close it". C1 (low): line 8 writes the Owner's GitHub handle and a temporary
branch into the repository, and the link will rot - use the repo's own Code -> Download ZIP instead.
C4: a new, empty throwaway project, so one account is acceptable for this page; line 23 should say
`OWNER_EMAIL` must be the address of the account that deploys, or a mismatch looks like error 101.
Check 4b should name Safari and a forced reload, since the home-screen page can be cached.
Not checked: nothing is deployed, so the consent screen, the refusals and iOS behaviour are read,
not tested; `docs/M0-SHORTCUT.md` and the Gmail probe are out of scope.

## M1: public functions (B3), listed by Jarvis on 29 Dec, not reviewed by Shield

| Function | Who calls it | Owner check |
|---|---|---|
| doGet | The web page | ownerCall_ |
| apiLoad, apiSave, apiRemove, apiRestore, apiSaveSetting, apiCorrectBalance, apiSetup, apiAddEntry, apiPayBill, apiPayInstallment, apiAddLoan, apiSavePrices, apiDeleteAll, apiCheckSharing, apiFetchPrices, apiConfirmReview, apiIgnoreReview, apiExport | The web page | ownerCall_ |
| setupSheet, checkTextSafety | The Owner, from the editor | ownerCall_ |
| setupMonthlyBackup, checkBackup, restoreLatestBackup, setupDailyPrices, setupReminders, setupMailReader | The Owner, from the editor | ownerCall_ |
| monthlyBackup, dailyPrices, dailyReminder, readBankMail | Google's timer | The trigger id, otherwise ownerCall_ |

Permission added with the Owner's yes: `spreadsheets.currentonly` (only the Sheet the script is attached to).

Also added with the Owner's yes on 29 Dec: `drive.file` (only files this app creates), `script.scriptapp` (the monthly timer) and the advanced Drive service they are used through.

Added with the Owner's yes in M5 step 2: `drive.metadata.readonly` (names and sharing settings of Drive files, not their contents), for the sharing check. The code asks only about the Sheet and its own backups.

Added with the Owner's yes in M5 step 4: `script.external_request`, limited by `urlFetchWhitelist` to `https://api.gramaty.app/v1/`, for the daily gold price. The request holds nothing about the Owner. The reply is checked as untrusted (P5). Data licence CC BY 4.0: the app credits Gramaty.

Added with the Owner's yes in M5 step 5: `script.send_mail` (send, not read), for the reminder email to the Owner's own address. The email holds no amounts, balances or people's names.

Added with the Owner's choice in M5 step 6: `gmail.readonly` and the advanced Gmail service. Google lets it read all mail of the account; the code asks only for the label `MM-bank`. It cannot change mail, so the Owner deletes the message emails and the sent copies himself each week (D4). Public functions added: `setupMailReader`, `readBankMail` (Owner or its timer), `apiConfirmReview`, `apiIgnoreReview`, `apiExport` (M5 step 10: CSV files in the Owner's Drive, no new permission).

## M6 step 1: release checklist (SECURITY 13), 29 December

Run by Jarvis, who also wrote the code. **Not an independent review** (T5 is not met, by the Owner's choice). 136 tests, 136 pass.

| Line | Result | Proof |
|---|---|---|
| Another Google account and a signed-out browser refused | Pass | Owner's check, 29 Dec |
| Each server function refused to someone else | Pass | `tests/release.test.js`: every public function, nothing touched |
| Permissions match the approved list | Pass | `tests/manifest.test.js` |
| HTML in shop, note, person, message shows as text | Pass | `tests/client.test.js`; Owner saw the text shown as typed, 29 Dec |
| `=1+1` stays text in Sheet and export | Pass | `tests/store.test.js`, `mail.test.js`, `export.test.js`; Owner's check of History, Sheet and export, 29 Dec |
| Fake email from another sender ignored | Pass | `tests/mail.test.js` |
| Code message stored nowhere | Pass in the app. The phone filter is step 3 | `tests/mail.test.js`, `redact.test.js` |
| Same message twice, one entry | Pass | `tests/mail.test.js` |
| Two saves at once, double tap | Pass with a pretend lock | `tests/store.test.js` |
| Wrong price refused | Pass | `tests/backup.test.js` |
| Logs without amounts, names, message text | Pass | `tests/store.test.js`, `mail.test.js`; server logs hold numbers, counts and ids |
| A backup restored, totals match | Pass | Owner's full delete and restore, M5 step 1 |
| Repository and history without secrets or real data | Pass | All commits searched: no keys, tokens, script or Sheet ids, no address in any file, none of the values from the Owner's bank screenshots. The repository is private. Two commits carry the Owner's Gmail address as author |
| All MUST rules pass | **Not yet** | Below |

### MUST rules not fully met
| Rule | Gap |
|---|---|
| M1 | The Shortcut will send by sender, so balances, salary and transfers are emailed too, not only purchases |
| D4 | Message emails stay until the Owner deletes them |
| T5 | No separate reviewer |

SHOULD not followed: A2 (main account), K3 is the Owner's habit, B7 met.

Fixed after the checklist, same day: **I6** forgetting a shop now asks first; it, a card statement and an ignored message offer Undo for 8 seconds, during which nothing is sent. **I4** the totals are added a second way; a mismatch shows a warning on every screen and Home shows no totals.

## PIN lock, added 29 December (not independently reviewed)

With a PIN set, the data functions of the page (`pageCall_`) refuse with error 105 unless reached through `apiRun` with a session opened by `apiUnlock`. New public functions: `apiRun`, `apiLockState`, `apiUnlock`, `apiSetPin`, `apiLock`, all behind the Owner check. PIN: 6 digits, stored as a salted HMAC in Script Properties; 5 wrong tries wait 2 minutes (the Owner's choice, was 15). Sessions last 30 minutes from the last call, in the script cache; the page locks after 5 minutes away.

Limits: it locks the app, not the Sheet or Drive in the Google account. The editor functions (backup, restore, timers) are behind the Owner check only. No permission added.


Changed the same day for speed: `apiUnlock` returns the figures together with the session, only when the PIN is right. The phone remembers that a PIN is set (a yes or no, not the PIN) to show the pad at once; the server still decides.

Fixed-income funds, 29 December: one more outside address, `https://calendar.google.com/calendar/ical/`, added with the Owner's yes, for Egypt's holidays. The request holds nothing about the Owner; only dates and short names are read from the reply (P5). No new permission. New tabs `FundRates` and `Holidays`.

One-off import of the Owner's earlier budget, 29 December: public editor functions `previewOldBudget`, `importOldBudget`, `removeOldBudget` (Owner check). They read extra tabs the Owner adds to this Sheet; replies and logs hold counts and dates only. No permission added.

Delete an investment added by mistake, 30 December: `apiDeleteHolding` (Owner and PIN check, version check, refused while live entries use it, logged without amounts). No permission added.
