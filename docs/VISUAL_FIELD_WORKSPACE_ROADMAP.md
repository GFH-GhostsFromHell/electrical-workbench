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
