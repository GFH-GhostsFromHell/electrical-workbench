# Feature parity matrix

Made by `node scripts/parity-matrix.cjs`. Do not edit by hand: change `docs/feature-parity.json` or the source, then run it again. `feature-parity.test.cjs` fails when this file is out of date, a packed page lacks a file it loads, or a proof is gone.

It shows what each app's source packs or codes. It does not show that a build was released or tried on a real phone or PC. The JavaFX app is retired and left out. iPhone means the App Store edition on its release branch.

## The 83 listed tools

| App | Tools whose page is packed |
| --- | --- |
| Web, no connection | 80 of 83 |
| Android, direct download | 79 of 83 |
| Android, Google Play | 79 of 83 |
| iPhone | 78 of 83 |
| Windows | 81 of 83 |

A tool that is not packed opens from an app screen or the website instead.

## Priority features

| Feature | Web | Android | iPhone | Windows | Plan |
| --- | --- | --- | --- | --- | --- |
| Panel Designer and One-Line Drawing | Yes, offline too | Packed, offline | Packed, offline | Packed, offline | Any |
| Relay Ladder Trainer | Yes, offline too | Packed, offline | Listed, opens from the website until it is packed on the release branch | Packed, offline | Any |
| Lighting Control Panels | Yes, offline too | Packed, offline | Packed, offline | Packed, offline | Any |
| Branch circuit whiteboard | Yes, offline too | Packed, offline | Packed, offline | Packed, offline | Any |
| AI Assist (guided answers, no outside AI service) | Yes, offline too | Packed, offline | Packed, offline | Packed, offline | Any |
| Standby generator planner and steps | Yes, offline too | Packed, offline | App screen | Packed, offline | Any |
| Transformer calculators | Yes, offline too | App screen and packed, offline | App screen and packed, except transformer-install.html | Packed, offline | Any |
| Motor calculators | Yes, offline too | App screen and packed, offline | App screen and packed, offline | Packed, offline | Any |
| Feeder, circuit and voltage drop | Yes, offline too | App screen and packed, offline | App screen and packed, offline | Packed, offline | Any |
| Service calculators | Yes, offline too | Packed, offline | Packed, offline | Packed, offline | Any |
| Conduit bending, 3D view and calibration | Yes, offline too | Packed, offline | Packed, offline | Packed, offline | Any |
| Pull box and box fill | Yes, offline too | Packed, offline | App screen and packed, offline | Packed, offline | Any |
| Cable tray, rack and burial pictures (2D and 3D) | Yes, offline too | Packed, offline | Packed, offline | Packed, offline | Any |
| Working at heights | Yes, offline too | Packed, offline | Packed, offline | Packed, offline | Any |
| Harness, lanyard and lifeline inspection | Yes, offline too | Packed, offline | Packed, offline | Packed, offline | Any |
| Lanyard clearance calculation | Switched off | Switched off | Switched off | Switched off | Any |
| Demand meter reading | Yes, offline too | Packed, offline | Packed, offline | Packed, offline | Any |
| Phase and load balancing | Yes, offline too | Packed, offline | Packed, offline | Packed, offline | Any |
| Timesheets | Yes, offline too | Packed, offline | Packed, offline | Packed, offline | Any |
| Drawing takeoff | Yes, offline too | Packed, offline | Packed, offline | Packed, offline | Any |
| Conduit route planner | Online, checked by the server | Opens after a plan check | Packed, opens after a plan check | Online window | Business |
| Projects, quotes and saved work | Yes, offline too | Packed, offline | Packed, offline | Packed, offline | Any |
| Account and team | Account and team pages | Profile screen: account, join, decline and leave a team | Account screen: account, join, decline and leave a team | Account pages in the online window | Any; team tools need Business |
| Subscriptions | Card checkout | Not sold in the app. A test build uses Google Play test billing | Not sold in the app. A test build uses Apple test billing | Website checkout in the online window | Any |
| Saved work sync | Yes | Yes: app screens and packed pages | App screens yes; packed pages from the next iPhone build | Yes, after agreeing | Any, signed in |
| Field operations and system designer | Online, checked by the server | Direct download: online page. Google Play: not offered | Not offered | Online window | Business |

## Saving, printing and tests

