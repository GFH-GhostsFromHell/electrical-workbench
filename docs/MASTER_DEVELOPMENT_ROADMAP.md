# Master development roadmap

Owner brief: "Master Development, Engineering, AI and Cross-Platform Roadmap", received 2026-12-24. This file tracks status. Detail stays in the area documents.

| Area | Document |
| --- | --- |
| Powerline, utility, service voltage, transformer simulator | [UTILITY_DISTRIBUTION_ROADMAP.md](UTILITY_DISTRIBUTION_ROADMAP.md) |
| Platform coverage | [CROSS_PLATFORM_PARITY.md](CROSS_PLATFORM_PARITY.md) |
| AI | [AI_DEVELOPMENT_ROADMAP.md](AI_DEVELOPMENT_ROADMAP.md) |
| Visual workspaces | [VISUAL_FIELD_WORKSPACE_ROADMAP.md](VISUAL_FIELD_WORKSPACE_ROADMAP.md) |
| Revit | [REVIT_FIELD_PLANNER_ROADMAP.md](REVIT_FIELD_PLANNER_ROADMAP.md) |
| Windows C# | [WINDOWS_CSHARP_PARITY_ROADMAP.md](WINDOWS_CSHARP_PARITY_ROADMAP.md) |
| Code verification | [CEC2024_CALCULATOR_VERIFICATION_REGISTER.md](CEC2024_CALCULATOR_VERIFICATION_REGISTER.md) |
| Release steps | [PRODUCTION_RELEASE_RUNBOOK.md](PRODUCTION_RELEASE_RUNBOOK.md) |

The brief names a few files that already exist under another name. The existing files are kept so there is one register for each subject.

## Open pull requests, checked against main 407e49dc on 2026-12-24

Checked with `git merge-base --is-ancestor`, `git cherry` and `git merge-tree`, not from PR titles.

| PR | State | Next step |
| --- | --- | --- |
| #97 #98 #99 #100 #101 #106 #107 #108 #111 #90 | Every commit is already in main | Close (owner) |
| #114 Android AI Assist | Merges cleanly. Emulator test failed on an old page heading, after the AI Assist checks passed | Refreshed as #119. Emulator test passes. Review #119, close #114 |
| #113 Safety, meter/panel, accounts, timesheets | One conflict, `existing-service-capacity.html` (equipment pictures were added on main) | Refreshed as #120 with Windows added. Review #120, close #113 |
| Count symbols on a plan | In every app, tested on made-up plans | Try it on real plans with known counts ([details](PLAN_SYMBOL_COUNT.md)) |
| #105 AI takeoff | Merges cleanly | Review. Not part of any app yet |
| #74 Account dashboards | Merges cleanly. Also included in #113 | Close after #120 |
| #77 Meter and panel balancing | Two conflicts. Also included in #113 | Close after #120 |
| #84 #85 #87 #88 #91 #110 Revit native trials | Two conflicts each | Rebase as one stack. Autodesk runs need owner approval |
| #68 #71 #75 Store preparation | 10 to 14 conflicts, 50 to 110 commits behind review | Store work is paused. Do not merge as is |

## Merged together on 2026-12-24

#118 powerline and utility tools, #119 Android AI Assist, #120 meter, panel, safety, account and timesheet tools, and #121 offline worksheets were combined on `integration/release-20261224`, tested as one build and merged to main with the owner's approval.

## Status by priority

- [x] P0 Inspect branches, PRs and CI. Register open-PR state (above).
- [ ] P0 Close or fold in the PRs listed above (owner action).
- [x] P1 AI Assist reachable on Android (#119). Live ChatGPT sign-in on a real phone is not tested.
- [ ] P1 Contextual AI Assist in each calculator. Not started. Needs an approved provider, cost limit and data rules (AGENTS.md section 9).
- [ ] P1 Compact visual pass over older calculators, starting with `calculators.html` and `advanced-calculations.html`.
- [x] P2 Service voltage feasibility, first version.
- [ ] P2 Connected distribution designer. A prototype is in `prototypes/distribution-designer`; it is not in the apps.
- [x] P3 Conductor weight, sag and tension, pole and guy, taps, connections, banking and paralleling, first version.
- [ ] P3 Verified conductor database, clearance rules, utility training.
- [ ] P4 to P6 Unchanged by this session.

## Decisions for the owner

- **Android package ID.** The brief says `ca.gfh.electricalworkbench`. The app and the Play listing use `com.gfh.electricalworkbench`. A Play package ID cannot be changed after release, so it was left alone.
