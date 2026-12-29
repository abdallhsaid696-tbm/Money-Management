# M0: can the iPhone forward a message by itself?

Uses a made-up message only. Never use a real bank message or sender for this test.
Menu names can differ between iOS versions. If something is missing, send a screenshot.

## Before you start
- A second phone or contact that can text you. Save it as a contact.
- Your email account added to the iPhone **Mail** app.

## Build the automation
1. Open **Shortcuts → Automation → + → Message**.
2. **Sender**: your test contact. **Message Contains**: `TEST purchase`.
3. Choose **Run Immediately**, turn **Notify When Run** on, then **Next → New Blank Automation**.
4. Add **Get Text from Input** and set its input to **Shortcut Input** (the message).
5. Add **Match Text** on that text, with this pattern:
   `(?i)(otp|code|password|verification|رمز|كلمة السر)`
6. Add **If**: **Matches** **has any value**.
7. Inside **If**, add **Stop This Shortcut**.
8. Inside **Otherwise**, add **Send Email** (Mail):
   - To: your own address with `+mmtest` before the `@`
   - Subject: `MM test`
   - Body: the text from step 4
   - Open its options and turn **Show Compose Sheet** off.

## Test
| # | Do this | Write down |
|---|---|---|
| 5 | From the other phone send `TEST purchase EGP 10 at Demo Shop card 0000` | Did it run without asking? Did the email arrive without any tap? Was the text in it? How long did it take? |
| 5b | Send `TEST purchase code 1234` | No email should arrive |
| 6 | Lock your phone, wait a minute, send the first message again | Did the email arrive while locked? |

If iOS asks you to tap anything, write down exactly where. That is a valid result, not a mistake.

## Afterwards
Turn the automation off.
