# Electrical Workbench Windows tablet prototype

> **Current state: 0.8.1.** The sections below record earlier versions. Where they differ, this summary applies.
>
> - 85 local tools and 10 online entries. `verify-assets.cjs` fails the build if any tool in the web catalog is missing or opens a different route.
> - `Pages/` holds the pages that previously existed only in JavaFX: study centre, electrical safety, trade career, job records, design desk and the guided conductor worksheets. Records use the JavaFX field names and account buckets.
> - 0.8.23 rebuilds four tools so the answer or picture comes first and follows typing: Panel schedule and load balancing, Existing service capacity (with a tap counter for timing the meter), Soil resistivity and the Strut rack builder. No calculation changed. AI Assist can fill folded inputs.
> - 0.8.22 adds Splitters, taps and disconnects: one feeder to any mix of motors, welders, transformers and panels, with the tap wire and disconnect for each. The motor, welder and transformer worksheets carry their numbers over to it.
> - 0.8.21 offers Field operations and the Enterprise system designer only to people the portal will open them for, and tells the owner of a company that left Tier 4 when its records will be deleted.
> - 0.8.20 redesigns Wire connectors: wires and matching connectors side by side, drawn connectors, one-tap common splices and a guide to package limits, strip lengths and installation. It adds C3, C4, C6, WT51, WT52 and WT54 from package labels. It also adds EV charger and hot tub circuits.
> - 0.8.19 finds a lightning site by city, town or address, in the tracker and on the Electrical safety page, and removes the old latitude and longitude map. The tracker adds town suggestions, recent sites, a full screen map, and the alarm switch on the map.
> - 0.8.18 rebuilds Transformer from connected loads and Calculation report as pages shared with the website and phones. The transformer answer updates as you type, with a picture, and a saved design can be opened again. The report also reads saved project and account calculations. Saved designs and tool IDs are unchanged, and the old design desk page is now only the panel schedule.
> - 0.8.17 adds Lightning tracker: a live map with satellite, radar and cloud views, the distance to the nearest lightning, an alarm while the page is open, 3 hours of playback and a stand-down timer. It needs the internet and shows missing or old data as unknown, never as clear.
> - 0.8.16 adds Count symbols on a plan: open a PDF, photo or screenshot, count receptacles, lights and other symbols, then plan BX or EMT runs and send the list to a quote. The PDF reader is built in, so it works offline and no drawing leaves the PC. It also corrects calculations: guided voltage drop, fuse limits, taps, capacitors, motor feeders, service size, box fill depth and more (see `docs/CALCULATION_ENGINE_AUDIT.md`).
> - 0.8.15 adds Fuse and breaker type: after a size is worked out, it suggests a fuse class or breaker type and draws it. The AC motor, transformer and circuit sizing worksheets carry their size over.
> - 0.8.14 makes grounding and bonding a sizing tool with a picture of each job, and adds substation grounding: ground grid voltage, rods and loop, fence and gates, switch handle and mat, and equipment connections.
> - 0.8.13 has the calmer look shared with the other apps and the equipment pre-use checks. It fixes the white taskbar icon, and tells you about an update as soon as it is found: a notice across the top of the sign-in screen and the workspace, with Update now. Later keeps an Update row in the menu. Updates are checked at start, every hour, and when you return to the app. Check boxes, menus and tips follow the theme.
> - 0.8.12 lists every bend in order on the first bender screen, with its mark, bender reference and hook direction.
> - 0.8.11 shows the answer beside the inputs for circuit sizing, box fill and motors, and can suggest a starting wire size.
> - 0.8.10 reorganizes the conduit bender around Measure, Mark and Bend, and describes every tool in plain words.
> - 0.8.9 adds AI Assist inside the calculators.
> - 0.8.8 adds branch circuits, panel schedules and transformer sizing to the one-line drawing.
> - 0.8.8 exports the one-line drawing as ETAP XML, opens ETAP one-line XML, and counts running motors and transformer taps in fault levels.
> - 0.8.7 adds New, Drawings and Clear buttons to the one-line drawing.
> - 0.8.5 extends the one-line drawing: switchgear, MCCs, switches, starters, reclosers and overhead lines, with load flow, short circuit, capacitor and relay coordination studies.
> - 0.8.4 updates itself. It checks this repository's `windows-v*` releases shortly after opening and every hour, downloads the matching installer in the background, checks its size and SHA-256 against GitHub, and offers "Update now". Windows asks for permission, the app updates and opens again. Once the app is code-signed, pin the certificate in `UpdateChannel.cs` so later updates must carry that signature too.
> - 0.8.3 replaces the one-line sketch with a drag-and-drop drawing tool (`one-line.html`): from/to connections, live load, size, fault and voltage estimates, and ETAP-ready Excel files in and out.
> - 0.8.2 calculates every CEC worksheet inside the app (`offline-calculators.js`), so the CEC calculators and their pictures no longer need internet. The portal is used only for accounts, saved records and live pages.
> - 0.6.0 redesigned the window to match the web portal and JavaFX: a branded sign-in screen opens first, then a sidebar, a "Welcome back" dashboard with search and quick tools, and one tool finder. Colours come from `workbench-themes.css`; icons are drawn in `Icons.cs`.
> - 0.7.0 uses the whole window. The dashboard, tool list and settings add columns as the window grows, one search box stays at the top, and the menu can shrink to icons. `Pages/page-fixes.js` gives every packaged calculator one on-screen layout: full width, inputs beside results, no repeated headings, and the app theme on every page. Printed worksheets keep their own layout.
> - 0.8.0 draws each calculation as equipment. `worksheet-visuals.js`, shared with the website and the other apps since 0.8.1, adds a picture and key figures at the top of the results: service entrances, panels, transformers, motor circuits, pumps, generators, taps, fire alarm loops and more. It shows only entered values and numbers the worksheet reported, marks itself out of date when an input changes, and prints. In the Visual view it also puts the server's field names into plain words; Detailed and Raw text are unchanged.
> - The installer closes a running copy first and carries its version in the file name.
> - Every tool now needs an account, as on the web and in JavaFX. After one online sign-in, local tools also work offline.
> - Sign-in is a native form that posts to the portal's existing `/login`. If the person chooses to stay signed in, the username, password and last verified profile are encrypted with Windows DPAPI for that Windows user (`sign-in.bin`, `RememberedSignIn.cs`), the same approach as JavaFX. Sign-out or a rejected password deletes the file.
> - Offline, the last verified profile opens worksheets. The portal still checks every server calculation, record and online page.
> - Ended sessions are renewed once without asking. Online pages receive the same session through the WebView2 cookie store.
> - Settings holds the account, sync, five themes shared with the web app, large targets, updates, data folder, shortcuts and version.
> - One copy runs at a time, the window position is remembered, and errors are written to `errors.log` without records or passwords.
> - Packaged pages are answered by the app itself, not a WebView2 folder mapping. A mapping owns the whole host, so in 0.2.0 `/api/` requests never reached the portal bridge.
> - Worksheets reach only the listed calculator, profile, news, lightning map and sync services, through `PortalGateway.cs`. `OnlinePolicy.cs` lists every allowed address.
> - Records sync only after the person agrees, and only with the one account they were linked to.
> - The Windows self-test uses an in-memory stand-in portal. It covers a wrong password, the encrypted file, session renewal, an offline restart, a changed password, sync, a second account and sign-out. It does not contact the real portal.
> - CI also builds the real portal with PostgreSQL and two disposable accounts, then runs the app's own sign-in, calculator and sync code against it (`PortalTests.cs`): every request recorded from the calculator pages, every record type, conflicts and account separation. It refuses any address that is not on the same computer.
> - x64 and ARM64 builds each run the full self-test and installer test on matching Windows hardware.
> - `Pages/page-fixes.js` also names fields for screen readers. It never changes an input, formula or result, and the portal files stay as published.
> - The JavaFX circuit and motor designers were not copied. They apply correction factors to the insulation-temperature column; the existing worksheets use the termination column. A qualified person should review that difference.
> - Still open: a test against the live portal, Google sign-in inside the app, a signed installer, tablet QA, testing by a person using a screen reader, and independent CEC/OESC verification.

