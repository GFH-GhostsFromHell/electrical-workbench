# Revit Automation — 2D route concept (draft)

This branch is a synthetic-data-only engineering prototype. It is not a released
portal feature, a clash detector, or an approved installation plan. No APS
work items or cloud resources are created automatically.

## Read-only connection check

Run in the existing credential-bearing server environment, not in a public web
endpoint. No secrets are accepted as arguments or printed. If Python 3 is
available and APS_CLIENT_ID / APS_CLIENT_SECRET are configured:

```sh
python3 integrations/revit/aps_probe.py doctor
```

The probe authenticates with client credentials and enumerates Revit engines
across pages. A nonzero result signals failure or that the pinned prototype
engine is absent; it does not indicate whether a work item is within a free
quota. The original Java APS client remains a separate server-side foundation.

## Build the headless bundle

Pinning Revit 2025 for the first build avoids guessing API compatibility. Verify
engine availability first; if absent select a supported year, update the
matching SDK, bridge version, manifest series and CLI engine together. A Windows
builder with the .NET 8 SDK, legally installed matching Revit 2025 API assemblies
and official Autodesk bridge NuGet access is required.

```powershell
dotnet build integrations/revit/CloudRoute.csproj -c Release -p:RevitApiDir="C:\Program Files\Autodesk\Revit 2025" -o ewb-revit-build
python integrations/revit/aps_probe.py bundle --build ewb-revit-build --output EwbRoute.zip
python integrations/revit/aps_probe.py activity --owner YOUR_APS_OWNER --alias dev
```

The ZIP includes the DBApplication entry point, shared drafting generator,
manifest and selected build files, not Revit's proprietary API DLLs. The
headless entry creates an ephemeral metric document (no RVT input required for
the synthetic trial), consumes a small JSON file named ewb-route.json, exports
electrical-route-concept.pdf and closes without saving the model. The desktop
command uses the same drafting generator but requires Revit UI assemblies.

`examples/hallway-route.json` is a hand-authored 16 m x 10 m fictional layout
with a corridor route, HVAC keep-out marker, suite avoidance and a proposed
box. The blue route is a **single bank centreline**, not 10 fitted pipes; size,
spacing, support positions, bend radius, elevation and wall penetrations require
field verification. The 2025 cloud add-in, blank-project drafting view and PDF export were compiled
and successfully exercised in a single live synthetic work item (see below).

## Cloud work item procedure and remaining integration

1. Verify OAuth, engine availability, subscription and remaining free quota.
2. Build and register the ZIP as EwbRoute, create a version/alias, create an
   activity from the offline JSON, and create its matching alias.
3. Supply the small synthetic JSON as a data URI and use token-authorized
   APS OSS output in a transient private bucket, mapping inputJson (GET) and
   outputPdf (PUT) to the activity. Never use customer data in this test.
4. With explicit execution authorization, submit one standard work item, poll
   status, inspect the report and download/verify the PDF. An HTTP success
   response to a submission is not proof of a completed job.
5. Integrate the measured-grid planner from PR #47 after reviewing changes:
   hallway preference, explicit keep-outs, multiple run sizes, field-confirmed
   dimensions, and requested above-ceiling/in-wall constraints. Review
   permissions, pricing, storage deletion and customer consent before portal
   integration. No public endpoints, automatic jobs or consent bypass.

