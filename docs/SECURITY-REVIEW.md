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
