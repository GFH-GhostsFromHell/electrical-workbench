# Cross-platform parity

The current state of each priority feature is in [FEATURE_PARITY_MATRIX.md](FEATURE_PARITY_MATRIX.md), which is made from the source and checked by a test. This page keeps the notes made when each tool was added.

"Bundled" means the page ships inside the app and works offline after sign-in. "Hosted" means the app opens the same page from the portal and needs internet. A row says how a tool is delivered, not that it was tested on a device.

The JavaFX app was retired on 2026-12-24. Rows that name it are history; new work does not include it.

## Audit of all four apps (2026-12-27)

| Found | Change |
| --- | --- |
| 18 worksheets could not be saved or printed | One shared "Save or print" panel, `worksheet-keep.js`, in every app |
| Worksheets that send a calculation to an account project saved nothing in the phone apps | They now save on the phone and appear in the calculation report |
| The website kept 91 files for offline use and missed pages opened with a `?` in the address | It keeps every file its 73 offline tools need, stored by page |
| Android team invitations were on a screen nothing opened | Join, decline and leave are on the Profile screen. iPhone has the same |
| Android and iPhone screens left an old answer beside changed entries | The old answer is replaced by "Entries changed. Calculate again." |
| Android's takeoff button did nothing in the Google Play edition | It opens the packed page |
| No checklist for a harness, lanyard or lifeline | Three lists in equipment checks. Not yet reviewed by a qualified safety person |
| Timesheets could not be printed | A sheet with hours only, no pay, that prints or saves as PDF |

Not checked: physical phones, installed Windows app, store releases, live purchases.

## Panel and branch circuit designer (2026-12-27)

Part of the one-line drawing page, so every app runs the same files and the same arithmetic.

| Platform | Delivery | Not done |
| --- | --- | --- |
| Web | `/one-line.html`, or `/one-line.html?panel=new`; cached for offline use | Production check after release |
| Android (both editions) | Bundled in the next build | Physical device |
| Windows C# | Bundled in 0.8.34 | Physical device |
| iPhone | Hosted page once merged. Bundled on `feature/panel-designer-ios`, made from the App Store branch | iOS build, physical device |

