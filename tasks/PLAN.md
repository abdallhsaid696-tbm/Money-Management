# Plan

Written by Friday · 25 December 2026 · for Jarvis.
Revised by Jarvis the same day with the reviews by Archy (T-002), Shield (T-003) and Treka (T-004).
Milestone 0 in full. Milestones 1 to 6 in outline, to be detailed at each kickoff.

Rule order used here: SECURITY, then PRD, then the design.

---

## 1. What M0 must prove, and nothing more

PRD 11: *"A test page opens from the iPhone home screen with Owner-only access; a Shortcut delivers a fake bank message without a tap; both results are written down."*

M0 answers four questions and stops:

| Risk | Question | If it fails, what breaks |
|---|---|---|
| R1 | Does an Apps Script web app behave acceptably from the iPhone home screen (sign-in, layout, safe areas, icon)? | Every screen in M2 to M4 |
| R2 | Can a Shortcut send the bank message on by itself, with no tap? | PRD 7.1, the main goal "most entries arrive by themselves" |
| R3 | Can the server read that mail with the narrowest Gmail scope, and prove sender and SPF/DKIM? | SECURITY P2, M1, M2; all of M5 |
| R4 | Is Owner-only access real (another account and a signed-out browser are refused)? | SECURITY B1, B2; the whole app |

**Not in M0:** no Sheet, no data model, no parsing of amounts or shops, no triggers, no design work, no real bank message.

**The M0 code is throwaway.** `src/server/m0/` and `src/client/m0/` are deleted in T-022 once the results are written down. Three things survive M0: `src/appsscript.json`, the "core module" pattern with its first test, and the two written results.

---

## 2. Known and assumed

Checked in official or reliable sources. `developers.google.com` cannot be opened from this session (the network blocks it), so Apps Script reference pages are quoted second hand and are marked **assumed** where that matters.

| # | Known (sources agree) | Source |
|---|---|---|
| K1 | Meta tags written inside an Apps Script HTML file are ignored; only `HtmlOutput.addMetaTag()` reaches the page. The allowed names are a very short list: `apple-mobile-web-app-capable` and `google-site-verification` appear in the reference and in the published type definitions | Apps Script reference (via search result and `gas-types-detailed` type definitions) |
| K2 | An iPhone home-screen web app has its own cookie and storage area, separate from Safari. A session started in Safari does not carry over; the first launch asks to sign in again | Apple Developer Forums, WebKit Bugzilla, Apple Discussions |
| K3 | WebKit's 7-day cookie cap applies to cookies written by JavaScript, not to server-set first-party cookies. Google's sign-in cookies are server-set | WebKit (quoted in the above) |
| K4 | `env(safe-area-inset-*)` is 0 on iOS unless the page itself is served with `viewport-fit=cover`; it is also reported as 0 in standalone mode in a known WebKit bug | Flutter breaking-change note, WebKit Bugzilla |
| K5 | The Shortcuts "Message" trigger filters on **Sender** and **Message Contains** only. "Message Contains" has no regular expressions | Apple support guide |
| K6 | **Apple's own guide says: because of iOS security limits you must tap Send to send an email or a text message. The documented override ("Show When Run" off) is given for text messages only** | Apple support guide |
| K7 | `gmail.metadata` gives headers and labels but never the body; asking for format FULL with that scope fails. `gmail.readonly` is the next step up and includes metadata | Google Workspace scope list, Google restricted-scope page |
| K8 | Apps Script projects have no folders. Files are `.gs` or `.html` only; client CSS and JS live inside `.html` files. `clasp` fakes folders by putting `/` in the file name | Apps Script behaviour, long established |
| K9 | `clasp` is an npm install that writes `~/.clasprc.json`, which SECURITY C2 names as a file we never read or commit. It is already in `.gitignore` | `docs/SECURITY.md` C2, `.gitignore` |

