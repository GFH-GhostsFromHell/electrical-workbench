# CEC 2024 calculator verification register

Current per-calculator results: [CALCULATION_VERIFICATION_REGISTER.md](CALCULATION_VERIFICATION_REGISTER.md). The `philtech.ca` PDF cited below is not a recognized authorized copy, so entries resting on it alone are unverified.

Baseline: GitHub main at 4c182cc. The web calculator directory establishes the initial inventory. Native entry points and their calculation paths still require mapping. See the [numeric table register](CEC2024_TABLE_VERIFICATION_REGISTER.json) for table-specific evidence.

Unverified means source or execution evidence is incomplete. Partial means the specific path listed has evidence, with the remaining conditions recorded below. Arithmetic-only tests establish behavior for supplied inputs. No family has completed every CEC and Ontario check.

| Web calculator family | Status |
| --- | --- |
| Conductor ampacity and derating | Partial · correction arithmetic and Rule 4-006 temperature basis |
| Circuit sizing, ampacity & voltage drop | Partial · Rules 8-102 and 8-104 screens and entered segment limits |
| Busbar sizing and parallel straps | Partial · Rule 4-036 thin-bar screen, parallel assembly rating open |
| Neutral current / conductor sizing | Unverified |
| Grounding and bonding | Partial · Rule 10-616 input basis, Table 16 sizes open |
| Conduit fill | Unverified |
| Outlet and junction box fill | Unverified |
| Pull box dimensions | Unverified |
| Conduit supports and cable straps | Unverified |
| Tap conductors and splitter rules | Unverified |
| Motor protection and overload | Unverified |
| Multiple motor feeder | Unverified |
| Transformer sizing / protection | Unverified |
| Capacitors / power factor | Unverified |
| Starter, VFD and soft starter | Unverified |
| Service demand / occupancy | Partial · Ontario suite diversity and service margin screens |
| Refrigeration / HVAC compressors | Unverified |
| Electric heating / continuous load | Partial · continuous-load screen, heating calculation open |
| Fire pump feeder | Unverified |
| Fire-alarm power / EOL | Unverified |
| Welder duty cycle / feeder | Unverified |
| Class 1 / Class 2 circuits | Unverified |
| Patient care / isolated systems | Unverified |
| CEC sections and general reference | Unverified |
| Protection / relay calculations | Unverified |
| Low- and high-voltage burial depth | Partial · cover and entered Appendix D applicability boundaries |
| Conduit bend marks and calibration | Unverified |
| Strut rack cut lengths and materials | Arithmetic tested · structural design open |
| Industrial commissioning calculations | Repository validator passed · full code review open |

## Ontario baseline findings (superseded implementation details below)

