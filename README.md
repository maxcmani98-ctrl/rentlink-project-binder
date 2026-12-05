# Rentfolio

A rental management demo for a small property owner, renters and repair teams. Use the hosted link to demonstrate partial rent payments, printable receipts, late fees, in-app reminders and maintenance assignments. The sample portfolio uses fictional people and properties.

## Publish on GitHub Pages

1. Extract the ZIP. In GitHub create a repository, for example `rentfolio`. Choose a public repository if you are using GitHub Free.
2. Upload the **contents** of the extracted folder and commit them to `main`. On GitHub use **Add file → Upload files**. Check that `docs/index.html` appears directly under `docs` in the repository. A ZIP uploaded as a single file will not publish the app.
3. Open **Settings → Pages**. Under **Build and deployment**, select **Deploy from a branch**, choose **main** and **/docs**, then click **Save**. The Pages edition has no dependencies or build command.
4. After deployment, open **Visit site** from the Pages settings. For a repository named `rentfolio`, the address is usually `https://YOUR-USERNAME.github.io/rentfolio/`. Share that address for the interactive demo.

GitHub's [publishing source guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) explains the branch and folder settings.

## Rehearse the class demo

1. Open **Rent ledger**, find Hazel Morgan at Maple Court, unit 1A, and view her oldest installment. It starts at **$1,235** including a one-time $35 fee.
2. Choose **Switch demo role → Renter · Hazel Morgan**. Select **Pay demo rent**, choose that installment and enter **400**. The receipt shows **$400 paid** and **$835 remaining**. It can be reopened from **My receipts** and printed.
3. Open **My inbox**. A prior reminder keeps the amount due when it was issued. **View current balance** opens the revised ledger. The next day's check uses the new outstanding amount. Running a second check on the same day creates no duplicate notices or fees.
4. As Hazel, open **Maintenance → New request**. Enter “Kitchen sink is leaking,” choose **Plumbing**, describe the leak and submit. Switch to **Owner**, open the request and confirm the suggested **Northline Plumbing** team.
5. Switch to **Repair staff · Northline Plumbing**, open the job and choose **Start work**. Reopen it and select **Mark completed**. Switch back to Hazel to see **Completed**.

To repeat the demonstration, use **Owner → Portfolio → Reset sample data** and confirm. This resets only that site's demo data in the current browser.

## Where the data goes

| | GitHub Pages edition | Local server edition |
| --- | --- | --- |
| Start | Open the published URL | From `local-server`, run `node standalone/server.mjs` and open `http://127.0.0.1:7376` |
| Storage | IndexedDB in the visitor's browser, scoped to this project's URL path | SQLite file in `local-server/data/` |
| Roles | Switch freely among fictional users. Role switching is a presentation feature. | Classroom roles by default. Optional fixed account configuration is documented in the server guide. |
| Rent | Simulated renter payments and sample owner-recorded payments | Same classroom workflows and an optional server-side payment provider integration |
| Daily reminders | In-app. The page checks the Eastern billing date on use and while open. Reopening after time away issues the current day's reminder and catches up monthly installments. | In-app. The running server checks even when the browser is closed. |

Each visitor to the Pages link starts with their own copy. Roles in the same browser share that copy. Clearing the site's browser data removes it. Use fictional data for the public demo. The Pages edition takes no real payments and sends no email or SMS.

## Files and local preview

- `docs/` contains the entire website published by GitHub Pages.
- `docs/assets/ui.js` and `style.css` contain the interface. `ledger.js` contains the billing and repair rules. `storage.js` commits a payment and its receipt in one browser database transaction.
- `local-server/` contains the original downloadable Node/SQLite edition. See the [local server guide](local-server/README.md) for startup, account and checkout settings. The local database and the Pages demo have independent records.
- `tests/pages.test.mjs` checks the browser edition's billing and work-order rules. Run `node --test tests/pages.test.mjs` with Node 22.13 or later. From `local-server`, use `node --test standalone/verify.test.mjs` for the server edition.

For a local preview of the **Pages edition**, open Terminal in the extracted folder and run:

    python3 -m http.server 8000 --bind 127.0.0.1 --directory docs

Open `http://127.0.0.1:8000/`. Serving the files over HTTP lets the browser load the JavaScript modules. Stop the preview with Control+C.