| # | Assumed (must be proven, mostly in M0) | How M0 proves it |
|---|---|---|
| A1 | `addMetaTag('viewport', ...)` works even though the reference's allowed list does not mention it. It is used everywhere, but one report says Google's own warning banner can still force a zoomed-out layout on phones | T-016 checks 1 to 3 |
| A2 | Google sign-in completes **inside** the home-screen window and is remembered, instead of bouncing to Safari | T-016 check 1 |
| A3 | `env(safe-area-inset-*)`, `navigator.standalone` and `display-mode: standalone` inside Google's cross-origin iframe. The design's `viewport-fit=cover` and `apple-mobile-web-app-status-bar-style` from the prototype almost certainly cannot be reproduced | T-016 check 3, measured by the probe page |
| A4 | A Message automation offers "Run Immediately" and really runs with no confirmation. Reports conflict and depend on the iOS version | T-016 check 4 |
| A5 | The message body reaches the Shortcut as its input and can be put into an email. Older reports say the body is not available; a recent walkthrough starts with "Get Text from Input" | T-016 check 4 |
| A6 | "Send Email" with "Show Compose Sheet" off really sends with no tap. Community posts say yes; **Apple's documentation (K6) says no**; one user on iOS 17.3 reports it hangs and leaves a draft | T-016 check 5 — this is the single biggest risk in the project |
| A7 | Automations run while the phone is locked | T-016 check 6 |
| A8 | Gmail adds an `Authentication-Results` header with spf / dkim / dmarc verdicts to this mail, and `gmail.readonly` can read both that header and the body | T-017b |
| A9 | Deleting the forwarded mail later (SECURITY D4) needs `gmail.modify`; `gmail.readonly` cannot. M0 does not decide this; M5 does | noted, not tested |

### Fallbacks, each at zero cost

- **R2 fails (no tap-free email, A6):** 1) Shortcut writes the text to a file in a fixed Google Drive folder through the Files provider and the server polls that folder; (**last resort, below 2 and 3**: it needs `drive.readonly` or wider over the account holding the Sheet and backups; fresh Shield review before any code). 2) A share-sheet Shortcut the Owner taps once per message from the Messages app: automation is lost, typing is not. 3) Hand entry for cards, which is where the app starts anyway.
  **Not a fallback:** posting to a Google Form or any public web address. It breaks B4 (no public endpoint for incoming messages) and M2 (sender checks). If Jarvis wants it considered, it is Shield's decision, not Engy's.
- **R1 fails (sign-in or layout unusable in standalone):** open the app from a Safari tab or bookmark instead of the home screen; keep the layout free of safe-area tricks and use fixed top and bottom padding.
- **R3 fails (scope too wide or no sender proof):** keep the Owner-only web app and add messages by hand in M5, or accept `gmail.readonly` on a Google account that holds nothing else (A2 in SECURITY), which is exactly why Q2 matters.
- **R4 fails:** stop. Nothing is built until Owner-only access is proven.

### Upload route for M0: paste, not clasp

| | Paste into the Apps Script editor | clasp |
|---|---|---|
| Install | none | npm install on the Owner's computer, pinned version, Owner's yes (C3, T2) |
| Secrets | none | `~/.clasprc.json` is a live key to all his scripts (C2) |
| Cost at M0 | 3 small files, five minutes | setup, Apps Script API switch, first push |
| Cost at M2+ | 15 to 25 files by hand, mistakes likely | one command |

**Recommended: paste for M0.** It needs no install, no new dependency and no token, so M0 proves the risky parts without widening the attack surface. Decide clasp at the M1 kickoff, with the Owner's yes and a version pinned on the day. PRD 2 names clasp as the upload route; choosing paste for M0 only is a deliberate, recorded deviation, not a change to the PRD.

Because the editor has no folders (K8), the Owner pastes with these exact names, and the plan fixes them so code and instructions agree:

| Repository file | Name in the Apps Script editor |
|---|---|
| `src/server/m0/probe.js` | `m0_probe.gs` |
| `src/client/m0/probe.html` | `client_m0_probe.html` |
| `src/appsscript.json` | `appsscript.json` (shown by Project Settings → "Show appsscript.json") |
| `src/server/core/redact.js` | `core_redact.gs` (Gmail probe project only) |

---

## 3. Milestone 0 task cards

Order of work: **T-010 first** (the biggest risk, and it needs no code at all), then the probe, then the Gmail read, then the write-up, then the clean-up.

Only one task writes any given file. Pairs that may run at the same time are marked. Agent models score 0-2-0 style as in AGENTS.md ("how hard / what if wrong / how clear").

---