The web apartment worksheet in ServiceCalculationService.apartment diversifies suite HVAC with other suite loads. The baseline also applied the 25% tier to every suite after the fifth. The suite-count tier correction caps the 25% tier at 15 suites and applies the 10% tier after suite 20. This is a partial correction to the shared web and Windows endpoint. Ontario's Rule 8-202(3) treats heating, air conditioning and EVSE separately and applies the 10% tier after 20 suites. The apartment endpoint has no dedicated EVSE input. It also accepts user-selected common-load multipliers that can produce a different result from the Ontario common-load treatment. See [ESA's published amendments, items 34–36](https://esasafe.com/assets/files/esasafe/pdf/amendments/2024/2024-Ontario-Amendments-Final.pdf).

Regression cases to add include identical suites at counts 5, 6, 20 and 21, heating-only and cooling-only loads, interlocked HVAC, dedicated EVSE with and without applicable energy management, common loads, and mixed suites sorted by demand. Verify base suite formulas against the licensed code. Verify native implementations independently.

Review Ontario Rules 8-106(10)–(11) and 8-500 wherever a service calculator handles managed loads. Review Ontario's Table 39 amendment for the applicable conductor sizing paths.

## Baseline and release status

The existing web JavaScript suite passed 26 tests covering navigation, burial depth and strut-rack calculations. Java, Android and iOS suites were not run. The suite-count correction has a Java regression covering counts 5, 6, 20, 21 and 22. The remaining apartment findings and the full application audit are open. No release builds were started.

## Apartment follow-up

Reviewed CSA C22.1:24 printed page 93 (viewer page 100), Rule 8-202, and the published Ontario replacement for Subrule 3. The shared endpoint now calculates the identical-suite diversity subtotal separately from heating, cooling, EVSE and common loads. The web and Windows forms accept total Section 62 heating demand and total EVSE demand. The interlock option assumes the entire suite heating and cooling loads are noncoincident. Independent checks remain for mixed suites, automatic Section 62 and Ontario energy-management calculations, and the other occupancy paths.

The Java boundary and component-load regressions passed in an isolated Java harness. The full Spring, JavaFX, Android and iOS builds remain pending. No release builds were started.

## Circuit voltage drop and continuous loading

Reviewed CSA C22.1:24 Rules 8-102 and 8-104, printed pages 90–91 (viewer pages 97–98). Rule 8-102 normally limits an individual feeder or branch to 3% and the full path to 5%. It specifies the current basis and exceptions, including the qualifying dwelling Table 68 and supervised industrial paths.

The circuit-review engines on web, Windows, Android and iOS apply the same single-segment resistance formula to a user-entered current and target. Web tests confirm the exact 3% boundary, an over-limit run, balanced three-phase arithmetic and reverse maximum length. All 28 web JavaScript tests passed. The engines do not check the full path or determine the rule's applicable current basis and exceptions. Rule 8-104 also distinguishes device continuous-operation markings and installation conditions beyond the two worksheet multipliers. These circuit compliance paths and native execution remain unverified.

## Conductor ampacity and terminations

Reviewed CSA C22.1:24 printed pages 78–79 (viewer pages 85–86), covering Rule 4-004(12)–(25), Rule 4-006, and Rule 4-008(1)–(5). The generic conductor review uses a user-entered Tables 1–4 termination-column ampacity and applies the entered correction factors. Added web regressions for the combined correction, exact adjusted ampacity boundary, and incompatible insulation. The JavaScript suite passed 30 tests.

The worksheet does not derive the Rule 4-006 defaults for unmarked equipment, evaluate the high-voltage manufacturer provision, or model the first 1.2 m and conductor-transition requirements. The audited generic path also does not select the applicable conditions for tray spacing, cable contact, mixed insulation, or the induced-current and entry conditions in Rule 4-008. The remaining Rule 4-004 clauses, Ontario differences, numerical table entries, standalone calculators and native execution remain open.

## Wiring-method additions

Reviewed CSA C22.1:24 printed pages 145–146 (viewer pages 152–153), including Rules 12-2104, 12-2200, 12-2202, 12-2204 and 12-2206. A targeted repository search found tray/wireway study content but no dedicated calculator in the platform tool directories. Ontario's published amendment item 37 changes Section 12 scope. The proposed tool still needs an applicability check for the selected installation and jurisdiction.

| Priority | Proposed change | Original visual | Regression cases |
| --- | --- | --- | --- |
| 1 | Add a separate wireway mode beside raceway fill. Track each compartment, actual insulated conductor area, conductor quantity and size, and the signal/control-only branch independently. | Dimensioned 2D cross-section with occupied area and per-compartment limit. | Exact fill boundary and just above, exact conductor-count boundary and one above, mixed power/control, and divided compartments with one overloaded. |
| 2 | Add a cable-tray layout worksheet. Check tray stacking, overhead obstructions, side access, and entered tray ratings. Record approved exception context before claiming an exception. | 2D section for field measurements. Optional rotatable 3D view for stacked trays, beams and side access. | Large-cable threshold, tray bank width threshold, short versus continuous obstruction, and absent manufacturer load/span data. |
| 3 | Add tray cable arrangement checks in the same worksheet. Track cable type, actual outside diameter, contact, separation and tray construction. Route to the applicable ampacity review after selecting those conditions. | Colour-coded cross-section with editable spacing. Highlight gaps that control the selected correction method. | Spacing boundaries, touching versus spaced cables, covered versus open tray, and mismatched cable or tray type. |

Release scope for these proposals remains unverified. Use original drawings and user-entered manufacturer dimensions. Keep citation metadata and synthetic boundary tests in the repository.

## Overhead construction and underground visualization

- **Ontario service mast worksheet.** Use the public Ontario amendments to Rules 6-112, 6-116 and 6-118 and verify applicability of Specification 28. Draw a dimensioned elevation showing the upper clamp, attachment, service head and span. Evaluate each guying trigger independently. With unknown weather-loaded tension and no other trigger, report insufficient information. Test equality and just above each trigger, plus missing tension and utility overrides.
- **Utility line planning.** Add a separate mode for pole stationing, span, line angle, phase spacing, crossings and guy geometry. Start with user-entered approved clearances, sag cases and attachment points. Show span elevations and a plan view for anchors and line angles. Keep pole, guy and anchor capacity, sag-tension and final compliance pending until the applicable CSA C22.3 No. 1 edition, utility construction standards, engineering inputs and loading cases are reviewed. CEC Part I service mast limits do not serve as distribution design limits.
- **High-voltage underground visualization.** Extend the existing burial depth worksheet's 2D section. Add a switchable 3D cutaway driven by the same dimensions and profile. Illustrate direct-buried cable, raceway and duct bank profiles, finished grade, cover to the applicable top surface, excavation bottom, and utility crossings where applicable. Use original artwork and cite the applicable source. The CEC viewer did not yield a verified underground figure comparison in this pass. Confirm Section 36, applicable CEC burial provisions, and CSA C22.3 No. 7 and utility requirements where the job falls under utility distribution before attaching compliance claims. Test that 2D and 3D report the same dimensions and update together when the surface or installation method changes.

### Overhead implementation checkpoint

The web worksheet applies the three Ontario Rule 6-118 service-mast triggers and reports an indeterminate result when weather-loaded tension is missing and neither known trigger is exceeded. The separate distribution worksheet calculates geometry from measured coordinates and dimensions. Manufacturer or utility criteria, sag, crossing clearance, and pole/anchor loading remain open. A fixed isometric burial schematic shares cover, bedding, and excavation outputs with the existing section. Installation-specific cutaways, rotation, and underground figure and rule verification remain open. The web JavaScript suite passed 32 tests including the new rule-boundary and geometry cases. Native packaging and releases remain pending.

### Termination torque and overhead plan

Added a searchable Appendix D torque worksheet that converts user-entered manufacturer or verified D6/D7 values. Manufacturer instructions take precedence. The worksheet contains no hard-coded D6/D7 rows. Automated row lookup and redistribution permission remain open. Added an overhead plan view driven by the same pole coordinates as the span and deflection outputs. The web JavaScript suite passed 34 tests. Native builds and releases remain pending.

### Underground appendix worksheet

The burial worksheet now identifies D8A–D11B from arrangement and material, screens basic applicability, and compares user-entered ampacity and load after source confirmation. Table 53 cover remains independent. Original section and adjustable-perspective cutaway share the selected arrangement and burial cover. These schematics describe arrangement families and do not reproduce or verify every Appendix D detail. Numeric ampacity rows and automatic lookup remain pending. No release builds were started.

### Power design worksheets

Added web screens for single-phase generator and ATS running ratings, bare flat busbars, and full-path voltage drop from a common voltage base. The generator guide leaves startup response, ATS fault ratings, and model-specific release conditions for verification against manufacturer documentation. The busbar worksheet uses the Rule 4-036 thin flat-bar screen and leaves parallel assembly ratings and Rule 12-2600 construction verification open. The voltage path checks the general limits using supplied segment percentages; current-basis selection, a circuit one-line and exception checks are pending.

Ontario service capacity and EV energy management, Rule 10-616 bonding, Rules 8-104 and 4-006 selection, and exact underground Appendix D layout applicability remain open. Native integration and releases remain pending.

### Ontario service capacity and voltage-drop follow-up

Added an input-based Ontario service margin screen with unmanaged demand, an entered EMS cap, and a separately confirmed exclusion under 8-106(11). The user confirms the demand and eligibility basis. Automatic load derivation and equipment eligibility remain open. The voltage-drop worksheet now shows cumulative results by segment. All 40 web JavaScript tests passed. Native execution and release builds remain open.

### Bonding and continuous-load worksheets

The web tool calculates the Rule 10-616 Table 16 lookup basis for system jumpers, service bonding, downstream bonding, and a single voltage-drop-upsized run. The downstream OCPD-based parallel path divides the device rating by the number of separate groups. Parallel voltage-drop-upsized runs still require source verification. The worksheet does not embed Table 16 sizes. A separate worksheet screens Rule 8-104(5) and (6) using entered corrected ampacity, device rating, continuous-operation marking, and the applicable single-conductor treatment. Automatic Rule 4-006 selection remains open. All 42 web tests passed.

### Mixed suites and termination temperature

The mixed-suite worksheet is now the "Suites differ" choice in Service demand (2026-12-26); the separate tool is removed. It ranks the supplied calculated suite demands before applying Ontario Rule 8-202(3) diversity and adds separately entered HVAC and EVSE demand and common load. Base suite demand and special-load eligibility still require independent verification. The termination worksheet identifies a marked or unambiguous default Rule 4-006 temperature basis. Conflicting markings, unmarked high-voltage equipment, and conductor transitions require separate review. The JavaScript suite passed 44 tests.

### One Service demand tool (2026-12-26)

`guided-calculators.html?tool=service` now runs the existing Rule 8-200, 8-202, 8-204, 8-206 and 8-210 worksheets from `offline-calculators.js` for the building picked. Those formulas did not change. The suite tiers moved there from `power-design.js` with the same factors: 100%, 65%, 40%, 25% and 10%. Affected platforms: web, Android, iPhone and Windows.

**Defect fixed:** in the six-load worksheet, the demand factors for loads 2 to 6 were hidden and started at 0, so those loads were left out of the total. The factors are now visible and start at 1.00, and a load with a factor of 0 is refused. The six-component worksheet in `advanced-calculations.html` had visible 0% starting values and got the same fix. Service demand results made before this date with more than one load should be checked again.

**Still open:** the hotel rule, 8-208, is not built in, so hotels use entered factors. The Code values behind the other rules keep the status recorded above. The retired JavaFX app was not changed.

### Generator ratings and underground depth

The generator worksheet compares startup kVA with an entered model-specific rating for the same transient limits. It compares ATS available fault current with the applicable withstand-and-closing rating only after the user confirms the voltage and upstream protection match. The underground worksheet checks the Table 53/site minimum and user-verified maximum for the selected Appendix D detail on the same measurement basis. Exact diagram selection, spacing and thermal validation remain manual. All 46 web JavaScript tests passed. The audit branch is configured to trigger Android, Windows, iOS and web verification builds on this change.


## Verification snapshot

Implementation commit: [e4d7425](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/e4d74254a36071655f977df9eb600f5f46a07611). The full web JavaScript suite passed 46 tests. After restoring the missing catalog action guides, 11 of 12 local validation scripts passed. Android usability still fails because its validator expects a Projects section picker absent in both the initial audit baseline and this snapshot.

| GitHub check on e4d7425 | Result | Evidence |
| --- | --- | --- |
| iOS build | Passed | [Run](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/46197982141) |
| Windows build | Passed | [Run](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/46197982190) |
| Burial-depth verification | Passed | [Run](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/46197982164) |
| Web build | Failed at catalog navigation validation. The catalog fix passed locally. | [Run](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/46197982151) |
| Android build | Failed at the accessibility/navigation validation step. | [Run](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/46197982145) |

| Added or expanded worksheet | Evidence | Still open |
| --- | --- | --- |
| Termination torque | Web unit conversion regression | Licensed D6/D7 row lookup |
| Generator and ATS | Web running, startup and fault-rating boundary regressions | Exact equipment model, site and compatibility evidence |
| Overhead layout | Web Rule 6-118 boundary and layout geometry regressions | Utility sag, crossing, structural, guy and anchor engineering |
| Underground D8–D11 | Web arrangement and entered depth boundary regressions | Exact Appendix D configurations, numeric rows and thermal conditions |
| Mixed suites in Service demand, and managed service | Demand ranking and margin regressions | Inputs derived from complete site data and applicable exceptions |

No production release is established by these runs. Numeric release evidence is maintained in the separate table register.

### Follow-up build evidence

On commit 2794f9e the [web build](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/46198639306), [navigation check](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/46198639324), and [iOS build](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/46198639336) passed. The [Android run](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/46198639462) still failed on the Projects label. The picker exists under the current label “Projects & Saved Work”; the earlier record incorrectly described it as absent. Updated the validator to match the current label. All 12 local validators and 46 JavaScript tests passed after the fix. This updates build evidence only. Numerical table verification and individual installation exceptions remain open.

The [Windows build on 2794f9e](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/46198639272) passed. The [Android build on 2f81738](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/46198825532) passed navigation validation and offline transformer and conductor tests, built the APK, and uploaded it as an artifact. Publishing steps were skipped. These results establish build verification across the four platforms on the audit branch.

**Outstanding source evidence.** Numeric row comparisons, Ontario and CEC exceptions, and exact utility and equipment applicability still require separate evidence. See the [numerical table register](CEC2024_TABLE_VERIFICATION_REGISTER.json). Build results do not change any of its row statuses.

### Voltage-drop segment calculation

The full-path web worksheet calculates a resistance-only drop from each segment's one-way length, supplied current and conductor resistance. The screen assumes a common system voltage and configuration along the path. Source-current selection, reactance, mixed voltage bases, and Rule 8-102 exceptions still require review. All 47 web JavaScript tests and the navigation validator passed.

### Voltage-drop current basis and impedance

Each web path segment can now use connected current, the applicable calculated demand, or 80% of an entered protective device rating for the general unknown-load case. The user selects which provision applies. Optional entered reactance and lagging power factor support an approximate impedance calculation. The worksheet still assumes a common voltage and circuit configuration. Exceptions and conductor data remain separate verification items. All 49 web JavaScript tests and the navigation validator passed.

### Latest build evidence and outstanding verification

GitHub builds on 8ff13f0 passed for [web](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/46200123433), [Android](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/46200123472), [iOS](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/46200123459), and [Windows](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/46200123507). All 12 local validators and 49 web tests passed on that implementation.

CEC Appendix B guidance for Rule 10-616(4) confirms that the voltage-drop-upsized parallel case uses the ampacity of each set in Table 16 column 2. The worksheet now accepts one-set ampacity for equal sets, independently of the column 1 protective-device division. The final conductor selection and size cap still require review. [CEC Appendix B reference](https://philtech.ca/procedure/CEC%202024.pdf).

Outstanding source checks include the eight tracked numeric datasets (Tables 1–4, 5A, 5C, 13 and 29, currently zero approved rows), Table 16 selections, Table 68 and other voltage-drop exceptions, exact D8–D11 arrangement and thermal conditions, and site-specific manufacturer and utility limits. Build checks do not establish native end-to-end calculator parity.

### Dwelling voltage-drop exception

Reviewed OESC Rule 8-102(3) guidance in [ESA Bulletin 8-6-5](https://esasafe.com/assets/files/esasafe/pdf/Electrical_Safety_Products/Bulletins/08-06-5.pdf). Added a web length comparison for qualifying dwelling circuits with a user-verified Table 68 limit and measurement origin. Exact numeric rows, mixed-size cases and automated application of the bulletin's short service-run provision remain open. All 50 web tests and navigation validation passed.


## Independent assessment scope

Candidate implementation: [9c0449e](https://github.com/GFH-GhostsFromHell/electrical-workbench/commit/9c0449e0dc3e351926ff86bc8af3073f541945a0). Status: **No certification or independent assessment statement issued.** Current evidence supports partial CEC/OESC verification. See the [numeric table register](CEC2024_TABLE_VERIFICATION_REGISTER.json) for the unapproved table inventory.

**Requested determination from an assessment body:** whether a standalone electrical design calculator is within an available assessment or certification program. If so, identify the applicable assessment standard, accredited scope, required evidence, and allowable claims. If only an independent engineering assessment is available, obtain its written scope, findings and limitations for a versioned assessment report. ESA describes [Plan Review](https://esasafe.com/electrical-plan-review/) as review of a particular installation and describes [approval marks](https://esasafe.com/electrical-products/recognized-certification-marks/) for equipment and products.

| Work item | Required evidence | Status |
| --- | --- | --- |
| Numerical source data | Match every shipped row to edition, table, conditions, amendments and test vector. Keep data publication permission distinct from verification. | Open |
| Rule coverage | Trace each shipped calculation to formulas, source clauses, conditions, exceptions, unsupported inputs, and regression cases. | Partial; see workflow entries above |
| Cross-platform execution | Record calculator results for a common case set on Android, iOS, Windows and web, with platform artifact and commit identifiers. | Build evidence available; full behavioral parity open |
| Product-specific calculations | Obtain the exact generator, ATS and busbar assembly ratings and utility design inputs wherever needed for a supported decision. | Site and model dependent |
| External sign-off | Written assessor determination and, if applicable, assessment report or certificate identifying the product version, assessment scope, exclusions and claims permitted. | Awaiting an assessor |


### Licensed Table 13 comparison

Reviewed CSA C22.1:24 Table 13 on printed page 460 (viewer page 467) and compared the permitted device-setting sequence against the hard-coded OCPD lists in the portal Java calculators, web worksheets, and Windows guided/integrated worksheets. The common prefix through 800 A matches the table's permitted-setting sequence. The application lists continue above 800 A, where Table 13 supplies no row. Those larger ratings require independent authority for any use presented as Table 13. The table maps conductor ampacity bands to permitted settings under its applicability rules. A list of matching settings by itself does not establish correct boundary or exception handling. Android and iOS lists and individual call sites remain open. No protected table rows were added to the repository and the production dataset approval count is unchanged.


### Linked distribution planning preview (2026-12-21)

An isolated synthetic browser prototype in [prototypes/distribution-designer](../prototypes/distribution-designer/README.md) compares a reviewed aggregate demand, direct feeder versus transformer-fed panel, nominal equipment capacity and explicit branch breaker rating bounds. **Arithmetic only; no new approved CEC/OESC calculation path or numeric table row.** Nine Node tests passed locally, including 36 kVA demand + 25% reserve = 45 kVA; 600/208 V rated currents 43.3 A and 124.9 A; 125% reference 54.1 A and 156.1 A; missing bounds yield no breaker rating; no circuit count inferred from demand. Browser CI is pending; local Chrome binary unavailable. No production routes or native integration. Verify adopted Ontario Section 8 and Section 26 (especially 26-254/256/258) protection, conductors, device loading, separately derived bonding, bus rating, available fault current, compatibility and manufacturer-specific data before any field selection. Generic sample arrays are not Table 13 or an approved catalogue. Existing demand and transformer engine status and numeric table approval counts are unchanged.

### Powerline and utility tools (2026-12-24)

Conductor weight, sag and tension, pole and guy, transformer taps, transformer connections and service voltage apply general physics and circuit theory. **No CEC, OESC or CSA C22.3 rule or table is used, and no compliance result is given.** Formulas, assumptions, conductor data status and tests are in [UTILITY_DISTRIBUTION_ROADMAP.md](UTILITY_DISTRIBUTION_ROADMAP.md). Status: arithmetic tested, independent field and engineering review outstanding. Platforms: see [CROSS_PLATFORM_PARITY.md](CROSS_PLATFORM_PARITY.md).
## 2026-12-22 meter and panel scheduling preview
- PR #77: short-interval energy via verified Wh/revolution or impulses/kWh; W/VA conversion and ideal balanced split/three-phase current. Does not establish maximum demand, line imbalance, equipment capability or CEC compliance. No live measurements or new Code-table values verified.
- Visual conventional split-phase panel slot/leg mapping and connected load magnitude arithmetic; verified label required for tandem positions. Unknown connected inputs remain incomplete; neutral estimate restricted to unity-PF assumptions. Code demand and equipment compatibility require independent review. Regression fixtures do not prove OESC compliance.

Added branch circuits and transformer sizing to the one-line drawing (`one-line-panels.js`). Rule 8-104, 8-200(3), 8-300 and 8-304 use was compared with published summaries by IAEI, Electro-Federation Canada and Manitoba Hydro, not with the licensed Code text, so it stays unverified. Details are in `ONE_LINE_DRAWING.md`.

Added user-entered correction factors, feeder raceway sizes, fault rating suggestions, motor starting and a material list to the one-line drawing (`one-line-takeoff.js`). Raceway sizes reuse the conduit fill tool's areas and limits and carry its verification status. Tables 5A, 5C and 16 are not included; correction factors and bond sizes are user entries. All of it stays unverified planning help.

### Grounding, bonding and substation grounding (2026-12-25)

`grounding-bonding.html` replaces the single area comparison as the main grounding tool in every app. The old comparison stays at `/guided-calculators.html?tool=ground`.

| Task | Basis | Status |
| --- | --- | --- |
| Service grounding conductor | Rule 10-114, No. 6 AWG copper or No. 4 AWG aluminum | From secondary sources that quote the rule. Check against a licensed copy |
| Bonding conductor and jumpers | Rule 10-616 current only. Table 16 sizes are entered by the user and never stored | Same arithmetic as the existing bonding worksheet, enforced by a unit test |
| Transformer jumper, second building | Secondary or feeder protective device | Basis needs a licensed-copy check for layouts where the first device is not at the transformer |
| Rods and plates | Rule 10-102; Ontario ESA Bulletin 10-17 for rock and shallow plates | Bulletin read directly. Rule text from secondary sources |
| Rod resistance | Dwight, uniform soil, rods in a line | Tested against Dwight's two-rod series |
| Ground grid | IEEE Std 80-2013 with Sverak resistance | Tested against the guide's published sample grids, with and without rods, within 0.4% |
| Conductor heating | IEEE Std 80 copper equation | Tested against published constants |
| Grid voltage rise | Rule 36-304, 5000 V | From secondary sources |
| Table 51 and Table 52 | Not stored. Table 52 limits can be entered; Table 51 is named only | User must look these up |
| Rods around equipment | Rule 36-302 | From secondary sources |
| Station equipment | Rule 36-308 smallest conductors | From secondary sources, some written for older editions. Licensed-copy check needed |
| Switch handle and mat | Rule 36-310 | Three independent sources agree |
| Fence and gates | Rule 36-312 | Two independent sources agree on 1 m, 12 m and No. 2/0 AWG |

Limits: a rectangular grid in uniform soil with rods on the edge. No two-layer soil, irregular shapes, transferred voltage, split-factor study or fence touch voltage. The page names designs that fall outside the formula's range. It is not an engineer's design and says so.

### Fuse and breaker type (2026-12-25)

`fuse-selector.html` picks a class or type for a size already worked out. No size, table or existing formula changed. **Unverified:** rules come from published guides, some for the 2012 and 2018 editions. Open points, mainly the 85% limit for Class C and any Ontario amendment, are in [FUSE_BREAKER_TYPE.md](FUSE_BREAKER_TYPE.md).

2026-12-26: the type and picture now show inside each sizing tool (`device-viewer.js`) instead of on a page of their own. It reads each tool's reported size. No size, factor or formula changed. Two added choices, both app decisions and **unverified**: time-delay fuses only for compressors and motor feeders.

### Calculation unit and limit corrections (2026-12-25)

Corrected guided voltage drop units, the fire alarm wire default, the transformer fuse limit, tap checks, power-factor capacitor protection and the simple motor feeder rounding. Arithmetic is tested. Rules 14-100, 26-210, 26-250 and 28-204 were compared with published guidance and course worksheets, not the licensed Code, so their family status stays Unverified. Open questions are in [CALCULATION_ENGINE_AUDIT.md](CALCULATION_ENGINE_AUDIT.md).

### Course answer keys (2026-12-25)

The owner, a licensed electrician, supplied course answer keys and calculation sheets and confirmed the typed ones as verified solutions. Handwritten pages were recalculated first and only answers that held up are used. The numbers are regression cases in `course-worksheets.json` and `course-worksheet-sizing.test.cjs`. This is owner evidence for the arithmetic and rounding, not a check against the licensed 2024 Code; several keys use older rule numbers. Family status is unchanged. Results changed for the detailed motor feeder, disconnect sizes, tap basis, 80%-rated service size, school and hospital heating, and deep devices in a box.

### Count symbols on a plan (2026-12-25)

`plan-takeoff.html` counts symbols by example and estimates BX or EMT for runs. It makes no Code decision. Strap spacing (1.5 m; 0.3 m from a box for BX, 1 m for EMT) is the same as `cableStrapRule` and `conduitSupportRule` in `calculators.html`, enforced by a unit test, and carries their verification status. Box heights, slack, waste, wires and devices on a run are editable starting values with no Code basis. Conduit fill, bends, boxes, loading and voltage drop are not checked. Details are in `PLAN_SYMBOL_COUNT.md`.

The Route tab of `plan-takeoff.html` estimates routes and parts. It makes no Code decision. EMT support spacing equals `conduitSupportRule`, enforced by a unit test, and carries its verification status. Conduit fill uses `one-line-takeoff.js`. Clearance, fire alarm separation, bends between pull boxes, tray span, rod length and conduit centres are editable starting values with **no verified Code or maker basis**. Status: unverified. See `PLAN_ROUTES.md`. Teck cable bends start at 7 times the outside diameter from maker practice, and cable diameters are nominal values from one maker's sheet; both can be changed and neither is a verified Code value. The lowest height a route may drop to is an entered value, not a Code headroom.

### Transformer from connected loads (2026-12-25)

`transformer-loads.html` adds entered loads, applies the entered demand percentage, 125% to loads marked continuous, and the entered spare, then picks the next size from a list of common ratings. Moved from the Windows design desk with no change to the arithmetic, tested against six recorded answers. The 125% factor and the size list are planning choices, not a quoted rule. Confirm both against a licensed code book and the manufacturer. It does not size protection or conductors.

### Office lighting backbone and junction box planner (2026-12-31)

Status: arithmetic and synthetic geometry only, unverified for Code/design compliance. `lighting-control-math.js` extends the same fixed LED loading screen with whole-JB grouping, optional box count per branch and separate row banks. No electrical factors or tables were added. The calculation engine module calls that exact function, with its own typed inputs and verification status. The dimensions and takeoff are synthetic plan-view centreline estimates; no site-specific or customer plan data, no actual conductor count/fill, no box size, no bonding or voltage-drop design, no emergency or lighting control verification. New circuits only; existing breaker capacity must be checked independently. Three per side is a user-defined installation preference. Verify driver/equipment markings, all applicable CEC and Ontario amendments, separate fire/emergency/control requirements, and actual routes. [ESA 2024 edition information](https://esasafe.com/role/oesc/) (accessed 2026-12-31) confirms jurisdiction/edition, not branch-rule validation. [Worked design and limits](LIGHTING_CONTROL_PANELS.md#office-example-emt-backbone-and-distribution-junction-boxes).

### Fixed LED branch layout and circuit planning (2026-12-31)

Status: Arithmetic-tested planning estimate; code compliance unverified. `lighting-control.html#branch` uses manufacturer maximum input amps or an explicitly marked watts/PF estimate; applies a conservative 80% continuous-duty limit, the selected 15/20 A breaker and optional manufacturer driver count. References: CEC 2024 Rules 8-104, 8-304, 30-104, 8-102 and Section 46; ESA bulletin 08-03-16; [manufacturer source, implementation and worked examples](LIGHTING_CONTROL_PANELS.md#layout--circuits-fixed-led-shop-luminaires). Confirm exact licensed adopted code and Ontario amendments before field use. No conductor size, drop, inrush (unless an applicable count limit is entered), phase balancing, photometrics, emergency system, outlet classification, or control capacity approval. Tests cover 24-fixture examples, exact boundary/loading, missing/invalid input, grouping and fixture count. Shared page assets: web, Android, Windows and iOS source; release and device verification pending.

### Layout-to-control schedule (2026-12-31)

Status: arithmetic and planning handoff only; unverified for electrical and energy-code compliance. Control zones do not change the existing circuit load. Relay drafts use the existing panel engine and its existing equipment limits with explicit upstream supply choice, provisional circuit numbers, source basis and fixture count. No new ratings, code factors or tables. Local, 0–10 V and DALI schedules are conceptual; no remote DC driver conversion. Additional switched conductors/control wiring, inrush, actual equipment and installation requirements, emergency lighting and Ontario SB-10 applicability require review. [Lighting control integration and exact scope](LIGHTING_CONTROL_PANELS.md#connect-layout--circuits-to-lighting-controls-2026-12-31).

### Lighting control panels (2026-12-28)

Status: Unverified. `lighting-control.html` adds amps by circuit and phase, flags a continuous circuit over 80% of its breaker (Rule 8-104) and uses the existing standard-size list for a feeder. Relay, transformer, wire-length and DALI limits are makers' values, not Code values. Sources and open points: [LIGHTING_CONTROL_PANELS.md](LIGHTING_CONTROL_PANELS.md). Not compared with the licensed Code. Office branch-layout follow-up transfers checked fixture counts and explicitly accepted ordinary line-to-neutral circuit designs into Panel Designer using the existing calculation engines. Tests cover invalid review keys, panel supply compatibility, atomic space refusal, retained fixture loads and unknown wire lengths. No full conductor/conduit/box, control or emergency verification is added; status remains Unverified.

### Relay Ladder Trainer (2026-12-30)

No Code values and no sizing. `relay-trainer.html` works out contacts, relays and one timer. Each circuit’s written operation is a test. [RELAY_TRAINER.md](RELAY_TRAINER.md).

### EV charger and hot tub circuits (2026-12-25)

`home-circuits.html` adds no table. Service demand uses the existing `service/residential` path, burial cover the existing Table 53 screen, and wire the existing 75 °C planning values. New logic: the breaker (125% of the charging current, 50 A for a 50 A receptacle, or the tub's nameplate), a 3% voltage-drop budget shared over two runs, the utility-peak method, and placement checks.

Checked against ESA Bulletin 8-3-16: its 140 m² house with a 32 A charger (26,055 W, 108.6 A) and its utility peak (9.99 kWh gives 52.04 A) are test cases. Placement comes from Bulletins 68-7-16 and 86-1-7. The hot tub ring in Rule 68-058 comes from published guidance and an Alberta interpretation that quotes the 2024 Code.

**Unverified:** not compared with the licensed Code. Open points: whether Rule 8-104 treats a tub as continuous (the tool flags a load over 80%), when a ring is not needed, Rule 14-104 for 60 °C terminals, and Table 61 separation. The whole tub is counted at 100%, which is at or above the Rule 8-200 heater requirement.

### Splitters, taps and disconnects (2026-12-26)

`splitter-planner.html` puts motors, welders, transformers and other loads on one feeder. It adds no table: equipment sizes come from the existing `motor`, `multi-motor-detailed`, `transformer` and `welder-worksheet` routes, and wire from the 75 °C planning values. New logic: adding the groups together, the largest main for a mix, disconnect switch sizes, and choosing the tap path.

Tap paths: 3 m (Rule 14-100(b), or 28-110(2)(a) for motors, which needs metal), one-third and 7.5 m (14-100(c) or 28-110(2)(b)), or full size. Course answers are test cases: motor taps of 52.5, 37.5 and 85 A, the 140 A one-third tap, the 208.75 A motor feeder, the 81.95 A welder feeder and the 70 A welder device.

**Unverified:** compared with published guidance and course worksheets, not the licensed Code. Open points: the 3 m path uses the switch rating, not the fuse size, which may be stricter than needed; the main for a mix of motors, welders and other loads; resistance welders are added at 100% because no group factor was confirmed; Rule 26-256 for transformer groups. A tap run straight to a transformer (14-100(f)) is not checked, because the sources disagree on its length limit.

## Fire alarm and security circuits (2026-12-26)

Status: Unverified. `fire-alarm.html` replaces the catalogue link to the guided fire alarm worksheet. Arithmetic is tested against hand-worked answers. Rule 32-200 and Building Code Article 3.2.7.8 were read in published guides, not the licensed text. Sources and gaps: [FIRE_ALARM_TOOL.md](FIRE_ALARM_TOOL.md).

2026-12-30: added isolators over four floors, loop cable, sprinkler switches and a cover switch. Arithmetic and circuit behaviour are tested. Limits are entered by the user; the starting ones are examples. No ULC requirement is stated or checked. Status stays Unverified.

2026-12-31: added mounting heights. It compares a measurement with a rule the person enters, and holds no required height itself.

2026-12-31: added Ontario Fire Code testing and records. The quoted words match e-Laws. The plain-language steps have not been reviewed by a fire official or a qualified fire alarm technician.

### Taps and disconnects in the load tools, and lighting circuits (2026-12-26)

No new Code value or table. `splitter-planner.js` `one()` uses the same equipment sizes and tap paths as the group; `one-line-engine.js` calls the same functions, and a test compares both over 400 mixes. A small feeder with no motor or welder on it is now also held to its Rule 14-104(2) breaker limit, so a 10 AWG feeder is not offered behind a 35 A main.

`lighting()` shares whole lights over circuits kept to 80% of the breaker (the Rule 8-104 practice the panel schedule already uses), then takes the busiest phase for the feeder. It does not decide the largest branch breaker allowed for a lampholder; the page sends the user to Section 30.

**Unverified:** as for the splitter entry above, compared with published guidance and course worksheets, not the licensed Code.

### Taps on DC motors, compressors and groups (2026-12-26)

No new Code value or table. DC motors use the 150% device limit the DC worksheet already used. A compressor is sized as a motor: wire at 125% of RLA or the marked MCA, device at 50% (65% if it will not start) of locked-rotor current or the marked MOCP, and the same Rule 28-110(2) tap paths. Groups use the existing `splitter-planner.js` `calculate()`. A non-continuous motor's wire uses the Table 27 factor the group and tap worksheets already used.

**Unverified:** applying Rule 28-110(2) to refrigerant motor-compressors and DC motors, and the 115% disconnect minimum for a unit with a marked MCA, were not checked against the licensed Code.

### Splitter supply shown first (2026-12-27)

No new Code value or rule. A single load uses the same `calculate()` a group uses. Because one-third taps and non-motor taps of 3 m or less can grow with the supply, a tap sized for one load alone carries a Check until the supply is entered. **Unverified**, as for the entries above.

## Pick a Receptacle (2026-12-26)

Status: Unverified. Rules 24-108, 26-702, 26-704, 26-706, 26-708 and 26-658 are summarized from published guidance, and slot shapes from manufacturer charts. Sources and open points are in `docs/RECEPTACLE_SELECTOR.md`.

Added harmonics, high current and low voltage troubleshooting (`power-quality.html`, 2026-12-25). Rule 8-102 is shown as a 3 % and 5 % guide only. IEEE 519-2022, NEMA MG 1 and CSA C235 figures come from published reproductions, not the standards. Sources and open points are in `POWER_QUALITY_TOOL.md`. Status: arithmetic tested, unverified planning help.

## Panel and branch circuit designer (2026-12-27)

`one-line-branch.js`, `one-line-panels.js` and `one-line-rules.js`. No Code table or value was added. Breaker and wire sizes still come from the branch circuit worksheet above and keep its status.

| Path | Basis | Evidence |
| --- | --- | --- |
| Shared neutral current | Vector sum at each phase angle and power factor; third harmonic summed at three times the angle | Hand-worked cases, and the three-phase formula over a grid of loads |
| Voltage drop by length | Hot and neutral followed separately, only the load past each length. Wire resistance as in the one-line (K = 12.9 and 21.2) | Two-branch case worked by hand |
| Open neutral voltages | Loads as fixed impedances | 12 A and 4 A on 120/240 V gives 60 V and 180 V |
| Main breaker and bus with downstream equipment (#219) | Busiest-phase current of the one-line at the panel, compared with the entered main and bus. Continuous part ÷ 0.8 plus the rest for the 80% check | 60 A + 130 A = 190 A on a 100 A main, three-phase and 120/240 V; limits at 189, 190, 225 and 250 A. Arithmetic only: Rule 8-104 is still **unverified** against the licensed Code |
| Rule 14-010(b), 14-302, 14-600, 4-004, 4-018, 4-022(3), 4-030(4) checks | Published quotations and summaries, listed per rule in `one-line-rules.js` | **Unverified** against the licensed Code and the Ontario amendments |

**Open:** whether the 14-010(b) exception covers a mix of lights and receptacles on one shared neutral (the tool allows it); neutral demand under 4-018(2); how non-linear load is judged for 4-004 (the tool only says to count the neutral). Bond sizes are not given: Table 16 is not stored.

### Feeders between panels and the panel schedule (2026-12-27)

No Code table or value was added. `one-line-engine.js` and `one-line-schedule.js`.

| Path | Basis | Evidence |
| --- | --- | --- |
| Load below a feeder, by phase | Single-phase load placed on the phases its breaker lands on, then the existing vector sum | Two-leg and one-leg cases worked by hand |
| Voltage drop on a two-pole or one-pole feeder | Out and back at the feeder's own voltage | Hand-worked at 208, 120 (wye) and 120 V (split); quick estimate and load flow agree |
| Fault at a panel on fewer poles | Line to line = three-phase × √3 / 2. One phase of a wye = three-phase value. One leg of 120/240 V = 1.5 × line to line | Arithmetic tested. The last two are planning values on the high side, not a line-to-ground study |
| Main breaker and bus with downstream equipment  | Busiest-phase current of the one-line at the panel, compared with the entered main and bus. Continuous part ÷ 0.8 plus the rest for the 80% check | 60 A + 130 A = 190 A on a 100 A main, three-phase and 120/240 V; limits at 189, 190, 225 and 250 A. Arithmetic only: Rule 8-104 is still **unverified** against the licensed Code |
| Neutral with downstream panels | Neutral currents added as amps, so never low | 60 A + 60 A = 120 A against 100 and 125 A ratings |
| Rule 14-606 check | Breaker ahead against bus rating; through a transformer, by the voltage ratio | **Unverified.** Compared with a Manitoba inspection notice and IAEI Magazine, not the licensed Code. The exception for panels that mostly feed motors or feeders is not applied |
| Rule 2-100 note | Marks circuits with no clear description | **Unverified.** Compared with Electrical Business Magazine and ESA. The app says this rule alone does not set everything a schedule needs |
| Rule 32-200 check | No switch ahead of a smoke alarm | As for the fire alarm tool above |

**Open:** feeder demand factors are not applied; loads below a feeder are added in full. Smoke alarm and control unit loads (0.1 A and 2 A) are planning values the user can change.

### Complete Circuit (2026-12-27)

`complete-circuit.html` adds no Code value, factor or table. `calc-modules.js` calls the motor, motor feeder, transformer, wire, circuit voltage-drop and one-line calculations. 468 combinations are compared with those calculators, and three circuits are worked by hand. The load job adds 864 combinations against the splitter and conduit fill code. New choices, all **unverified**: the feeder device is the lower of the motor feeder and transformer secondary limits, the feeder wire also meets the transformer secondary conductor minimum, and the transformer is sized from the feeder ampacity. Full-voltage starting and continuous duty only. No family status changes.

### Complete Circuit status correction (2026-12-27)

A load job with an invalid entered interrupting rating and no entered available fault current could finish every applicable step, report `status: error`, yet return `complete: true`. The page uses `complete` to enable Copy. The shared engine now requires both zero job validation errors and completion of all applicable steps. The regression covers negative, zero, over-range and non-numeric ratings, skipped fault calculation, valid correction and preservation of `codeComplianceVerified: false`. The existing 14 engine tests passed on the fetched main snapshot; the new test failed before the fix and all 15 passed after it. No electrical formula, factor, lookup, code-compliance classification or entitlement changed. Web, Android and Windows use the shared engine; iOS packaging branches need the same fix when integrated. Full native CI and device testing are pending.

## Industrial system, 2026-12-28

Motor, motor feeder, transformer, raceway growth, voltage drop and fault paths have hand-worked regression evidence on one system. Their Code status does not change, because the licensed 2024 text was not available. Corrections and open items: [INDUSTRIAL_SIZING_AUDIT.md](INDUSTRIAL_SIZING_AUDIT.md).

### Transformer installation steps (2026-12-31)

`transformer-install.html` adds no Code value to a calculation: sizes come from `transformerProtection`. **Unverified:** the steps cite Rules 2-308, 2-312, 10-114, 10-212, 10-616, 14-606, 26-004, 26-246, 26-248, 26-254 and 26-256 from ESA, Technical Safety BC, IAEI and maker documents, not the licensed Code. The 150 mm and 300 mm clearances under Rule 26-246 match a maker guide but were not read in the Code. Open points: [TRANSFORMER_INSTALLATION.md](TRANSFORMER_INSTALLATION.md).

### Standby generator planner (2027-01-01)

`generator-install.html` adds load arithmetic only: nameplate amps, spare, and one motor starting while the rest runs. It is tested against hand-worked answers and against `standby()` in `power-design.js`, which did not change. **Unverified:** it cites Rules 2-010, 2-024, 2-308, 2-328, 8-104, 10-210, 10-212, 10-214, 12-012, 14-612, 28-902, 28-904, 28-906 and Section 46 from ESA, TSSA and trade articles, not the licensed Code. Clearances are maker examples that the person replaces, except the gas vent distance, which is ESA's. Open points: [GENERATOR_INSTALLATION.md](GENERATOR_INSTALLATION.md).

### Standby power on the one-line (2027-01-01)

Load, hardest start and every pass or fail are tested against hand-worked values and against the generator planner. No existing one-line formula changed. Rule meanings (14-612, 28-902, 28-904, 28-906, 8-104, 10-210, 10-212, 10-214, 2-010, Section 46) stay **unverified** until compared with the licensed Code.

## One-line wire sizes past switches and transfer switches (2027-01-01)
No Code table or value was added. `one-line-engine.js` and `one-line-standby.js`. Ampacity and raceway areas keep their unverified status.

| Item | Basis | Worked check | Status |
| --- | --- | --- | --- |
| Feeder wire suits the breaker ahead of it, past a switch, meter base or transfer switch | Rule 14-104, as already used for a breaker directly ahead | 200 A main, 80 A load: 3/0 copper, was No. 4 | **Unverified** against the licensed Code |
| Supply wire suits the first breaker it runs to | The wire has no protection of its own ahead of it | 200 A main: 3/0 copper | **Unverified.** Utility and ESA service rules may ask for more |
| Supply wire to a switch or meter base with several breakers carries them added together (2027-01-02) | Nothing limits the wire to one of them | Two 200 A mains: 400 A | **Unverified.** On the safe side: the Code may allow the calculated load |
| Generator wire carries the nameplate current | Rule 28-904 as summarized in GENERATOR_INSTALLATION.md. The 115% case is not applied | 36 kVA at 240 V: 150 A | **Unverified** |