Linked feeders, the wiring board, the panel schedule, the Panel Designer entry and the main breaker fix (#229 and #219) use the same shared files: web, Android and Windows C# get them in the next build after merge. The iPhone tool list has the entry, but the App Store branch still needs the new files.
| JavaFX | Retired. The files are packaged only so the existing page still opens; no new feature work | None planned |

## Part Names & Pictures (2026-12-27)

| Platform | Delivery |
| --- | --- |
| Web | `/hardware-lookup.html`, also cached for offline use (cache v76) |
| Android (both editions) | Bundled, opens offline |
| iPhone | Hosted page, linked from the tools list and the calculators screen. The App Store branch still needs the four files |
| Windows C# | Bundled, 90 local routes |
| JavaFX | Retired. No change |

Not checked: physical devices. Notes and sources are in `docs/HARDWARE_LOOKUP.md`.
## Find a Part (2026-12-27)

Barcode, label, cable and hardware lookup. Web, Android and Windows carry the same files and read pictures offline. iPhone App Store edition: bundled. Not checked: physical devices and real labels. Details: [PART_FINDER.md](PART_FINDER.md).

## Pick a Receptacle (2026-12-26)

| Platform | Delivery |
| --- | --- |
| Web | `/receptacle-selector.html`, also cached for offline use |
| Android (both editions) | Bundled, opens offline |
| iPhone | Hosted page, linked from the tools list and the calculators screen |
| Windows | Bundled, 85 local routes |
| JavaFX | Retired. No change |

Not checked: physical devices. Rules are listed in `docs/RECEPTACLE_SELECTOR.md`.

## Powerline and utility tools (2026-12-24)

| Platform | Delivery | Evidence | Not done |
| --- | --- | --- | --- |
| Web | Portal, also cached by the field-tools service worker | Unit and browser tests | Production check after release |
| Android (Play and direct download) | Bundled, in `PLAY_LOCAL_WEB_PATHS` and `offlineBenderAssets` | Bundle dependency check in CI | Physical device |
| iOS | Hosted, listed from the shared directory in its own category | Compile in CI | Simulator and device run, bundling |
| JavaFX | Bundled through `PackagedWorksheets` | Build in CI | Opening each page by hand |
| Windows C# | Bundled, exact routes and assets | `verify-assets.cjs`, Windows CI | Installed-app check |

All five use the same `utility-math.js`, so there is one set of formulas and test values. The app stores update only after a release is approved.

## Equipment pre-use checks (2026-12-25)

| Platform | Delivery | Account sync | Not done |
| --- | --- | --- | --- |
| Web | Portal, cached by the field-tools service worker | Yes | Production check after release |
| Android | Bundled; button at the top of the Safety tab | Direct download: yes, when signed in online. Google Play: yes, through the app | Physical device |
| iOS | Button at the top of the Safety tab; bundled on the App Store branch | This phone only when bundled | Physical device |
| Windows C# | Bundled; Safety dashboard and tool list | Yes, after agreeing to sync | Installed-app check |

## Count symbols on a plan (2026-12-25)

| Platform | Delivery | Not done |
| --- | --- | --- |
| Web | Portal, cached by the field-tools service worker | Production check after release |
| Android (Play and direct download) | Bundled, with the PDF reader | Physical device, speed on an older phone |
| iOS | Hosted, in the native tool list | Device run, bundling |
| Windows C# | Bundled, with the PDF reader | Installed-app check |

## Grounding and bonding, buildings and substations (2026-12-25)

| Platform | Delivery | Not done |
| --- | --- | --- |
| Web | `/grounding-bonding.html`, cached by the field-tools service worker | Production check after release |
| Android (Play and direct download) | Bundled. Replaces the text-only native wizard | Physical device |
| iOS | Hosted page from the tool list and the Workspaces tab. Needs a connection | Bundling, physical device |
| Windows C# | Bundled, two exact routes (`calc-grounding`, `substation-grounding`) | Installed-app check |

Every app runs the same `grounding-math.js`. JavaFX is being retired and was not changed.

## Detailed troubleshooting guide (2026-12-25)

`troubleshooting-kb.html` is hosted on the web, bundled in Windows, and bundled in the App Store edition on `hourly/ios`. Android opens its own native guide instead. Cases saved in the page stay on that device.

## Timesheets and pay review (2026-12-25)

`worker-timesheets.html` is hosted on the web and bundled in Windows, both Android editions and the App Store branch. Weeks saved with "Save week on this device" stay on that device in every app: they are not uploaded or synchronized. The website and the Android direct download keep them apart by account name. Not checked on a physical device.

## Transformer from connected loads, and calculation report (2026-12-25)

`/transformer-loads.html` and `/calculation-report.html` replace two tabs of the Windows design desk. The arithmetic is unchanged and held to that page's recorded answers (`transformer-loads-cases.json`).

| Platform | Transformer | Report reads | Not done |
| --- | --- | --- | --- |
| Web | Hosted, cached offline | This browser, and the account when signed in | Production check after release |
| Android direct download | Bundled | The app's own screens, the page store, and the account when online | Physical device |
| Android Google Play | Bundled | The app's own screens and the page store. Nothing is sent | Physical device |
| iOS App Store edition | Bundled on the iOS release branch | The app's own screens and the page store. Nothing is sent | Physical device |
| Windows C# | Bundled, same IDs as before | This PC, and the linked account | Installed-app check |

The apps hand over only the record types the report lists. Hours, credentials and quiz results are never passed to it.

Google Play and the App Store edition also list the Motor Control Simulator and Electrical Code Reference, which were already packed in both.

## Whole catalog

- Web to Windows C#: every canonical web tool has a Windows route, enforced by `windows-client-preview/verify-assets.cjs`.
- Web to iOS and Android: tools are listed from the generated `tool-directory.json`, enforced by `scripts/validate-tool-navigation.cjs`. Many open as hosted pages.
- Android Play blocks tools that are not bundled. Compare `PLAY_LOCAL_WEB_PATHS` with the directory before claiming Android coverage.

## Fuse and breaker type inside each sizing tool (2026-12-26)

The separate tool is no longer listed. `device-viewer.js` draws the fuse or breaker beside the size in every tool that works one out (list: `FUSE_BREAKER_TYPE.md`).

| App | What changes |
| --- | --- |
| Web | The panel on eight pages, cached offline with them. `calc-fuse-type` is an alias of `calc-motors`. |
| Android, both editions | The same bundled pages, and the panel in the native circuit sizing screen. A saved `fuse-type` favourite opens motor protection. |
| iPhone | The hosted pages, and the panel in the native circuit sizing screen from bundled files. The separate link is gone. |
| Windows | The same bundled pages. `PreviewPolicy.Folded` keeps `calc-fuse-type` working from links. |
| JavaFX | Retired. No change. |

Kept: the `/fuse-selector.html` address and its remembered inputs. Not checked: physical devices. The iPhone App Store branch packs `device-viewer.js` with its worksheets, and now also holds Pick a Receptacle and the harmonics and voltage tool, so all 75 listed tools pass its store check.

## EV charger and hot tub circuits (2026-12-25)

One page, `/home-circuits.html`, that works without a connection: web (cached offline), Android both editions (bundled), Windows (bundled). iPhone: bundled on the iOS release branch. Saved circuits use the synced `designReports` list. JavaFX unchanged. Not checked: physical devices.

## Splitter supply first (2026-12-27)

- Every load page shows the splitter supply conductors before the tap. With no supply fuse or breaker entered, they are worked out for that load alone, and the page says so. The 200 A starting value is gone; a remembered one is not carried over.
- **Add to the one-line drawing** puts the load on a splitter and works out the supply again for everything on it. The splitter panel lists supply conductors, main and loads before the taps, the drawing labels the supply wire, and the wire list includes it. A supply size the user entered is not changed.
- "Taps & Disconnects" is now "Splitter & Disconnects". The ID is still `calc-tap`, and searching "taps" still finds it.

Same bundled pages on web, Android (both editions), Windows (0.8.31) and iPhone. Not checked: physical devices.

## One place for each tap (2026-12-26)

The motor page (`calculators.html?section=s28`) goes from seven tabs to five: AC Motor, DC Motor, Several Motors, Compressor, Several Compressors.

| Before | Now |
| --- | --- |
| Splitter / Motor Taps tab | Part of the AC and DC tabs. The feeder can be entered by its amps, and the Table 27 duty choice moved with it. |
| Multiple Motors, no tap lengths | A tap length and wiring method for each motor. The splitter, main, feeder, and each tap and disconnect show beside it. |
| DC, no tap | Has one. It is not sent to the one-line, which is AC only. |
| Refrigeration Worksheet and Nameplate MCA/MOCP tabs | One Compressor tab with a tap. It shows the 50% and the 65% device. |
| Multiple Refrigeration, no taps | A tap length for each compressor. |
| Multiple welders, no taps | A tap length for each welder. |
| Taps & Disconnects asked for the load and the tap in two boxes | Sizes a tap first. Checking one that is already there is a section below. |

Pictures on these worksheets fill in as you type. Tab numbers 3 and 4 still work and open tabs 0 and 5. Kept but no longer linked: `/guided-calculators.html?tool=motor` and `?tool=refrig`, so their saved drafts can be opened. No tool ID changed. `calc-refrigeration` now opens the Compressor tab.

Same bundled pages on Android (both editions), Windows (0.8.30) and iPhone. Not checked: physical devices.

## Taps and disconnects in the load tools, splitters on the one-line (2026-12-26)

The splitter tool is no longer listed by itself. Each load page sizes its own tap and disconnect, and the one-line drawing puts loads together.

| App | What changes |
| --- | --- |
| Web | `splitter-link.js` adds a **Tap and disconnect** panel to the motor, motor tap, welder, transformer, heating, lighting and Section 14 tap pages. Groups of motors or welders go straight to the drawing. `one-line.html` has a Splitter, welders, continuous loads and tap protection. New `calc-lighting` in `advanced-calculations.html`. |
| Android, both editions | The same bundled pages. A saved `splitter-planner` favourite opens the one-line. |
| iPhone | The same pages. A saved `splitter-planner` favourite opens the one-line. |
| Windows | The same bundled pages. `PreviewPolicy.Folded` keeps `splitter-planner` and `guided-motor-tap` working from links while the launcher and search show the tool that replaced each one. 84 local routes. |
| JavaFX | Retired. No change. |

Kept: the `/splitter-planner.html` address, its saved splitters and drafts, and every tool ID (`splitter-planner` is an alias of `one-line`). The one-line lists a link to it under Drawings when there is something saved there, and the old page can send its splitter to the drawing.

A drawing with a splitter in it does not open in app versions older than this one. Not checked: physical devices.

## Splitters, taps and disconnects (2026-12-26)

One page, `/splitter-planner.html`, that works without a connection: web (cached offline), Android both editions (bundled), Windows (bundled). iPhone: bundled on the iOS release branch. Saved splitters use the synced `designReports` list. JavaFX unchanged. Not checked: physical devices.

## Lightning tracker (2026-12-25)

One page, `/lightning.html`. Web: page cached offline, pictures need a connection. Android both editions and Windows: page bundled, pictures need a connection. iPhone: page bundled in the App Store edition, pictures need a connection. Android and iPhone keep their own native stand-down timer, so the page hides its timer there (`?timer=app`). JavaFX unchanged.

## Six tools added to the iPhone App Store edition (2026-12-25)

| Tool | On the iPhone | Needs a connection |
|---|---|---|
| Drawing Takeoff | Bundled. Uses the camera or a picture | No |
| Count Symbols on a Plan | Bundled, with the PDF reader packed as `pdf-packed.js` | No |
| Lightning Tracker | Bundled. May read only the four federal and satellite map services | For the pictures |
| Code Updates & Bulletins | Bundled. The app fetches the list | For the list |
| Plan a Conduit Run | Bundled. The portal checks the account first and works out the route | Yes |
| Power System Analysis | The portal's cut-down page, as on Google Play | Yes |

These live on the iOS release branch. WebKit does not load script modules from files, so `prepare-ios-worksheets.py` packs PDF.js as text and the page opens it from memory. `WorksheetPortalBridge.swift` is the only way a bundled page reaches the portal, for two fixed addresses. `scripts/test-ios-worksheets-browser.cjs` opens the packed pages from files in WebKit and Chromium. Not checked: a physical iPhone.

## Catalog route parity gate (2026-12-25)

`node scripts/validate-cross-platform-catalog.cjs` now audits the generated catalog against the Windows route map, the Android native aliases, Play allowlist and packaged-resource list, and iOS's native aliases and route selector. The standard tool-navigation check invokes it. On a branch containing the App Store policy, `--ios-only --require-store` also checks the iOS allowlist and Xcode resources. Deliberate native alternatives are enumerated, not treated as proof of equal results. New catalog entries that are absent, silently redirected, or not approved for a store edition fail this gate.

At the main snapshot (73 canonical IDs): Android has 62 bundled destinations, 9 native adapters (including one online engineering adapter) and 2 special/online routes; Windows has 73 exact catalog paths; iOS main has 73 route mappings, not 73 installed offline tools. The separate iOS release branch includes the pending home-circuits tool (74 IDs). Its source policy/resource audit must pass on that branch before release.

This change aligns the Android heating and motor opening tabs, the iOS motor opening tab and the Android rules-preview assistant's circuit and transformer destinations with the shared calculators. Native calculators remain accessible from the existing tool finder. In the Android direct-download edition, links from local worksheets to other packaged worksheets now remain within the app and preserve their query/fragment; the existing local/portal storage boundaries still apply. Assistant words stored on one origin are not implicitly transferred to another.

Not covered by the route gate: formula equivalence for native adapters, live model availability, account entitlement and synchronization differences, network behavior, actual offline execution, visual accessibility on hardware and store versions. Retired JavaFX stays unchanged. No store publishing is implied.

## Fire alarm and security circuits (2026-12-26)

One page, `/fire-alarm.html`, that works without a connection: web (cached offline), Android both editions (bundled), Windows (bundled). iPhone App Store edition: bundled. JavaFX unchanged. Not checked: physical devices.

2026-12-30: four more jobs in the same files (`floors`, `cable`, `sprinkler`, `tamper`), so every app gets them with its next build. 2026-12-31: `mount`, `testing` and `legend` added the same way.

## Reading drawings from photos and PDFs (2026-12-26)

One-line and panel schedule reading, highlighted rooms and photo-first conduit planning. Web, Android both editions and Windows: bundled, except the conduit planner, which stays online. iPhone App Store edition: bundled, including a packed text reader. JavaFX unchanged. Not checked: physical devices. See `DRAWING_PHOTO_READING.md`.

## Calculation audit (2026-12-27)

One case file, `shared-calculation-cases.txt`, is run by the web engine, Kotlin and Swift: voltage drop, corrected ampacity, transformer current and fault current, circuit sizing, pull box and flat bar. The Windows app runs the web pages plus its own guided page, held by `guided-voltage-drop.test.cjs`. Neutral, fire pump, motor groups, transformer range and hotels are shared pages on every platform; iPhone gets them from the portal, so they appear there after the portal is deployed. The check status shows on the shared worksheets and tools, the Windows guided page and the native Android and iPhone calculators. `CheckStatus.kt` and `CheckStatus.swift` are written by `scripts/calculation-register.cjs`. The iPhone release branch bundles some of these pages; it must add `calculation-status.js` or the note stays blank. JavaFX unchanged. Not checked: physical devices.

## Complete Circuit (2026-12-27)

One page, `/complete-circuit.html`, that works without a connection: web (cached offline), Android both editions (bundled), Windows (bundled). iPhone App Store edition: bundled. JavaFX unchanged. Not checked: physical devices.

## Relay Ladder Trainer (2026-12-30)

One page, `/relay-trainer.html`, that works without a connection: web (cached offline), Android both editions (bundled), Windows (bundled). iPhone: listed on main; the App Store edition needs its four files packed on the release branch. Not checked: physical devices.

## Lighting control panels (2026-12-28)

One page, `/lighting-control.html`, and the same editor in the one-line drawing. Web (cached offline), Android both editions (bundled), Windows (bundled). iPhone: the App Store edition packs the panel page. Wiring practice (2026-12-30) adds `lighting-wiring.js`; it is listed on main, and the iPhone release branch must pack it when it next takes main. Not checked: physical devices.
