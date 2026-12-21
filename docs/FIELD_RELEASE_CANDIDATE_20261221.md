# Field usability + assistant + Revit/tray consolidated candidate

Created 2026-12-21, owner requested continued development and preparation of a single candidate. **Draft / non-deployed test integration. No merge authorization.**

Base main: `8a5b7ed9811a2d788a79df9cad752860d35b9e3c`. Integration base #100 `7083e9cf10fbf7aad07f2f575d02ca4a019dc22d` includes #89, #97–100, and originally #79/#82/#86; additional pinned parents #101 (includes #96), #92, #93, #94, #95, and #90. Original branches remain intact. See individual PRs and their verification registers. No new external service, billing change, signing change, entitlement change, live APS request or AI inference.

## Reconciliation

- Combine Android quick-card fixes, native circuit workspace, existing local/hosted tool catalogue, rules-only assistant, cable tray planner, measured Revit planner with optional local PDF/image intake, and interactive pull-box, box-fill, conduit-fill and wire-connector workspaces.
- Seven overlapping files reconciled. Retain all underlying calculator engines, manufacturer/CEC preview warnings, and assistant explicit apply/review gates. A visual quantity/size/entry edit clears imported confirmation; stale result (including pull-box quick dimensions and fabrication) cannot be used. Selecting a displayed group without modifying values does not revoke review. Imported conduit inputs open required area/limit and group fields. Existing Android file-picker exclusion and exact origin/method policy retained.
- Preserve #100 assistant tests and #94/#95/#96 visual browser regressions. Use #96's verified far-offset physical pencil-mark and calculated-dimension comparison rather than hidden-element whitespace comparison. Add local visual + review tests to responsive CI. No weakening of existing calculation assertions.
- Incorporate #90 diagnostic-only APS rate-limit protection because the three affected code/test/script blobs in #100 exactly matched #90's base; retain newer planner roadmap. No automatic retry or new Autodesk calls. Earlier probe outcome and free-only entitlement remain unverified.

## Evidence

- Local Node syntax checks: shared browser and Android validators, three reconciled calculator scripts; duplicate DOM IDs checked in those pages.
- Local actual-script DOM/canvas stub tests: pull box all 12 mode/unit snapshots plus UI edit, stale quick dimension/fabrication; box fill quick counts and imported review; conduit fill quick counts/size, embedded preview and imported review. All passed. These are software regression checks, not CEC/license or physical-device validation.
- Combined GitHub Actions browser, platform, entitlement/security, catalogue, Revit fixture, and Play candidate checks pending at creation. Tests on source branches do not substitute for this combined head.

## Release gates

- [ ] Full combined CI, investigate failures; inspect screenshot artifacts and verify mobile text, contrast, navigation, platform-specific results.
- [ ] Independent CEC/OESC/manufacturer audit and safe preview labeling; device tests and account-tier/security review.
- [ ] Confirm Autodesk licensing/sample redistribution and user-specific processing eligibility before any deployment or enablement; default-disabled Revit hosted feature, no live APS job. Real user BX/native geometry/photos remain separate pending work.
- [ ] Obtain owner approval for exact tested merge, confirm Play internal-only publishing, check actual resulting production deployed build and Play availability. Do not alter in-review Apple build. If unresolved licensing blocks a combined release, isolate the cleared field-only update for review rather than release a gated feature.
