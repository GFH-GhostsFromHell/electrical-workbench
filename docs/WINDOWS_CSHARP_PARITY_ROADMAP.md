# C# Windows client functional parity roadmap

Owner: Windows development task (Bryn is release and physical-device approval owner). Updated 2026-12-21 Toronto. Scope: dedicated `feature/windows-tablet-preview`, [draft PR #106](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/106). No production merge/deploy, paid resources, account or publishing/signing changes without explicit approval. Coordinate with AI, Revit, visual workspace and Play repair tasks; reuse shared engines and contracts, don't copy electrical formulas or compete for files.

## Baseline and evidence

- [ef6da3071dc91db32a25da8d8cc5fe53818419a2](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/ef6da3071dc91db32a25da8d8cc5fe53818419a2) v0.1.1: nine offline worksheets, native launcher, fictional drawing markup, MSI, gated updater. [Windows CI 50968610580](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50968610580): 68 policy assertions, 39 updater assertions including actual unsigned MSI rejection; 441 installed files checked, launch/uninstall passed. Signed feed disabled, actual tablet/ARM64/live signed upgrade unverified.
- Actual inventory source at baseline: [web tool catalog](../portal/src/main/resources/static/tool-catalog.js), [Android source](../android-client/app/src/main/java/com/gfh/electricalworkbench/), [iOS tool catalog](../ios-client/ElectricalWorkbench/WorkbenchTools.swift), [JavaFX native app](../desktop-client/src/main/java/com/example/desktop/ElectricalWorkbenchNativeApp.java) and neighboring panes. Repository tree inspected at baseline (741 entries, not truncated). This is initial category inventory, not yet an exhaustive per-entry mapping; catalog changes and aliases must be tracked at every run.
- [Existing visual roadmap](VISUAL_FIELD_WORKSPACE_ROADMAP.md), [Revit roadmap](REVIT_FIELD_PLANNER_ROADMAP.md), [calculation records](PROJECT_CALCULATION_RECORDS_AND_ROADMAP.md), [production hardening](PRODUCTION_HARDENING_ROADMAP.md). Current Windows branch is stacked on #104; do not merge or rebase onto conflicting branches automatically.

## Initial parity matrix

Status: CI-observed = observed Windows CI function, partial = implementation incomplete, new = source changed but run pending, missing = no Windows equivalent verified, blocked = external approval or dependency needed. Web/native workflows may differ; functional parity not identical UI or all-tier access.

| Capability | Existing evidence (platforms) | Windows state / next dependency |
|---|---|---|
| Fractional calculator, conduit bends, bend calibration, pull box | portal HTML, JavaFX panes, Android and iOS tools | CI-observed launch, arithmetic fixture; add cross-platform input/output fixtures and tablet QA |
| Circuit sizing/voltage drop, box fill, conduit fill, wire connectors, tray planner | portal catalog, native circuit/fill/fabrication views, iOS catalog | CI-observed launch; compare outputs, diagrams/3D, records and tier access |
| Soil resistivity survey | portal soil-resistivity.html and soil-resistivity.js | CI-observed worksheet reuse (0.1.2), arithmetic fixture; CSV export stays blocked |
| 3D strut rack layout/stock/cuts/hardware | web strut-rack-builder, strut-rack-math; native catalogs/fabrication review needed | CI-observed worksheet reuse (0.1.2), synthetic cut/hardware/canvas fixture; local storage only; account/export incomplete; no structural suitability claim |
| Burial depth LV/HV, service mast, overhead, termination torque, receptacles | portal catalog; iOS burial route | Missing; inspect dependencies, warnings and existing auth, reuse offline widgets where suitable |
| Motor/drive, transformer, grounding, busbar, welder, capacitor, building service demand, neutral, feeders, protection and guided CEC | portal catalog and calculators, JavaFX calculation panes, Android EngineeringPower/TransformerSizing, iOS WorkbenchTools | Missing; enumerate section/tab IDs and native-only flows; secure local query/path routing with tests; no code compliance claims |
| Fabrication, installation tools, industrial commissioning/troubleshooting, power systems and relay | JavaFX IndustrialField/ConduitFabrication/IntegratedDesign, Android IndustrialField/MoreWorkspaces, iOS IndustrialField/Fabrication | Partial or missing; map exact shared calculations and native records, verified synthetic examples |
| Project calculations, PDFs, revisions, local records, account sync | portal project-calculations/account-records, JavaFX LocalWorkspaceStore/CircuitWorksheetPdf/Revisions, Android CircuitWorksheetStore/Pdf, iOS CircuitProjectStore/PDF | Missing shared account sync, exports, revision and record parity; local preview state only |
| Drawing takeoff, scale, markup, quote, motor control, one-line | portal field-suite and visual roadmap | Partial fictional markup only; reuse genuine PDF/drawing/takeoff/revision implementations; no unscaled estimates portrayed as measured |
| AI assistant, Revit routing, estimating/BIM, photo assist, enterprise assignments | related active AI/Revit/visual branches, portal installation route, native ChatGPT and Enterprise panes | Missing; coordinate via approved existing API and mock tests; separate paid authorization gate |
| Study questions, code references, safety and inspections, news | native quiz/safety panes, portal code and news, Android MobileQuestionBank/SafetyWorkspace, iOS PracticeQuizView | Missing; verify rights/current code source; use approved data only |
| Authentication, account deletion, subscription/tier, permissions | native account sync tools, portal account/deletion/security | Missing; existing server entitlement and secure session API; no fabricated account or bypass |
| Installer, updater, accessibility and field readiness | prior JavaFX update and existing mobile store flows | x64 MSI CI-observed; updater synthetic tested but live disabled; signed upgrade, ARM64, touch/pen/accessibility and recovery blocked or outstanding |

## Prioritized checklist

- [ ] P1 Windows owner: enumerate every platform catalog ID/route/entitlement and aliases against branch/revision; track deltas on each run.
- [x] P1 Windows owner: baseline nine offline worksheet integrations, exact assets, CI and MSI evidence above.
- [x] P1 Windows owner: v0.1.2 soil and strut route integrations; add actual WebView2 fixtures; confirm CI and artifact.
- [ ] P1 Windows+visual owner: remaining independent offline tool routes, launcher navigation, compact responsive input/result views, accessibility, keyboard and pen, UI regression at realistic viewport/DPI. Do not replicate calculation engines.
- [ ] P2 Windows+backend owner: existing account API/entitlement, encrypted session storage, approved offline access and project records/sync, revision conflicts and exports. Synthetic/mocked tests first.
- [ ] P3 Windows+AI/Revit/visual owners: calibrated multipage drawing workspace, manual corrections and confidence, shared routing/takeoff/circuit and material estimates, 2D/3D, Revit/PDF output, project costs, field assignments and inspection workflow. Only real documented shared APIs, proper review limitations.
- [ ] P4 Windows owner: remaining exact platform modules including reference, learning, safety, quote/enterprise and field records.
- [ ] P5 Windows+release owner: monotonic versions, ARM64 build, signed manifest and MSI approved feed (currently disabled), actual signed upgrade/rollback, cache lifecycle, physical Windows tablet tests, usability/accessibility, data preservation and security review. Don't bypass signing.
- [ ] Completion: per-feature parity matrix verified by real representative cross-platform fixtures, actual CI and required physical/live checks, blockers cleared. Notify owner and pause recurring development; no automatic production merge.

## Run log

- 2026-12-21: isolated 0.1.2 adds 3D rack and soil worksheet source reuse; includes actual Windows script-based smoke fixtures (soil S=2 m, R=5 Ω -> display 62.83 Ω·m; default rack has rendered cut/hardware rows and canvas). Prior CI evidence above; current run pending. Soil CSV, rack export and account-project save are still unavailable in the isolated native preview; synthetic test inputs only. No verified CEC/engineering/structural compliance claimed. No server, mobile/JavaFX, signing, billing or production changes.

- Verified 0.1.2 [commit d270fa99](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/d270fa992df9901d46020b44cdd6c0eaad8aca81) passed [Windows CI 50971186540](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50971186540), [MSI artifact](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50971186540/artifacts/17509933371). Actual installed app smoke, existing and new worksheets, policy, unsigned update rejection and install/remove passed.
- 0.1.3 adds original standalone termination torque conversion (operator must obtain correct source value) and underground burial planning (existing warnings retained, no field/code approval). Six exact additional source assets, 13 worksheet routes. Actual UI tests target entered 10 N·m conversion and trench geometry difference (63 mm diameter + 75 mm bedding), not independently verified code cover. New CI pending, export/account/physical tablet and unsigned feed remain outstanding.
