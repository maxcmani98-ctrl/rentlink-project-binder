# RentLink MVP Demo

A working minimum viable product of RentLink for the course demonstration. It is one self-contained web page (`index.html`): HTML, CSS and plain JavaScript, with no build step, no server and no installs.

**Live demo:** after GitHub Pages is turned on, the demo is at
https://maxcmani98-ctrl.github.io/rentlink-project-binder/RentLink-GitHub-Project-Binder/04-IMPLEMENTATION/RentLink-MVP-Demo/

## Run it locally

Download `index.html` and double-click it. It opens in any modern browser.

## What it does

- **Resident:** see the balance due, pay rent (simulated) and get a receipt, view payment history, submit maintenance requests with the room and a photo (the system suggests a worker), add comments or photos to an open request, and message management. The **Activity log** shows everything the resident sent and everything management, workers or the system sent back, with each request's status.
- **Manager:** collection overview, a live rent sheet, a payment ledger (pending, settled, failed, reversed), a **rent log for each tenant** with a running balance, offline payment entry, maintenance assignment, a **work log** of every entry on jobs assigned to each worker, a searchable inbox, a **contacts** area for residents and maintenance workers, CSV exports, an automation log, and settings for the late fee and grace period.
- **Maintenance worker:** view assigned jobs, then acknowledge, start and complete each one. Workers can add comments and upload photos to any assigned request, and the **job log** groups everything assigned to them by room (or by unit).
- **Next day button:** runs the daily automation. Pending payments settle, rent posts on the 1st, a late fee posts after the grace period, daily reminders go to residents with a balance, and requests not acknowledged within a day are escalated.

## Demo notes

- Data and photos are saved in each visitor's own browser (localStorage). Photos are shrunk to a small copy so they fit. Use **Manager › Settings › Reset demo data** to start over at the sample date, December 5, 2026.
- All residents, workers and amounts are made-up sample data.
- Payments are simulated: no card or bank details are collected and no money moves. There is no real sign-in; the role switcher stands in for it. Reminders are in-app messages, not real email or texts.

## Technology

| Layer | Choice |
|---|---|
| Presentation and logic | One HTML page with CSS and plain JavaScript |
| Data storage | Browser localStorage in this standalone copy (the Claude-hosted version uses the Claude artifact database) |
| Hosting | GitHub Pages (static hosting) |
| Built with | Claude (Anthropic), AI-assisted development |
