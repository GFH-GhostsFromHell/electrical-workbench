# Electrical Workbench — AI takeoff, design and estimating roadmap

**2026-12-21 — draft development only.** Goal: comparable electrical takeoff,
route-design and estimating workflows to Drawer AI and Bobyard, plus field
installation guidance. No claim of competitor parity, automatic engineering
approval, commercial data licensing, or production readiness. Do not duplicate
competitor assets/interfaces or modify unrelated calculator arithmetic.

## Ownership and integration boundaries

| Owner (workstream) | Responsibility / reuse | Evidence / dependency |
|---|---|---|
| AI development | Drawing recognition, review/provenance, explicit circuit association, structured quantities, estimating handoff, benchmark | This dedicated branch; start with generated condo drawings |
| Revit development | PDF/image intake and measured scale, route search, clearances/keep-outs, native automation, concept PDF, geometry quantities | #47, #83–88, #90–91, #97–100, #103–104; [Revit roadmap](REVIT_FIELD_PLANNER_ROADMAP.md) |
| Visual development | Compact, accessible review and installation UI, calculator visual controls and offline workflows | #92–96, #101–102; [visual roadmap](VISUAL_FIELD_WORKSPACE_ROADMAP.md) |
| Electrical Assistant | Existing allowlisted deterministic draft/handoff, unwired inference adapter and budget ledger | #82/#89, included in #102–104; [assistant notes](ELECTRICAL_ASSISTANT_PREVIEW.md) |
| Estimating / electrical calculators | Reuse manual takeoff, price imports, labour and bid math; load/phase balancing and verified calculator inputs | Draft #2 (desktop, separate branch, NOT current release); #77 for demand and panel balancing |
| Play repair / release | Store update, credentials/signing, store review and physical device delivery | #78 and separate release task; do not change these here |
| Product owner/reviewer | Approve commercial licensing, spending, tier/access policy, release, and source-specific electrical review | Explicit owner authorization required; no automatic activation |