```
ID:            T-010
Goal:          Owner steps to build and test the Shortcuts automation with a fake bank message, and the exact list of what to write down.
Agent / model: jarvis / session model (score 1+2+1 = 4; he owns docs/ and this needs judgment about Apple's limits)
Depends on:    Owner actions O1, O2, O3
Read first:    PRD 7.1, SECURITY M1, M2, M3, D1, D4, T2; section 2 of this plan (K5, K6, A4-A7)
Files allowed: docs/M0-SHORTCUT.md
Done when:     The file gives, in order: how to make a Messages automation filtered by sender and by a phrase; where "Run Immediately" is and what to do if the Message trigger does not offer it; how to read the message body into the shortcut; a Mail "Send Email" action with Show Compose Sheet off, to the app mailbox, with a fixed subject and a private label or plus-address; how to send the fake message from a second device or number, since the real bank is not used; the six checks of T-016 listed as yes/no questions with room for the answer; the OTP word filter required by M1 written as a phrase list; a sentence saying that if Apple requires a tap (K6) the Owner must record exactly where. No real sender name, no real wording, no real card digits anywhere in the file. It also gives check 5b (an invented OTP-word message from the same test sender must produce no mail). Reviewed by Shield, then Treka, before T-016.
Security:      M1, M2, M3, D1, D2, T2, T3
Status:        todo
```

```
ID:            T-011
Goal:          Owner steps to create the Apps Script project, deploy it Owner-only, add it to the iPhone home screen, and test that other accounts are refused.
Agent / model: jarvis / session model (score 1+2+0 = 3)
Depends on:    T-012 (the manifest it tells him to paste)
Read first:    SECURITY B1, B2, B4, B5, B6, C1, C4, T2; section 2 of this plan (paste vs clasp)
Files allowed: docs/M0-DEPLOY.md
Done when:     The file covers: create a **separate test Apps Script project and account per C4**, never the future real one; the three file names from section 2; where to set the Script Property `OWNER_EMAIL`; Deploy → New deployment → Web app with **Execute as: Me** and **Who has access: Only myself**, and a warning never to pick Anyone; use the `/exec` address, not `/dev`; Share settings checked as "not shared, link sharing off" (B5); add to home screen on the iPhone and what to look at; sign in with a second Google account and in a private window and record the refusals; how to archive the deployment afterwards. It records the paste-over-clasp decision for M0 and says clasp is decided at the M1 kickoff. No script id, Sheet id or address is written into the repository (C1). The test uses the app account from Q2 (not a further account). It names the Script Property `OWNER_EMAIL` (who may open the app) apart from `EXPECTED_FROM` and `GMAIL_LABEL` (Gmail probe). After pasting, the Owner confirms the file names and that `m0Ping` is the only function without a trailing underscore. If the editor demands a scope not in the manifest, he records it and stops. Includes check 4b of T-016. Reviewed by Shield, then Treka, before T-016.
Security:      B1, B2, B4, B5, B6, C1, C4, T2
Status:        todo
```

```
ID:            T-012
Goal:          Create the app manifest with the smallest possible permissions for the M0 web app.
Agent / model: engy / sonnet (score 1+2+0 = 3; Treka reviews on Opus 5, Shield must approve the file)
Depends on:    none. Do this first of the code tasks.
Read first:    SECURITY B1, B4, B6, P1, P3; PRD 2
Files allowed: src/appsscript.json
Done when:     `src/appsscript.json` is exactly the approved M0 permission set: `{"timeZone":"Africa/Cairo","runtimeVersion":"V8","webapp":{"executeAs":"USER_DEPLOYING","access":"MYSELF"},"oauthScopes":["https://www.googleapis.com/auth/userinfo.email"]}`. No `script.external_request`, no `urlFetchWhitelist`, no `exceptionLogging`, no Gmail or Drive scope. It parses as JSON (`node -e "JSON.parse(require('fs').readFileSync('src/appsscript.json','utf8'))"` exits 0).
Security:      B1, B4, B6, P1, P2, P3, T2
Status:        todo
```

```
ID:            T-013
Goal:          Throwaway server side of the probe web app: Owner-only check, serves the probe page, one callable function.
Agent / model: engy / sonnet (score 1+2+0 = 3; Treka on Opus 5, then Shield)
Depends on:    T-012. May run at the same time as T-014 (different files; the contract below is fixed by this plan).
Read first:    SECURITY B2, B3, B4, B6, V3, V4, L1, L2, C1, C4
Files allowed: src/server/m0/probe.js
Done when:     `doGet()` calls a private `isOwner_()` that compares `Session.getActiveUser().getEmail()` with the Script Property `OWNER_EMAIL`, refuses when either is empty, and returns a plain "Not available" page with an error number and nothing else (B2, L2). The page is built with `HtmlService.createHtmlOutputFromFile('client_m0_probe')`, `.setTitle('M0 probe')`, `.addMetaTag('viewport','width=device-width, initial-scale=1, viewport-fit=cover')` and `.addMetaTag('apple-mobile-web-app-capable','yes')`, and **never** `setXFrameOptionsMode(ALLOWALL)` (B6). Exactly one function without a trailing underscore is callable from the page: `m0Ping()`, which returns `{ ok: true, who: 'owner', when: <ISO string> }` and throws for anyone else. Everything else ends with `_` (B3). There is no `doPost` (B4). No amount, name, address, script id or email is written to a log (L1, C1). The file carries a header comment: "Throwaway M0 probe. Deleted in T-022." Each `addMetaTag` call is wrapped in try/catch so a refused tag cannot break the page; `m0Ping()` also returns `meta: { viewport, appleCapable }` (true or false, found by trying the same calls on a blank HtmlOutput).
Security:      B2, B3, B4, B6, L1, L2, V4, C1
Status:        todo
```