Revit API references: Autodesk's
[plugin tutorial](https://get-started.aps.autodesk.com/tutorials/design-automation/prepare-plugin),
[activity tutorial](https://get-started.aps.autodesk.com/tutorials/design-automation/define-activity),
[engine listing reference](https://aps.autodesk.com/en/docs/design-automation/v3/reference/http/engines-GET/),
and [Revit PDF export sample](https://aps.autodesk.com/blog/export-pdf-revit-design-automation-sample).

Local test: `cd integrations/revit; python3 -m unittest -v test_aps_probe.py`.
These mock the remote API; successful tests do not verify OAuth, Revit
compilation, electrical safety or a working cloud job. Web server integration,
Android, iOS and the Workbench desktop client are pending.

## Live build proof / operator smoke test

The Revit 2025 cloud assembly was compiled with .NET SDK 8.0.428 on Linux,
using the 2025 API package referenced by the same compile-only approach in
Autodesk's official cloud sample (Revit_All_Main_Versions_API_x64, 2025.0.0,
reference input only). The build succeeded: zero errors, one MSB3277
WindowsBase ref-version warning; the single live Revit 2025 smoke test below verified this draft's runtime path. The prototype smoke ZIP in `smoke-artifacts/` contains our
compiled assembly, dependency metadata, and manifests only; Autodesk API
assemblies and bridge runtime are not redistributed. This is a test artifact
on the draft branch, not a release or a general package repository.

`aps_smoke.sh` is a manually invoked operator-only workflow, intended for
a private temporary directory on the credential-bearing server, with bash,
curl and jq. It does not install anything, start on deployment, retry an
ambiguous request or alter portal data. Register once, then submit once only
after confirming APS Free-only (no paid offering) and the remaining allowance.
The job input is the fictional layout; output lives in a uniquely named
private transient OSS bucket (objects expire after 24 hours). A 180-second
processing limit protects against runaway work. The job's result must be
visually inspected; successful download alone is not an electrical approval.

```bash
export EWB_SMOKE_DIR="$(mktemp -d)"
bash aps_smoke.sh register smoke-artifacts/EwbRoute.zip
# Only after explicit free-only confirmation:
bash aps_smoke.sh submit --confirmed-free-only examples/hallway-route.json
bash aps_smoke.sh status
```

Do not retry registration or submission blindly on a transport error. Check
APS state first. If a bundle exists without an activity or dev alias and its
upload is unconfirmed, `register-version ZIP` explicitly creates a new bundle
version before uploading and aliasing it. Never run this mode against an
existing complete registration. Do not run with shell tracing or print the private scratch
files. Use only the generated synthetic fixture. No live portal deployment is
needed for this proof.

## Verified end-to-end smoke test — 2026-12-17 (Toronto)

- Account subscription: APS Free only; the account usage report showed all 25
  of 25 Revit processing minutes remaining immediately before submission.
- Recovered an interrupted bundle registration by creating a new version of
  EwbRoute. Upload, bundle alias, activity, and activity alias all returned
  HTTP 200. Corrected curl signed-URL config serialization to use raw jq output.
- One synthetic standard work item was accepted, then reached `success` with a
  180-second processing cap. APS OSS download returned HTTP 200.
- PDF verification: 39,777 bytes, PDF 1.6, one unencrypted page, SHA-256
  `6141ffccdb737afe0b889063b619990660b90805c70a1c900d42ab97c8de1cdb`.
  Extracted labels and rendered the page locally; confirmed the blue single
  bank centreline, HVAC keep-out marker, suite avoidance, proposed box and
  concept-only caveat. The PDF is a fictional layout, not an engineered plan.
- No production deployment, customer data, automatic cloud jobs, or paid
  offering was used. No claim of individually routed conduits, clash detection,
  support calculations, electrical code approval, or field-ready routing.

Next: connect the measured-grid planner from PR #47 to the drafting payload,
then implement individually spaced conduit banks and preliminary material
estimates with field-confirmed constraints and regression tests.

## Measured-grid conduit bank (draft, 2026-12-17 Toronto)

The pure Java `RevitRouteDraftPlanner` reuses the measured-grid engine from PR #47
(commit `60a59345faab5c0c632859250ed759c8f357f999`, planner and its original tests
copied unchanged). PR #47's UI/catalog changes remain on its own branch.
The adapter uses the full bank envelope to search, offsets individual orthogonal
centrelines, and rejects shortened/reversed segments, out-of-bounds envelopes,
wall/keep-out conflicts, self-intersection and inter-conduit spacing violations.
It tries the existing shortest and fewest-corner candidates, not an exhaustive
continuous-space optimization. An empty result is not permission to install.

Inputs: confirmed grid, endpoints, orthogonal walls, keep-outs, clearance,
conduit quantities, explicitly supplied outside diameters (not nominal trade
size), edge-to-edge gap and each group's stock length, maximum preliminary
support interval and maximum end-support distance. These are operator-provided
planning assumptions, not CEC tables. The adapter recomputes the bank width
rather than trusting request geometry's legacy raceway width. Output includes
individual centreline segments, preliminary support coordinates and a per-size
takeoff (sharp centreline length, per-straight stock pieces and straight
couplings, one clamp per provisional individual support). No bend allowances,
offcut reuse, rack/hardware, engineering or field safety approval. Supports are
counted by straight segment; short legs and bends require physical verification.
The exact Revit draft payload remains `{units,lines,labels}` and works with the
existing drawing contract. It does not create physical Revit Conduit elements.

`POST /api/installation-route/revit-draft` is an opt-in server endpoint only
(`ewb.installation.revit-draft.enabled=true`, absent/false by default), gated to
an enabled `TIER_4` subscription on every call. No automatic APS submission,
no persistence, no ingestion of photos/PDFs, no navigation or release changes.
The endpoint returns candidate drafts only; UI and cloud-job integration must
be reviewed separately. Re-running after editing keep-outs recomputes the
route/takeoff; a closed hallway safely returns no candidate.

Local Java 21 test: `bash integrations/revit/test_measured_bank.sh`. The
standalone test also regenerates and byte-compares the checked-in synthetic
`examples/automatic-hallway-route.json`, and the Maven suite invokes the same
checks. 90 assertions passed locally: mixed diameters, spacing, group schedule,
lengths, stock/couplings, support intervals, wall and boundary rejection, narrow
opening, 10-conduit hallway, and conflict/reroute. The Spring/MockMvc API contract
tests are added but not executed locally (Maven/dependencies unavailable).
The fictional example uses six illustrative 3/4-in and four 1-in EMT sizes
with 20 mm edge gap, 0.05 m keep-out clearance and user-entered stock/support
assumptions: 438.4 mm bank, 187.00 m sharp centreline, 80 stock sticks, 50
straight couplings, 157 estimated support clamps. All values are concept-only.

## Native Revit model trial (draft, 2026-12-18 Toronto)

The earlier smoke test verified a **drafting PDF**, not modeled conduit
elements. This follow-up uses Revit's native `Conduit.Create` API with explicit
trial nominal diameter and elevation, instead of implementing our own solid
modeling or schedules. The fictional ten-conduit measured-grid hallway fixture
is regenerated from the existing Java planner by its dependency-free test.

The native contract adds a versioned `nativeModel` object to the existing draft:
`syntheticOnly: true`, `elevationM`, `requireElbows`, and numbered pipe paths with
explicit `nominalDiameterMm`. The PDF route lines must exactly match those paths.
The initial fixture uses 19.05 mm and 25.4 mm trial nominal values at 2.7 m
elevation, independent of the illustrative ODs used by the planner.
The scratch project's default conduit type is **not a verified EMT family**.
If Revit cannot create the requested size, it must fail rather than substitute
a different size. The first fixture uses `requireElbows: false`: three native
segments per conduit with open corners, no physical bends. Optional elbow
creation through `NewElbowFitting` is deliberately strict; an absent or
incompatible family or unconnected elbow is an error, not a silent fallback.
Only the straight-only synthetic fixture is authorized by the operator script.

Output bundle:
- `electrical-route-native.rvt`: actual Revit project with the proposed straight
  raceways and the original drafting view; not a verified installation model.
- `electrical-route-concept.pdf`: the proven sharp-centreline drafting view,
  not a model projection or representation of bend radii.
- `native-quantities.json`: actual committed native segment IDs, type names,
  diameters, straight centreline lengths, optional elbow IDs and open-corner
  count; excludes fitting arc lengths, couplings, supports, stock waste,
  terminations and model clearance verification.

Compile with a local 2025 installation as above, or use the existing reference
package approach from the Autodesk APS sample:

```sh
dotnet build integrations/revit/CloudRoute.csproj -c Release -p:UseRevitReferencePackage=true -o ewb-revit-build
python3 integrations/revit/aps_probe.py bundle --build ewb-revit-build --output EwbNativeRoute.zip
python3 integrations/revit/aps_probe.py activity --owner YOUR_APS_OWNER --native
```

The compile-only GitHub workflow builds/packages with pinned Revit 2025
references, without any APS secrets, registration or work items. Do not use the
old `smoke-artifacts/EwbRoute.zip` for native mode.

After inspecting the compilation result and verifying current APS Free-only
status and remaining allowance, explicitly authorize one synthetic trial.
Use a separate private directory from the previous smoke trial:

```sh
cd integrations/revit
export EWB_NATIVE_SMOKE=1
export EWB_SMOKE_DIR="$(mktemp -d)"
bash aps_smoke.sh register /private/path/EwbNativeRoute.zip
bash aps_smoke.sh submit --confirmed-free-only examples/native-hallway-route.json
bash aps_smoke.sh status
```

Distinct add-in/activity identifiers (`EwbNativeRoute`, `EwbNativeRouteZip`)
preserve the already working PDF registration. No retries on ambiguous
transport failure; the verifier checks the ZIP members and native report
against the exact fixture without extracting untrusted paths. It does not
open the RVT, inspect model geometry or prove that the reported values are
safe. Verify in live Revit before claiming runtime success.

Local Java regression: 90 assertions and both fixture byte comparisons.
Python mocked tests exercise both PDF and native registration/submission
contracts, ZIP verification, and duplicate-submission guard. These do not
compile or run Revit. The actual native cloud work item is not yet executed;
no live use, new charges, input drawings, portal navigation, store builds,
or production deployment in this milestone. PDF import/scale and device
recognition, compatible model template/family selection, bend geometry, clash
evaluation, UI and all platform integration remain subsequent work.

## Live native result — 2026-12-18 Toronto

- GitHub Actions run 50238873059, source commit a838125fc1019d054c4f65ae37626ad579bfbe89: both compile-only and offline test jobs succeeded; compiled and packaged Revit 2025 add-in. SHA-256 of EwbNativeRoute.zip: 094e30b61d4dae16aba955504d4e52aafa0a6916c5640af94d7b78fdf389ad19.
- Account API usage report displayed 25/25 included Revit minutes before submission (reporting may lag previous use). Registered isolated native appbundle/activity and aliases successfully. Exactly one synthetic capped standard work item submitted; status success, private ZIP downloaded HTTP 200. No additional paid offering or deployment.
- APS timestamps: queue 06:21:44.866 UTC, instructions 06:21:45.316–06:22:12.497 UTC (27.181 s), finish 06:22:13.393 UTC (28.527 s queue to completion). This is one synthetic benchmark, not a billing meter or guaranteed latency.
- ZIP 469,559 bytes, SHA-256 121fd85997b556f181f2ebc85943ba77595c1ec3ff040897e8ef18fd5be1020f. Java ZIP-member/size/CRC checks and PDF magic plus independent jq validation against the exact fixture passed. RVT 483,328 bytes (SHA-256 7833cd18a95017384b790e52f6d29b5f70ca946bf23560c12bd0b40b403df6af); PDF 42,285 bytes (SHA-256 f02d133525ca61cde2bc8f8544b442d772580f335906ab1f61aa002bdacea7f8); JSON 8,038 bytes (SHA-256 f6eb57a2afebcb1f8f98719c34df0801e5f86345a65faf25f8c14825c603bab8).
- Native quantities: 10 modeled runs, 30 straight segments, 187 m actual committed Revit LocationCurve length, default type Conduit, six 19.05 mm runs (18 segments, 112.2 m), four 25.4 mm runs (12 segments, 74.8 m). Revit retained requested diameters within tolerance. Zero elbows and 20 intentionally open corners. No claims about actual EMT material family, support/clamp calculation of the native model, CEC, bends, clearance, or field constructability. The RVT was checked for archive integrity and the model-derived report, not independently reopened and visually inspected in desktop Revit.
- The Render Java runtime lacked Python and did not have jq on PATH; reused the previous private smoke directory's jq 1.7.1 and verified through CheckZip.java/compiled class and verify-straight-native.jq rather than installing production packages. Added a guarded Java+jq fallback to the operator status script; no live resubmission. Model ZIP remains transient, not checked into Git or shipped to customers.

Next: a controlled fitting-capable template for connected bends; scaled PDF import, device marking, then 2D/model-derived views, supports and human-reviewed material estimates. Do not merge or publish until authorized.

### Six-floor native riser trial (compile/runtime pending)
Separate operator-only activity (`EWB_MULTIFLOOR_SMOKE=1`), fresh mode-700
smoke directory and newly compiled bundle. Use the existing register/submit/status
procedure, substituting `examples/native-six-floor-condo.json` for the input.
Confirm current APS Free-only allowance and owner authorization before submitting
one capped work item. No automatic fallback or retry. The separately named
`native-six-floor-condo-straight.json` is a diagnostic only; submit only with
separate authorization and mark its 20 open corners.

- Six levels 3.2 m apart; ten independent runs from main to floors 2–6.
- 30 native conduit segments, 20 actual elbows required in strict mode;
  25.4 mm synthetic diameter, 161 m sharp-centreline benchmark.
- Seven native views (six floor plans plus 3D), combined PDF, RVT and JSON
  queried from committed Revit elements.
- Verify with `python3 verify_riser_package.py ZIP FIXTURE` before delivery.
  The verifier checks the report and package integrity, not PDF visual quality,
  which still requires inspection. No architecture, clash or code checks.
- [ ] Compile against 2025 Revit API.
- [ ] Confirm present Free-only quota and execute strict synthetic trial.
- [ ] Validate native package and visually inspect all seven PDF views.
- [ ] Record genuine APS job results before asserting native output.

### Native unscaled BX schematic (compile and runtime pending)

Separate operator-only `EWB_BX_SMOKE=1` registration and checked-in fictional
`examples/native-bx-schematic-synthetic.json`. Uses native Revit plan Wire
objects with no connected electrical systems, exact plan vertices, and a third
device-review view with zero inferred fire-alarm connections. Draft markers
and schematic walls are detail graphics (not model families); default native
Wire type is not verified BX material. Coordinates are normalized and mapped
to an arbitrary display scale; no cable lengths or installation claims.
Generated package contains RVT, PDF, committed wire element-ID report.
`verify_bx_package.py` rejects nonmatching counts, vertices, or physical
cable/connection claims. It does not replace visual inspection.

Current operator script accepts the fictional fixture only. Real user plan
and schedule data must remain private; a reviewed private-input workflow and
owner's present Free-only allowance confirmation are required before running
a real suite. No production deployment, no cloud submission in this commit.

### Expanded synthetic condo BX test — 2026-12-20

The checked-in fictional fixture now has seven room labels, four proposed
power routes (13 estimated receptacle markers), two suggested lighting routes
(seven light markers), and three unclassified alarm symbols. The separate
red graphical alarm pathway is a possible routing corridor only, not an
alarm circuit or actual connections. No original condo plan or panel schedule
is included; circuit labels and all coordinates are invented. No physical
BX, lengths, fire-alarm design, or compliance is asserted.

The operator smoke script now has a read-only `probe` command; uses an
exclusive lock and persists HTTP 429 cooldown state in its mode-700 directory.
Use that same directory for later BX commands. Use `EWB_BX_SMOKE=1` and the
newly compiled artifact from this exact branch, not the prior build.
The mock BX register/submit/status/verification sequence, cooldown guard and
five package verifier cases passed locally (7 tests); no live APS requests.
A successful genuine work item and visual review of all three PDF pages
remain mandatory. If APS returns 429, stop without retrying. Verify current
free-only allowance and use synthetic data only. Do not reset or bypass
submission-attempted or cooldown guards.


### Readable field-plan drafting (presentation v2) — 2026-12-22

The previous v1 Revit 2025 cloud test succeeded on both fictional and owner-authorized privately supplied traced drawings, but exported chamfered native wires visually missed symbols at bends, markers were too small, room/circuit text obscured paths, and simplified walls were not equivalent to the original architectural drawings.

Presentation v2 retains original native Wire vertices in the RVT, verifies that the native graphics are hidden in the presentation views, and drafts exact straight path segments ending at explicit graphic power, lighting and panel symbols. It adds compact annotations with conservative collision avoidance, an external colour key, schematic alarm symbols and strict geometric trace-crossing review counts. Unplaced tags are enumerated in the key and counted in evidence. The normalized wall trace is still **not** the actual architectural source, and a trace crossing is not a physical penetration or code violation. Input paths/points are deliberately not silently moved: unverified field routing remains a proposal.

For a new genuine output use `python3 verify_bx_package.py OUTPUT.zip INPUT.json --presentation-v2`. The verifier checks original native Wire vertices, marker counts, trace crossing evidence and the drafting representation. Existing v1 outputs remain verifiable without the strict flag. Fourteen offline package/verifier tests pass locally, including registered underlay checks. The Windows compile against pinned Revit 2025 references and offline CI passed (run 51004966337 at code commit 67fcd52fd6a42296f88d0888d9669909a856b3dd). A new actual APS work item and visual review of genuine v2 output are still required.

Next:
- The optional source image underlay implementation is complete at compile/test level. Validate it in a genuine Revit run using fictional or specifically authorized private data.
- Add a wall-following proposed route alternative with explicit user-selected permitted ceiling/wall transitions, obstacles, verified scale when available and an editable route-review step. Never claim a physical BX installation or cable length from unscaled trace geometry.
- Render actual PDF views and check all text, symbols, page boundaries and crossings on fictional input before any specifically approved private retest. Maintain the existing free-only, one-item and cooldown policies; avoid updating the proven activity alias until a separately tested version is compiled.

#### Private source-image underlay (optional)

`bxSchematic.architectureReference` optionally accepts `mediaType` (`image/jpeg` or `image/png`), `dataBase64` (maximum 2.8M encoded characters), `topLeft` and `bottomRight` (normalized diagram coordinates), and `registrationReviewed: true`. Obtain the operator's visual registration before setting that flag. All coordinates must be in the same source image coordinate space; photo perspective, actual size and panel associations are not inferred. Supply a tightly framed image, not a measured plan unless dimensions are independently known. Revit imports the image behind the overlays in each of the three views, pins it, checks its aspect ratio, and records 3 unique native ImageInstance IDs in the report. Traces remain available for crossings but are not redrawn over an imported source. The package verifier rejects a silent fallback to wall traces. The original markings are intentionally not removed or altered. A human must review any overlay against the source drawing; neither original circuit topology nor physical cable is inferred. This has compiled against Revit 2025 references but has not yet executed in APS. The existing operator synthetic-only submission script is unchanged; private source images must not be committed to the public repository, and a fresh isolated APS activity version, confirmed no-charge allowance, input-size validation, one-item guard, and actual visual QA are still required.

## Routes planned in the app — 2026-12-27 (compile only, not run)

**No Revit model has been made from this yet.** There was no Revit on the owner's PC, no APS credentials in the session, and no APS request was made. Passing tests here use made-up reports.

`PlanRoute.cs` reads `planModel`, the file saved by **Save input for Revit** on the Route tab (`docs/PLAN_ROUTES.md`). It makes levels, native conduit with connected elbows, cable tray, a plan view for each floor, a 3D view, a combined PDF and the RVT. It reuses the approach proven by the straight-conduit cloud run on 2026-12-18.

- Strict: a missing elbow, an unavailable size or a changed size is an error. Nothing is swapped in.
- Tray corners stay open and are counted, because tray fittings depend on families the project may not have.
- `verify_plan_package.py` checks the RVT header and compares every reported part with the input. A person must still look at the PDF.
- `examples/plan-three-floor-condo.json` is made up. A browser test keeps it equal to what the page saves.

To run it, once the owner confirms the free allowance and approves one work item:

```sh
cd integrations/revit
export EWB_PLAN_SMOKE=1 EWB_SMOKE_DIR="$(mktemp -d)"
bash aps_smoke.sh register /private/path/EwbNativeRoute.zip   # from the compile workflow of this branch
bash aps_smoke.sh submit --confirmed-free-only examples/plan-three-floor-condo.json
bash aps_smoke.sh status
```

Main risks for that run: a blank project may have no conduit type with elbows (the script then reports a failure), 53 mm trade size may not be listed, and closely spaced corners may leave no room for an elbow.

`feature/revit-connected-bends` was not merged. Its stricter elbow check is repeated here; its own fixture and activity stay on that branch.