Base snapshot: [#104](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/104)
`05b11d54fc29634cc25b23611d63042a67fd222c`. Fresh GitHub checks confirmed
all 12 workflows successful, including [Revit planner](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50919867505),
[responsive QA](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50919867405),
[Play candidate](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50919867605),
[web](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50919867442),
[Android](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50919867459).
#102 and #103 also each have 12 green workflows at their inspected heads.
These are inherited build/fixture evidence, not evidence of new AI implementation,
physical usability, native APS execution, licensing or actual Play delivery.
Keep all existing release branches intact. New AI files are isolated outside
portal static assets and the existing route/controller/catalog/calculation code.

## Home dashboard (2026-12-30; website live, Google Play internal testing, TestFlight 1031 and Windows 0.8.42)

- [x] All four apps: "Pick up where you left off" shows the last tools of the signed-in account.
- [x] Website: search as you type, last saved project, favourites among the quick tools, Today panel, browse by type of work. Account details moved to Profile & Settings.
- [x] Today panel and last saved project on Android, iPhone and Windows (#288). Windows offers the project only while its records sync with this PC.
- [ ] See it on a real Android phone, iPhone and Windows PC.

## Home picture after sign-in (2026-12-29, website live and Google Play internal testing 1095; iPhone and Windows await a release)

- [x] Website Home and Find a tool, Android, iPhone and Windows Home show the theme's sign-in picture once, behind the heading. High Contrast has none. Worksheets stay plain.
- [x] Website Home: greeting and search sit on the picture with no boxes, and account details move to the bottom of the page.
- [x] Windows and iPhone Home gain a short heading beside the picture. No tool, link or calculation changed.
- [x] Back from a tool returns to the same search, category, list and scroll position. On Android, Back from another tab returns to where the tool was opened instead of closing the app.
- [x] Section names on a line with a terminal, a bar marking the current page, icons that light up under the pointer (website), and an open switch when a search finds nothing.
- [ ] See it on a real Android phone, iPhone and Windows PC.

## Gooseneck drawing and steps (2026-12-29, pull request, not live)

- [x] 2D hook is drawn to scale from the entered drop, width and riser, with curved 90s; a long riser is cut short with a break.
- [x] 3D hook has true curved 90s, marks A and B, and the same shortened riser. The curve size is illustrated from the deduct, not a measured shoe radius.
- [x] One picture for each of the six steps, a measured check after each bend, and the missing "lay the long leg flat" step when bend A uses the STAR. Mark formulas are unchanged.
- [x] iPhone quick bender: curved sketch, numbered steps, second mark named B.
- [ ] Bend one hook on scrap from the app's steps, with ARROW then STAR, and confirm the finished drop and width.

## Questionable results reach the developers (2026-12-27, live on the website)

- [x] Report button on every calculation module, with the person's or AI Assist's reasoning, stored as a ticket: [Calculation tickets](CALCULATION_TICKETS.md).
- [x] Tickets are deleted six months after they are closed, or when the account is deleted (owner's decision, 2026-12-28).
- [x] The iPhone line `release/ios-remaining-tools` packs `calculation-flag.js` (#264), TestFlight build 1027 was made from a commit that has it, and Windows 0.8.38 includes tickets.
- [ ] Send one ticket from a real iPhone and confirm it reaches Account management and the support email.
- [ ] Device checks on Android, iPhone and Windows after the owner approves a build.

## Priority checklist and acceptance gates

### P1 — drawing intelligence (AI owner; Revit PDF intake dependency)

- [x] Original fictional multipage condo PDF fixture: two suite plans, panel
  schedule, and geometric-only sheet; selected crop excludes title and legend.
- [x] Local PDF.js text extraction across selected pages, explicit tag legend,
  bounded region and page/item checks, PDF viewport coordinates/provenance.
- [x] Extract explicit device-tag candidates and structured single-circuit
  panel schedule rows from clearly positioned vector text; separate unclassified
  and unsupported evidence. Do not advertise graphical symbol detection yet.
- [x] Explicit per-candidate accept/reject/correction and manual marker addition
  (source only), duplicate detection, counts by page/category, review-required
  schedule association; fire alarm separated from power circuit matching.
- [x] Reproducible CLI produces real PDF, JSON draft, empty decision template,
  and reviewed report with operator-entered decisions. No auto-approval.
- [x] Pinned PDF.js 6.5.438 CI on initial PR #105 head: actual extraction and review fixture passed. Browser-local security, memory/timeouts, encrypted PDF rejection and cancellation are still required before arbitrary document intake integration.
- [x] Source-byte SHA-256 and review snapshot key: bind decisions to current document, page/crop selections, legend and extracted evidence. Reject stale review templates. Synthetic CLI and unit checks only; not a signature or authorization boundary.
- [ ] Integrate existing gated local PDF preview and measured two-point scale (do not duplicate #98/#104); include confirmed scale and project revision in the review lifecycle; implement operator review UI.
- [ ] Geometric vector symbol recognition with user-supplied legend examples
  (paths/glyphs/transform normalization, duplicate suppression, spatial clues).
- [ ] Raster OCR and symbol candidates for scans/low-resolution plans; local-first,
  accuracy, consent, security, processing cap and explicit coverage warnings.
- [ ] General schedule extraction (split tags, multi-column/multi-pole rows,
  wrapped descriptions, phase/load fields; reject ambiguous/OCR guesses).
- [ ] Confidence calibration on annotated synthetic holdouts and authorized
  anonymized drawings: per-class precision/recall, missed devices, false positives,
  page/crop error, schedule field exactness and manual correction effort.

### P2 — design and route planning (AI + electrical + Revit)

- [ ] Typed device/circuit/project model and user-confirmed associations; review
  keys, multi-page/floor zones, unresolved circuit and unsupported equipment.
- [ ] Circuit grouping and panel/load balancing: reuse #77 and existing tools;
  no inferred load/duty, multi-pole, neutral or other assumptions silently set.
- [ ] Handoff to conductor/OCPD and voltage-drop tools; validate CEC 2024 plus
  Ontario amendments against authorized sources and qualified review before
  any compliance claim. Printed breaker labels are not selected ratings.
- [ ] Reuse measured Revit route engine for proposed conduit; explicit start/end,
  calibrated floors/vertical elevations, parallel runs, constraints/obstructions;
  BX/AC90, TECK, separate fire alarm and cable tray route concepts.
- [ ] Native Revit output after genuine free-only authorization and licensing,
  or local concept PDF clearly distinguished; keep #91 APS guard/no retry.

### P3 — quantity takeoffs (AI + estimating)

- [ ] Typed, sourced quantity rows from reviewed device counts and approved
  measured route results, revisions/room/floor/circuit/system; unit discipline.
- [ ] Cable/conduit lengths, fittings/couplings, boxes/connectors, strut, rod,
  supports and waste/contingency. Distinguish actual geometry, preliminary
  allowances and unsupported quantities; no inferred structural approval.
- [ ] Compare drawing revisions by stable source IDs, changes/removed/added
  items, conflicts and manual audit; report measured vs unscaled.

### P4 — estimating (AI + existing draft #2)

- [ ] Map reviewed rows to existing local desktop estimate schema; preserve
  manual takeoff, supplier/price date, currency, unit and provenance.
- [ ] Configurable material/supplier CSV pricing, unpriced item warnings,
  labour units and installation difficulty, equipment, indirects, overhead,
  contingency, profit/markup and tax; no fabricated/live prices.
- [ ] Quote/alternate/estimate review, Excel/PDF exports, reproducible totals
  and revision snapshots; authorized data/licensing and accuracy regression.

### P5 — electrician field workflow (AI + visual + Revit)

- [ ] Photo-assisted scale with reference and confirmed perspective; no image
  dimension guarantees without known calibration and site verification.
- [ ] Proposed installation order, 2D/optional 3D route and material packs,
  bend marks/tray fabrication via existing engines, foreman assignments,
  offline work packages, archive/export and inspection evidence.
- [ ] Compact mobile UI: 320–412 dp, larger fonts, themes, keyboard/touch,
  primary action/critical limits visible, reviewed results invalidated on edit.

### P6 — commercial readiness (all workstreams)

- [ ] Shared projects and revisions, permissions/tenant isolation and access
  controls, deletion/export, retention and consent; independent security tests.
- [ ] Hosted provider activation only after durable quotas and cost bounds,
  model/price allowlist and owner approval; local/deterministic alternatives.
- [ ] Benchmark end-to-end independently reviewed plans, cost/time and errors;
  platform parity and real device/browser accessibility; offline regression.
- [ ] Verify signed release and actual device delivery in separate release task;
  no main merge, deployment, store publication, billing/signing/account changes
  or new paid charges without explicit approval.

## 2026-12-21 — isolated annotated-vector takeoff increment

Source: `integrations/ai-takeoff/annotated-takeoff.mjs`, `synthetic-condo.mjs`,
`run-synthetic.mjs`, `annotated-takeoff.test.mjs`. Dedicated workflow:
`.github/workflows/verify-ai-drawing-takeoff.yml`.

Generated four-page PDF; 9 draft candidates (5 receptacle, 2 lighting, 2 fire
alarm), 5 printed schedule rows; no accepted quantity until review. Synthetic
expected-value acceptance matches 5 explicit power refs; 1 unlabelled circuit,
1 missing schedule ref, and 2 fire alarm markers retain separate statuses.
One unlabelled symbol on each suite is deliberately missed; the geometry-only
sheet reports no readable text. Counts are not asserted as complete takeoffs.
Duplicate unresolved tags excluded; duplicate schedules cannot silently match;
manual additions/edits retain original evidence and review reason.

Local Node 24 with installed PDF.js **5.6.205** tested only these known synthetic
bytes: **12/12 tests passed**, extraction and pending review CLI also passed.
This is not an endorsement of the old renderer or replacement for existing
pinned 6.5.438. CI uses the same exact Maven WebJar pin as #104 (with test-only
Node rendering dependency in runner scratch directory). The first [GitHub CI run](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50933866767) passed all 12 tests on exact renderer 6.5.438 at `e9ebb4efc3c67a276c913e1f987dcbb2229932f1`; artifact 17495260775 contains synthetic PDF and JSON only. Follow-up adds snapshot binding: 13/13 local tests and v2 CLI passed; [fresh CI](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50934267928) passed all 13 tests on PDF.js 6.5.438 at source commit `78eafc1665fe3fe325a64b0fed5c477597f1b8da`. No Maven/browser/native execution locally. Current production-grade gaps: generic vector symbols/OCR, explicit scale, real user UI, robust schedule formats, document/security-boundary integration and benchmarking.

Reproduction (from repo root; exact approved PDF.js distribution for CI):

```sh
PDFJS_ROOT=/path/to/pdfjs-dist PDFJS_EXPECTED_VERSION=6.5.438 \
  node --test integrations/ai-takeoff/annotated-takeoff.test.mjs
export PDFJS_ROOT=/path/to/pdfjs-dist PDFJS_EXPECTED_VERSION=6.5.438
node integrations/ai-takeoff/run-synthetic.mjs extract /tmp/ewb-condo
# Review synthetic PDF and draft, edit review-template.json: accept/reject
# selected IDs with a reason (leave pending items pending); optional explicit
# tag/reference correction, schedule field correction, or additions in a plan.
node integrations/ai-takeoff/run-synthetic.mjs review /tmp/ewb-condo /tmp/ewb-condo/review-template.json
```

No user PDF, real provider, inference, APS or remote service request; no new
third-party runtime dependency or exposed page/API. Draft-only future changes:
run CI, fix any failures, then next independent milestone is testable vector
symbol matching with actual synthetic shape fixtures and explicit user legend
mapping; coordinate integration into selected/cropped PDF review workspace.

### Implemented source commits

- [`d04aac4c`](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/d04aac4c348eead42d631a8c4478b54646137597) — `integrations/ai-takeoff/annotated-takeoff.mjs`
- [`8e875469`](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/8e875469f4086db9405cf088ed189e0aa31f7feb) — `integrations/ai-takeoff/synthetic-condo.mjs`
- [`336364e4`](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/336364e4173f1aea30d6428e245cee15527867d2) — `integrations/ai-takeoff/annotated-takeoff.test.mjs`
- [`221b3479`](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/221b347932b407d92f097108d928e0202627e8dc) — `integrations/ai-takeoff/run-synthetic.mjs`
- [`9432fa45`](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/9432fa4579de5aed9e759d5b442d4bf0a4eb3864) — `.github/workflows/verify-ai-drawing-takeoff.yml`

### PR and follow-up evidence

- [Draft PR #105](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/105), stacked on #104 and unmerged. Initial head `e9ebb4efc3c67a276c913e1f987dcbb2229932f1`: 12/12 tests and synthetic artifact on PDF.js 6.5.438. Follow-up review schema v2 binds original-byte SHA-256, page regions, schedule selections, legend and evidence. Local 13/13 tests; both extract and pending-review CLI ran successfully with the synthetic fixture. Old-schema review templates fail closed. No general PDF input or live provider.

- **Final source verification:** [review snapshot commit `78eafc16`](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/78eafc1665fe3fe325a64b0fed5c477597f1b8da) — [CI 50934267928](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50934267928) passed all 13 tests with exact 6.5.438, synthetic artifact 17494358884. Local explicit synthetic oracle review CLI also produced 5/2/2 category counts and the expected five explicit schedule matches, one missing schedule row, one absent reference and two separate-system fire alarm markers. This evidence is synthetic/CI only. The next independent feature is graphical symbol candidate matching; no calculator or production release changes.

### 2026-12-21 — confirmed reference and reviewed-quantity handoff

- Optional extraction context now carries operator-confirmed, crop-relative two-point reference via existing `installation-route.js` calibrateReference, with raw and grid-snapped dimensions separated. Explicit revision label required; source-byte hash, revision and calibration bind the review snapshot. Accepted tags retain PDF coordinates; only calibrated plans expose approximate crop-relative tag/manual-marker positions. No automatic scale, lengths, routing or construction approval. Uncalibrated pages stay unscaled. Actual PDF text extraction unchanged; geometry/OCR and human review UI are independent remaining work.
- Reviewed device quantity rows group accepted, unique devices by page, category and explicit reviewed circuit association state, preserving source IDs and unit=device; missing/pending schedule references and separate fire alarm never become matched power rows. No cable, boxes, fittings, loads, code compliance or cost inferred. Synthetic test coverage for scale/revision invalidation and grouped counts added; new CI pending. Prior head 30906b61688fac7617cbdf55afbe885ec7421ac6 workflow 50934490200 was cancelled; earlier exact-renderer tests passed. No live APS/provider, production, signing or cost changes. Draft #105 remains separate.


### 2026-12-22 — bounded graphical symbol candidates
- Prior [#105](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/105) [commit 0f501a0](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/0f501a0902321a3d293724b983b3b9d030b96418) passed [CI 50972056211](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50972056211) with 15/15 tests on pinned PDF.js 6.5.438, including confirmed scale/revision and reviewed quantity rows.
- [x] Implemented opt-in same-page graphical candidates: fixed-scale local RGBA crop, explicit category and operator-selected isolated ink component. Eight-connected components, bounded normalized ink-overlap score, size tolerance, crop-edge rejection, maximum 2M pixels/four plan pages and 500 matches per page. The operator's example is a candidate too. No OCR, neural classification, rotation invariance, multi-part or touching symbols, probability estimate, or claim of full vector/raster recognition. Overlapping printed tags and shapes require manual reconciliation.
- [x] Bind example/category/settings, evidence, candidate bounds and review key. Unlabelled matches carry no circuit, tag or quantities until explicit review assigns a unique tag; pending shapes do not register a null-tag duplicate. Manual corrections and quantity rows reuse the existing review pipeline; matching scores are similarity only. Text-only extraction remains the default.
- [x] Original four-page fixture includes three isolated squares, a larger rectangle, diagonal square and out-of-crop decoy; CLI extract-graphics/review-graphics uses only generated bytes and emits pending templates. Actual local PDF.js 5.6.205 development renderer: 17/17 tests and graphic extraction, 12 pending device candidates (9 text + 3 graphical), 5 schedule candidates, zero accepted. Fresh pinned 6.5.438 CI pending. No new source drawing, supplier prices, commercial model or external provider.
- [ ] Continue browser-local visual symbol review, multiple examples/symbols, raster scan/OCR evaluation, precision/recall on independent holdouts, explicit overlap resolution and revision comparison. No change to APS, C# or visual/production branches.

### 2026-12-22 — P3 independent revision comparison
- AI owner: isolated reviewed-device comparison module [16c97b49](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/16c97b4907808ba427ac4f009c4c105cb78d1963) and regression [5050da85](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/5050da85010b2f29af78bb58c3bcbab97b73398a), draft #105. Compares accepted tags, category, page and explicit circuit references, retaining snapshot provenance. Missing review is not physical removal; newly reviewed is not physical addition. Duplicate accepted tags and identical snapshots rejected. Requires revision-labelled trusted review reports and operator verification of tag continuity.
- CI pending; no local execution claimed. UI, geometry comparison, project identity binding and route quantities remain outstanding. Independent P3 increment chosen while P1 browser integration remains pending; no shared planner or release edits.

### 2026-12-22 — reviewed quantity CSV handoff (P3/P4)
- AI owner, draft #105: [CSV source](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/e825f20c405454a98f2ebdbe298ce43736c1052b), [tests](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/8d5b76ba47a74556675003fa3be3ef7552df2f3a), [CI wiring](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/a4f403aebdd39294a64675dbc41158c87045ef90). Four isolated local Node tests passed on equivalent source; CI pending. CSV retains revision, source hash, review key, page, category, explicit reviewed circuit association and source IDs; rejects duplicate IDs and inconsistent counts, quotes fields and prefixes formula-like cells. No inferred materials or pricing. Trusted reviewed report input only; not an authentication boundary or full spreadsheet security guarantee.
- Prior revision comparison head d758f92b: [CI 51007969883](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/51007969883) completed successfully. Current export not yet wired into UI or CLI; P1 browser review and P4 estimate schema integration remain open. No shared planner, visual, Play or production changes.

### 2026-12-22 — synthetic review export integration
- AI owner, draft #105: prior CSV head 98e6bc3c verified successful via GitHub Actions workflow lookup. [CLI integration](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/451488702c5296abacee589fe6c10d423770ea39) writes reviewed-quantities.csv alongside reviewed-report.json using existing validated exporter, exclusive file creation. [CI smoke](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/4cd17cc91f920bccc082a5bc47adc16b388e8405) exercises both text and graphical pending-review paths and checks header-only output. New CI pending; no local execution claimed. Browser UI and accepted-review end-to-end CLI fixture still outstanding.
- Public feature comparison checked December 22: https://drawer.ai/ and https://www.bobyard.com/trade/electrical advertise reviewed detection, circuit routing and estimate/export workflows. Specification/RFI review and overlapping-sheet reconciliation remain additional parity gaps. No competitor accuracy claim adopted. No changes to shared Revit/visual/release files or paid services.

### 2026-12-22 — explicit accepted-review CLI regression
- AI owner, draft #105: previous integration head 4127f87c completed successfully in Verify AI Drawing Takeoff (fresh workflow lookup). Added [accepted-review CI regression](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/0315b13acc4b056f4496b08b3cec9072bd547c20): synthetic oracle explicitly accepts R-01 and circuit 1 only, checks one receptacle, eight pending devices, four pending schedule rows, matched circuit and exactly one CSV data row with provenance. New CI pending; no local execution claimed. No automatic acceptance in application source. Browser integration remains outstanding; isolated test increment avoids shared planner and release edits.
- Refreshed public feature references: https://drawer.ai/ and https://www.bobyard.com/trade/electrical; https://www.bobyard.com/solutions/takeoffs additionally describes submittal packaging and review. Record submittal workflow as a later commercial parity gap, not a completed feature.

### 2026-12-22 — P4 desktop estimate handoff
- AI owner, draft #105: inspected existing draft #2 EstimatingWorkspaceDraftPane CSV importer and reused its description/quantity/unit and pricing columns, rather than duplicating bid arithmetic. [Source b0bdad6f](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/b0bdad6f4e4529a254afde73f3a668af164b8119), [tests cd4ed169](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/cd4ed169f50dd22cf2cc645414b5736ba1fae23a). Adapter returns unpriced CSV plus review/source keys and explicit non-bid-ready warning; existing quantity validation reused. No inferred assemblies or costs. Existing wildcard CI picks up tests; execution not yet verified. Desktop import smoke test, CLI/UI integration, row-level provenance transfer and pricing remain outstanding. Prior [CI 51044199009](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/51044199009) verified successful again. Parallel #107–110 remain separate. Public comparison refreshed: https://www.bobyard.com/solutions/estimates and https://drawer.ai/; reusable cost assemblies and purchase-unit conversion remain gaps. No production or paid changes.

### 2026-12-22 — synthetic desktop estimate export integration
- AI owner, draft #105: prior head 06df7f3e verified successful in [CI 51092273404](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/51092273404). [CLI integration 0b21078c](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/0b21078c870bbaba80d049f5250ddd9fc3927c30) emits desktop-estimate.csv and desktop-estimate-metadata.json alongside reviewed quantities, using existing adapter and exclusive file writes. [CI assertions ebf6ecbd](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/ebf6ecbd714166162ee47b46785cd73e76ccdecf) check empty pending export and one accepted unpriced receptacle with matching review/source keys and bidReady=false. New execution pending; no local execution claimed. Desktop runtime import, row-level provenance and graphical UI still outstanding. No pricing, shared planner, release or production changes. Public comparison refreshed against https://drawer.ai/ and https://www.bobyard.com/trade/electrical; integrated reviewed estimating remains the target.


### 2026-12-24 — configurable reviewed device assemblies (P3/P4)
- AI owner, draft #105: [source 49201e22](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/49201e22705b1f5831b67a28f87bce3ac29de3ef), [four regression cases 44dcb260](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/44dcb260837bdc4bd38df64a3da71a242df29a47). Explicit category-to-assembly mapping, revision, SKU, each/metre units, per-device allowances and waste; retains source IDs and circuit review state, reports unmapped categories and never marks bid ready. No default materials, measured lengths, costs or code claims. Reuses reviewed quantity validator; no shared engine edits. CI for new tests not yet verified; no local execution claimed.
- Prior exact head 5a98aa40 verified successful in [CI 51105731057](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/51105731057). Reviewed recent PRs: #104 merged, #114 Android navigation draft, #113 selected integration open, #115 Windows merged; keep AI draft isolated. Next: connect assembly output to existing desktop estimate handoff with explicit prices/labour, CLI fixture and row provenance; browser review remains outstanding. Public parity references refreshed: https://drawer.ai/ and https://www.bobyard.com/trade/electrical. No production or paid changes.

### 2026-12-25 — priced assembly handoff (P3/P4)
- AI owner, [draft #105](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/105): implemented `assembly-estimate-handoff.mjs`, eight regression cases, optional synthetic review CLI estimate-config argument and accepted-fixture CI assertions. Explicit revisioned CAD catalogue (SKU, purchase price/unit/quantity, source/date, installed labour hours, productivity and source), prorates material per usable unit; labour is based on base installed quantity rather than purchasing waste. No whole-package procurement rounding, equipment costs, labour wage rates, overhead, markup, taxes or bid totals. Preserves review/source/assembly/catalogue provenance in JSON, separates fire alarm, and uses the existing draft desktop estimator CSV schema inspected in PR #2; no auto-acceptance, inferred prices or automatic CEC engineering judgments. Missing price, labour or assembly blocks the priced CSV (legacy importer silently turns blank numerics into zero); explicit zero values are distinguishable. Rejects invalid units, duplicates, nonfinite arithmetic, and importer row overflow. Partial reviews are flagged and bidReady always false.
- Evidence: exact fetched modules plus new source tested locally on Node 24.24.0: 15/15 targeted tests (eight new, seven existing); CLI syntax check passed. Prior head 90a141c7386b5e888872bcdc59daa02ba41faf3e passed [CI 51533986664](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/51533986664). New pinned-PDF.js full fixture CI pending; desktop runtime import/UI not tested, estimator itself still draft. Existing unpriced export remains a separate review artifact, not a priced bid. Next: connect to real browser-local review interface and make draft estimator import reject missing numeric values/retain provenance; validate full workflow including whole-package purchasing.
- Coordination: main at 995b707fcbc320ef2805f1dc241a11626e864fd4 has Count Symbols on Plan and CALCULATION_ENGINE_AUDIT.md reports the seven original audit fixes; remaining licensed-CEC verification and known calculator discrepancies are separate work. Do not duplicate existing symbol-count work, modify shared planner/Windows/release branches or declare compliance. No user drawings, live provider/market pricing, paid requests, production changes, releases or merges.

### 2026-12-26 — package procurement (P4, AI owner)
- [x] Add SKU-aggregated package rounding and surplus/consumption versus purchase cost to existing assembly metadata, preserving source row references and existing CSV pricing. No purchase order authorization; missing material/unmapped scope flagged. Synthetic regression cases added to existing wildcard CI. New CI pending; no local execution claimed.
- Prior exact head [d5a10efe](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/d5a10efec295edfe5db5b77609128de3335504c4) passed [CI 51866125053](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/51866125053). Draft [#105](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/105). Recent PRs include Android AI Assist parity and field operations; no shared files touched. Browser review and desktop runtime integration remain outstanding. Public feature comparison refreshed against https://drawer.ai/ and https://www.bobyard.com/trade/electrical. No production or paid changes.


### 2026-12-26 — human-reviewed visual plan → quote/project (P1/P3/P4)
- AI development owner; dedicated `feature/ai-reviewed-plan-quote-20261226` off main `ddbf72592b66fb603d80ee3f5326651ac60a30c6`. Reuse the existing `plan-takeoff` visual workspace and `field-suite` quote/project receivers, not an additional recognition or pricing engine. Draft #105 remains synthetic research; its current head `71364025` passed [CI 51901638088](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/51901638088). Draft #200 remains separate: `98b72b30` passed all 12 triggered workflows, including [drawing reading 52042928420](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/52042928420) and [selected additions 52042928376](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/52042928376).
- [x] Distinguish shape-match confidence from explicit operator confirmation. Checked mark snapshots bind ID/type/name/kind/coordinates; old saved marks without a snapshot need review again. Existing add/correct/refuse flow retained. All pending markers are drawn dashed; material list shows pending count and a next-unchecked-symbol action across pages.
- [x] Quote/project handoff refuses any pending/invalid/duplicate symbol and invalid parts; preview and explicitly confirm scope (marked pages, checked count, estimated runs, possible missed symbols). Recheck after saving to avoid stale handoff. Versioned, ten-minute, one-use local payload retains per-symbol IDs and page numbers; the destination validates scope/quantities and refuses earlier payloads. No automatic project save. Unpriced imported quote rows start with blank cost/labour (existing estimator blocks totals until explicit input, including zero). Draft CSV remains available with unchecked counts clearly identified.
- [x] Local Node 24: five new review/handoff tests and 12 existing symbol/route/CSV tests passed; inline/shared/browser scripts syntax checked. Full platform packaging test could not run in the partial fetched-source snapshot (initial run failed on missing Android Gradle file). Browser executable absent despite a Chromium launcher; real 390px synthetic two-room review, cancel, actual quote import and unpriced-state checks added to existing drawing-reading CI, pending. No physical device or production check.
- [ ] Validate fresh CI, mobile/tablet/theme access, saved legacy plans and installed WebView handoff. The scope preview is not proof that every page, room or symbol was inspected; no circuit association, route geometry or price inference was added, and the existing destination does not persist per-mark IDs into quote records. A source drawing hash/revision-aware import, reviewed panel schedule association and independently verified sizing/route/material work remain open. No CEC formulas, licensed standards, external provider, release or entitlement changes.

- [Draft PR #205](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/205) · [initial source commit 8122d296](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/8122d2967f674d96e2d9eac0ac07d6b604077050). Follow-up updates the pre-existing 171-symbol multipage browser test for the intentional review gate: remaining markers on another page block imports; every checked mark permits the existing quote/project flow; legacy payload refused and missing prices/labour prevent totals. Both drawing/plan CI workflows include the new unit suite; follow-up CI pending. Published app unchanged.

### 2026-12-27: Phone worksheets reach the account
- [x] Work saved in packed Google Play worksheets syncs through the app: saved worksheets, calculations, equipment checks, projects and bender calibrations. See `CROSS_PLATFORM_ACCOUNT_SYNC.md`. The iPhone part is #258.
- Open: two real phones on one account; a screen for settling conflicts.

### 2026-12-27: Feature parity audit (#226 merged as #252; iPhone #228 merged to `release/ios-remaining-tools`, with #238)
- [x] `docs/FEATURE_PARITY_MATRIX.md` is made by `scripts/parity-matrix.cjs` from each app's package list. Change a feature, then run it; a test and `feature-parity.yml` fail when it is stale. On the iPhone branch run it with `--ios` when the packed files change.
- [x] Save and print for 18 worksheets (`worksheet-keep.js`), saving from packed pages on phones, 73 of 76 tools offline on the website, team invitations on the phones, gear checklists, printable timesheet hours.
- Open: field operations are not in the store phone apps; working-at-heights and lanyard calculators, and timesheet cloud storage, wait for the owner's reviews; no physical device was used.
- iPhone: `docs/ios-packed-files.json` here is the list the shared pages need. The iPhone branch must also pack `ai-assist-workflows.js`, `calc-engine.js`, `calc-modules.js`, `complete-circuit.html`, `complete-circuit.js`, the Find a Part files and `calculation-status.js`; `parity-matrix.cjs` fails there until it does.
- #252 is on main (`35dcc0d3`), the website, and Google Play internal testing. Next: #223, which touches the same packed-file lists.

### 2026-12-27: Panel Designer (#229, then the rest of #219)
- [x] #229, merged: feeders on 1, 2 or 3 poles, transformer, motor and load feeders, the two-view wiring board, and the editable schedule with a PDF.
- [x] From #219: the main breaker and 80% checks, Load and Assist count what a panel feeds. The Panel Designer link opens offline on the website (cache v67). Escape cancels a connection. The neutral check now counts the panels below.
- Decision: load is counted once, from the one-line. A feeder row only holds spaces.
- Open: no feeder demand factors; the 80% check assumes equipment not marked for 100%; Rules 8-104, 14-606 and 2-100 are not checked against the licensed Code; ETAP gets one lumped load per panel; the App Store branch does not have these files; no physical device was used.
- The iPhone part is in #228.

### 2026-12-27: Calculation engine, first two jobs
- [x] `calc-engine.js` and `calc-modules.js`: eleven modules over existing calculations, run as one job, with typed units, missing-input and assumption reports, and reruns limited to what changed. See [Calculation engine](CALCULATION_ENGINE.md).
- [x] Complete Circuit page (load, motor, motor and transformer), linked from Plan a job: web, Android and Windows packages. iPhone opens the hosted page.
- [ ] Register the remaining calculators as modules.
- [x] AI Assist reads a circuit in plain words, asks for what has no safe default, previews the answer on a copy and fills it in after a yes. Rules only, no model.
- [x] A finished circuit goes onto the one-line drawing, worked out again there by the same engine.
- [x] A motor or load on the drawing opens in Complete Circuit and goes back with every change listed first.
- [ ] Size every circuit on a drawing at once, with one list of what does not fit. Let the Internal and External AI choice (#244 to #246, drafts) explain a job's answer.
- [ ] Bundle the page on the iPhone branch. Free preview for now; Tier 3 planned, with a server-side check and owner approval.

### 2026-12-27: saved-work copy on slow devices (Windows, Android, iPhone)
- The copy from the former address (#222, in Windows 0.8.33) stopped after 6 seconds, opened the online pages anyway and tried again at the next launch. Work saved in between is kept, so an older draft under the same name stayed at the former address. The Windows self-test failed on it in 2 of about 20 runs; repeats passed, so slowness is the likely cause, not a proven one.
- [x] All three apps now try once more with a fresh page and 15 seconds before a page can open. The Windows self-test gives the first try no time, so every run proves the second one. Nothing is deleted, as before.
- Open: if both tries fail, the next launch still tries again and the newer draft still wins. Reaches people only with the next app releases. Not tried on a physical device.

### 2026-12-27: Part Names & Pictures
- [x] New tool: type what a part is called on site and see a drawing, its other names, its measured size, the parts it gets mixed up with and what to ask first. 160 parts. Shared files for web, Android and Windows; hosted on iPhone.
- Decision: kept apart from Find a Part (#240), which scans a part in the hand. This page links to it once it is installed.
- Decision: our own drawings instead of maker photographs, because of copyright and offline use. No Code rules, part numbers or prices.
- Open: an electrician should read the site names and notes through; regional names; the App Store branch needs the four files; no physical device was used.
- Next: let a company add its own names and photos of the parts it stocks. Later, tick parts into a pick list.
### 2026-12-27: calculation audit corrections (`fix/cec-audit-corrections`)
- `audit/cec2024-calculation-verification` held fixes for confirmed errors but never had a pull request, so the errors were still live. This branch is that work with current main merged in. [Audit](CEC2024_CALCULATION_AUDIT_20261227.md).
- Reproduced on the live page code before merging: a 1 A neutral passed for 100 A on three phases; a 16 A load on a 100 A breaker was given No. 8 copper or No. 12 aluminum; the two fire pump pages disagreed (151.25 A and 156.25 A).
- [x] Added here: the Panel Designer compared a panel's neutral rating with the balanced current. It now uses the largest load on any one phase.
- Open: nothing is compared with a licensed Code. 25 calculators are checked against published text, 33 are unverified and say so. The neutral of 120/240 V equipment on a two-pole breaker is not known, so it is not counted.

### 2026-12-27: Find a Part

New tool: scan a barcode or photograph a label, cable, reel or hardware box, or measure a loose screw, nut or washer. Reads on the device; web searches and a reviewed ChatGPT question open only when pressed. See [PART_FINDER.md](PART_FINDER.md).

Waiting on the owner: a paid AI lookup with a photo and web search (key, monthly limit, privacy notice), a paid barcode product database, and the two extra websites in the Google Play edition. Next: test on real labels and phones, then package it on the iPhone branch (#228).

### 2026-12-27: iPhone release line brought level with main
- [x] `main` up to #225 and #237 merged into the iPhone line: Panel Designer with feeders, wiring board and schedule (#229), the main breaker, 80% and neutral checks (#233), the second try for saved drafts, and AI Assist connected calculations (#225).
- [x] Packed for offline use: `one-line-schedule.js` and `ai-assist-workflows.js`. The App Store route rule allows `/one-line.html?panel=new`. Packaging and tests come from `fix/panel-overload-ios`, `feature/panel-designer-ios`, #227 and #228.
- [x] Complete Circuit (#236) is packed too, with its engine files, and checked from the packed files.
- [x] The packed-page test now also checks that a 60 A + 130 A load on a 100 A main breaker is reported.
- [x] The CEC audit corrections reach the iPhone app: its own formulas and the packed pages, with what was checked shown beside each result.
- [x] Find a Part is packed, reading photos on the phone. The owner approved www.google.com and chatgpt.com for the iPhone app on 2026-12-27. Packaging and photo test from #228.
- Open: no physical iPhone or iPad was used, and nothing was sent to TestFlight. Save, print and team screens came with #228.

## 2026-12-27 — AI Assist: Internal or External AI

- [#244](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/244) web, Windows and the packaged pages: an **AI to use** choice, Internal by default, and a check that lists amounts a model made up. [#245](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/245) Android and [#246](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/246) iPhone (stacked on #238) connect it to the phone's own model and the connected ChatGPT account.
- Extend the one bridge described in `docs/AI_ASSIST.md`. Do not add another chat screen or provider path. On-device models explain only and never suggest an input.
- #244 is live. #246 is on `release/ios-remaining-tools`. The owner approved ML Kit's usage reporting and the `privacy.html` wording for #245 on 2026-12-28. Only the owner can update the Play Data safety form, which is still to do.
- Not tested: a real on-device model, live ChatGPT answers, or an installed app on a phone.

### 2026-12-27: corrections on main, Windows 0.8.35 candidate
- `fix/cec-audit-corrections` went onto main as `2c4902a7` with the owner's approval, without a pull request because the integration may not open one. The website runs it.
- [x] `fix/windows-release-candidate-0.8.35` prepares the Windows release that carries the same corrections. 0.8.34 and earlier still give the wrong answers.
- 0.8.35 is published. It was made before #252, so it has no Save or print.
- Open: The App Store and TestFlight branch needs the corrections. The live calculators need a sign-in, so their answers were checked on the same code, not on the website.

### 2026-12-27: Windows 0.8.36 candidate
- `fix/windows-release-candidate-0.8.36` is main with #252: Save or print on 18 worksheets, harness, lanyard and lifeline lists, the printable timesheet. The published 0.8.35 commit is merged in, so its notes are kept.
- Open: merging and publishing each need the owner's approval. The gear lists need a qualified safety person. #254 (small welder protection) was not in it.
- 0.8.36 was published from `5cac190b`, without #249 or #254.

### 2026-12-27: Windows 0.8.37 published
- [x] Published from `13d05951` (run 52220104355) with the owner's approval: 0.8.36 plus #249, #251 and #254. It does not have the usage statistics (#243).
- [x] #254 reached main through `fix/windows-release-candidate-0.8.37`. The welder note in every app now says no size is shown when 15 A is over the limit.
- Open: the iPhone release branch needs the same fix (`fix/ios-small-welder-protection`). The welder rule is not checked against a licensed Code.

### 2026-12-28: Windows 0.8.38 published
- `fix/windows-release-candidate-0.8.38` is main with #260, plus the rest of #254: the older welder calculation rounds down, no answer shows the word null, and clearer wording.
- Decision: offline copies move to v80. #260 and #254 each used v78, and #248 used v79, so a browser holding #260's copy would not have refreshed the welder pages.
- It is the first Windows release with the usage statistics (#243), off until the person agrees.
- [x] Published from `4de9147b` (run 52234327460) with the owner's approval.
- [x] The iPhone release line has the same work (`b381cbdc`).

### 2026-12-28: iPhone line brought level with main
- `fix/ios-main-sync-20261228` merges main up to #254 into the iPhone line: usage statistics, circuit to one-line, calculation tickets and every small welder fix.
- [x] `calculation-flag.js` is packed, so a questionable result can be reported from the packed pages. The page restrictions are unchanged.
- [x] `PrivacyInfo.xcprivacy` declares the opt-in usage counts: product interaction and device ID, analytics, not linked, no tracking.
- [x] Main up to #245 is merged in as well, and the packed worksheet check follows the draft rule in `AGENTS.md`.
- Open: the owner's App Privacy answers in App Store Connect must match (`USAGE_ANALYTICS.md`). No TestFlight upload was made and no physical device was used.

### 2026-12-27: usage statistics and search engines

Anonymous usage statistics for the website, Android, iPhone and Windows, off until the person agrees, plus `robots.txt`, `sitemap.xml`, one address per public page, Google ownership and IndexNow. Settings, store declarations and the blog: [USAGE_ANALYTICS.md](USAGE_ANALYTICS.md). JavaFX is retired and unchanged.

The domain, blog included, is verified in Google Search Console by a DNS record.

Next: Render settings and store privacy forms (owner), then a public page for each calculator so search engines have something to list.

### 2026-12-28: public calculator pages

`/tools` and 12 pages anyone can read, one for each main calculator: what it does, a picture from the tool, a worked example and its limits. The calculators still need a sign-in. No calculation changed. How to edit them: [USAGE_ANALYTICS.md](USAGE_ANALYTICS.md). Next: pages for more of the tools, chosen from what Search Console shows people look for.

### 2026-12-31: Fire alarm symbols (`feature/fire-alarm-symbols`)

- New job in the Fire Alarm tool: sixteen devices drawn as pictures, with what each does, how it is wired and how it fails, and a way to hide the names. This finishes the owner's fire alarm list.
- Next: fire alarm study questions from the owner's booklet, once its answers are checked against the 2019 standard.

### 2026-12-31: Ontario Fire Code testing and records (`feature/fire-code-testing`)

- New job in the Fire Alarm tool: what to test and how often, who may do it, how long to keep records, and who to tell before a shutdown. Plain words first, the regulation's own words behind them. [FIRE_ALARM_TOOL.md](FIRE_ALARM_TOOL.md).
- Next: our own symbol legend. Recheck the quoted text when O. Reg. 213/07 changes.

### 2026-12-31: Where does it mount? (`feature/fire-alarm-mounting`)

- New job in the Fire Alarm tool. The person types the height rule; the page gives tape marks from today's floor, or says how far to move a device. No ULC number is built in.
- `utility-tools.js`: a picture can now choose a list field (`data-pick="field=value"`).
- Next: Ontario Fire Code inspection and testing from the regulation itself, then our own symbol legend.

### 2026-12-30: Fire alarm loop jobs (`feature/fire-alarm-loop-jobs`)

- Four new jobs in the Fire Alarm tool: isolators in a four-floor building, loop cable limits, sprinkler flow and valve switches, and a tamper cover switch. Our own drawings and general circuit behaviour; nothing from a ULC standard. [FIRE_ALARM_TOOL.md](FIRE_ALARM_TOOL.md).
- Ontario names the 2019 editions of the fire alarm standards, not 2024. Check the owner's booklet against 2019.
- Next: "where does it mount?" with heights typed in by the user, Ontario Fire Code inspection and testing, and our own symbol legend. Publishing ULC numbers needs ULSE's permission.

### 2026-12-30: practise wiring lighting relays (`feature/lighting-wiring-practice`)

- Lighting Control Panels has a second view where the person wires Douglas 2-wire and GE 3-wire relays and tries the switches. The wiring is simulated, so any correct way passes. [LIGHTING_CONTROL_PANELS.md](LIGHTING_CONTROL_PANELS.md).
- Next: study questions from the same booklets; the master switch job; iPhone packing of this and the Relay Ladder Trainer.

### 2026-12-30: Relay Ladder Trainer (`feature/relay-trainer`)

- Seven relay circuits on a working ladder, with a walk-through and a hidden fault to find. The engine works out any ladder, so a new circuit is data. [RELAY_TRAINER.md](RELAY_TRAINER.md).
- From the owner's course booklets, in our own words and drawings. The Motor Control Simulator stays as it is.
- Next: fire alarm mounting heights and spacing, once the numbers are checked against the current CAN/ULC-S524 and publishing them is permitted; Douglas 2-wire and GE 3-wire wiring practice; study questions; drawing your own ladder; iPhone packing.

### 2026-12-31: Google sign-in in the Android app (`feature/android-google-sign-in`)

- Continue with Google opens the website's Google sign-in in the phone's browser and returns to the app with a key for that phone only. No Google Cloud change. How it works: [GOOGLE_SIGNIN_SETUP.md](GOOGLE_SIGNIN_SETUP.md).
- The profile on the website can sign out every app that used Google.
- Next: the owner tries it on a phone from internal testing; then iPhone and Windows with the same website steps.

### 2026-12-31: Google joins an existing account (`fix/google-auto-link`)

- Continue with Google with the email of a password account now connects to that account and keeps its work and tier. It happens by itself for a proved Gmail or Workspace address, and after the password once otherwise. Older accounts enter it once. Rules: [GOOGLE_SIGNIN_SETUP.md](GOOGLE_SIGNIN_SETUP.md).
- Codes now record the address they were sent to. A linked account keeps the name chosen in its profile.
- Website and server only. Android, iPhone and Windows keep username and password, which still work after connecting.
- Next: the owner confirms one connection on the live site; Google sign-in inside the apps.

### 2026-12-30: Google sign-in says why it failed (`fix/google-signin-reasons`)

- Google sign-in is on for the website. The sign-in page and the profile now give the actual reason, and the log keeps one word with no personal details. A profile cannot take an email another account uses, which would have connected Google once and then locked it out.
- Website only. Android, iPhone and Windows keep username and password; Google in those apps needs its own secure sign-in flow.
- Next: the owner confirms one complete Google sign-in and one new sign-up.

### 2026-12-30: fuller search listings (`fix/search-listings`)

- The home page and the 12 calculator pages with their list give search engines a site name, a preview picture, one address each and permission for longer previews. The sitemap says when pages changed. The sign-in page's introduction links to seven calculator pages. Website only; no calculation changed.
- Search Console's redirect notice was for two addresses that should redirect. Details: [USAGE_ANALYTICS.md](USAGE_ANALYTICS.md).
- Released 2026-12-30 (`933b9fdd`) and submitted to Google and Bing the same evening. Bing had crawled none of the site by then. Next: check both in about a week.

### 2026-12-28: turning an Android phone keeps your place

- Turning the phone went back to Home, because Android rebuilt the screen and nothing was saved. All nine Android screens now redraw themselves when the phone is turned, folded or resized, so the open tool and typed values stay. The open tab and worksheet are also saved in case Android closes the app in the background. `RotationTest` covers it.
- Android only: iPhone, Windows and the website do not rebuild their screen this way. No calculation changed.
- Open: a check on a real phone, then the owner's approval to merge, which can publish to Google Play internal testing.

### 2026-12-28: lighting control panels (`feature/lighting-control-panel`)
- [x] New tool for Douglas 2-wire, GE 3-wire, Lutron, LED driver/DALI and lighting contactor panels, also a load on the one-line. [Sources and open points](LIGHTING_CONTROL_PANELS.md).
- [x] On main as `f42613de` with the owner's approval, live on the website and in Google Play internal testing.
- [x] Two-pole loads and the panel's short-circuit rating against the drawing's fault level (`feature/lighting-two-pole-sccr`).
- Next: check the Douglas wire chart against a clean sheet, a Windows release, and neutral current for LED loads.

### 2026-12-29: sign up to test the phone apps (`feature/tester-sign-up`)
- [x] Android and iPhone on the sign-in and Downloads pages now lead to `/testers`, a short form for name, app store email and phone. `POST /api/public/tester-request` emails each request to the support mailbox. The portal stores nothing and never emails the address typed in.
- The owner adds each person by hand: Google Play Console, Internal testing, Testers; or App Store Connect, TestFlight. Apple's internal testers must belong to the App Store Connect team, so the public needs an external group, whose first build Apple reviews.
- Website only. The Android and iPhone apps hide app links, and people using them already have the app. Windows treats `/testers` as a public page.
- Open: the owner's approval to merge, which puts it on the live website.

### 2026-12-29: website sign-in matches the Android app (`feature/web-login-matches-apps`)
- [x] Tablets and computers now show the same sign-in as Android and phone browsers: cyan bolt, navy page, one bordered card, the same button and four account links. Before, only screens up to 600 px did. Saved themes are unchanged and High Contrast still applies.
- `branding.test.cjs` fails if the web and Android sign-in colours drift apart. No sign-in logic or calculation changed.
- [x] On main as `8be32955` with the owner's approval, and live.

### 2026-12-29: Toronto weather on sign-in (`feature/sign-in-weather`)
- [x] Website, Android, iPhone and Windows: the picture behind sign-in follows Toronto's weather (sun, cloud, fog, rain, snow), with one line of words. [How it works](SIGN_IN_WEATHER.md).
- [x] On main as `29f866cb` (#277) with the owner's approval: live on the website, and Google Play internal testing 1090.
- Open: a look on real devices in real weather.

### 2026-12-29: sign-in follows the theme (`feature/sign-in-follows-theme`)
- The owner asked for the themes to work on the sign-in page. They had been locked to white in every theme except High Contrast.
- [x] Website, Android, iPhone and Windows: sign-in uses the chosen theme, with a picture of the same transmission line for Daylight, Midnight and Warm Workshop. Sign-in logic and calculations are unchanged.
- An iPhone where no theme was ever chosen shows Daylight at sign-in, although its workspace starts in Midnight.
- The browser test now presses each theme on the page itself.

### 2026-12-29: sign-in border and daylight picture (`feature/sign-in-daylight-scene`)
- [x] Website, Android, iPhone and Windows: a clear accent border on the sign-in card, over the blog's transmission line redrawn in the white theme. High Contrast has the border and no picture. On the website the shared theme had been replacing the card's border with a paler one.
- Sign-in logic, saved themes and calculations are unchanged. On main as `694a9f20` with the owner's approval.

### 2026-12-29: white sign-in with the EW logo (`feature/white-login-new-logo`)
- The owner corrected the navy sign-in of `8be32955`: it should be the white version with the new logo.
- [x] Website, iPhone and Windows: light page, white card, EW logo, in every theme except High Contrast. Saved themes, sign-in logic and calculations are unchanged. The iPhone release line has it on `feature/iphone-login-bolt-release`.
- `branding.test.cjs` checks the three together, and the Windows self-test checks the colours in four themes. An iPhone build started by hand saves pictures of the sign-in screen.
- [x] On main as `7b57f660` with the owner's approval, and live on the website.
- [x] Android has the same white sign-in and account entry (`feature/android-white-login`). The app bar keeps the plain bolt. A Google Play build started by hand now checks the phone screens without publishing.
- [x] Android is on main as `443f0a2f` with the owner's approval: Google Play internal testing 1075 and the public GitHub download `android-v0.1.909`. A merge that changes Android code publishes both.
- Open: a look at the Android, iPhone and Windows screens on real devices, the Windows release below, and TestFlight, which needs `feature/iphone-login-bolt-release` merged into `release/ios-remaining-tools`.

### 2026-12-29: Windows 0.8.39 published
- `fix/windows-release-candidate-0.8.39` is main at `694a9f20` with the version and notes. New since 0.8.38: the white sign-in with its border and daylight picture, Lighting Control Panels with two-pole loads and short-circuit rating, and a one-line load that opens in Complete Circuit and comes back (#262).
- Not in it: open pull request #275 (industrial sizing) and #235 (field visuals).
- [x] Published from `42a811cc` (run 52667458267) with the owner's approval; on main as `2910d2db`. The published 0.8.38 updated itself to it on x64 and ARM64 (run 52669150209).
- [x] The iPhone release line `release/ios-remaining-tools` has the white sign-in, its border and the daylight picture (`36acac9f`). TestFlight build 1028 was uploaded from it (run 52670714576), with the lighting control panels. Not submitted to the App Store.
- Next: look at the new sign-in on a real Android phone, iPhone and Windows PC. The lighting panels need a qualified review.

- Open: merging and publishing each need the owner's approval.

### 2026-12-28: industrial sizing audit

- `feature/industrial-sizing-audit`: motor overload and room heat, transformer fuse over 750 V, feeder to several transformers, unprotected secondary wire, raceway growth, a calculation report, next step and questions on the one-line drawing. Details: [INDUSTRIAL_SIZING_AUDIT.md](INDUSTRIAL_SIZING_AUDIT.md).
- Shared files only, so the website, Android and Windows get it from the same source. The iPhone release branch takes it at its next merge from main. Offline copies move to v85.
- The owner approved the merge on 2026-12-29, including Google Play internal testing. Next: the licensed 2024 text for the rules listed as not settled.

### 2026-12-29: Windows 0.8.40 candidate and the iPhone branch
- `fix/windows-release-candidate-0.8.40` is main at `48ffb67c` with the version and notes. New since 0.8.39: industrial sizing (#275), the gooseneck drawing (#276) and a sign-in that follows the theme.
- [x] The iPhone release line `release/ios-remaining-tools` has the same main (`1ee5e3bb`, #279) and keeps the App Store account screen. TestFlight build 1029 was uploaded from it with the owner's approval (run 52679594136). Not submitted to the App Store.
- Not in either: open pull requests #277 (sign-in weather) and #235 (field visuals).
- [x] Windows 0.8.40 is published (`windows-v0.8.40`).
- Next: the rules listed as not settled in [INDUSTRIAL_SIZING_AUDIT.md](INDUSTRIAL_SIZING_AUDIT.md), against the licensed 2024 text.

### 2026-12-27: routes, circuits and tier (#223 merged 2026-12-30, draft #224)

- [x] P2 in the app: EMT, BX and tray routes around marked obstructions, hallways, risers and separate fire alarm, with alternatives, 3D and PDF. See `PLAN_ROUTES.md`.
- [x] Checked symbols become circuits in the Panel Designer.
- [x] Owner's decision: routes are Tier 3 "for now". Counting, runs and circuits stay open.
- [x] 2026-12-30, `feature/teck-walkdown` (#286; iPhone #287): Teck with its bend radius, real heights for routes, ducts and beams, and walking a route on site with photos and measured lengths. See `PLAN_ROUTES.md`. On main as `7914b2e2` with the owner's approval: website live, Google Play internal testing 1110, Android direct download 0.1.938.
- [ ] Next: try a walkdown on a real job with a laser. Then an iPhone Pro LiDAR scan or a 360 picture, if the owner still wants one.
- [ ] Next: test on the owner's marked-up condo plan, kept out of this public repository.
- [ ] Next: one approved Autodesk run of `PlanRoute.cs`. It has only been compiled.
- [x] 2026-12-30: `feature/plan-routes-ios` packs the route files for the App Store edition with the Tier 3 check. Merged into `release/ios-remaining-tools` (#285, #287).
- [x] 2026-12-30: brought up to date with main. Main had gained **Make panel circuits** (Panel Load Balancing) on the Material tab; **Send runs to the Panel Designer** on the Runs tab stays beside it. The offline checks now prove that no route file is kept in the website's shared offline copy.


### 2026-12-29: Windows 0.8.41 and TestFlight 1030
- `fix/windows-release-candidate-0.8.41` is main at `1bbc2cc3` with the version and notes. New since 0.8.40: Toronto's weather on sign-in (#277). No calculation changed.
- `feature/sign-in-weather-ios` brings the same main into the iPhone release line `release/ios-remaining-tools`. The owner approved both releases on 2026-12-29.
- [x] Windows 0.8.41 is published (`windows-v0.8.41`, run 52683820912). The published 0.8.40 updated itself to it on x64 and ARM64 (run 52683992697).
- [x] TestFlight build 1030 was uploaded from `2c8045ea` (#281, run 52684012118, second try: no Mac was free for the first). Not submitted to the App Store.
- Next: look at sign-in on a real iPhone, Android phone and Windows PC, and bend one gooseneck on scrap from the app's steps.

### 2026-12-30: Windows 0.8.42 and TestFlight 1031
- `fix/windows-release-candidate-0.8.42` is main at `7914b2e2` with the version and notes. New since 0.8.41: routes, Teck, heights and walkdowns (#223, #286), the Home picture and today panel (#283, #284, #288). No existing calculation changed. The owner approved this release and a TestFlight upload on 2026-12-30.
- [x] Windows 0.8.42 is published (`windows-v0.8.42`, run 52714738768). The published 0.8.41 updated itself to it on x64 and ARM64 (run 52714893784).
- [x] TestFlight build 1031 was uploaded from `a8b41ce7` (#287, run 52713175358). Apple processes it before testers see it. Not submitted to the App Store.
- Next: walk one run of known length with a laser on a real phone, then try routes on a real drawing.

### 2026-12-30: a menu that stays, and a larger backdrop
- `feature/sidebar-and-backdrop`: the website's menu is on every signed-in page and is only made smaller or bigger. Windows already did this. Android and iPhone use tabs, so nothing changes there.
- Home and Find a tool show the whole line of towers. Windows, Android and iPhone show a larger picture on Home. No calculation changed. Offline copies move to v87.
- The Electrician's calculator page now allows scripts, pictures and requests from its own site, which the menu needs. Everything outside the site stays blocked.
- Next: the owner looks at it. Merging puts the website live, so that needs the owner's approval, as do the app releases.

### 2026-12-30: Suggested box in the pull box tool
The pull box tool now names a box: the smallest listed size that holds both the Rule 12-3036 minimum and the fittings, with its part number, a scale drawing with the conduit entries, a picture search and one tap into Find a Part. Four box types by location, 75 listed sizes from one maker. Calculations are unchanged. On all four apps through the shared page. See [SUGGESTED_PARTS.md](SUGGESTED_PARTS.md).
- Provisional: the size list needs a second person to compare it with the maker's tables, and the maker to confirm inside or outside sizes.
- iPhone App Store branch must also pack `suggested-parts.js` when it next takes main.
- Next: the same for wireway and overcurrent devices, and more makers.

### 2026-12-31: Suggested conduit body in Conduit fill
Conduit fill now names the conduit body (LB, LL, LR, C or T) that takes the wires, from the maker's published limit, with a drawing, a picture search and one tap into Find a Part. 187 bodies: Eaton iron and aluminum, IPEX PVC. Fill arithmetic is unchanged. On all four apps through the shared page. See [SUGGESTED_PARTS.md](SUGGESTED_PARTS.md).
- Provisional: a person needs to compare the list with Eaton's chart. IPEX needs to give a wire limit for No. 4 AWG and larger.

### 2026-12-31: README pictures
- `docs/readme-screenshots`: README.md shows the website's features and the real Android and iPhone apps, with an invented account. Run **Capture README web UI screenshots** by hand to take the app pictures again. No app code changed.
- Found while taking them, and fixed in `fix/packed-logo`: the bar on worksheets inside the Android and iPhone apps asked for `/favicon.svg`, which no app packs, so its logo was a broken picture on up to 38 pages. The bar now draws the logo itself, and the packed-tools test no longer skips that file and fails on any broken picture.

### 2026-12-31: Part numbers for fuses and breakers
Every tool that sizes a fuse or breaker now names a part: Eaton Bussmann fuses by class, speed, voltage and size, and plug-in breakers for Eaton BR, Schneider QO and Homeline, and Siemens Q panels once the panel make is picked. No size changes. On all four apps through the shared panel. See [FUSE_BREAKER_TYPE.md](FUSE_BREAKER_TYPE.md).
- Provisional: a person needs to compare the lists with the makers' tables.
- Next: larger frame breakers, and wireway.

### 2026-12-31: Support page, Windows 0.8.43 candidate and the next TestFlight build
- `fix/support-page`: only the chosen request looks chosen, the heading and its link no longer run together, and the cards follow the theme. In Midnight and High Contrast the headings were pale words on white cards. The theme test now covers the support, terms, downloads and testers pages.
- [x] Windows 0.8.43 is published (`windows-v0.8.43`, run 52932848531) from `da4b49ff`. The published 0.8.42 updated itself to it on x64 and ARM64 (run 52932950058). New since 0.8.42: #291, #293, #294, #295, #298, #301, #302, #303. No existing calculation changed.
- [x] TestFlight build 1032 was uploaded from `bac14b93` (#307, run 52931538394). Apple processes it before testers see it. Not submitted to the App Store.
- `fix/support-heading-width`: from 520 to 640 px wide, the Theme button covered a link in the heading of seven pages. Fixed in the shared theme and held by `test-sidebar-browser.cjs`. The website and Android take it at the next merge; Windows and iPhone with their next release.

### 2026-12-31: GFCI and AFCI breaker part numbers
The breaker panel now has a Protection choice: Standard, GFCI, AFCI, or both, for the same four panel makes. The hot tub worksheet starts on GFCI when it belongs in the panel, and one-line circuits pass their own type. Fixed: a one-line circuit with a tandem, quad or adjustable breaker no longer shows a standard breaker's part number. No size changes. See [FUSE_BREAKER_TYPE.md](FUSE_BREAKER_TYPE.md).
- Provisional: a person needs to compare the lists with the makers' tables.

### 2026-12-31: Install a Transformer, step by step
A new tool gives the full installation procedure for the connection picked: eight connections, a drawing, breaker and wire currents from the existing calculator, ticked steps and a check of the readings. Transformer From Connected Loads and Transformer Connections link to it with the size filled in. Checked against the Electrician U video the owner sent. No existing calculation changed. Website, Android and Windows offline; iPhone opens the hosted page. See [TRANSFORMER_INSTALLATION.md](TRANSFORMER_INSTALLATION.md).
- Provisional: five points need a licensed Code book, listed there.
- iPhone App Store branch must also pack the three `transformer-install` files when it next takes main.
- Next: autotransformers (buck-boost), and a link from the one-line drawing.

### 2026-12-31: iPhone release line takes main again
- `feature/ios-take-main-1231b`: main at `8330fa3d` into `release/ios-remaining-tools`. New on iPhone since build 1032: Install a Transformer (packed, works offline), the part to order for a fuse or breaker with GFCI and AFCI, Ontario Fire Code testing and shutdowns, fire alarm symbols, and the Theme button fix.
- Uploaded as build 1033, below.

### 2026-12-31: Home shows a different job site each day
- `feature/home-daily-scenes`: Home on the website, Android, iPhone and Windows, and the website's Find a tool, show one of twelve places the owner has worked: nuclear, winery, highrise, satellite station, hospital, mine, school, switchyard, long term care, solar and wind, industrial plant, water treatment. The picture changes at midnight on the device's own clock and follows the theme. High Contrast stays plain. All four apps show the same place on the same day. Every picture is packed in the apps; the website keeps each one once it is used and fetches the next day's ahead of time. No calculation changed.
- The words stay at 4.5:1 or better over all 36 pictures, measured at ten website widths; the picture is now faint on the left.
- Sign-in keeps the transmission line. The same twelve pictures, moving, are on the blog's homepage (#318).
- [x] Live on the website and in Google Play internal testing since 2026-12-31 (#319, `3fb6286c`). Windows 0.8.45 and TestFlight build 1034 bring it to the other two. iPhone App Store branch: `ios-client/project.yml` packs the `home-days` folder; keep that entry when it next takes main.
- [ ] See it on a real Android phone, iPhone and Windows PC.

### 2026-12-31: Windows 0.8.44 published and TestFlight build 1033 uploaded
- [x] Windows 0.8.44 is published (`windows-v0.8.44`, run 53042953690) from `adc8434a`. The published 0.8.43 updated itself to it on x64 and ARM64 (run 53043049048). New since 0.8.43: #306, #308, #310, #313, #314, #317. No existing calculation changed. The daily job site pictures (#319) are not in it.
- [x] TestFlight build 1033 was uploaded from `3d9a0e2a` (#321, run 53041695346), with the same changes and the transformer steps packed for offline use. Apple processes it before testers see it. Not submitted to the App Store.

### 2026-12-31: iPhone release line takes main for build 1034
- `feature/ios-take-main-1231c`: main at `9d3fdc83` into `release/ios-remaining-tools`. New on iPhone since build 1033: a different job site on Home each day (#319), and Lighting Control Panels plans relays, zones and circuits from an office lighting layout (#309, #311, #312). The 36 pictures are packed in the `home-days` folder and `verify-ios-candidate.py` checks they are in the built app.
- Not uploaded. TestFlight needs the owner's approval.

### 2026-12-31: Windows 0.8.45 candidate and TestFlight build 1034
- `release/windows-0.8.45`: version and notes only. New since 0.8.44: the daily job site pictures (#319) and the lighting layout to panel and control schedules (#309, #311, #312). No existing calculation changed. Not published; it needs the owner's approval.
- `feature/ios-take-main-1231c`: the same main into `release/ios-remaining-tools`, with the pictures packed and checked in the built app. Not uploaded; TestFlight needs the owner's approval.

### 2027-01-01: Install a Standby Generator, planner and steps
- `feature/standby-generator-install`: the older Standby Generator & ATS worksheet only compared typed ratings, for single-phase. It stays, unchanged, and links to a new tool: a load list with motor starting, checks on the generator, transfer switch, neutral and gas, a site plan with clearances, every step for the hookup picked, first-run readings and a parts list. See [GENERATOR_INSTALLATION.md](GENERATOR_INSTALLATION.md).
- No existing calculation changed. Website, Android and Windows offline; iPhone opens the hosted page. Offline copies move to v100.
- Provisional: six points need a licensed Code or gas code book, listed there.
- iPhone App Store branch must also pack the three `generator-install` files when it next takes main.
- Not merged. Merging puts it on the website and Google Play internal testing, so it needs the owner's approval.
- Next: fill the load list from a saved panel, and a generator on the one-line that carries these checks.

### 2027-01-01: Standby power on the one-line drawing
- `feature/one-line-standby-power`: a generator and its transfer switch can be added to a panel in one tap, checked against the real loads in an outage, and sent to the install steps. See [ONE_LINE_DRAWING.md](ONE_LINE_DRAWING.md).
- New values are kept in saved files, the workbook and the exchange file. Older drawings open with the same loads and sizes. A generator or transfer switch already on one now gets findings in Checks.
- Each supply of a transfer switch is drawn to its own contact. Offline copies move to v101.
- iPhone: the App Store branch must also pack `one-line-standby.js` and `generator-install-engine.js`. Without them drawings still open, with no standby study.
- [x] Live on the website and in Google Play internal testing (1191) since 2027-01-01 (#334, `e8e54570`).
- `fix/one-line-keeps-focus`: a redraw dropped keyboard focus from an item, so Enter did nothing. Older than #334; its new browser test caught it on main.
- Next: lock out single circuits inside a panel, and fuel and run time.

### 2027-01-02: Daily Red Seal quiz on the website
- `fix/daily-quiz-on-website`: Home linked to `/study-centre.html`, which only the Windows app had, so the website answered "This page is not available" (owner's report). The website now has the page, with the daily 25, the exam simulator and the history, also offline.
- `study-centre.html`, `desktop-pages.css`, `desktop-pages.js` and `question-bank.js` moved from `windows-client-preview/Pages/` to the portal's static folder. The Windows app packs them from there, so there is one copy.
- `page-links.test.cjs` fails when any website page links to a page the website does not have.
- Android and iPhone have their own quiz screens and were not affected.

### 2027-01-01: Wire and raceway sizes around a transfer switch
- `feature/standby-service-sizing`, on top of #334. **Calculation fix:** with a 200 A main and an 80 A load, the wires to the meter and from the transfer switch to the panel were sized for 80 A (No. 4) with no warning. They now suit the 200 A breaker (3/0 copper). Saved drawings with a switch, transfer switch or unprotected supply wire can show a larger starting size. A size that was typed in is kept, and reported if it is too small.
- Both supplies of a transfer switch have wire and raceway sizes at once. Raceway size shows beside the wire on the drawing.
- Meter base, and a "House with a standby generator" drawing that opens on Sizes. Its ratings are examples.
- **Crash fix, older than this branch:** a size and length typed on the side of a transfer switch that is off stopped the whole drawing.
- No Code table or value was added. Offline copies move to v105.
- Website, Android and Windows take it from the shared files. The iPhone App Store branch takes it when it next takes main; there are no new files to pack.
- Not done: bonding wire size (Table 16 is not stored, so it is typed in), generator models, and lower output on natural gas.
- Not tried on a physical device.
- [x] Live since 2027-01-02 (#338, `005109fb`).

### 2027-01-02: Review of the one-line wire sizes
- `fix/one-line-split-switch-wire-size`, found while reviewing #338 after it was merged.
- **Calculation fix:** a switch, meter base or transfer switch that feeds two things still hid the breaker ahead of it, so wires came out as No. 4 behind a 200 A main with no warning. Saved drawings like that can show a larger starting size. A typed size is kept, and reported if it is too small.
- **Feeding back, older than #338 (#334):** a transfer switch wired straight to the utility gave a false danger warning and lost its generator sizes. A generator on the load side of a transfer switch, past a meter base, gave no warning. Both are right now.
- A wire that carries more with the switch the other way takes the larger size.
- New test: 600 random drawings against an independent check of the breaker ahead of each wire.
- Feeders with motors, motor groups or welders below the split keep their own rules and are not matched to the breaker ahead. Offline copies move to v106.

### 2027-01-02: iPhone release line takes main and #341
- `feature/ios-take-main-0102`: `734d3ff9` (main at `005109fb` with #341) into `release/ios-remaining-tools`. New on iPhone since build 1034: the one-line wire size corrections, a meter base, standby power on the one-line, a house with a standby generator, and Install a Standby Generator, packed for offline use.
- Not uploaded. TestFlight needs the owner's approval.
- **Fix, in build 1034:** sending a lighting layout or counted plan symbols to the Panel Designer did nothing in the App Store edition, because its link rules did not know `?from=`. A new test checks every page-to-page link the scripts use against those rules.
