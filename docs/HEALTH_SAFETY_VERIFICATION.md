# Health & Safety verification register

## Scope
Web workspace: 13 planning worksheets, 18 equipment checklist types, 6 report types, portable JSON, browser print/PDF, standalone offline HTML export and schematic 2D views. Android, iOS and Windows routes link to the shared hosted page; existing native safety workspaces are preserved. No automatic account or enterprise uploads.

## Evidence and limits
- Arithmetic and invalid-input checks: 66 assertions executed against committed JS, plus syntax parse of UI. Repository CI includes additional boundary assertions; CI result must be checked independently.
- General references: Ontario O. Reg. 213/91, OHSA sections 43 and 50, O. Reg. 117/26 (review commencement and transitions), Ontario construction fall prevention guidance, CCOHS fall arrest, harness inspections, lockout and rigging guidance.
- Manufacturer-specific clearance, free fall limits, harness fit/extension, SRL, leading edge, rescue, restraint and anchorage capacities: **not verified**. All results are planning estimates, no certification. No anchor force calculator or allowable lanyard selection is provided.
- Inspection criteria are generic prompts, not exhaustive manufacturer inspection instructions. Failed or uncertain entries require resolution and removal from service as applicable.

## Required before production release
1. Competent safety professional and manufacturer-specific review, including Ontario sector and commencement requirements.
2. Browser regression (including invalid values, unit switching, print, JSON, offline export, access control, small screens); verify export behavior in native WebViews and local files.
3. Android, iOS and Windows builds and real-device navigation.
4. Review existing sync bucket schema and permissions before adding project records. Implement conflict-aware sync, per-account isolation and enterprise authorization; do not silently upload worker safety or incident records.
5. Accurate 3D visualization, equipment-specific datasets and auditable revision tracking remain future work.
6. Verify CI, merge only after review and release approval; confirm production deployed commit and signed installers separately.

No field acceptance or compliance certification is claimed.

## 2026-12-22 controlled integration
Only generic draft inspection prompts, hazard notes and local exports are accessible. All 13 calculation worksheets remain compiled for regression tests but hidden and fail closed in the UI (including offline copies) until competent safety/manufacturer review. Not certification or approved inspections.
