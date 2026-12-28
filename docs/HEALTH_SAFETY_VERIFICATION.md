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

## 2026-12-25 equipment pre-use checks
`equipment-checks.html` and `equipment-checks.js`: forklift, skid steer, scissor lift, boom lift, telehandler and "other machine". Each saved check keeps its date and time, unit, operator, hour meter, site, every answer and any defect.

Fall-protection gear (added 2026-12-27): full-body harness, lanyard with energy absorber, and self-retracting lifeline. The questions are general prompts drawn from the inspection notes already on the Health & Safety page. **Not reviewed** by a qualified safety person or against any maker's manual. No rating, clearance or pass is given; a defect says to take the gear out of service.


- **Lists:** general prompts in our own words, compared with CCOHS forklift daily checks, a University of Washington telehandler form and the Australian Federal Safety Commissioner's skid steer pre-start guide. Not manufacturer lists, and not yet reviewed by a competent safety person. The scissor and boom lift lists need the same review.
- **Ontario:** O. Reg. 117/26 s. 4(3) requires a daily inspection before use of an elevating work platform by a trained worker, following the manufacturer's instructions. The Ontario page gives January 1, 2027 as its start date; the Construction Projects regulation carries the similar rule until then. The app does not claim compliance.
- **Rules in the code:** no "mark all OK" button; an unfinished check cannot be saved unless it found a defect; a defect needs a description; the date cannot be edited; an earlier defect on the same unit is shown to the next person.
- **Where records go:** saved on the device first. Website and Windows also use the `equipmentChecks` account bucket (Windows only after the person agrees to sync). Website records are kept apart by account, and signed-out checks join an account only when asked. Google Play and iPhone editions keep checks on the phone only.
- **Change to the note above:** this is the one safety form here that syncs by itself for a signed-in website user. It does not tell a supervisor or share with a team.

## Lightning tracker (2026-12-25)

A view of public weather data, not a lightning detector or a warning system. Limits and sources: [LIGHTNING_TRACKER.md](LIGHTNING_TRACKER.md). A competent safety person should review the wording and the default 30 km alarm distance, which is this app's choice and not a published rule.

## Fall clearance picture (2026-12-27)

`health-safety.html` shows the parts that add up to fall clearance, measured from the back ring before a fall: free fall, slowing down, harness stretch, body below the ring, and safety margin, with where to find each one. It has no distances and does no arithmetic, and says so. The 13 calculators stay locked. A competent safety person should review the wording and the picture.
