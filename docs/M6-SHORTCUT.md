# M6 step 3: the Shortcut for HSBC and Banque Misr

The phone decides what leaves it, so code messages must be stopped here. Build and test with a friend's number first, then change the sender to the banks. Never send a real bank message or address to the chat.

## Before you start
- Your Gmail account is in the iPhone **Mail** app.
- In Gmail on the web, one filter: **To** `yourname+mmbank@gmail.com` → **Apply label** `MM-bank`. Skip if you made it earlier.

## Build it
1. **Shortcuts → Automation → + → Message**.
2. **Sender:** your friend's contact. Leave **Message Contains** empty.
3. **Run Immediately**, **Notify When Run** off, then **Next → New Blank Automation**.
4. **Get Text from Input**, with input **Shortcut Input** (the message).
5. **Match Text** on that text, with exactly this pattern:

```
(?i)(otp|code|verification|password|one time|passcode|رمز|كود|كلمة المرور|كلمة السر|الرقم السري)
```

6. **If**: **Matches** **has any value**. Inside **If**: **Stop This Shortcut**.
7. Inside **Otherwise**: **Send Email**
   - To: `yourname+mmbank@gmail.com`
   - Subject: `MM bank`
   - Body: the text from step 4, nothing else
   - **Show Compose Sheet** off

## Test with invented messages
Ask your friend to send each one.

| # | Message | Expected |
|---|---|---|
| 1 | `Your code is 123456` | No email |
| 2 | `رمز التحقق 123456` | No email |
| 3 | `كود التأكيد 123456` | No email |
| 4 | `Purchase of EGP 12.34 at TEST CAFE` | One email, labelled `MM-bank`; within 15 minutes it shows in **To review** |

Check 1 to 3 in Gmail **Sent** too: nothing there. Then **Ignore** the test in the app and delete its emails.

## Point it at the banks
1. Edit the automation's **Sender** to HSBC and Banque Misr (or make one copy for each).
2. If iOS will not let you choose a sender that is a name instead of a number, stop and say so. Do not switch to matching by words.
3. **Turn the automation off.** It goes on only at the clean start (step 6).

## Good to know
- Balance, salary and transfer messages from the banks are forwarded too (rule M1 is not fully met).
- A code message worded without any of the words above would be forwarded. If a bank words one differently, add the word to the pattern and tell me, without the message.