Every app runs the same packed page, so a row holds for each app that packs it. Written by hand and checked by the tests named beside it. The tests run the pages in a desktop browser at phone and desktop sizes, not on the devices.

| Feature | Saves | Output | Automated tests |
| --- | --- | --- | --- |
| Panel Designer and One-Line Drawing | Drawing and panels | Print, PDF, CSV | `panel-designer.test.cjs`, `one-line.test.cjs`, `test-panel-designer-browser.cjs`, `test-one-line-edit-browser.cjs` |
| Relay Ladder Trainer | Last circuit only | None | `relay-trainer.test.cjs`, `test-relay-trainer-browser.cjs` |
| Lighting Control Panels | Panels: yes, including one-line; branch layout: session only | Panel report PDF; branch/JB, control zone and EMT segment schedules and estimated material quantities on screen | `lighting-control.test.cjs`, `lighting-wiring.test.cjs`, `test-lighting-control-browser.cjs`, `test-lighting-wiring-browser.cjs`, `calc-engine.test.cjs` |
| Branch circuit whiteboard | With the drawing | Print, PDF | `panel-designer.test.cjs`, `test-panel-designer-browser.cjs` |
| AI Assist (guided answers, no outside AI service) | Uses the worksheet it fills | Uses the worksheet it fills | `ai-assist.test.cjs`, `test-ai-assist-browser.cjs`, `test-ai-assist-review-browser.cjs` |
| Standby generator planner and steps | This device and the account | Print or PDF, and a material list to copy | `generator-install.test.cjs`, `test-generator-install-browser.cjs` |
| Transformer calculators | Yes | Print or PDF through the calculation report | `transformer-loads.test.cjs`, `offline-calculators.test.cjs`, `utility-math.test.cjs`, `test-saved-tools-browser.cjs`, `test-worksheet-keep-browser.cjs` |
| Motor calculators | Yes | Print or PDF through the calculation report | `offline-calculators.test.cjs`, `service-demand.test.cjs`, `validate-motor-drive-selector.cjs`, `OfflineCalculatorParityTest.java` |
| Feeder, circuit and voltage drop | Yes | Print or PDF through the calculation report | `power-design.test.cjs`, `circuit-review-math.test.cjs`, `validate-circuit-sizing.cjs`, `CircuitReviewMathTest.kt` |
| Service calculators | Yes | Print or PDF through the calculation report | `service-demand.test.cjs`, `power-design.test.cjs`, `test-service-demand-browser.cjs`, `ServiceCalculationServiceTest.java` |
| Conduit bending, 3D view and calibration | Yes | Print or PDF | `test-bender-phone-browser.cjs`, `test-bender-gooseneck-browser.cjs`, `test-bender-star-arrow-browser.cjs`, `test-print-browser.cjs` |
| Pull box and box fill | Yes | Print or PDF with the picture | `test-worksheet-keep-browser.cjs`, `test-pull-box-visual.cjs`, `test-box-fill-field.js`, `test-box-fill-visual.cjs` |
| Cable tray, rack and burial pictures (2D and 3D) | Yes | Print, PDF; CSV for rack and burial | `cable-tray-planner.test.cjs`, `strut-rack-math.test.cjs`, `burial-depth.test.cjs`, `test-worksheet-keep-browser.cjs`, `test-panel-service-browser.cjs` |
| Working at heights | As a file only; nothing is kept in the app, by design | Print, PDF, file | `test-health-safety.js`, `test-health-safety-browser.cjs` |
| Harness, lanyard and lifeline inspection | Yes, with a history | Print, PDF, CSV | `equipment-checks.test.cjs`, `test-equipment-checks-browser.cjs` |
| Lanyard clearance calculation | Off | Off | `test-health-safety.js` |
| Demand meter reading | Yes | Print or PDF through the calculation report | `meter-panel.test.cjs`, `test-selected-workbench-browser.cjs` |
| Phase and load balancing | Yes | Print or PDF through the calculation report | `meter-panel.test.cjs`, `panel-designer.test.cjs`, `test-panel-service-browser.cjs` |
| Timesheets | Yes, on the device | Print, PDF, CSV, file | `worker-timesheet.test.cjs`, `test-timesheet-weeks-browser.cjs`, `WorkerTimesheetResourceTest.java` |
| Drawing takeoff | Yes | CSV, marked plan | `plan-takeoff.test.cjs`, `plan-takeoff-review.test.cjs`, `drawing-read.test.cjs`, `test-plan-takeoff-browser.cjs`, `plan-route.test.cjs`, `test-plan-route-browser.cjs`, `test-walkdown-browser.cjs`, `test-saved-work-browser.cjs` |
| Conduit route planner | No | PDF, CSV | `installation-route-pdf.test.cjs`, `installation-route-run.test.cjs`, `RevitRouteDraftControllerTest.java`, `InstallationRoutePlannerTest.java` |
| Projects, quotes and saved work | Yes | Print, PDF, CSV, JSON | `test-saved-work-browser.cjs`, `test-saved-tools-browser.cjs`, `validate-project-calculation-records.cjs`, `ProjectCalculationRecordTest.java` |
| Account and team | On the server | No | `BusinessTeamTest.kt`, `account-management.test.cjs`, `TeamInvitationTest.java` |
| Subscriptions | On the server | No | `PlayUnifiedEntitlementTest.java`, `ApplePurchasePolicyTest.java`, `TierCheckoutServiceTest.java` |
| Saved work sync | On the server | No | `validate-account-sync.cjs`, `validate-circuit-sync-restore.cjs`, `AccountSyncAndRegistrationValidationTest.java`, `test-phone-account-sync-browser.cjs`, `WorksheetAccountTest.kt` |
| Field operations and system designer | On the server | Reports | `FieldOperationsServiceTest.java`, `qa-enterprise-field.cjs` |