**Unsigned preview. It replaced the JavaFX app, which was retired on 2026-12-24. It is not a field-approved engineering tool.**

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
4. Run `out\ewb-win-preview\ElectricalWorkbench.WindowsPreview.exe`. Keep the entire publish folder together. This is the portable build; see the separate MSI option below. No active update channel, store signing or publishing. The .NET runtime is self-contained; Edge WebView2 Runtime is still required.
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

Download the `ElectricalWorkbench-WindowsPreview-MSI-x64` artifact from the successful Windows preview workflow, extract the archive and double-click `ElectricalWorkbench-WindowsPreview-x64.msi`. Windows Installer installs the self-contained preview into `%ProgramFiles%\GFH Electrical Workbench Windows Preview` and adds a separate Start menu shortcut. This is an all-users installation and needs local administrator permission; remove it via Settings > Apps > Installed apps. Preview preferences in each user's local profile are retained after removal. The JavaFX product is unaffected. The installer does not fetch dependencies, modify account data, or enable cloud access; signed update support is described below. Microsoft Edge WebView2 Evergreen Runtime must already be installed; if missing, obtain it from Microsoft. The .NET runtime is bundled. ARM64 is not validated, and the MSI uses a separate preview product identity and version 0.1.3. No signing or public release; do not bypass device security settings.

To build on a Windows runner after the self-contained publish step, run `pwsh -File windows-client-preview/installer/build-msi.ps1 -PublishDir .\out\ewb-win-preview -OutputDir .\out\msi` using the preinstalled WiX 3.14 compiler. The script harvests the exact published folder, compiles an embedded-cabinet MSI with standard MSI validation and writes a SHA-256 checksum. CI runs install, byte-for-byte SHA-256 payload verification, Start menu shortcut assertion, installed WebView2 smoke, uninstall and removal assertions before uploading the MSI; logs and JSON evidence are separate. WiX 3 is a legacy toolchain available on the runner, suitable for this isolated evaluation; review supported packaging tooling, architecture and signed release requirements before commercial distribution.

