# Install Money Manager from scratch

About an hour. You end with an icon on your phone that opens your own private copy.

## What you need
- A computer (Windows or Mac) and your phone (iPhone or Android).
- A Google account with **2-Step Verification** on. A new account used only for this app is the safest.
- This repository: you need to be able to open it on GitHub.
- [Node.js](https://nodejs.org) (the LTS version) and [Git](https://git-scm.com/downloads).

Keep these to yourself, and never paste them into a chat: your password, your app PIN, the **Script ID** and the web app address ending in `/exec`.

Commands are for **Windows PowerShell**. On a Mac, use Terminal and type `clasp` where you see `clasp.cmd`.

## 1. Make your Sheet and script
1. Open [script.google.com/home/usersettings](https://script.google.com/home/usersettings) and turn **Google Apps Script API** on.
2. Create a new Google Sheet and name it `Money`. **Do not share it.**
3. In the Sheet: **Extensions → Apps Script**.
4. In the script editor: **Project Settings** (gear) → **Script properties** → add `OWNER_EMAIL`. The value is the address of this Google account.
5. On the same page, copy the **Script ID**.

## 2. Put the app into your script
```bash
git clone https://github.com/abdallhsaid696-tbm/Money-Management.git money-management
```

```bash
cd money-management
```

If there is no `src` folder, switch to the branch that holds the app:

```bash
git checkout claude/modest-clarke-kczeit
```

```bash
npm install -g @google/clasp
```

```bash
clasp.cmd login
```

Sign in with the same Google account. Then create the file that says which script is yours. Paste the Script ID when asked (on Windows):

```bash
$id = (Read-Host 'Script ID').Trim(); Set-Content .clasp.json "{`"scriptId`":`"$id`",`"rootDir`":`"src`"}" -Encoding ascii
```

On a Mac:

```bash
printf 'Script ID: '; read id; echo "{\"scriptId\":\"$id\",\"rootDir\":\"src\"}" > .clasp.json
```

```bash
clasp.cmd push
```

If it asks to overwrite the manifest, answer **y**. Reload the script editor: you should see the `server` and `client` files.

## 3. Prepare the Sheet and the timers
In the script editor, choose each function in the list at the top and press **Run**:

| Function | What it does | Needed? |
|---|---|---|
| `setupSheet` | Makes the tabs | Yes |
| `setupDailyPrices` | Gold, currency and holidays each morning | Yes |
| `setupMonthlyBackup` | A backup copy in your Drive each month | Yes |
| `setupReminders` | An email before something is due | Yes |
| `setupMailReader` | Reads forwarded bank messages every 15 minutes | Only with step 6 |

The first time, Google asks for permission. Because the script is your own and Google has not reviewed it, you see a warning: **Advanced → Go to the project → Allow**. The permissions are: your email address, this Sheet, the files the app makes in your Drive, sending you email, reading your mail (only the label `MM-bank` is asked for in the code), connecting to the price and holiday sites, and running timers.

Each run should print `"ok":true` in the log at the bottom.

## 4. Publish it, for you only
1. **Deploy → New deployment** → gear → **Web app**.
2. **Execute as: Me**.
3. **Who has access: Only myself**. Never choose anything else.
4. **Deploy**, then copy the address ending in `/exec`.

## 5a. Put it on an iPhone
**Simple way**
1. Open the `/exec` address in **Safari** and sign in with the same Google account.
2. **Share → Add to Home Screen**. Turn **Open as Web App** on if you see it.
3. Name it `Money` and open the new icon.

**With the app's own picture** (instead of the simple way)

Make a small settings file in your home folder, outside the project. In the project folder, on Windows:

```bash
$url = (Read-Host 'exec address').Trim()
$icon = [Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\docs\icon.png"))
$a = [guid]::NewGuid(); $b = [guid]::NewGuid()
Set-Content "$HOME\money.mobileconfig" -Encoding ascii -Value "<?xml version=`"1.0`" encoding=`"UTF-8`"?><plist version=`"1.0`"><dict><key>PayloadContent</key><array><dict><key>PayloadType</key><string>com.apple.webClip.managed</string><key>PayloadIdentifier</key><string>money.manager.webclip</string><key>PayloadUUID</key><string>$a</string><key>PayloadVersion</key><integer>1</integer><key>Label</key><string>Money</string><key>URL</key><string>$url</string><key>FullScreen</key><true/><key>IsRemovable</key><true/><key>Icon</key><data>$icon</data></dict></array><key>PayloadDisplayName</key><string>Money Manager</string><key>PayloadIdentifier</key><string>money.manager</string><key>PayloadType</key><string>Configuration</string><key>PayloadUUID</key><string>$b</string><key>PayloadVersion</key><integer>1</integer></dict></plist>"
```

On a Mac:

```bash
python3 -c 'import plistlib,uuid,pathlib; url=input("exec address: ").strip(); clip=dict(PayloadType="com.apple.webClip.managed",PayloadIdentifier="money.manager.webclip",PayloadUUID=str(uuid.uuid4()),PayloadVersion=1,Label="Money",URL=url,FullScreen=True,IsRemovable=True,Icon=pathlib.Path("docs/icon.png").read_bytes()); pathlib.Path.home().joinpath("money.mobileconfig").write_bytes(plistlib.dumps(dict(PayloadContent=[clip],PayloadDisplayName="Money Manager",PayloadIdentifier="money.manager",PayloadType="Configuration",PayloadUUID=str(uuid.uuid4()),PayloadVersion=1)))'
```

Then:
1. Email `money.mobileconfig` to yourself and open the attachment in Apple's **Mail** app. You should see **Profile Downloaded**.
2. At once: **Settings → General → VPN & Device Management → Money Manager → Install**. It says *Unverified* because you made it yourself. It should only add a **Web Clip**: if it lists anything else, cancel.
3. Delete the email and the file. The file holds your private address.

## 5b. Put it on an Android phone
1. Open the `/exec` address in **Chrome** and sign in with the same Google account.
2. Menu **⋮ → Add to Home screen** (on some phones **Install app**).
3. Name it `Money` and open the new icon.

The app has been used on iPhone, not yet tried on Android. Android may show Chrome's address bar and its own icon picture; the app works the same.

## 6. Bank messages (optional)
The phone emails each bank message to you, and the app reads it. You can skip this and add entries by hand.

**First, in Gmail on a computer:** make one filter: **To** `yourname+mmbank@gmail.com` → **Apply label** `MM-bank`. Only mail you sent yourself is accepted.

**The rule that matters:** messages with codes and passwords must never leave the phone. Every setup below stops them first, with this pattern:

```
(?i)(otp|code|verification|password|one time|passcode|رمز|كود|كلمة المرور|كلمة السر|الرقم السري)
```

### iPhone (tried and working)
Add your Gmail account to the **Mail** app, then **Shortcuts → Automation → + → Message**:
1. **Sender:** first a friend's contact, for testing. **Run Immediately**, **Notify When Run** off, then **New Blank Automation**.
2. **Get Text from Input**, using **Shortcut Input**.
3. **Match Text** on that text with the pattern above.
4. **If** Matches **has any value** → **Stop This Shortcut**.
5. In **Otherwise** → **Send Email** to `yourname+mmbank@gmail.com`, subject `MM bank`, the body is the text from step 2 only, **Show Compose Sheet** off.

### Android (not yet tested)
Android has no built-in equivalent. It needs an automation app such as MacroDroid, which must be allowed to **read all your SMS**. That is a real risk: use a well-known app from Google Play, or skip this step.

Build the same rule: when an SMS arrives from your bank; if the text matches the pattern above, **do nothing**; otherwise email the text, and nothing else, from your own Gmail to `yourname+mmbank@gmail.com` with subject `MM bank`.

### Test before using real banks
Have a friend send these invented messages:

| Message | Expected |
|---|---|
| `Your code is 123456` | No email, nothing in Sent |
| `رمز التحقق 123456` | No email, nothing in Sent |
| `Purchase of EGP 12.34 at TEST CAFE` | One email labelled `MM-bank`, in **To review** within 15 minutes |

Only when all pass, change the sender to your bank. Balance and transfer messages are forwarded too, and a code message worded without any of those words would be forwarded: add the word to the pattern if your bank words one differently.

## 7. First use
1. The app asks for your accounts and today's balances, and your payday.
2. **Settings → App lock:** set a 6-digit PIN.
3. **Settings → Gold and currency prices → Get today's prices.**
4. **Settings → Sharing check:** it should say nothing is shared.

## Updating later
```bash
git pull
```

```bash
clasp.cmd push
```

Run `setupSheet` again, then **Deploy → Manage deployments → pencil → New version → Deploy**. The address stays the same.

## If something goes wrong
| What you see | Do this |
|---|---|
| `clasp.cmd` is not recognised | Close PowerShell, open it again |
| Git says there is a certificate problem (Windows) | `git config --global http.sslBackend schannel` |
| `Not available (error 101)` | `OWNER_EMAIL` must be exactly the account you deployed from and are signed in with |
| "Unable to open the file" on the phone | The browser is signed in to another Google account: keep only this one, or use a private window |
| A banner from Google at the top | Normal for Apps Script apps; it cannot be removed |
| Forgot your PIN | Script editor → **Project Settings → Script properties** → delete `PIN_HASH` |