## What is missing

- **Panel Designer and One-Line Drawing:** Feeder demand factors are not applied.
- **Relay Ladder Trainer:** Learners cannot draw their own ladder yet. The iPhone packing on the release branch is not done.
- **Lighting Control Panels:** Neutral and harmonic current are not worked out. The iPhone packing is on its release branch, not on TestFlight. Fixed LED grid and backbone/JB layout use the same math and calculation-engine job; routing lengths are schematic. Reviewed count-only plan handoff and accepted ordinary 120/277/347 V logical panel import; no source-plan scale or measured paths, verified existing capacity, photometrics or emergency design. Control zones are separate from breakers; explicit relay schedule handoff for compatible Douglas, GE and Lutron XP with no live sync, plus conceptual local/0–10 V/DALI zones; additional switched/control wiring and actual ratings not verified.
- **Branch circuit whiteboard:** Switch legs and travellers are drawn, not counted in the material list.
- **AI Assist (guided answers, no outside AI service):** The iPhone part of connected calculations is in #227.
- **Standby generator planner and steps:** iPhone opens the hosted page until the App Store branch packs the three files.
- **Feeder, circuit and voltage drop:** The phones use their own circuit screen. The same test cases run against each copy of the arithmetic.
- **Working at heights:** Calculators are switched off in every app until a qualified safety person reviews them. Guidance, inspection notes and rescue plans work.
- **Harness, lanyard and lifeline inspection:** New lists. A qualified safety person has not reviewed them. The maker's instructions come first.
- **Lanyard clearance calculation:** Written but switched off in every app, for the same reason.
- **Phase and load balancing:** The balancing page is 120/240 V only. Three-phase balancing is in Panel Designer.
- **Timesheets:** Saved on the device only. Account storage, photo reading and the time clock are off until a privacy review.
- **Drawing takeoff:** Routes with risers, 3D, PDF and site walkdowns are Tier 3 and up. Walkdowns and photos stay on one device. The website does not keep them for offline use. Checked ordinary-light counts can be sent to Lighting Designer; no measured plan route is sent by that handoff. Not tried on a real drawing or device.
- **Conduit route planner:** Routing needs the server, so it does not work offline.
- **Account and team:** The store phone apps show a team summary. Adding people and changing seats is done on the website.
- **Subscriptions:** Store billing is written and tested with test accounts only. Neither store app sells a plan yet.
- **Saved work sync:** Packed phone pages sync saved worksheets, calculations, equipment checks, projects and bender calibrations. Timesheets, lightning stand-downs and home circuits stay on the phone. Not tried with two real phones.
- **Field operations and system designer:** The store phone apps have no field operations screens.
