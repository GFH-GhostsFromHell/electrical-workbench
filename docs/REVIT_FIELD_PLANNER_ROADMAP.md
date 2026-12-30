# Revit integration — field planner MVP and roadmap

Status as of 2026-12-18. Source integration branch based on PR #83
(`73c19f2`); PR #47's measured-marker and Tier 4 approach selectively adapted.
PRs #84/#85 remain separate native-conduit experiments. Do not block the
2D field UX on live native fitting geometry.

## MVP acceptance

- [x] OAuth and Revit 2025 engine discovered in historical live smoke.
- [x] Two genuine synthetic Autodesk cloud PDF exports (see PR #83).
- [x] Recover original 42,284-byte hallway PDF from the owner's Library and
  confirm SHA-256 `897f5fecd9ba47e33b7a06809551f7e347d2bef5419acec9213aed30f4d9b596`.
- [x] Reuse existing deterministic measured-bank engine, no new routing algorithm.
- [x] Implement a single Installation catalog entry, Measure / Mark route /
  Results tabs, exact grid coordinates, start/end, horizontal/vertical wall,
  keep-out marking, undo, conflict replan, route selection, bank widths,
  mixed sizes, per-pipe centrelines and preliminary grouped quantities.
- [x] Gated original sample PDF and raster preview; clearly separate fixed
  Autodesk sample from user-specific Workbench concept/JSON.
- [x] Android hosted worksheet entry with a dedicated exact-origin,
  exact-route/method allowlist; native document picker for verified sample
  PDF. Offline tools and Play update logic unchanged. No general portal,
  account, payment, or external navigation in this WebView.
- [ ] GitHub web/Android build, entitlement integration tests, browser and
  responsive QA; inspect screenshots and real Android emulator/device.
- [ ] Review APS licensing before any commercial distribution or runtime use.
  No new APS work items or resources in this branch; custom live PDF export
  intentionally disabled. Synthetic sample provenance is documented.
- [ ] After review, merge approved MVP into main, enable
  `EWB_INSTALLATION_REVIT_DRAFT_ENABLED=true` on existing Render service,
  verify exact deployed commit, authenticated Tier 4 and denied Tier 1-3
  routes, sample download and web menu, then approved internal Android
  release. Do not enable paid processing or alter account tier restrictions.
- 2026-12-25: `Dockerfile.portal` sets `EWB_INSTALLATION_REVIT_DRAFT_ENABLED=true` for the live site, because every app listed the planner while it answered 404. The code default stays off, Tier 4 is still required, and the Autodesk sample stays off and out of the package. `scripts/check-planner-access.sh` runs the packaged server with the live settings in CI.
- [ ] Actual device Play delivery, store/version confirmation.

## Remaining roadmap

- [x] User-file PDF or photo with a highlighted, straightened room and a
  measured length, on the device only (`DRAWING_PHOTO_READING.md`).
- [ ] Scan quality, consent and local/remote storage lifecycle.
- [ ] User-specific APS PDF generation after licensing, cost, retention,
  tenant isolation, explicit consent and bounded-job review; no credentials
  exposed in browser. Read-only sample is not a user-specific export.
- [ ] Native Revit conduit/fittings and saved 3D geometry with actual
  dimensions, model connectivity, elevation and bend radii (PRs #84, #85).
- [ ] Alternatives refinement; support assemblies/strut/rod calculations
  using confirmed constraints and structural checks, actual bending offsets.
- [ ] Cable tray, BX, electrical takeoff, outlet and lighting, electrical
  room layouts, BIM coordination where actual model data is available.
- [ ] iOS/Windows authenticated hosted route verification, native adaptations,
  mobile accessibility and saved project evidence.

## Verification limitations

Concept geometry only; no CEC/OESC compliance claim. All sample diameters,
spacing, stock and support limits are illustrative. User inputs must be
confirmed; stock/couplings exclude bends, fittings, waste and reuse; support
locations are individual preliminary clamps, not rack or structural design.
Original PDF bytes are preserved; PNG is a raster illustration from that PDF.
No paid charges, APS submissions, customer data or production changes.

Local tests: Java 21 dependency-free 90 assertions + exact fixture
comparison, Android navigation source validator, web navigation validator,
and JS syntax checks passed. Chromium launcher is present but its executable
is missing on this environment; Maven and Android SDK/Gradle checks require
CI. Browser QA fixture runs the actual measured-bank test engine and verifies
sample request/response contracts, not a live Spring/APS service.

CI follow-up: the initial web and Android builds passed. Browser QA detected
an asynchronous sample preview load and an existing collapsed pull-box
worksheet assertion. The preview now uses a direct lazy URL and the test
waits for decoded pixels; the pull-box test opens its worksheet before
validating content. Field tabs now have an explicit active treatment,
results use the route aspect ratio, and route actions are adjacent to the
plan. All viewport/theme and entitlement assertions remain in place.
The follow-up CI and deployed/device tests still need verification.

## Additional walk-down example

The measured-bank regression now includes a second, fictional 15 m by 8 m
layout: four 21 mm and two 27 mm EMT concepts, 20 mm assumed edge gap,
a 13 m straight route, and a 2 m by 1 m newly marked overhead keep-out.
The engine finds two feasible revised options; the fewer-corners option has
2 turns, 87.6976 m of aggregate centreline, 42 straight stock pieces,
24 straight couplings and 84 individual clamp positions. No new APS job.
Regenerate both original and revised request/result/draft data locally with
`bash integrations/revit/generate_walkdown_example.sh /tmp/walkdown.json`.
The stand-alone Java test also checks both options and the new conflict
clearance. All sizes and support values are illustrative; no design approval.

## Release gate follow-up — 2026-12-18

- Responsive QA run 50361414317 failed at the retired multiple-bend menu label. Commit `891c04e` updates both browser navigation paths to open the collapsed More bends, runs & calibration section and click the current Multiple bends / saved runs button. All downstream assertions remain; rerun pending.
- [ ] PDF calibration first: two user-selected reference points and a known distance; manual start/end and optional waypoints. Obstruction identification is electrician-controlled and optional; no automatic clash-free claim.
- [ ] Multi-floor riser concepts: separate calibrated floor plans, measured elevations, common shaft and dedicated utility-room destinations; aggregate and per-floor quantities, with vertical supports and firestopping explicitly unverified.
- [ ] Separate measured concept release from live APS processing; keep existing entitlement gates and verify sample distribution rights before release.

## Release gate follow-up — 2026-12-19

- [x] All 11 pull-request workflows passed on `933f02a0e9fb03e69289f00d064c25369319e9b4`, including [responsive QA](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50488655611), [field planner QA](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50488655598), [web build](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50488655591), [Android](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50488655709) and [Play candidate](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50488655648). Build/fixture success is not live entitlement or device delivery evidence.
- [ ] Confirm sample distribution rights and commercial APS entitlement before enabling sample or cloud functionality; Canadian APS free tier is non-commercial (https://www.autodesk.com/ca-en/products/autodesk-platform-services/overview, checked 2026-12-19). Keep feature disabled until release gates are met.
- Render live SHA remains `8a5b7ed9811a2d788a79df9cad752860d35b9e3c`; no deployment or paid job initiated.

## 2026-12-21 — local calibrated plan-image intake

- Fresh GitHub verification: all 11 workflows passed at field MVP PR #86
  head `7ad67cfe5dd8f39fa39d242280500c12cdeb3287` and the combined
  [assistant/Revit/tray PR #89](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/89)
  head `4a63c5ef34381382bb3b802d0a486ba126547715`, including
  [field planner QA](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50580681024).
  This does not replace real device, enabled-tier, licensing or production verification.
- This follow-up extends the **same** existing Tier 4 planner; no duplicate
  tool, routing engine or tier change. Optional local PNG/JPEG/WebP intake for
  a cropped straight top-down plan, including an image exported from a PDF.
  Select two reference pixels (tap or exact keyboard entry), enter the known
  measured distance, review computed source dimensions and signed grid rounding
  differences, confirm, and explicitly apply. Rounding distortion over 2%,
  out-of-bounds/near-coincident points, oversized files and unsupported grid
  sizes are rejected. The overlay fits the confirmed grid; it is not a proof
  of wall or collision locations. Applied-scale changes clear prior markers and
  results; sample conduit assumptions are cleared when using a real reference.
- Image held only in page memory, not included in route API payload or draft JSON.
  No cloud intake, persistence, PDF parsing, perspective correction, automatic
  measurements or physical installation approval. Native Android file-picker
  support is not yet validated, so this optional intake is web-only; hosted
  Android retains its tested measured inputs and genuine sample behavior.
- Six targeted Node calibration tests pass locally. Existing real-browser
  field QA now includes image loading, confirmation, no route request on apply,
  overlay, stale result invalidation and Android visibility checks. Local
  Chromium executable is missing; run browser QA on CI before merging.
- Direct PDF upload/page selection with local rendering remains outstanding;
  Android file chooser, image overlay/accessibility and lifecycle verification
  remain outstanding.
- APS: no live requests in this run; previous post-cooldown probe outcome,
  current free-only entitlement and exact BX bundle contents still unverified.
  Keep the single-probe stop restriction. No paid service or release change.

## 2026-12-21 — direct, browser-local PDF page intake

- PR #97 calibration head `96b9ce7753136e269ec9654bbdf0b40e388ce6bc`
  passed [field planner](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50737800744)
  and Credential Vault CI. This follow-up adds to the same gated worksheet.
- The PDF file is read in browser memory by a pinned self-hosted Apache-2.0
  Mozilla PDF.js WebJar, **6.5.438** (Maven Central exact version; no third-party
  CDN runtime request). Official library example:
  https://mozilla.github.io/pdf.js/examples/ ; version:
  https://central.sonatype.com/artifact/org.webjars.npm/pdfjs-dist/6.5.438 .
  Do not downgrade to the locally installed 5.6.205; consult
  https://github.com/mozilla/pdf.js/security/advisories/GHSA-hq66-cqwq-w95j
  and perform dependency/security review ahead of release.
- File limit 12 MB, 1–100 pages, PDF header validation, selected bounded raster
  preview ≤4 MP and 2,600 px maximum edge, password-protected PDFs rejected.
  No embedded scripting viewer, interactive annotations/forms, remote storage,
  uploads, file names in API bodies or automatic scale. Module and worker use
  exact authenticated Tier 4 paths, worker source restricted to same origin;
  default-disabled planner, sample/route entitlement logic and native Android
  allowlist unchanged. Local image fallback remains available.
- Select one page, mark an explicit rectangle (two taps or exact coordinates),
  verify preview against the source, then choose two points in the crop and
  enter a known real distance. Original drawing is not transmitted. Editing
  crop/page/file clears prior PDF-derived confirmation, route and overlay.
  Calibration still requires explicit dimension/rounding confirmation; no
  assumption that paper size sets measured scale.
- Five pure PDF preview/crop unit tests pass locally. New CI checks exact Maven
  dependency, Tier 4 module/worker endpoint access and MIME, real vector
  rendering of stored original hallway PDF and distinct two-page synthetic
  fixture, crop-to-measured-grid, browser request privacy, invalid PDF and
  page-change invalidation. Local environment does not contain the exact
  pinned renderer/Maven/browser executable; CI/browser screenshot verification
  is required. Web only; native Android PDF chooser/renderer, iOS/Windows
  verification pending. No Code compliance claim, new APS request, release,
  paid job or production change.

### Focused drawing workspace (web, stacked on local PDF intake)

- PR #98 passed the actual pinned PDF renderer/browser contract and Credential
  Vault checks at `631ba518eb5dae1e4c0f0ca6242476a712121f7e` (runs
  50746517361 / 50746517314). Manually inspected the four 390 px screenshots;
  crop view was 2163 px tall because it stacked drawing and conduit fields.
- Split optional drawing work into a separate **Drawing** tab (Open, Crop PDF,
  Set scale); users can enter dimensions manually without opening a drawing.
  Only the active drawing operation is visible. Exact reference coordinates
  remain keyboard-accessible in a collapsed section. Pending grid spacing is
  applied only with confirmed calibration, not with a draft selection.
  Applying dimensions returns to Measure, explicitly clears prior markers and
  results as before, and the applied overlay remains editable.
- No calculation engine, network contract, PDF dependency or entitlement
  change. Native Android continues to hide browser-local PDF/image intake.
  iOS and Windows device verification remain pending. No code claim, APS
  request, production deploy or paid charge.
- Eleven existing pure geometry tests pass locally. Browser CI includes
  compact-layout bounds, actual SVG/PDF preview, exact-coordinate controls,
  draft grid isolation, restoration/invalidation, four themes at six widths,
  and Android exclusion. Manual review of saved screenshots remains required.

### Focused room and conduit group editing (web planner, stacked on #99)

- Focused drawing branch #99 passed planner and Credential Vault at
  `7bed593c3fdda348dd2d803b3ac017c920b106f9` (50749586296 / 50749586294).
  Actual 390px screenshots: original crop 1009px vs 2163px before; scale
  1022px; room plus both conduit groups still 1588px.
- Split Measure into Room & clearance and Conduit groups. Only the selected
  group's full input editor is visible; a selector, total quantity, add/remove
  actions and explicit route action remain. Switching groups alone preserves
  the data and existing computed routes. Adding, removing or editing a group
  invalidates prior confirmation/results. Route requires complete valid
  inputs for all groups, including hidden ones, and a maximum of 24 pipes.
  No new defaults, table values or electrical calculation change.
- Existing server request shape and measured-bank engine unchanged. Room
  dimensions and grid still required, along with outside diameter, stock
  length, support span and end distance in each group. Prior PDF/image
  calibration, native Android exclusion for local intake and Tier 4 gating
  unchanged. Native Android browser fixture checks measured-group workflow;
  physical device, iOS and Windows UX checks remain pending.
- Eleven pure geometry tests pass locally. Full real-browser CI tests
  independent room/group views, add/invalid/remove, hidden group validation,
  total pipe limit, selected group navigation without invalidation, unchanged
  hallway quantities, scale/route privacy and all supported theme/width
  combinations. New screenshots require manual review before release.
  No APS, production, public release or paid changes.


### Consolidated candidate — 2026-12-21

- Integrated PR #90's diagnostic-only APS 429 cooldown and cached-token changes. Its original three code/test/script paths match the #100 base before applying the change; no live API probe, work item, or new paid resource was run. This does not establish current APS eligibility, previous probe outcome, sample distribution rights or commercial licensing. Keep default-disabled hosted planner and all prior gates.
- Preserve independent manufacturer/CEC verification and device review. See `docs/FIELD_RELEASE_CANDIDATE_20261221.md` for combined candidate scope and verification.


### Release separation: measured concept versus historical Autodesk sample (2026-12-21)

- Combined release candidate PR #102, head e2944e4531ef6b55538dd60e5102351bc3309448, has 12 successful pull-request workflows (web, Android, iOS, Windows, Play candidate, Revit planner, responsive QA and other verification). No deployment/device verification or licensing approval inferred.
- To progress the measured 2D MVP independently of unresolved sample redistribution, default Maven portal JAR excludes the fixed Autodesk PDF and PNG; the source fixtures and original bytes remain intact for synthetic CI. Web packaging CI inspects the resulting JAR and fails if either fixture appears. The explicit `revit-synthetic-sample` Maven profile is intended only for authorized synthetic testing, not production.
- Planner master switch and Tier 4 authorization remain unchanged. Sample delivery additionally requires `ewb.installation.revit-draft.sample.enabled=true` (default false) and both original resources present. Direct sample requests without sample permission fail closed; measured layout requests continue. No live APS operation is added. The authenticated page signals availability; hidden sample links and native PDF controls are not shown until the server allows the sample, with no expanded WebView request policy. The illustrative hallway layout remains available.
- Regression includes both enabled and disabled states, original PDF integrity/publication gate, no disabled-sample browser requests, default JAR exclusion and Android build. Fresh candidate CI and actual-device tests are outstanding at implementation; the sample-enabled profile is not authorized for deployment.
- Prior live APS probe outcome/free-only eligibility still unresolved. No new Autodesk request, customer data, paid job, deployment or store publication. Account-specific sample rights and PDF.js security review remain release gates; do not infer legal permission from this technical separation.

- Local implementation check: Java 108 assertions and exact regenerated fixture, 11 Node tests, both changed scripts' Node syntax, and Maven XML parse passed. Local Chromium launcher is present but its binary is missing; Maven and native Android build unavailable locally. GitHub CI required.


### Local user-specific PDF fallback and release checks (2026-12-21)

- PR #103 head 0214a4090ac5517b6fb2023bba4a411b719b72f2: all 12 pull-request workflows passed, including packaged JAR exclusion ([web build 50911926462](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50911926462)), planner (50911926547), Android (50911926537), Play candidate (50911926455), Credential Vault and responsive QA. This is not device release or account licensing approval.
- Add locally generated two-page vector Workbench concept PDF for the current selected result. Page 1 is fitted (not print-scale) route schematic with marked walls, restrictions, conduits and endpoints, confirmed/illustrative dimensions and totals; page 2 is per-size quantity table and limitations. No source image/PDF bytes, job, extra network call, embedded file, links, external PDF service or Autodesk output. Explicitly labels illustrative hallway and NOT REVIT-GENERATED / NOT FOR CONSTRUCTION OR CODE APPROVAL on both pages; stock/couplings exclude bends, fittings, waste and reuse; clamps are preliminary. User changes invalidate the export.
- Web downloads a bounded local PDF; Android Save plan uses the existing authenticated exact-origin worksheet, direct user action, read-only PDF callback, bounded base64 decode, header/trailer check and native document picker; no expanded network allowlist or JavaScript interface. Genuine Revit sample still independently guarded. Catalog no longer promises sample availability. Native physical-device review is pending.
- Local checks: 15 Node tests (4 new concept PDF tests including stale invalid inputs, xref and stream byte counts, 24-group table, illustrative provenance), 108 Java route assertions and exact original fixture comparison, changed JS syntax. Rendered both pages of the 10-conduit 187 m synthetic hallway concept, checked extracted quantities and layout; no code approval. Browser/Android and all combined CI require fresh verification.
- Dependency review: pinned PDF.js WebJar 6.5.438 published with Apache-2.0 license on https://central.sonatype.com/artifact/org.webjars.npm/pdfjs-dist/6.5.438; GitHub reviewed CVE-2026-16633 advisory https://github.com/advisories/GHSA-hq66-cqwq-w95j lists versions below 6.2.108 affected. Existing local canvas-only flow disables evaluation/XFA/WASM, external scripting viewer and uses same-origin CSP. This is targeted source review, not a comprehensive dependency or legal audit.
- No new live APS requests, paid resource, production deployment, Play publication, tier change or commercial distribution authorization. Previous probe and free-only eligibility remain unresolved. Complete integration, independent electrical verification, actual device/security and deployment review before releasing.

## 2026-12-22 — candidate CI evidence

- PR #104 head `05b11d54fc29634cc25b23611d63042a67fd222c`: all 12 pull-request workflows succeeded, including [planner](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50919867505), [web](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50919867442), [Android](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50919867459), [Play candidate](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50919867605), responsive and credential tests. Evidence applies to that SHA, not subsequent changes.
- PR #91 exact head `69bd3e169848d47dbfdfb5320659ccb4739ecece` has compile-only evidence documented in its PR description; no native runtime output inferred.
- [ ] Verify live entitlement and actual device; independent electrical and broader security review remain open. Keep historical sample disabled and excluded from production. No APS requests until prior probe outcome and free-only eligibility are established.

### Compare alternative local routes (2026-12-21)
- Builds on PR #104 head 05b11d54fc29634cc25b23611d63042a67fd222c, with 12 successful PR workflows. This increment consumes the existing measured-route engine results, not a new routing algorithm or paid Autodesk service.
- [x] Collapsible alternative comparison displays total centreline, straight stock, couplings and clamps for each option; the existing selector marks the currently exported option. One-option results hide the comparison, and edits clear it. No recommendation, code/structural approval or fitting/waste claim.
- [x] Added bounded comparison validation, Node regression, and browser fixture checks against the Java measured-bank result and real two-candidate walk-down fixture.
- [ ] Fresh candidate CI, physical tablet and integration testing. Native Revit custom-plan output, APS probe outcome and free-only eligibility remain unverified; no new cloud request or deployment. Multi-floor routing, cable types, load association, and code validation remain separate backlog items.
- Local verification on comparison source: 16/16 Node tests, changed browser and worksheet JavaScript syntax, 108/108 Java planner assertions, and exact Java walk-down candidate comparison. Shortest: 87.6488 m / 42 pieces / 18 couplings / 89 clamps; fewer corners: 87.6976 m / 42 pieces / 24 couplings / 84 clamps. Synthetic, not code design. Added browser sequence entering the exact walk-down inputs, new obstruction, comparing both candidates, switching the selected export, and invalidating on edit. Browser runner executable missing locally; GitHub CI required.


### 2026-12-22 — route quantities spreadsheet handoff
- Previous [#108](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/108) [55e93af](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/55e93af2d58dde9e4b5d8498b6aef7c205d1431d) passed [planner CI 50973351416](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50973351416) (108 Java assertions, 16 Node tests, 7 controller tests, actual walk-down alternative selection/PDF and 24 viewport/theme combinations) plus PostgreSQL verification 50973351455.
- [x] Local UTF-8 CSV from the current confirmed route result: per-size rows for each mutually exclusive alternative; selected option, measurement provenance, quantities with explicit units and support input values. Count/group consistency checked; text escaped and formula-neutralized. No extra service request, geometry recalculation, prices, labour, bends, waste or certification. No native Android CSV handoff yet; existing native PDF export unchanged.
- [x] Added Node rejection/provenance tests and actual walk-down Chromium download checks for both alternatives, selected status and no network. Fresh CI pending.
- [ ] Next: typed handoff into AI/estimating after integration, multifloor and non-conduit types, physical-device verification; previous native APS probe/free-only eligibility unresolved, no new request/deployment.
- Local source validation: 17/17 Node tests, syntax checks, 108/108 Java assertions and successful CSV generation from the actual two-option walk-down fixture (four per-size rows). GitHub browser CI pending.

- Subsequent [route planner CI](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50978339857) passed. Combined CI remains required; native Autodesk runtime and licensing eligibility remain unresolved.

### 2026-12-25 — conduit run: reliable bank routing, real bends, drops and pull points
- Fixed: the search used to ignore the room edge and the straight length a bank needs to turn, then reject its own route. Ordinary layouts (open side blocked by an edge strip, slightly offset end point) returned no option. `BankRouteSearch` now searches with those limits; it runs only when the original route does not fit, so existing results and the Revit hallway fixture are byte-identical.
- [x] Optional centreline bend radius per size: arcs drawn in the plan, concept PDF and Revit draft; bent length and minimum stock lengths; checks for short straights, inside-corner clearance and mixed-radius spacing. No radius is preset.
- [x] Optional run/start/end heights: vertical conduit, supports and their two bends are added to the takeoff.
- [x] Optional limits for bends and length between pull points. Pull points are placed on straights, never in a bend, measured on the longest conduit. The 360 degree starting value is four quarter bends, editable, and is **not** recorded as a verified CEC/OESC check.
- [x] Up to four ordered pass-through points. Rejected inputs now show the planner's own reason.
- Limits: orthogonal 90 degree bends only; no offsets, saddles or kicks; no box sizing or pulling tension; one run height with drops at the ends; bank corners share one mitre line. The Revit draft marks pull points with a labelled square because the installed add-in accepts three line roles only.
- Platforms: hosted page, so web, Android and Windows receive it together. No iOS entry exists. Tier 4 gate and feature flag unchanged; no APS job.

### 2026-12-27 — routes on the plan itself, several floors
- [x] The offline plan tool plans EMT, BX and tray around marked obstructions, through hallways and risers, with alternatives, hand editing, 3D and PDF. See `PLAN_ROUTES.md`. This planner and its Tier 4 gate are unchanged.
- [x] It saves input for the Revit add-in (`planModel`) when every page has a scale and every floor a height. That file is **not** Revit output.
- [ ] `PlanRoute.cs` builds `planModel` as native conduit and tray. It has not run in Revit. Running it needs a working Revit or APS session. None was available on 2026-12-27: no Revit folder on the owner's PC and no APS credentials in the session. No APS request was made.
