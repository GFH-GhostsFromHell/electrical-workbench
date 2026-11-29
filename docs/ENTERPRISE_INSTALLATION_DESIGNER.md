# Enterprise Smart Installation Designer — implementation and release gates

## Scope of this branch

One new task in the existing Find a Tool catalog, under Installation. No new home screen, duplicate calculator, change to existing entitlements, checkout, or migration. Existing bend, pull box, strut rack and project tools are linked rather than reimplemented. The task follows measured inputs → mark → verify and calculate → export.

- Server-side bounded orthogonal grid routing for conduit or cable tray, with confirmed dimensions and user-marked rectangular obstacles.
- Shortest centreline and fewest corners preferences; identical routes are deduplicated. No route is returned when no feasible grid route exists.
- Optional local PNG/JPEG/WebP floor-plan image, stretched to the confirmed rectangular plan. No photo is transmitted or persisted. No automatic recognition or perspective reconstruction.
- Concept DXF (millimetres, straight centreline/obstacle geometry) and structured JSON exports. CAD import compatibility has not yet been verified.
- Strict active TIER_4 subscription enforced on both HTML and calculation API by the authenticated server principal. Lower-tier feature overrides and existing managed seats assigned Tiers 1–3 cannot bypass it. Admin is not implicitly treated as a Tier 4 subscriber. No changes to current subscriptions.

## Planned extensions (not implemented here)

| Existing task / surface | Enterprise extension |
| --- | --- |
| Plan conduit or cable tray routes | Multi-room geometry, multiple endpoints, elevations, bend-radius aware 3D routing, support positioning, shared racks, route editing |
| Same routing task | Optional photo/drawing recognition with manual confirmation, calibrated images/depth data; no inferred dimensions without confirmation |
| Same routing task | Native Autodesk DWG/Revit export adapter; IFC; configurable provider; no vendor call before authorization and explicit upload consent |
| Conduit bend marks | Send approved route segments into existing bend calculator, requiring actual shoe calibration |
| Pull box dimensions | Pass raceway geometry and pulling constraints; use existing verified sizing workflow |
| Strut rack builder | Shared raceway support layout with actual component dimensions, verified loading and attachment checks |
| Projects and saved work | Connected route records with existing account sync and revision policy; separate authorized storage for binaries, no raw photos in existing 64 KB JSON bucket |
| Existing blueprint / one-line / estimating / commissioning / nameplate tasks | Add plan takeoffs, integrated equipment sizing, structured test records and nameplate extraction only when verified; avoid duplicate tools |
| Burial depth | Optional duct-bank layout, separation and material estimates; use existing depth tool |
| Equipment troubleshooting | Extend existing diagnostic workflows, not a second assistant |

New advanced capabilities require active TIER_4 at UI and server operation boundaries. Existing tools retain their existing plan access. A future Enterprise managed-seat entitlement is a separate product decision; current assigned Tiers 1–3 remain unchanged.

## Autodesk integration acceptance gates

1. Obtain Autodesk Platform Services application credentials and confirm permitted engine version, region, licensing, quotas and spend limits. Credentials remain server-side.
2. Build and test version-pinned Revit/AutoCAD automation app bundles with measured geometry and explicit fitting family mappings.
3. Validate uploaded CAD/BIM formats, coordinates, model units, ownership, size and third-party consent. Enforce account isolation on work items, storage and downloads; use expiring signed references, quotas, deletion/retention policy.
4. Server-side entitlement on submission, status and download; reject downgraded/disabled accounts and fail closed. Use bounded queues, idempotency, timeouts, cancellation and safe errors.
5. Return genuine generated outputs only; verify model geometry and native CAD interoperability before claiming DWG/RVT support. Never label routing as automatically code compliant.

## Release gates

- Run the Spring Boot test suite, browser/mobile layout and touch/keyboard tests, and signed-in Tier 1–4, disabled-account, downgrade and direct API checks. Verify no authenticated response is cached by browser or service worker.
- Validate grid paths with actual measured scenarios including narrow corridors and blocked routes. Review false-negative/positive clearance and routing constraints. No bend radius or wall setback is modelled in this prototype.
- Open exported DXF in CAD software and validate units, orientation, layers, geometry and lengths.
- Confirm current mobile/desktop web-link navigation and add stable task ID to existing native catalog only after parity review. Do not create alternate route tools.
- Do not merge or deploy before tests and review; existing calculators remain unchanged.

## Increment 2 — workflow and contract testing

The first integrated Enterprise workflow remains on the existing routing page:
measured room → confirmed route → explicit concept review → server-recalculated
segment schedule and verification checklist → versioned JSON work package.
The package endpoint /api/installation-route/package rechecks the active Tier 4
account on every request. User-supplied length/results are not trusted. Geometry
and route changes clear the previous package. The package is marked
CONCEPT_NOT_APPROVED and does not supply fabricated cut lengths or code approval.
Standalone tools keep their existing access.

HTTP MockMvc tests cover request/response shape, status codes, no-store headers,
invalid review/route, forged identity and tier downgrade. These use a mocked
account store; deployed identity, billing, authentication filter chain and
database behavior still require integration testing. Browser fixtures check the
review gate, rejected package, export and invalidation without claiming the
mock service tests real routing. Theme audit includes the protected page using
a test-only fixture. Run the full browser suite and physical-device tests before release.

## Small-to-large workflow sequence

Every **new end-to-end workflow** must be protected by active Enterprise access
on both UI and server operations. Individual existing tools keep their current
access. Reuse task IDs, measurement inputs, verified engines and saved-work
navigation; do not add a second home screen.

1. Complete the measured conduit/tray concept package and validate all contracts.
2. Connect circuit sizing → raceway routing → pull-box/bender/strut review;
   pass typed units, verified values and provenance; invalidate downstream
   results on upstream change. No automatic fabrication until bend/fitting
   constraints are modelled and tested.
3. Motor installation: nameplate → starter/VFD → circuit → route → commissioning.
4. Tray/duct-bank installation: cable schedule → tray or trench geometry →
   loading/clearances → supports → verified takeoff.
5. Panel/distribution layout: equipment ratings → single-line → component
   geometry → reviewed installation/commissioning package.
6. Add photo-assisted 3D geometry and optional Autodesk adapters only after
   independent validation, security review, consent and spend controls.

Each workflow needs a versioned contract, fail-closed subscription checks,
upstream invalidation, unit/geometry boundary tests, account isolation,
mobile/desktop responsive testing and clear preliminary/verified state.