```
ID:            T-014
Goal:          Throwaway probe page that measures what the iPhone home screen actually gives us.
Agent / model: picasso / sonnet (score 1+1+0 = 2; Treka on Opus 5)
Depends on:    T-012. May run at the same time as T-013.
Read first:    SECURITY V3, V4, V7, B7; PRD 10; design-pack/BUILD-NOTES.md (tokens only)
Files allowed: src/client/m0/probe.html
Done when:     The page shows, each as a labelled row written with `textContent` only (V3) and no `innerHTML` anywhere: `navigator.standalone`, `matchMedia('(display-mode: standalone)').matches`, the four `env(safe-area-inset-*)` values read from a probe element's computed style, `window.innerWidth/innerHeight`, `visualViewport.width/height/offsetTop`, `devicePixelRatio`, `matchMedia('(prefers-color-scheme: dark)').matches`, whether the document is inside an iframe (`window.top !== window.self`), `visualViewport.scale` before and after focusing the 16 px input, and the `meta` result from `m0Ping()`. It draws one 44 px tap target and one 16 px input so the Owner can judge (PRD 10). It loads **no outside font, script, style or image** (V7) and uses the system font stack plus two of the dark tokens, so the page is readable but is not a design. A "Check access" button calls `m0Ping()` through `google.script.run` and shows ok or the error number. A "Copy results" button copies the rows as plain text for the Owner's report. Header comment: "Throwaway M0 probe. Deleted in T-022."
Security:      V3, V4, V7
Status:        todo
```

```
ID:            T-015
Goal:          Security review of the manifest and the probe before anything is deployed, plus the written list of callable functions.
Agent / model: shield / opus-5 (fixed by his file)
Depends on:    T-012, T-013, T-014
Read first:    the three files above; SECURITY 4, 5, 6, 12
Files allowed: docs/SECURITY-REVIEW.md
Done when:     The file has an M0 section that passes or blocks each of B1, B2, B3, B4, B6, P1, V3, V4, V7, L1, L2, C1, C4, T2, and lists the callable surface as exactly `doGet` and `m0Ping` (B3). A block names the file and the line. Nothing is deployed until this says pass.
Security:      B1-B6, P1, V3, V4, V7, L1, L2, C1, C4, T2
Status:        todo
```

```
ID:            T-016
Goal:          The Owner runs both M0 tests on his own phone and account and reports the answers.
Agent / model: Owner, guided by docs/M0-DEPLOY.md and docs/M0-SHORTCUT.md. No agent runs this.
Depends on:    T-010, T-011, T-015
Files allowed: none (the Owner reports in chat; Jarvis writes it down in T-021)
Done when:     Six checks are answered: 
               4b. Server check: set `OWNER_EMAIL` to an invented address, the Owner gets "Not available"; delete the property, still refused; then restore it. (B2)
               5b. An invented OTP-word message from the test sender produces no mail. (M1)
               Tats tests nothing in T-013 and T-014 (no Node surface); this task is their test.
               1. Home-screen launch: does Google sign-in finish inside the window, is it still signed in the next day, or does it bounce to Safari? (A2, K2)
               2. Layout: is there a Google banner above the app, is the page zoomed, does a 16 px input avoid zoom? (A1)
               3. Standalone and safe areas: every value the probe shows from the probe page, and what the icon and name on the home screen look like. (A3, K4)
               4. Access: a second Google account is refused, a signed-out private window is refused, `m0Ping()` says ok for the Owner. (R4, B1, B2)
               5. Shortcut: does the Message automation run with no confirmation, does the body reach the shortcut, **does the mail leave with no tap**, how long after the message arrives? (A4, A5, A6)
               6. Locked phone: same test with the phone locked in a pocket. (A7)
Security:      T2 (nothing is deployed, installed or shared without his yes)
Status:        todo
```

