# December 22 Workbench consolidated integration

Owner authorized current visual, AI, Revit and Windows integration after conflicts and CI checks, plus existing automatic production and Google Play internal-release effects. No new paid services, external AI calls, manual store promotion, or native Autodesk execution authorized.

## Source inventory

| PR | Exact parent | Scope |
| --- | --- | --- |
| [#104](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/104) | `cace7811394c5e10c5ca0fdbe6aeb4eb43288b08` | Consolidated feature candidate plus local PDF export and sample exclusion |
| [#105](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/105) | `5a98aa40e07aac7c62d3ad4ee532b8bbf6ea3b5c` | Isolated synthetic AI takeoff pipeline |
| [#106](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/106) | `92a70d8fc052f997771a5e7aff718217f361dbc0` | Unsigned Windows tablet preview with 15 offline tools |
| [#107](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/107) | `0c65c82a48dfe4e01d80e21f14f5e10e49d34ebc` | Focused cable tray workspace |
| [#108](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/108) | `e3e4eafde27e78c25332ccc4225ca4699a5dfc15` | Local route comparison and CSV |
| [#109](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/109) | `85acd36569c9ebde8369bb2180b5992645ca6212` | Isolated distribution designer preview |
| [#111](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/111) | `6b951fa948a186ed493604bc81b44046114c13aa` | Compact Pull Box editor |

The #104 lineage already contains #103, #102, #101, #100, #99, #98, #97, #96, #95, #94, #93, #92, #90, #89, #86, #83, #82 and #79. Merge preserves the exact source blobs for six additional branches; only two overlapping roadmaps are reconciled. All seven branch heads and main were checked before integration. Individual previous CI passed (see source PRs); **run fresh combined CI**. A source-only preview is not a release or verified parity.

## Explicit exclusions / release gates

- #110 and older #91/#88/#87/#85/#84 native experiments are not merged; cloud runtime, licensing and eligibility unresolved. Historical sample stays excluded from the packaged JAR and disabled by default. No new APS calls.
- Older unrelated enterprise, security, estimating, desktop and store-only drafts remain separate; no bulk merging, branch deletion, signing changes or store policy changes.
- AI and distribution modules remain isolated synthetic previews, not production AI or code-certified design. Windows is an unsigned preview installer, not an automatic production update.
- Independent electrical/code and manufacturer verification, real device ergonomics and live entitlements still require review. Preserve all preview warnings, server-side access gates, and disabled-by-default features. Previous CI does not establish actual release or code compliance.
- Merge only when combined CI is green, using the exact verified head. Observe main build, Render build-info, and Play internal upload independently; no closed/open/production store promotion.
