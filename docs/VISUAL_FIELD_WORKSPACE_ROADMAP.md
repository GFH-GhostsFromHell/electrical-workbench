# Visual field workspace redesign

## Goal

Replace form-first navigation with a compact, representative workspace for field electricians. Keep existing validated calculation engines, source assumptions, tier/entitlement behavior, save/export, and safety notices. Never imply installation/compliance approval from schematic visuals.

## Shared interaction pattern

- Diagram or representative cross-section first; tap a component to edit its associated measurement or property.
- Essential numeric inputs remain visible in compact pairs at normal width; stack for narrow screens and larger accessibility fonts.
- Keep a primary action anchored above system navigation/keyboard; limit scrolling to the working pane. No clipping or forced horizontal scrolling.
- Show a small reviewed result summary; progressively disclose formulas, source inputs, history, full report, and advanced settings. Do not hide critical assumptions or failed checks.
- Read measurements from the existing calculation state. Never show old reviewed results as current after inputs change.
- Preserve offline operation when it already exists. Use 2D first; optional 3D when useful, not as an obligatory heavy view.
- Test light/dark/workshop/high-contrast themes, 320/360/412 dp, 100–200% font scale, screen reader actions, keyboard, landscape, and physical Android device; test web/iOS/desktop parity separately.

## Prioritized tool patterns

| Tool | Main visual | Direct interactions | Compact result |
| --- | --- | --- | --- |
| Circuit sizing | Panel–cable run–load one-line sketch | Tap protection, run or load to edit; conductor step | Ampacity, voltage drop, protection screen, max length |
| Conduit bender | Rotatable bend/side profile, tape marks and bender orientation | Tap obstruction and marks, step through bends | Bend sequence, distance and marks above fold |
| Pull box | Box front/top, entries and arrows | Tap entry, add/remove pipe, choose straight/angle/U | Selected dimensions and controlling check |
| Box fill | Box cross-section, device, conductors and clamps | Tap/add/remove grouped items, drag if appropriate | Entered capacity/usage and remaining volume |
| Conduit fill | Conduit cross-section with conductor groups | Tap/add/remove sizes or count | Occupied fill and entered limit |
| Wire connectors | Connector and wire groups | Select conductors and quantity, choose connector | Matching catalog options, verified source required |
| Cable tray | Tray cross-section and route plan | Tap width, bend, fittings and obstacles | Layout / material estimate |
| Strut rack | 2D/3D frame and mounting points | Tap member, change dimensions, place support | Cut list and hardware estimate |
| Transformer / motor / starters | Nameplate and one-line connection schematic | Tap equipment rating and configuration | Current and calculated checks |
| Revit route planner | Floor plan with path, start/end and keep-outs | Mark path and conflict; choose alternatives | Proposed route only, measured or unscaled clearly marked |

## Prototype state

- Native Android circuit sizing: interactive conceptual one-line sketch, direct quick-edit dialogs, paired fields, pinned primary action, reviewed summary and expandable worked result; original arithmetic and project/PDF workflows unchanged.
- UI policies have targeted unit tests for narrow widths, font scaling and stale-result suppression. Existing math regression remains unchanged.
- Android/Play CI, actual device visual verification and keyboard/large text layout verification pending. No release, store upload, production configuration or calculation-engine changes in this branch.
- The previous Quick Tools card fix is separate PR #92; integrate once both changes are tested.

## Acceptance criteria before applying to every tool

1. Common field workflow fits normal phone screen without excessive scrolling; large fonts remain readable even when more scrolling is necessary.
2. Diagram actions and numeric inputs update the same state; results are never unexpectedly stale.
3. All calculation tests and saved/report compatibility pass.
4. Physical-device screenshots demonstrate usability before internal release.
5. Start by applying this approach to the high-frequency installation tools, then specialist tools.

## 2026-12-21 cross-platform visual increment

- #92 and #93 Android and Play candidate workflows green; #94 original responsive run 50672557128 failed, but the downstream #102 and #104 integrated candidates each have all 12 workflows green, including responsive QA 50919867405 and Android/Play 50919867459/50919867605. Review originals/integration differences before merge; physical-device validation still outstanding. #101 wire connector dedicated CI green.
- Tray straight-run worksheet: compact schematic plus two focused editing stages instead of displaying all eight inputs at once. Field states preserved during stage navigation, calculate checks both sets and opens/focuses first missing input, editing/units invalidate prior estimate. Existing calculation engine, support values, bend/fabrication tabs, copy and warnings unchanged. Original illustrative SVG is not a measured or structural design. New independent Chromium test verifies 10 m to 11 m quantity fixture, keyboard navigation, 320/390/768/1280 widths, unit resets and existing tabs; existing math suite plus actual browser QA pending before review. Reuse in C# after integration and direct smoke; no production or store publication.