```
ID:            T-017a
Goal:          Manifest for a separate, throwaway Gmail probe project.
Agent / model: engy / sonnet (score 0+1+0 = 1; Treka, then Shield)
Depends on:    Q2 = separate account. If Q2 is no, stop and return to Shield.
Read first:    SECURITY P1, P2; section 2 (K7)
Files allowed: src/server/m0/appsscript.gmail-probe.json
Done when:     The file parses as JSON; `oauthScopes` holds only `https://www.googleapis.com/auth/gmail.readonly`; the advanced Gmail service is listed in `enabledAdvancedServices`; no `webapp` block, so nothing is deployed and there is no remote caller. `gmail.metadata` is not enough because it cannot return the body (K7).
Security:      P1, P2, B4
Status:        todo
```

```
ID:            T-017b
Goal:          Hand-run probe: prove the narrowest scope reads the forwarded mail and its sender checks, printing nothing private.
Agent / model: engy / sonnet (score 1+1+1 = 3; Treka on Opus 5, then Shield)
Depends on:    T-017a, T-018, T-016 check 5 (a fake mail exists). If check 5 fails, re-plan with a fallback.
Read first:    SECURITY P2, M1-M3, M6, D1, D4, L1, C1; PRD 7.1
Files allowed: src/server/m0/gmail-probe.js
Done when:     Uses only the advanced service (`Gmail.Users.Messages.list/get`); `GmailApp` and `MailApp` are forbidden. `EXPECTED_FROM` and `GMAIL_LABEL` come from Script Properties; no address or label is in the file. One function without a trailing underscore, run by hand, reads at most 5 messages of at most 10,000 characters and prints only: count, From matches yes/no, To or Delivered-To matches yes/no, spf/dkim/dmarc verdicts, body length, OTP word found, first 8 characters of the fingerprint (printing only; the stored key is the full 64 characters). It calls `summariseMessage_` and does not recompute it. No message text, address, amount or card digit is printed or placed in a thrown error. It writes, sends, deletes and schedules nothing. The probe project is not shared (B5).
Security:      P1, P2, P3, B5, M1, M2, M3, M4, M6, M7, C1, D1, D2, D4, L1
Status:        todo
```

```
ID:            T-018
Goal:          Fix the "core module" pattern: one pure function that both Apps Script and Node can load, so PRD 5 can be tested automatically later.
Agent / model: engy / sonnet (score 1+1+1 = 3; Treka on Opus 5)
Depends on:    none. May run at the same time as T-010 or T-011.
Read first:    AGENTS.md folder map; PRD 5; SECURITY I3, I4, L1
Files allowed: src/server/core/redact.js
Done when:     The file defines `summariseMessage_(text, otpWords, sha256Hex)`, pure and with no Google calls (the caller passes the hash function), returning `{ length, hasOtpWord, fingerprint, fingerprintVersion: 1 }` and never the text. The header comment states the normalisation steps behind the fingerprint. OTP words are matched with `includes()` on a lowercased copy, no regular expression. The length cap belongs to the caller. It ends with `if (typeof module !== 'undefined') { module.exports = { summariseMessage_ }; }`. No `package.json` is added. T-017b pasting it as `core_redact.gs` proves the guard line works in Apps Script.
Security:      L1, I3 (groundwork), T3
Status:        todo
```

```
ID:            T-019
Goal:          First automatic test, proving the test harness runs with no install.
Agent / model: tats / sonnet (score 1+1+0 = 2; Treka on Opus 5)
Depends on:    T-018
Read first:    T-018's file; SECURITY L1, C4; AGENTS.md "Real data stays out"
Files allowed: tests/redact.test.js, tests/manifest.test.js
Done when:     `node --test "tests/**/*.test.js"` passes, real output pasted (a bare directory argument fails on Node 22). Invented text only: normal purchase line, OTP word, empty string, 50,000 characters (finishes quickly), and `=`, `<img src=x onerror=alert(1)>`, a line break. Each case asserts the exact set of returned keys; non-empty cases also assert no value contains the input. The test passes its own SHA-256 from `node:crypto`.
Security:      L1, C4, V5 (groundwork)
Status:        todo
```

```
ID:            T-020
Goal:          Security review of the Gmail probe and of what the M0 results mean for M5.
Agent / model: shield / opus-5
Depends on:    T-017a, T-017b, T-019, and the Owner's printed output
Read first:    SECURITY 5, 7, 9; the two M0 result sets
Files allowed: docs/SECURITY-REVIEW.md (never at the same time as T-015)
Done when:     The file records: pass or block on P1, P2, M1, M2, M3, M6, M7, D1, D4, L1; whether `gmail.readonly` is accepted as "the narrowest that works" and what is given up; whether the sender check (From plus Authentication-Results) is strong enough for M2 with a separate app account; and his ruling on the D4 question — deleting the mail later needs a wider scope (A9), so either the mail stays and only our stored copy is deleted, or M5 asks for `gmail.modify` with his approval. He also notes for M5: require dmarc=pass with From-domain alignment, and make the stored fingerprint an HMAC keyed from a Script Property.
Security:      P1, P2, M1, M2, M3, M6, M7, D4, L1
Status:        todo
```

```
ID:            T-021
Goal:          Write both M0 results down, with the decisions they force. This is the line that finishes M0.
Agent / model: jarvis / session model (score 1+1+1 = 3)
Depends on:    T-016, T-017b, T-020
Read first:    everything produced in M0
Files allowed: docs/M0-RESULTS.md
Done when:     The file answers R1 to R4 with yes, no or partly; holds every value the probe shows from check 3 and the answers from T-016; holds the printed lines from T-017b; names which assumptions A1 to A9 held and which did not; states the chosen route for bank messages (mail without a tap, or a named fallback from section 2); states what the front end must now assume about safe areas, standalone mode and the Google banner, as an instruction carried into M2; lists any extra scope the editor asked for during authorisation; and says in one line whether M1 may start. No script id, address, real sender or real message text is in it (C1, D1). It records the date the code was pasted. Reviewed by Treka.
Security:      C1, D1, D2, L1, T2
Status:        todo
```

```
ID:            T-022
Goal:          Delete the throwaway M0 probe code.
Agent / model: treka / sonnet (score 0+1+0 = 1, small and low risk; Shield signs it off since Treka did the work)
Depends on:    T-021 accepted
Read first:    docs/M0-RESULTS.md
Files allowed: src/server/m0/probe.js, src/client/m0/probe.html, src/server/m0/gmail-probe.js, src/server/m0/appsscript.gmail-probe.json (deletions only)
Done when:     The four files are gone, `src/appsscript.json`, `src/server/core/redact.js` and `tests/redact.test.js` are untouched, `node --test "tests/**/*.test.js"` still passes with its real output pasted, and nothing else in the repository refers to `m0_probe` or `client_m0_probe` (`grep -rn m0_probe src tests` finds nothing; files are deleted one by one).
Security:      none
Status:        todo
```

### M0 order and what can run together

```
Owner O1..O3
   └─ T-010 (jarvis, Shortcut steps)  ─────────────┐
   └─ T-012 (engy, manifest) ─┬─ T-013 (engy)      │
                              └─ T-014 (picasso)   │   T-013 and T-014 together
                                 └─ T-015 (shield) │
   T-011 (jarvis, deploy steps, needs T-012) ──────┤
                                                   ▼
                                              T-016 (Owner, both tests)
                                                   │
                                   T-017a,b (engy, Gmail probe) ── T-020 (shield)
   T-018 (engy) ── T-019 (tats)   [any time, independent]       │
                                                   T-021 (jarvis, results) ── T-022 (treka)
