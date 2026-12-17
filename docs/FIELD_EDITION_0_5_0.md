# Electrical Workbench 0.5.0 — Field Edition

## Release isolation
Develop from main on development/field-edition-0.5.0. Do not merge or deploy while changes are incomplete or unverified. Production Render follows main; Android internal publishing may also follow main. Coordinate any eventual merge with the existing mobile release preparation PR #71, account management PR #74, and next iOS release PR #75; reconcile overlapping changes and run tests on the final integrated commit. Preserve the Apple build already submitted for review. No release tag, signing workflow, billing activation or store upload is authorized by this branch.

## Implemented first pass
- Portal home: eight compact direct task shortcuts, expandable account statistics and specialist navigation.
- Finder: concise heading, search, compact common cards with full catalog and search still available.
- Bender: eight frequent bend types, expandable remaining bends and runs, visible safety and validation notes, one-bend-at-a-time instructions available by default.
- Pull box: minimum inside dimensions before optional visuals and marking/fabrication. Keep applicability, incomplete-result and physical-fit warnings visible. Automatically expand details for missing results, invalid back-wall input and splice review.
- Circuit review: compact input layout; project/report controls expandable; retain all conductor, termination, derating and voltage-drop assumptions.
- Regression tests check navigation, inline scripts, stable controls and visible warnings. Existing math is not replaced. This is not a new code-compliance certification.

## Next work
- Browser and physical-device workflows at 360, 390, 430 and 768 CSS-pixel widths; portrait and landscape; large text; light/dark themes; offline and signed-in account states.
- Simplify conductor and box fill, panel/service worksheets, and other frequent jobs. Compare worked results to the existing engines and authoritative verified inputs. Keep mandatory inputs, exceptions and limitations accessible to every eligible user.
- Native Android and iOS home screens and workflows; Windows desktop layout. Preserve local saves, favourites and account synchronization. Review native bundled worksheets and accessibility.
- Introduce optional advanced design workspace and enterprise navigation. Review actual server entitlement maps, existing paid-feature promises and billing before any tier changes; hiding a link is not authorization. Do not gate required safety information or necessary assumptions.
- Integrate worker/admin dashboard PR separately, with server-side tenant isolation tests.
- Ensure no dead links: panel schedule tool is on the pending release branch, not the current main baseline. Use existing service capacity in field shortcuts until merged.

## Merge gate
Passing static, math, browser, native build and access-control checks; review genuine screenshots and representative field workflows; resolve PR conflicts and confirm deployment/test-track implications. Do not promote unverified work or interfere with the live testing environment.

## December 17 integration
Reconciled onto current main, preserving native offline worksheets, Google Play safety gates and the four-page bender. Box fill now has compact input/preview pages and collapsible catalogue, fittings and suggestions. Internal testing requested by owner; native parity, full browser QA and tier policy changes remain open. No change to safety rules or subscriptions.
