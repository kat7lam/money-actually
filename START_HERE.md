# Money, Actually — GitHub + Google Sheets

This is the existing **continuous weekend story**, adapted for GitHub Pages and a private Google Sheet. No npm install or website build is needed. Keep `index.html` at the top level of your GitHub repository.

**One-time Google setup is required before collecting responses.** The quiz deliberately blocks new participation until `config.js` contains your collector URL. A ZIP uploaded to GitHub does not create a Google Sheet or an Apps Script deployment automatically.

## 1. Create the private responses spreadsheet

1. Create a new blank [Google Sheet](https://sheets.google.com). Name it **Money Actually Responses**.
2. Leave the Sheet's sharing setting **Restricted**. Share it only with your research collaborators if needed. Do not publish it to the web.
3. Choose **Extensions → Apps Script**.
4. Replace the contents of `Code.gs` in the editor with **all** of `google-apps-script/Code.gs` in this download. Save.
5. Select the `setup` function in the editor's toolbar and click **Run**. Complete Google's authorization for your own script. This creates two tabs, **Sessions** and **Decisions**, and stores the spreadsheet ID in Script Properties.
6. Open **Project Settings → Script properties → Add script property**. Add:

   | Property | Value |
   | --- | --- |
   | `ALLOWED_ORIGINS` | `https://YOUR_GITHUB_USERNAME.github.io` |

   Replace the username. Use the **origin only**, with no repository name and no trailing slash. For example, a website at `https://kat7lam.github.io/money-actually/` has origin `https://kat7lam.github.io`. If you use a custom domain, use that origin. Multiple origins can be comma-separated.

7. Choose **Deploy → New deployment → Web app**.
8. Set **Execute as: Me** and **Who has access: Anyone**. Deploy. The collector accepts anonymous quiz submissions; your spreadsheet itself stays private. If your college Google account does not offer anonymous access, use an account that permits it or ask your college administrator about an approved deployment.
9. Copy the **Web app URL** ending in `/exec`. Do not use the editor URL or the `/dev` test URL.
10. Open `config.js` in this download and paste that URL between the empty quotation marks:

```js
window.MONEY_CONFIG = {
  appsScriptUrl: "https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec"
};
```

The deployment URL is designed to be public. No Google password, OAuth token, private API key, spreadsheet contents, or participant records belong in GitHub.

## 2. Upload the site to GitHub

1. Unzip this download. Open the folder containing `index.html`.
2. Create a new GitHub repository, such as `money-actually`. A **public repository** works with GitHub's free Pages offering. Private-repository Pages availability depends on your GitHub plan.
3. Choose **Add file → Upload files**, and upload the **contents of this folder**, not the ZIP and not an extra enclosing folder. Commit the upload.
4. Go to **Settings → Pages**.
5. Under **Build and deployment**, choose **Deploy from a branch**, then **main** and **/(root)**. Save.
6. Open the published address GitHub shows. It will normally look like `https://YOUR_GITHUB_USERNAME.github.io/money-actually/`.

All website assets use relative paths, so a repository subfolder works. `.nojekyll` is included. If your browser's file picker hides it, this site also uses ordinary file names that work with the default Pages build.

## 3. Check saving before inviting participants

1. Open the GitHub URL in a private/incognito window.
2. Start a clearly labeled **test** session and select one answer. **Sessions** should contain an assignment, with no demographics yet and no rows for this session in **Decisions**.
3. Reload the quiz. Confirm that the same character, scene, and budget return.
4. Finish the story, enter a test reflection, and select **Submit responses**. Wait for **Responses submitted** and the receipt.
5. Check that `complete` becomes `TRUE`, all choices and the test reflection appear in Decisions, and the score is populated.
6. Record the test session's ID and exclude it from analysis. Use a separate test spreadsheet/deployment if you want production data to start entirely clean.

The save connection and Google authorization still need this live check in your account. Automated tests and a local simulated collector are included; they cannot verify your Google deployment permissions.

## 4. View and export responses

- **Sessions:** one row per assignment. For new sessions, demographics, progress, completion, and scores arrive together at submission.
- **Decisions:** one row per submitted answer, with choice text, amounts, condition, budget before/after, timing, chance outcomes, and final reflections. Older sessions can include choices saved before submission.
- To download a CSV, open the relevant tab in Sheets and choose **File → Download → Comma-separated values (.csv)**.
- Group Decisions rows by `session_id`. An unfinished participant has `complete = FALSE`.
- The participant's **Download my responses** button remains available after completing the quiz.
- A public researcher information page is available at `?research=1`. It does not expose records. Your private Google Sheet is the researcher dashboard.

## What stayed the same

The continuous story, choices, fictional budgets, optional earning scenes, scoring, lottery and investment odds, participant form, and study information come from the published version. Julia and John still alternate across starts; the payment label and cash/debit condition are assigned on the server. Choices and budgets are validated on the server. Participants cannot download someone else's individual responses through the public API.

Public aggregate charts retain the original minimum of 10 sessions and 5 in each nonempty answer, batches of 10, and related-group suppression. As in the original continuous-story implementation, completed repeat visits may appear in those charts; `repeat_visit` is available for your analysis. These are sessions, not verified unique people.

## Important details for this export

- After the initial assignment, choices and reflections are saved in this browser. Submission sends the full route and reflection answers to Apps Script. The receipt appears after the collector confirms the write. Retrying an unconfirmed submission reuses the same answers and leaves one set of records.
- The browser keeps a random credential for resuming and submitting an assignment for seven days. Sheets stores credential hashes. Clearing browser data or switching devices loses access to that browser's unsubmitted answers.
- The Google Sheet is authoritative. The `Sessions.game_json` value contains the full saved state. If writing the Decisions view is interrupted, retrying or restoring the session repairs it.
- `response_ms` measures time in the browser from displaying a scene until selecting an answer. For local play, `answered_at` is estimated from the assignment time and elapsed time in the browser. Decisions made in the new flow use `hosting_version = github-sheets-batch-v1`. Older server-saved steps retain their existing timing fields and version.
- This is intended for a modest college study. Apps Script quotas and spreadsheet reads/writes can limit performance with many simultaneous participants. The public submission endpoint is not bot-proof. An origin allowlist is a deployment check, not authentication; browsers can read the public deployment URL.
- No existing responses were copied into this download. Existing ChatGPT Site data stays with that site. Its owner-only [research desk](https://money-actually-college.kate77lam.chatgpt.site/research) remains the place to export the existing data.

## Troubleshooting

**“This study is not ready to collect responses yet.”** Check that `config.js` contains the `/exec` web app URL and that the updated file is committed to GitHub. Wait for Pages to publish and reload.

**Save not confirmed or request times out.** Verify anonymous **Anyone** access, **Execute as Me**, and an exact `ALLOWED_ORIGINS` value. Check Apps Script's **Executions** page for errors and quotas. A browser extension or blocked embedded content can also interfere. The app does not treat an opaque `no-cors` response as proof of saving.

**Updating an existing site to the batch flow?** Replace `Code.gs` in the Apps Script editor and save. Use **Deploy → Manage deployments → Edit → New version → Deploy** on the existing web app so its `/exec` URL and permissions carry over. Keep the existing Script Properties and Sheet headers. Deploy Apps Script before publishing the updated GitHub Pages files. The new collector supports the old page during this rollout.

**Changed the Sheet schema?** Keep the supplied headers intact. Use a new spreadsheet when changing schema. Do not sort or edit the response tabs while participants are actively submitting; copy them to another tab for analysis.

## Optional local preview and tests

With a current Node.js installation, run these commands from this folder. No packages need installing:

```text
node --test tests/sheets.test.mjs tests/client.test.mjs
node scripts/dev.mjs
```

Open `http://127.0.0.1:4173`. This explicitly labeled **LOCAL DEMO** uses an in-memory simulated Google Sheet. Those demo responses are not sent to Google and disappear when the server stops. Use the published GitHub URL for real data collection.

When changing shared game logic in `Code.gs`, run `node scripts/sync-game.mjs` to refresh the browser copy, `game.js`. `npm test` verifies that the two match.

## Enable the Iron & Kin raffle

1. In the study workbook, set **Share → General access → Restricted**. If the workbook is published through **File → Share → Publish to web**, stop publishing before you collect numbers.
2. In the existing Apps Script editor, replace `Code.gs` with the updated file, save, and run `setupRaffle`. Approve Google's read-only Drive permission if prompted. It lets the script check the study workbook's sharing. `setupRaffle` creates or reuses the **Phone numbers** tab and logs its link.
3. Use **Deploy → Manage deployments → Edit → New version → Deploy** on the existing web app. The raffle appears on the recap and does not check the Sessions or Decisions tabs for a matching submission.

The **Phone numbers** tab contains one row per distinct number and no quiz identifiers. `setupRaffle` leaves study responses and any entries in the former raffle spreadsheet intact.

## Reference documentation

- [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)
- [Creating a GitHub Pages site](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)
- [Google Apps Script web apps](https://developers.google.com/apps-script/guides/web)
- [Apps Script quotas](https://developers.google.com/apps-script/guides/services/quotas)

Source: published Money, Actually version 10, source commit `8f0143cf745c67fb6056df3243867665538538ea`. Export prepared November 28, 2026. The original live website was not changed.
