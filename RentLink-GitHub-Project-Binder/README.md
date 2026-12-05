# RentLink Project Binder

RentLink is a proposed mobile-friendly information system for a hypothetical 200-unit rental-property organization. Residents will be able to pay rent, submit maintenance requests, and contact management. Management will use a shared inbox, automated operational reports and spreadsheet exports, worker and vendor contacts, role-based access, audit history, backups, and documented offline procedures.

This repository is the online project binder for the systems development project. It organizes approved assignments and future deliverables by SDLC phase and keeps cross-phase project controls in one location.

## Project Status

Planning is complete. The project is conditionally approved to proceed to Analysis, beginning with a pilot at one property containing approximately 20 occupied units.

The recommended practical methodology is Agile development with two-week iterations and user demonstrations. For the course, the project will follow Waterfall phase gates for Planning, Analysis, Design, and Implementation while using prototypes and short feedback cycles inside those phases.

## Repository Structure

| Folder | Purpose |
|---|---|
| [`00-PROJECT-MANAGEMENT`](00-PROJECT-MANAGEMENT/) | Staffing, risks, project controls, decisions, changes, and status reporting |
| [`01-PLANNING`](01-PLANNING/) | Systems request, feasibility work, methodology selection, and project authorization |
| [`02-ANALYSIS`](02-ANALYSIS/) | Requirements, use cases, process models, data analysis, and system proposal |
| [`03-DESIGN`](03-DESIGN/) | Architecture, database, interface, security, integration, migration, test, and recovery designs |
| [`04-IMPLEMENTATION`](04-IMPLEMENTATION/) | Build records, tests, defects, training, migration, pilot, and deployment evidence |
| [`05-OPERATIONS-AND-SUPPORT`](05-OPERATIONS-AND-SUPPORT/) | User guides, support procedures, recovery results, maintenance records, and postimplementation review |
| [`99-ARCHIVE`](99-ARCHIVE/) | Superseded or withdrawn project records retained for traceability |

## Current Deliverables

### Project Management

- [Project Binder Index](00-PROJECT-MANAGEMENT/RentLink-Project-Binder-Index.docx)
- [Preliminary Staffing Plan](00-PROJECT-MANAGEMENT/RentLink-Preliminary-Staffing-Plan.docx)
- [Risk Management Plan](00-PROJECT-MANAGEMENT/RentLink-Risk-Management-Plan.docx)

### Planning

- [Systems Request](01-PLANNING/RentLink-Systems-Request.docx)
- [Economic Feasibility Spreadsheet](01-PLANNING/RentLink-Economic-Feasibility.xlsx)
- [Feasibility Analysis](01-PLANNING/RentLink-Feasibility-Analysis.docx)
- [SDLC Methodology Assessment](01-PLANNING/RentLink-SDLC-Methodology-Assessment.docx)

### Implementation

- [RentLink MVP Demo](04-IMPLEMENTATION/RentLink-MVP-Demo/) · [Launch the live demo](https://maxcmani98-ctrl.github.io/rentlink-project-binder/RentLink-GitHub-Project-Binder/04-IMPLEMENTATION/RentLink-MVP-Demo/)

## Planning Baseline

| Measure | Approved planning assumption |
|---|---:|
| Project schedule | 20 weeks |
| Initial investment | $44,850 |
| Three-year benefits | $127,176 |
| ROI | 45.2% |
| NPV at 10% | $24,517.75 |
| Payback period | 1.71 years |
| Core project labor | 640 hours |

## Pilot Gates

The pilot will not expand until the team has:

- Reconciled all resident balances and payment transactions.
- Closed all critical defects.
- Demonstrated successful backup recovery.
- Trained the assigned users and rehearsed offline fallback procedures.
- Shown that at least 95% of nonemergency maintenance requests are acknowledged within one business day.
- Confirmed that the projected business benefits remain credible.

## Document Control

- Keep one authoritative active copy of each deliverable.
- Use `RL-Phase-Artifact-vMajor.Minor-YYYY-MM-DD` for future working files.
- Use `v0.x` for drafts and `v1.0` for the first approved version.
- Record approvals, decisions, and change requests with the affected deliverable.
- Move superseded material to `99-ARCHIVE`; do not create files named `Final 2` or `Latest`.
- Never commit passwords, API keys, tenant banking details, payment-card data, or production resident data.

## Scope Boundary

The first release excludes native mobile applications, multi-company product features, tenant screening, automated legal notices, and full accounting-system replacement. Those items require separate approval as future enhancements.

This repository contains coursework for a hypothetical organization and system.
