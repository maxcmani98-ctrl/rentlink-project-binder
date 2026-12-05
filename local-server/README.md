# Rentfolio
A small rental portfolio manager. The classroom edition opens with invented data. It runs without installing JavaScript packages.

## Run on a Mac
Install Node.js 22.13 or later if needed. Unzip the full folder. Open Terminal in the unzipped Rentfolio folder and run:

    node standalone/server.mjs

Open http://127.0.0.1:7376 and keep Terminal running. Press Control+C to stop. The included Start-Rentfolio.command does the same thing on macOS. The first launch creates data/classroom.sqlite. Restarting retains changes. For a fresh rehearsal, close the server and run with a new database path, for example:

    RENTFOLIO_DB=./data/rehearsal.sqlite node standalone/server.mjs

Run the isolated verification suite with:

    node --test standalone/verify.test.mjs

## Roles and class demo
The classroom switcher lets one presenter act as owner, renter, or repair team. Do not enter personal tenant information into the classroom workspace. Use owner / Rent ledger to view Hazel Morgan's oldest installment at Maple Court, unit 1A. Its opening rent is $1,200 and its one-time fee is $35. Switch to Hazel, pay $400 on that installment, and show the $835 remaining balance. Receipts are printable. Before making the payment on demo day, confirm that you are using a fresh classroom database, or adapt the demonstration to its current balance.

Open Maintenance as Hazel and submit "Kitchen sink is leaking" under Plumbing. Switch to Owner, open the submitted request, and confirm Northline Plumbing. Switch to Repair staff / Northline Plumbing, start work, then mark it completed. Return to Hazel to see the status. Reminders preserve the balance at the time of delivery. Click View current balance in a reminder to see today's ledger.

## Dates and delivery
A billing check creates monthly installments through the current calendar month, including upcoming installments. Due days 1–28 are supported. A fee is assessed once when the due date plus the specified grace days has passed and unpaid rent remains. A receipt marks a payment after its due date as late, even during grace. An in-app reminder is created at most once per unpaid installment per day after grace. The notice stops after the full balance is paid. All billing days use America/New_York. Money is stored in whole cents.

The local process checks every minute and at startup. Closing the browser is fine. When the computer is off, the next check catches up installments and issues the current day's reminder. It does not invent historical messages for days the system was offline. Run a single pass without the web server with node standalone/server.mjs --daily. A machine scheduler can invoke this command using full paths to Node and the script.

## Separate account mode
Use this option for testing fixed permissions with distinct accounts. It starts with an empty database and uses data/accounts.sqlite. The classroom role switcher and simulated renter payments are disabled. The local server binds to loopback. A multi-device installation requires your own authenticated HTTPS deployment, an always-on host, and backup procedures.

Set RENTFOLIO_MODE=accounts and RENTFOLIO_ACCOUNTS to a JSON object. Each key is a lower-case login name. Owner entries have role "owner"; renter entries have role "renter" and an id equal to a lease ID; staff entries have role "staff" and an id equal to a team ID. For local HTTP Basic authentication, each entry also needs a unique password of at least 12 characters. Example configuration shape (replace placeholders with your own values):

    {"owner":{"role":"owner","password":"<unique-owner-password>"}}

Start the server, sign in, add a property, team and lease, then copy IDs from Portfolio. Add renter and staff entries to the configuration and restart. Keep credentials outside the project. Hosted Sites account mode instead uses the signed-in email as the mapping key and does not use these local passwords. Keep classroom and operational databases separate.

## Collection options
An owner may log cash, check or bank transfer already received. In demo mode a renter can make a classroom payment. To test an external card checkout, configure STRIPE_SECRET_KEY with your Stripe test secret in the server environment. Never put keys into the UI. Classroom mode ignores live keys. A live key is accepted only in account mode. Set RENTFOLIO_ORIGIN to the canonical HTTPS address for an external deployment. No merchant account is bundled and no actual transaction was run for this class delivery.

Card checkout reserves one pending attempt per invoice. The app retrieves the provider's status after return, on resume, and at billing checks. It validates the session reference, currency, amount and paid status before writing a receipt. A pending checkout blocks competing postings to that invoice. An expired session releases the reservation at reconciliation. A provider failure that cannot be reconciled automatically requires the operator to check the provider's records before resolving it. This version supports USD card payments. Refund handling, disputes, bank settlement reporting, email/SMS delivery, and lease termination workflows are outside this version.

## Source map
public/rentfolio/ui.js and style.css implement the browser interface. rental/ledger.mjs implements billing, receipts, reminders and maintenance routing. rental/checkout.mjs handles card checkout. rental/service.mjs implements the API and role filtering. standalone/server.mjs provides the local HTTP and SQLite adapters. drizzle/*.sql defines the relational schema. No external connection is required for the default demo.
