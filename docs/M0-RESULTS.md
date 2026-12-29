# M0 results

Date: 29 Dec 2026. Code uploaded with clasp 3.4.1 on the same day. Tested by the Owner on his iPhone, with invented messages only.

## Test page
| Check | Result |
|---|---|
| Owner is recognised on the iPhone | Passed (`access ok: true`) |
| Opens full screen from the home screen | Passed, after adding the icon again |
| Typing in a box does not zoom the page | Passed (scale 1 before and after) |
| A private tab without sign-in is refused | Passed (Owner's report) |
| Server refuses with error 101 when it cannot match the Owner | Seen once. Deleting the property was not tested |
| Google banner | Shows at the top. Accepted: no setting removes it on a free account, as far as we know |
| Safe-area values | All 0 inside Google's frame. Check the real screens near the notch and bottom bar in M2 |
| Still signed in the next day | Not tested yet |

## Home screen icon
- The page's favicon setting changed the web tab only, not the iPhone home screen.
- A Web Clip profile made by the Owner on his computer gave **his own picture and full screen**.
- The profile contains the app address, so it is never committed or shared. A new address needs a new profile.

## Shortcut: forwarding a message
| Check | Result |
|---|---|
| Runs and sends the email with no tap | Passed |
| A message with the word `code` sends nothing | Passed |
| Works with the phone locked | Passed |
| The email holds the whole message | Passed |

Not tested: the Arabic words in the filter, and real bank senders. The known gaps in code detection (two `todo` tests) must be closed before M5.

## Not done
The Gmail filter works: the Owner confirmed the test emails appear under `MM-bank`.

The Gmail reading test (the server reading that mail) is not done yet.

## Owner's decision on the mail account
Bank messages go to the Owner's **main** account, with a Gmail filter that labels them `MM-bank`. This departs from SECURITY A2 (a SHOULD): the reading permission covers all mail in that account. Before M5: the code reads only that label, A1 (2-Step Verification) is confirmed, the Gmail reading test's plan (T-017, written for a separate account) is checked again, and the sent copies are deleted as well as the labelled ones (D4).