```

Two agents at most at once, as AGENTS.md says. The natural pairs are T-013 with T-014, and T-018 with T-010.

---

## 4. Milestones 1 to 6 (outline)

Each is detailed at its own kickoff, after the one before it has closed.

**M1 · Data and security base** — *finished when: Sheet, access checks and backup work; Shield passes the M1 rules.*
Archy designs `docs/DATA-MODEL.md` for all 14 tabs in PRD 8 with ids, types, piastre integers, `created`/`updated`/version for optimistic locking, and the closed-not-deleted rule; `src/server/data/` for read, write, lock (I1), request id (I2) and the server-side validator (V1, V2, V5, V6). Engy builds the Owner check used by every call (B2), the log (I5, L1, L3), the error numbers (L2) and the monthly backup with a restore that is actually tested (K1, K2). Shield's first full review. Decide clasp or paste at the kickoff. Owner creates the invented test Sheet (C4).

From the data review, M1 must also settle: a People table linked from Loans; a request id on writable tabs (I2); a CardStatements table; a `cycle` on bill and installment payments; `is_salary`; a PaydayExceptions table; Review guess split into columns with full fingerprint and message id; a sign for corrections; required and forbidden fields per transaction type; `link_type` + `link_id` for goals; `schema_version` and a migration runner; due days 29-31 fall on the month's last day; plain-text date and id columns; every Settings key listed (addresses and ids stay in Script Properties); `source`, `external_ref` and `opening_date` reserved for import; Log `record_type`; the I4 total check helper; backups placed where a future Drive scope cannot reach.

**M2 · Add, edit, delete, history, accounts, setup** — *finished when: balances equal transactions in all tests.*
Picasso rebuilds the approved screens from the design against real server calls, with the font decision from section 5 below. Gaps G6, G9, G12, G13 and the edit/delete checks gap (G15 below) land here. Every save goes through M1's validator; nothing in the page is trusted (V1). Tats writes the balance-equals-transactions tests over invented data.

**M3 · Home, cycle, budgets, bills, checklist, cards, installments, loans** — *finished when: all reference numbers in PRD 5 match.*
One function per rule in `src/server/core/` (PRD 5), used by every screen. Gaps G1, G2, G3, G4, G5, G10, G11. Tats turns the eleven reference numbers into automatic tests with today fixed at 27 December 2026. Q1 must be answered before this starts.

**M4 · Wealth and Insights** — *finished when: totals match Home everywhere.*
Slideshow, savings in USD and EUR, investments, assets, goals, people. The cross-check of I4 (the parts of every total add up, and a mismatch warns instead of showing a wrong number) is built here and used by all screens. "Hide amounts" (B7) fits here.

**M5 · Prices, bank messages, review, reminders** — *finished when: unknown messages always reach review, and no duplicates.*
Only now is the bank route built, on whatever M0 proved. Parsing, the duplicate fingerprint (M4), review states (M5), the "message can only create" rule (M7), the price source with its 15 % guard (P5) and the whitelist (P3), reminders and the automatic new cycle. Q4 and Q5 needed before it starts. The D4 seven-day deletion is built here and settles the conflict in section 5.

**M5 blocker (from T-018):** before any real message is processed, close the two `todo` tests in `tests/redact.test.js` (other invisible characters hide an OTP word; a zero-width space as the only separator joins words, which needs a second matching pass), and decide the word list so ordinary shop names are not flagged. The stored duplicate key also needs the message id or arrival time, so two identical purchases both count.

**M6 · Release** — *finished when: Shield, Tats and Treka sign off; the Owner has used it for a week with test data, then starts clean.*
The whole checklist in SECURITY 13 with proof per line, the 5,000-transaction and 4-second checks from PRD 10, a restore test (K2), "Delete all my data" (K5) and the export warning (K4).

---

## 5. Carried forward: gaps PRD 9 does not list, and conflicts

| # | What | Where it is fixed |
|---|---|---|
| G14 | The prototype loads IBM Plex Sans from `fonts.googleapis.com`. V7 forbids outside fonts. IBM Plex is OFL-licensed so it may be bundled, but four weights as base64 inside the page costs roughly 150-200 KB against PRD 10's 4-second target | **Owner decision needed before M2.** Default if he does not choose: system font stack, same sizes and weights, design otherwise unchanged |
| G15 | Editing or deleting a transaction in the prototype skips the no-negative-balance and card-limit checks of PRD 4 | M2, as its own task; same server check as on create |
| G16 | PRD 5's reference numbers are a table, not tests | M3, Tats; the fixture is built in M2 |
| G17 | The prototype builds HTML by substituting data into template strings. V3 and V4 forbid that with stored text | M2: Picasso renders with DOM methods and `textContent`. Note that Apps Script's own `<?!= include(...) ?>` for static sub-files is unavoidable and is allowed only for files, never for stored data — Shield confirms this in M1 |
| G18 | The prototype's `viewport-fit=cover` and `apple-mobile-web-app-status-bar-style` meta tags cannot be served by HtmlService (K1). Safe-area padding in the design may be unreachable inside Google's iframe | Measured in T-016 check 3; the rule for the front end is written in `docs/M0-RESULTS.md` and applied in M2 |
| G19 | No agent may write in the repository root, so no `package.json`, lint config or `.nvmrc` can be added by the team. Only the Owner or Treka can | Avoided by design (T-018). Raise it only if a real need appears |
| C-1 | PRD 2 says the upload route is clasp; SECURITY C3 and T2 require the Owner's yes and a pinned version, and this session cannot install anything | M0 uses paste and records the deviation (T-011). PRD is not changed |
| C-2 | `design-pack/BUILD-NOTES.md` stores 21K and 18K gold prices in the Prices tab; PRD 7.2 says they are calculated from 24K. PRD wins over the design. But PRD 5 needs 21K = 5995 and the karat ratio gives 5993.75 | M1: store 24K, USD, EUR, plus optional 21K and 18K overrides (PRD 7.2 allows hand entry). Derive only when no override, rounded to whole piastres. The test data sets the override |
| C-3 | BUILD-NOTES' column lists differ from PRD 8 (person/due/asset versus loan id/holding id/bill id/installment id/message id; Categories without an id). PRD wins | Archy in M1 |
| C-4 | PRD 6.3 shows the original message on the To-review screen; SECURITY D4 deletes that text within 7 days. SECURITY wins | M5: an item older than 7 days keeps its guess and shows "message removed"; the Owner is told to clear review within a week |
| C-5 | PRD 7.1 needs the message body in the email; K6 says Apple may require a tap to send mail | The whole point of T-016 check 5; fallbacks in section 2 |

---

## 6. Decisions for the Owner (PRD 12) and when they are needed

| # | Question | When | Default used until then |
|---|---|---|---|
| Q2 | May the app use a separate, free Google account? | **Before M0 starts.** Everything in M0 (which account deploys, which mailbox receives, which address the Shortcut sends from, what "the Owner's address" means in M2) depends on it | Yes, separate account; SECURITY A2 recommends it |
| Q5 | Sample bank messages, numbers and names changed | **Partly before M0** (T-010 needs the sender string and the shape of the purchase wording to set the filter); the rest before M5 | Blocked: no invented sample, no realistic Shortcut filter |
| Q1 | Does the bank already include the whole installment in the card balance it shows? | Before M3; Archy keeps the M1 data model able to answer either way | No; card balance and installments kept apart |
| Q3 | Import the 2026 spreadsheet history? | At the M1 kickoff (it shapes the data model) | No; start fresh with opening balances |
| Q4 | Which gold price, buy or sell? | Before M5 | Buy-back, what a shop would pay |

Also for the Owner, outside PRD 12: **the font question (G14)** before M2.

---

## 7. Owner actions, in order

| # | Action | Why | Blocks |
|---|---|---|---|
| O0 | Get the files: Jarvis gives the full text in chat, or Download ZIP of the right branch. Merging or pushing needs the Owner's yes | His Windows Git fails on a certificate | T-016 |
| O1 | Add `GIT_AUTHOR_NAME` and `GIT_AUTHOR_EMAIL` to the cloud environment (START-HERE.md A1). Git here is set to Claude, and `tools/commit.mjs` refuses in that case | SECURITY C6 | **every commit in the project** |
| O2 | Answer Q2; if yes, create the free Google account, turn on 2-Step Verification with a passkey, keep backup codes offline, phone passcode and Face ID on | A1, A2, A3 | T-010, T-011 |
| O3 | Write one invented bank message in the bank's shape, with the sender name, numbers, shop and digits all changed | Q5, C4 | T-010 |
| O4 | Create a separate test Apps Script project and, in M1, a separate test Sheet, both with invented data | C4 | T-011, M1 |
| O5 | Run T-016 on his own phone and report the answers | PRD 11 | T-017b, T-021 |
| O6 | Say yes before each deploy, install, push or new permission | T2 | all of M0 |
| O7 | Decide clasp or paste at the M1 kickoff, and the font at the M2 kickoff | C3, V7 | M1, M2 |

---

## 8. Open questions for Jarvis

1. Is the Owner willing to put a second phone or number to use for T-016, so no real bank message is ever used? If not, the fake message has to come from another contact, and the Shortcut filter is tested against wording he invents.
2. If T-016 check 5 fails (Apple requires a tap), does he want the Drive-folder fallback explored in M0, or does he accept one tap per message and we move on to M1? The Drive route costs a wider permission and needs Shield.
3. `docs/M0-SHORTCUT.md`, `docs/M0-DEPLOY.md` and `docs/M0-RESULTS.md` are Jarvis's files because only he writes in `docs/`. Three documents is a lot of leader time; if he prefers, T-010 and T-011 can merge into one `docs/M0-OWNER.md`, at the cost of a longer single file.
4. Should `src/appsscript.json` be created in M0 at all, or should the probe use a throwaway manifest so the real one is designed with M1's scopes in front of us? This plan creates it now because B1 is cheap to get right once and Shield reviews it once.