## 2026-12-22 candidate follow-up

- Prior combined [PR #102](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/102) at e2944e4531ef6b55538dd60e5102351bc3309448: all 12 observed workflows passed, including [responsive browser](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50884440521), Android, iOS and desktop. Supersedes the standalone #94 responsive failure for this candidate; no standalone branch or main merge.
- Pull Box: early sticky dimension summary, initially collapsed entry editor, direct diagram wall/entry activation reveals editor, actual back-wall OD appears when required. Existing calculation, fabrication, review gating and project records unchanged. Tests extend existing visual snapshots and browser interaction assertions; new candidate CI pending.
- Remaining: physical device checks, compact bender/strut rack, cable tray #107 and transformer/panel #109 review, Revit #108 conflict coordination. Do not integrate across branches or release without owner approval.

Local regression: 12 unchanged mode/unit calculation snapshots plus direct editor, duplicate position, reset/preserve overrides, cancel/remove, keyboard and assistant review invalidation passed with Node. New source assertions and browser workflow cover 320/390/430 px, four themes and 150% root font; actual local browser launch failed because the Chromium launcher has no executable. CI/physical verification required. No claim of measured scrolling reduction until a browser renders the candidate.

- Compact Pull Box [draft PR #111](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/111) / [source 35d7a22](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/35d7a224e1b8b91263c90e4bbdef62bf0d163113) passed [manually dispatched responsive browser CI 51169899570](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/51169899570), including visual calculator snapshots/review, real browser interaction and all theme contrast audits (10,764 text elements on 21 pages plus eight small-screen checks). [Screenshot artifact](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/51169899570/artifacts/17595655303). Actual physical-device behavior and independent electrical verification remain unverified. No main merge or release. Stack on #102; reuse these changes, don't start another overlapping Pull Box implementation.

## Combined integration candidate

- Reconciled both roadmap additions; dedicated [tray CI](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50972314337) and Pull Box responsive evidence above. Fresh combined CI and physical-device review required. Owner approved tested integration to main and existing automatic internal release workflows on 2026-12-22.

## 2026-12-27 visual field pass

Presentation only. No formula, table value, unit, saved record format or entitlement changed. One display defect was fixed: the generator page compared fault current with the transfer switch rating and saved the answer, but never showed it.

Screens on a 390 x 844 phone before anything is opened (measured in Chrome, `scripts/test-field-visuals-browser.cjs` holds the limits):

| Page | Change |
| --- | --- |
| Burial depth | Answer and trench first. Depths and conduit share one scale; trench width and marker tape are illustrative and say so. Tap a measurement to change it. Ownership, DC and special ground are in a section that states its current choice. |
| Motor starter | Starting method is picked from pictures. Optional nameplate, duty and catalogue fields are in sections that state what they hold, and open by themselves when something in them is missing or wrong. |
| Strut rack | Mounting and footing are pictures. Marks, cut list, hardware and stock plan open on demand on a phone and are open on a wide screen. Warnings are never closed. |
| Generator and transfer switch | Fields in pairs under loads, generator and switch. Starting and fault ratings are optional and reported as not verified when blank. |
| Guided worksheets, transformer included | Short fields in pairs; repeated headings and the empty answer box removed. |
| Pull box | One way back instead of four links. |
| Health and safety | Inspection, planning, records and references open on demand. New picture of what makes up fall clearance. |

Fall clearance: the picture names the parts and where to find each one. It has no distances and does no arithmetic. All 13 calculators stay locked until the competent review in `HEALTH_SAFETY_VERIFICATION.md`.

Shared parts:

- `visual-choice.js`: add `data-tiles` to a `<select>` to show pictures. The list stays the field that is read, saved, restored and synced. `<details data-open-wide>` starts open on a wide screen.
- `details.fold` in `workbench-themes.css` is the one look for a section that opens. Give it `data-print-open` when it holds entries or answers. Never put a warning or a failed check only inside one.
- The style the iPhone and Android wrappers add no longer forces short number fields into one column on a phone.

Platforms: web and Windows and Android use the same packaged pages. iPhone packages pull box, conduit fill and the bender; its other tools load from the website, so they change when the website does.

Not changed here: Panel Designer and Single-Line Designer, because `feature/panel-feeders-branch-board` is changing the same files. Conduit bender, box fill, cable tray and grounding already open with the picture and answer within about two screens.
