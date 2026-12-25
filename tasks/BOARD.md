# Board

Jarvis keeps this up to date. Card format: see AGENTS.md. Full cards are in `tasks/PLAN.md`.

| ID | Goal | Agent | Model | Status | Notes |
|---|---|---|---|---|---|
| T-001 | Write the plan | friday | opus-5 (score 5) | done | reviewed, fixes folded in |
| T-002 | Review plan: data | archy | opus-5 (score 5) | done | changes needed, applied |
| T-003 | Review plan: security | shield | opus-5 (score 5) | done | pass with notes, applied |
| T-004 | Review plan: buildable | treka | opus-5 (score 4) | done | changes needed, applied |
| T-010 | Owner steps: Shortcut test | jarvis | session | todo | waits for Q2 |
| T-011 | Owner steps: deploy test page | jarvis | session | todo | waits for Q2, T-012 |
| T-012 | App manifest | engy | sonnet | done | Treka, Shield passed; tested by Tats |
| T-013 | Probe server code | engy | sonnet | done | Treka approved, Shield passed |
| T-014 | Probe page | picasso | sonnet | doing | Treka fixes one line (second failed review) |
| T-015 | Security review of probe | shield | opus-5 | done | pass with notes; recheck after fixes |
| T-016 | Owner runs both tests | Owner | - | todo | |
| T-017a | Gmail probe manifest | engy | sonnet | blocked | needs Q2 = separate account |
| T-017b | Gmail probe reader | engy | sonnet | blocked | needs T-017a, T-016 |
| T-018 | Core function pattern | engy | sonnet | done | Treka approved, Shield passed; M5 blocker in plan |
| T-019 | First test | tats | sonnet | done | Treka approved |
| T-020 | Security review of Gmail probe | shield | opus-5 | todo | |
| T-021 | Write M0 results | jarvis | session | todo | |
| T-022 | Delete probe code | treka | sonnet | todo | |

## Milestone 0 kickoff: decisions

- M0 uses paste into the Apps Script editor, not clasp. Clasp is decided at the M1 kickoff.
- 21K and 18K gold get optional hand-entered prices, so the PRD reference totals hold.
- Posting to a public form is not a fallback. The Drive folder route is the last resort.
- The Owner approved the M0 plan and its one permission (userinfo.email).
- Open: Q2. The Owner chose his main account; Jarvis advised a separate one and is waiting for confirmation.
