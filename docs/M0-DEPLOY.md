# M0: put the test page on your iPhone

Time: about 15 minutes. You need a computer, your iPhone and your Google account with 2-Step Verification on.
The test page holds no money data. It only asks Google for your email address, to check it is you.

## 1. Get the three files
We paste the files by hand for this test, so nothing needs installing. Whether to use an upload tool (clasp) is decided at the start of milestone 1.

1. In your browser, signed in to GitHub, open your repository. Choose the branch `claude/modest-clarke-kczeit`, then **Code → Download ZIP**.
2. Extract the ZIP. You need:

| File in the ZIP | Name in the Google editor |
|---|---|
| `src/appsscript.json` | `appsscript.json` |
| `src/server/m0/probe.js` | `m0_probe.gs` |
| `src/client/m0/probe.html` | `client_m0_probe.html` |

Right-click each file, choose **Open with**, then **Notepad** (do not double-click it). To copy a whole file: Ctrl+A, then Ctrl+C.

## 2. Create a new, empty project
1. Open https://script.google.com and choose **New project**. Do not create it from inside a Sheet.
2. Name it `M0 probe`.
3. Open **Project Settings** (gear). Tick **Show "appsscript.json" manifest file in editor**.
4. On the same page, under **Script Properties**, add property `OWNER_EMAIL`. The value is the address of the account you will deploy from (shown at the top right of the editor). Save.

## 3. Paste the code
1. In the editor, open `appsscript.json`, replace everything with the file's text.
2. Rename `Code.gs` to `m0_probe` and replace everything with the text of `probe.js`.
3. Press **+** next to Files, choose **HTML**, name it `client_m0_probe`, and replace everything with the text of `probe.html`.
4. Save (Ctrl+S). Check the three names match the table, and that the only function names in `m0_probe` without an underscore at the end are `doGet` and `m0Ping`.

## 4. Deploy, for you only
1. **Deploy → New deployment**, press the gear and choose **Web app**.
2. **Execute as: Me**.
3. **Who has access: Only myself**. Never choose "Anyone".
4. Press **Deploy**, then **Authorize access**. If no permission window appears here, it appears the first time you open the address.
5. Google should ask only to **see your primary email address**. If it asks for anything more, press Cancel and tell Jarvis.
6. Copy the **Web app** address. Use the one that ends in `/exec`, not `/dev`. Keep it to yourself and do not put it in the project or the chat.

Press **Share** once, check that only you are listed and there is no link sharing, then close it without changing anything.

## 5. Tests on the iPhone
Open the `/exec` address in Safari (send it to yourself in Notes). Sign in if asked. Then tap **Share → Add to Home Screen**, and open the new icon.

| # | Do this | Write down |
|---|---|---|
| 1 | Open from the home screen. Close it. Open it again, and once more the next day | Did you have to sign in again? Did it jump to Safari? |
| 2 | Look at the screen, then tap the text box | Is there a Google banner on top? Is the page tiny or zoomed? Does it zoom when you tap the box? |
| 3 | Tap **Check access**, then **Copy results** | Paste the copied text in the chat. Describe the icon and its name |
| 4a | Open the address in a private tab and do not sign in with your own account. Then try a second Google account if you have one | Were both refused? |
| 4b | Do this one in Safari, pulling down to reload. In Project Settings change `OWNER_EMAIL` to `nobody@example.com` and reload the page. Then delete the property and reload. Then add your address back | Did both show "Not available (error 101)"? Does it work again? |

If an icon tap shows "unable to open the file" and you use several Google accounts in Safari, write that down too.

## 6. When you finish
Tell Jarvis the date you pasted the code and your answers. To switch the page off: **Deploy → Manage deployments → Archive**.
