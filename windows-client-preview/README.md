# Electrical Workbench Windows tablet prototype

**Unsigned development preview only. Not a replacement for JavaFX or a field-approved engineering tool.**

This isolated C#/.NET 10 WPF shell targets Windows 10/11 and uses WebView2 to reuse nine existing offline worksheet interfaces verbatim. WPF was chosen over the full WinUI 3 packaging migration for the fastest testable prototype; reevaluate WinUI 3 once actual tablet ergonomics are measured. The existing JavaFX application, Java service, native Android/iOS clients, Revit and AI branches, signed installer, stores and billing are not modified.

## What's usable for synthetic evaluation

- Native responsive tool tiles (1/2/3 columns), independent favorite buttons, task search, recent tools, local preview-only preferences, light/dark shell and existing worksheet themes. Tablet-oriented 48-DIP minimum action controls; actual touch/pen and screen reader performance not verified.
- Existing electrician calculator, bender, circuit sizing with local 2D/3D iframe, pull box, box fill, conduit fill, tray planner, wire connectors, bender calibration. Math, warnings, manufacturer/CEC limitations and native/portal source files are unchanged. WebView2 is mapped to an explicit local asset set. Project sync/verified archive functions remain unavailable without an account; some existing standalone tools store local calculations in the isolated WebView profile. No production identity is fabricated, and no credentials, portal endpoints or paid AI/APS processing are enabled.
- Original fictional plan markup: choose start/end/obstruction, tap or use keyboard arrows and Enter to place marks, undo/reset. Coordinates are unscaled drawing positions. No route generation, BIM, measurement or actual drawing upload is claimed.
- Other JavaFX modules (account, project sync, engineering/CEC, learning, field records, enterprise, AI, Revit, payment and all licensed features) remain in the existing application. The demo has no authentication or tier authority; do not distribute as a customer product. It is for owner-approved synthetic test evaluation only.

## Build and run separately

1. Windows x64 with .NET 10 SDK for builds and Microsoft Edge WebView2 Evergreen Runtime installed. Do not substitute the existing signed JavaFX installer.
2. From repo root: `node windows-client-preview/verify-assets.cjs` and `dotnet run --project windows-client-preview/SmokeTests/PreviewPolicy.Tests.csproj -c Release`.
3. `dotnet publish windows-client-preview/Workbench.WindowsPreview.csproj -c Release -r win-x64 --self-contained true -o .\out\ewb-win-preview`.
4. Run `out\ewb-win-preview\ElectricalWorkbench.WindowsPreview.exe`. Keep the entire publish folder together. This is the portable build; see the separate MSI option below. No update channel, store signing or publishing. The .NET runtime is self-contained; Edge WebView2 Runtime is still required.
5. Actual Windows smoke: `ElectricalWorkbench.WindowsPreview.exe --smoke-test C:\temp\ewb-preview-smoke.json`. The suite creates an isolated temporary profile, opens all nine worksheets, verifies the circuit iframe, checks actual fractional calculator arithmetic, denied external navigation/resource request and native search. CI publishes portable x64 artifact only after successful test. Windows ARM64 requires a separate build and physical verification.

## Isolation and acceptance gates

Exact HTTPS virtual origin and file allowlist (31 local worksheet assets), explicit permitted circuit visualization frame, no host objects or web messages, no remote navigation, downloads, permissions or pop-ups. App HTTP requests outside the local file set are denied; `/api/*` fails with 401. No account bypass, server change or production entitlement. Isolated preference/WebView directory under `%LOCALAPPDATA%\GFH\ElectricalWorkbench.WindowsPreview`; existing JavaFX data is untouched. These are preview controls, not a security audit or guarantee against runtime/OS background traffic. Before release require authentication/entitlement review, security/retention review, export/sync and local data handling; no customer data or paid API requests in testing. User approval required for production integration, store/installer changes and spending.

## Roadmap and evidence

Base is the existing consolidated [#104](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/104) `05b11d54fc29634cc25b23611d63042a67fd222c` with all 12 prior workflows green. Keep those branches and [AI #105](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/105) separate and unmerged. This branch only adds `windows-client-preview/` and one independent GitHub workflow.

- [x] Native C# shell source, responsive task launcher and isolated preferences.
- [x] Existing nine local worksheet routes, 31 asset dependencies; connector checked all 31 upstream source files and 45 HTML script/stylesheet references (0 missing); XML parse and JS syntax passed locally. Existing calculations not reimplemented.
- [x] Fictional drawing markup interaction source.
- [x] Actual .NET Windows compile/publish, navigation/asset and WebView2 smoke: [run 50936814426](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/50936814426), 68 native assertions and nine worksheets passed.
- [ ] MSI install, installed payload hashing, actual installed app smoke and uninstall evidence on Windows CI.
- [ ] Review installed preview on 10–13 inch Windows tablet, 125/150/200% DPI, portrait/landscape, touch, stylus, keyboard, accessibility; compare real startup, memory and battery vs JavaFX; no performance claim without measurement.
- [ ] Account-bound offline access, per-account storage/import/export, signed installer and update parity, routes/tier access, project data migration, confirmed drawing intake, Revit and AI review integration by reuse not duplication; independently verify CEC and field limitations.
- [ ] Decide WPF versus WinUI 3 after usability results, preserve backend and source-of-truth calculators; only then plan incremental migration with owner approval.

Microsoft reference: [WebView2 stable SDK](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4402.50), [virtual local resource mapping](https://learn.microsoft.com/en-us/microsoft-edge/webview2/how-to/local-content), [request filtering](https://learn.microsoft.com/en-us/dotnet/api/microsoft.web.webview2.core.corewebview2.addwebresourcerequestedfilter). 

## Optional Windows MSI installer (x64)

Download the `ElectricalWorkbench-WindowsPreview-MSI-x64` artifact from the successful Windows preview workflow, extract the archive and double-click `ElectricalWorkbench-WindowsPreview-x64.msi`. Windows Installer installs the self-contained preview into `%ProgramFiles%\GFH Electrical Workbench Windows Preview` and adds a separate Start menu shortcut. This is an all-users installation and needs local administrator permission; remove it via Settings > Apps > Installed apps. Preview preferences in each user's local profile are retained after removal. The JavaFX product is unaffected. The installer does not fetch dependencies, modify account data, enable cloud access or configure auto-updates. Microsoft Edge WebView2 Evergreen Runtime must already be installed; if missing, obtain it from Microsoft. The .NET runtime is bundled. ARM64 is not validated, and the MSI uses a separate preview product identity and version 0.1.0. No signing or public release; do not bypass device security settings.

To build on a Windows runner after the self-contained publish step, run `pwsh -File windows-client-preview/installer/build-msi.ps1 -PublishDir .\out\ewb-win-preview -OutputDir .\out\msi` using the preinstalled WiX 3.14 compiler. The script harvests the exact published folder, compiles an embedded-cabinet MSI with standard MSI validation and writes a SHA-256 checksum. CI runs install, byte-for-byte SHA-256 payload verification, Start menu shortcut assertion, installed WebView2 smoke, uninstall and removal assertions before uploading the MSI; logs and JSON evidence are separate. WiX 3 is a legacy toolchain available on the runner, suitable for this isolated evaluation; review supported packaging tooling, architecture and signed release requirements before commercial distribution.