## Windows preview updates (0.1.1)

The native UI checks immediately at startup and every 30 minutes **when an approved channel is configured and the MSI-installed app is running**. The manual Check updates button can retry. Background downloads do not close worksheets or show modal prompts. A verified package enables Install update; the electrician chooses when to close the app and run interactive Windows Installer. Unsaved worksheet inputs and drawing marks are not guaranteed to survive, so the confirmation explicitly warns to save or record them first. User profile data is outside the installation folder. MSI builds derive ProductVersion from the assembly file version; bump the three-part version for each new build. Same or older updates are rejected by the client. CI produces unsigned private test artifacts only.

**Release gate: deliberately disabled in repository and all unsigned CI builds.** No existing JavaFX updater or production host is reused unintentionally. Before activation, approve an exact first-party HTTPS origin capable of serving direct HTTPS JSON and MSI without redirects or credentials, a manifest public RSA key (SPKI DER, base64), and publisher certificate SHA-256 digest. Set public trust anchors in UpdateChannel.cs in a separately reviewed release build, retain private keys outside Git, sign the MSI with the approved Authenticode code-signing certificate, and independently verify signing/infrastructure, installer upgrade and data preservation. Do not publish a feed or route CI artifacts into it without owner approval. No account, cost, certificate or signing changes were made. Production updates and physical tablet QA are not verified.

Wire format: UTF-8 JSON envelope `{"payload":"base64","signature":"base64"}`; signature is RSA-PSS SHA-256 over the exact decoded payload bytes (minimum 2048-bit key). Payload has `schema:1, channel:"windows-preview", architecture:"win-x64", version:"0.1.2", url:"https://<approved-host>/preview.msi", bytes:<exact size>, sha256:"<64 hex>", expiresUtc:"<UTC timestamp>"`. Use a short expiry (max 31 days); sign only finalized signed MSI bytes and publish an atomic manifest after package availability. CI tests generate ephemeral synthetic keys and fake transport; they cannot activate the production feed.

Verification: HTTPS direct same-origin only (no redirects, cookies or default credentials), signed/expiring versioned manifest, bounded requests and 256 MiB maximum MSI, exact byte count and SHA-256, Windows Authenticode Valid status and matching pinned publisher cert SHA-256, second verification before user-approved installation. Invalid data, interrupted downloads, unsigned/wrong-publisher packages, and offline failures do not stop app use or execute anything. No silent elevated install; local Windows Installer and normal system policies apply. Staging uses an isolated per-user folder; successful handoff retains the package for the installer. This is not a full security audit; review cache retention, certificate rotation/revocation, upgrade recovery and installer handoff, multiple windows and actual signed installation before switching on a live feed. The existing WebView worksheet network deny policy is unchanged.

## Parity development (0.1.2)

Adds existing standalone soil resistivity survey and 3D strut rack builder, with exact five additional assets (11 worksheets, 36 assets total). The rack provides conceptual geometry and material allowances only, not structural verification; existing limitations remain. File exports and account sync are not enabled in this isolated preview. CI must verify both new fixtures before distributing the MSI. Track remaining capabilities in [Windows parity roadmap](../docs/WINDOWS_CSHARP_PARITY_ROADMAP.md).

## Parity development (0.1.3)

Adds existing termination torque conversion and LV/HV burial-depth planning worksheets, 13 routes and 42 exact assets. Source limits and warnings retained, no electrical code or manufacturer approval claims; reuse existing math without reimplementation. Windows smoke includes torque conversion and trench geometry, plus all prior fixtures. Offline preview only, external links, exports and account calls still blocked.

## Parity development (0.1.4 candidate)

Adds the existing service mast installation planner and overhead line layout worksheets (15 routes, 48 exact assets). Both use the original portal scripts unchanged. The mast diagram and preliminary materials and the overhead pole plan are planning-only; utility, structural and electrical review remain required. The isolated preview blocks external references, downloads and account calls; no export or production access claim. Windows CI now exercises both geometry fixtures and stale-result invalidation. Physical tablet and signed-update QA remain open.

## Parity development (0.1.5)

Adds the seven existing guided worksheets in the shared tool catalog: transformer, service demand, grounding/bonding, neutral, refrigeration, fire pump and fire alarm (22 routes, 52 exact assets). They reuse `guided-calculators.html` unchanged; no formula was added or edited. Routes may now carry a query string, but only the exact string registered for a tool; anything else is refused. The worksheet "All tools" button returns to the native launcher. The soil resistivity ID now matches the web catalog (`calc-soil-resistivity`), and saved favourites/recents migrate. Smoke fixtures check arithmetic only, not CEC/OESC compliance. Account calls, downloads and exports are still blocked, and the MSI is still unsigned.
