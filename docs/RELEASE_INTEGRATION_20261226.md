# December 26, 2026 — main release integration candidate

Owner authorized deployment to main. Candidate base: `254ed8f2d71168e246dc1f45d7c1103ac698a11c`. This is a candidate pending fresh combined CI; do not infer deployed or published status from this record.

| PR | Scope | Prior exact-head CI |
| --- | --- | --- |
| #200 | Contextual AI Assist, reviewed calculator handoffs and one-line transformer insertion | 12 successful workflows on 98b72b30 |
| #205 | Human-reviewed drawing takeoff to provisional quote/project | 11 successful workflows on 21dd0004 |
| #105 | Synthetic-only reviewed assembly/estimate/procurement modules | 51901638088 passed on 71364025 |
| #193 | Approved cyan lightning-bolt branding across web, Android, Windows and iOS source | 14 successful workflows on 1dd5a201 |
| #148 | Offline harmonics/high-current/low-voltage screening | 13 successful workflows on 3f65aaa4 |

Integration preserved exact current-main files where branches did not overlap; merged conflicts in shared native route/asset lists, tests, verification register and catalog. Re-generated shared tool directory and AI Assist directory using the existing canonical generator; all 75 existing entries unchanged, added power-quality only. Updated offline service-worker cache from v60 to v61 and Windows version 0.8.28 to 0.8.29. Retained underlying numerical logic and published unverified/preview labels. Native iOS harmonics parity is separate from the stale release branch; no TestFlight upload or store listing change is part of this merge.

Already ancestors of current main: #111, #108, #107, #106, #101, #100, #99, #98, #97, #90. Older Apple/Play preparation, JavaFX/enterprise prototypes and native Revit synthetic/runtime experiments remain separate; not safe to merge as production work without updating their release/security/runtime evidence. Main branch already contains the active field planning features. No new paid resource, billing or signing/account configuration changes.
