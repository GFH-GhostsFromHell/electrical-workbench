# Project calculation records and development roadmap

## Objective
Retain the evidence behind electrical decisions so a worker can reopen a project and show the inputs, equations and arithmetic actually emitted by the calculator, assumptions, reported references, application build and timestamps to a reviewer. This is historical user-saved evidence, not ESA acceptance, a sealed design or an independently verified calculation.

## First increment: personal calculation history
- Existing authenticated account projects remain the project identity. Basic standalone calculations and personal records remain under existing plan permissions.
- Section, guided and specialist web worksheets attach an explicit Save calculation to project action. A record captures the input controls at calculation time (before asynchronous submission where applicable), original output, structured request/result when available, reported edition when available, build commit if reported, author, timestamps and optional notes.
- No save for stale inputs or known input errors. Server restricts writes to authenticated owner and existing project; calculation records are append-only via the normal sync API, with a new ID for a later calculation. This is not a tamper-evident signature; the server does not independently recompute client-submitted evidence.
- Project history reads account records, supports text search and full-project JSON export, and opens a print-ready report including original text and structured results. User must verify the exact Code and equipment requirements.
- Scope: web worksheets with shared result renderer only. Existing circuit project archive is not migrated or duplicated. Native-only tools, standalone field calculators, offline queue, true explicit formula traces for every tool, diagrams, attachment support and revision linking are future work.

## Release gates and ordered backlog
| Phase | Deliverable | Gate |
|---|---|---|
| 1 | Audit all canonical tools: routes, controls, invalid inputs, stale outputs, responsive themes, external feeds, production version | Real browser contract fixtures per tool; platform-specific test and live verification |
| 2 | Standard viewer: 2D/3D, orbit, zoom, reset, fullscreen, dimensions; equipment-specific visual summaries | Geometry and rendering tests; distinguish schematic vs verified assembly |
| 3 | Calculation evidence contract: exact submitted values and units, formula IDs, intermediate arithmetic, rounding, reference profile and data version, notes, verification status | Numeric parity against existing engines; no invented intermediate steps or code claims |
| 4 | Extend project archive to circuit, busbar, bending, pull box, underground, motor drive, rack, native tools; explicit revision links, offline queue, sync conflict recovery, exportable backups | Account isolation, history retention, cross-platform fixtures, export round trip |
| 5 | Practical field tools: pulling tension/sidewall pressure, parallel offsets, tray fill, knockout planning, labels, verified torque references, nameplate capture, inventory, troubleshooting, commissioning, CT/PT and units | Avoid duplicate tools; validate inputs and manufacturer limits |
| 6 | Enterprise-only connected workflows: room/conduit/tray layout, motor installation, distribution, duct bank, takeoff/estimating, maintenance and consolidated installation packages | Server-side exact plan enforcement, explicit review of site dimensions/assumptions, safe handoff contracts |
| 7 | AI photo assistance and optional AutoCAD/Revit exchange | Confirm measurements before route design; explicit consent and credentials for external processing; no implied Autodesk API access |
| 8 | Technical reference center: ESA bulletins, recalls, code notices, manufacturer updates, bookmarks | Official source provenance, source status and freshness, no paid-code redistribution |
| 9 | Admin diagnostics: build, live API, sync, feed health, route/visual checks and platform release state | Admin-only access; no personal record contents in health telemetry |

The new personal record feature is distinct from Enterprise-only multi-tool automation and team sharing. Do not change existing calculator access. All further phases must have explicit contract tests, avoid duplicate navigation, and preserve the existing formulas unless separately verified and reviewed.

## Field layout archive increment
- PR #54 extends the archive to nine Power Design worksheets, including recorded arithmetic/decision basis.
- Field layout increment adds explicit save actions to single and multiple conduit bending and pull-box marking. Captures existing calculation text, marks, committed operations, unit and shoe settings, measured or estimated enclosure and hardware data, all wall schedules and source schematic geometry. Prints reconstructed diagrams from numeric data, not arbitrary stored markup. No fabricated radius/clearance verification, automatic geometry restore, or independently certified calculation traces. Existing formulas unchanged.
- Remaining: burial depth, rack builder, motor controls, circuit archive report integration, native-only tools, offline queue, revision linking, broader audit and Enterprise workflows.

## Underground and rack archive increment
- Adds burial review snapshots with Table 53 lookup basis, entered approved minimum, planned cover, excavation arithmetic, engineering flags, original warnings and Appendix D user-entered screening inputs/results. Preserves negative outcomes; does not claim approval.
- Adds strut rack snapshots with frame dimensions, all equipment positions, nominal cut list, hardware allowances, stock allocation and warnings. Original dimensional engines unchanged; structural suitability remains unverified.
- Historical reports draw schematic trench/cable sections and a rack front elevation from archived numeric geometry. Existing local rack export/import remains separate.
- Pending: motor control and transformer equipment records, circuit archive report integration, native-only calculators, offline queue and historical restore, wider audit and Enterprise workflows.

## Reopening saved work (`field-suite.html`)

Quotes, takeoffs, commissioning records, nameplates and the older one-line sketch open again from Projects & Saved Work, or from the saved list under the worksheet's own Save button.

- A record opens as a copy. Saving adds a new record and never changes the saved one, because it may be the price a customer was given or a signed test.
- Quotes keep their labour rate, markup, tax and contingency. Quotes saved before 2026-12-25 did not, so these are worked back out of the saved totals, and one the totals cannot show is left blank.
- Takeoffs keep their waste allowance. Older ones ask for it again.
- A number that was saved blank or unreadable stays blank. A saved check that is no longer on the screen is named.
- Motor control logic cases are saved for reference only and do not open.
- The Google Play and App Store editions package this page and list Job Quote and Projects (owner's decision, 2026-12-25). There it has no account service: records stay on the device, separately for each signed-in user, and the page says so. Export all projects makes a copy.
- The iPhone app asks before it uses the camera. `NSCameraUsageDescription` in `ios-client/project.yml` must stay: iOS closes an app that opens the camera without it.
- `scripts/test-saved-work-browser.cjs` covers all of this.
