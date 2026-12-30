# AI Assist in the calculators

Inputs inside a closed `<details>` are skipped, unless it has `data-assist`. Then AI Assist can use them, and opens the fold when it fills one.

One helper, the same in every calculator: `ai-assist.js` (panel), `ai-assist-engine.js` (language, no page code), `ai-assist-workflows.js` (connected calculations, no page code) and `ai-assist-tools.js` (tool list made by `scripts/generate-tool-directory.cjs`).

A result that looks wrong can be reported to the developers from the panel. See [Calculation tickets](CALCULATION_TICKETS.md).

## Connected calculations
`ai-assist-workflows.js` holds one table of links. Each says which reported value goes in which input of the next calculator, what the person still has to enter, and what to watch for. **To add a link, add a row there.** Do not write another pair of handoff functions; the three older ones stay because they check more than a row can.

| Job | Steps |
| --- | --- |
| Transformer | Size → primary and secondary protection → conductors and voltage drop → bonding basis → whole-path voltage drop → single-line |
| Motor | Overload and branch protection → conductors → starter or drive → motor feeder → single-line |
| Panel | Demand → schedule and phase balance → feeder conductors, breaker and voltage drop → bonding basis → whole-path drop → single-line |
| Drawing takeoff | Checked devices and planned runs → panel circuits → feeder → material and quote |
| Circuit | Conductors → bonding basis → whole-path drop → panel schedule (120 V one-pole, 240 V two-pole) → single-line |

Rules it keeps:
1. **Values come from the calculator.** A result is read as data (`EWBResults.last`, or the page's own `…Draft` function), never from displayed text, and is refused once any input changes. The only arithmetic in the file is Ω/km from the K factor and area, and comparisons with P = V × I.
2. **Two agreements.** The person sees the values and what is missing before leaving, and again beside the current inputs before anything is filled. Undo is refused if they typed since.
3. **No example numbers.** Circuit sizing and the motor starter page open on an example. Accepting carried values there clears every other input and turns on the page's review box. The motor feeder's example motors are cleared.
4. **No wrong checks.** A motor branch device is not put in the circuit page's breaker check, which is for general circuits. A standard size above the worksheet's own limit is not carried. A count of receptacles never becomes a load.
5. **What is kept:** numbers and fixed choices, in this tab (`sessionStorage`), for up to 2 hours, for one job. No names, notes or project details. A stored trail with anything else in it is ignored. **Start a new job** clears it.
6. **A tick in the step list means carried**, not checked or approved. Every step can be opened, skipped or used alone.

**Review inputs & results** also explains the main numbers in plain words and lists what does not add up, such as a wire below the ampacity an earlier step asked for, a voltage that matches neither winding, or a motor current too low for its horsepower.

**Single-line drawing** adds one motor, load, panel or transformer with no wires, after the person ticks that they checked it. The drawing asks again. **Save to a project** opens the page's existing save form after the same tick, so there is one kind of project record.

**CEC 2024 references** come in two lists: rules whose text the verification register records as read for this app, and places to look that the app has not checked. A test keeps the first list equal to the register. If ChatGPT names a rule or table that is not on the tool's list, the panel says so by number.

## What it does
1. Reads the inputs, units, limits and results on the open page (`EWBAssistPage.context()`).
2. Turns ordinary words into proposed inputs, with unit conversion: "75 kVA from 600 V, feeding 120/208 V", "make the feeder aluminum", "increase the load by 10%".
3. Asks when a value fits more than one input. Lists what it could not place, what is already set and what is still blank.
4. Changes nothing until the person presses **Fill in**. The proposal is bound to the displayed calculator mode, inputs, bounds, choices and results. If the page changes, ask again rather than overwriting newer work. It fills the real inputs and requests the calculator’s own review when successful. **Undo** restores directly changed inputs only if the post-fill state still matches; dependent defaults may need review.
5. **Review inputs & results** shows visible blanks, invalid entries, the calculator’s displayed results (extra result lines expandable; warnings remain visible), a short context-specific checklist and optional related tools. It never computes a result, confirms a Code rule, or treats prefilled defaults as verified.
6. Offers a better or related tool and carries the words there. They stay on the device for up to five minutes.

The input and review features work offline and send nothing. It is a set of language rules, not a live model, and the panel says so.

The embedded AI Assist card starts collapsed in the calculator's content, with a header shortcut (or a marked `data-ai-assist` entry or slim top row). It expands in normal page flow, never over an input. The four actions are Next calculation, Review inputs & results, CEC 2024 references, and Single-line drawing where relevant. Opening the card does not open the mobile keyboard or change inputs.

## Internal or external AI
The panel's **AI to use** choice is kept on the device (`ewb.ai.source.v1`). **Internal** is the default. The rules-based helper above works the same with either.

| | Internal | External |
| --- | --- | --- |
| Who answers | The device's own model if there is one, or else only the built-in helper | The person's connected ChatGPT account, or any AI they paste the copied text into |
| Where the text goes | It stays on the device | To OpenAI after the exact text is shown and **Send to ChatGPT** is pressed, or to the clipboard |
| May suggest an input (`SET:`) | No. Small models only put reported results into words | Yes, and each one still waits for approval |
| Website | Chrome's `LanguageModel`, where the browser has it | Server route `/api/chatgpt/*`. Needs `OPENAI_CHATGPT_CLIENT_ID`, not set up as of 2026-12-25. Copying always works |

- A model is never downloaded without a press.
- Every model answer is labelled unverified. `strangers()` lists amounts that were not in the text it was given (the unit must match; a rounded copy is fine), and `unlisted()` lists rules that are not on the tool's list. These catch made-up amounts and rule numbers. They do not catch a wrong sentence that uses the right numbers.
- An answer for changed inputs says so. **Stop**, closing the panel or changing the choice cancels a browser model.
- **Apps** answer through one small bridge with the operations `status`, `enable`, `disable`, `download`, `device` and `external`: `webkit.messageHandlers.ewbAssist` on iPhone, `EWBAssistNative.ask` with `EWBAssistReply` on Android. A page without a bridge uses the built-in helper and copying. Windows has no bridge: WebView2 is used only if it offers `LanguageModel`, which cannot be assumed.
- **Android** uses Google's ML Kit (`genai-prompt`). It is off until the person turns it on, and can be turned off in the same place. The text stays on the phone; Google receives technical usage data (`privacy.html#phone-ai`). The owner approved this and the wording on 2026-12-28. The Play Data safety form must list device or other IDs, diagnostics and app interactions as collected, optional, for analytics.
- An administrator's **ASK_CHATGPT** switch for a person is enforced on the server for connecting, listing models and asking. It is on for every tier unless turned off. Disconnecting always works. AI Assist itself needs no provider and no paid tier.
- `OpenAiElectricalAssistantProvider` stays unwired. A paid service needs the owner's budget approval.
- Known private labels and result lines are excluded from the generated sharing text, and other free-text fields are not collected. This is a conservative filter, not a guarantee that arbitrary results or a manually typed question contain no private data. Read the preview and never share confidential job/customer details.

## Adding a calculator
Add `<script src="/ai-assist.js" defer></script>` before `</body>`. Give inputs labels with units in brackets, and put results in an `<output>` or an element whose id or class says result, answer or summary. `ai-assist.test.cjs` fails until a catalogue page has it or gives a reason not to. Package the four files and `calculation-flag.js` in every app.

## Panel designer
`panelRequest()` in `ai-assist-engine.js` reads requests such as "three 15 A receptacle circuits sharing a neutral". It returns only what was asked for. The panel engine makes the change on a copy, runs its checks and shows the result; nothing is applied until **Add them** is pressed, and not if the panel changed in between. Answers about loading, neutrals, feeders, transformers and materials come from the same engine. No model is called.

## A whole circuit in words
On Complete Circuit, "32 A load, 208 V, 35 m away" or "27 A motor, 600 V 3 phase, 40 m, 18 kA, EMT" becomes a load, motor, or motor-and-transformer job. Any calculator offers to carry such a sentence there.

- `circuitRequest()` in `ai-assist-engine.js` only reads. It returns what was written, what could mean two things, and what was left out with the reason. `EWBCompleteCircuit` in `complete-circuit.js` works the job out on a copy with the calculation engine.
- The page changes only on **Fill in**. Undo and Fill in are refused if the page changed in between.
- The phase and whether a load is continuous are asked when not said. The device type, wire metal and drop limits are shown under "Not said, so set to".
- Horsepower, kW and kVA are never turned into amps. A breaker, wire, conduit or transformer size in the words is not used, because the job works it out.
- Fire pumps, welders, cooling equipment, capacitors, DC and several motors at once are sent to their own calculators.
- It is a set of language rules. No model is called and nothing is sent.

## Questions about a drawing
`drawingQuestion(text)` sorts a question on the one-line drawing into next step, missing, assumptions, motors, transformers, wires, balance, fault, drop or problems, or null. The drawing answers from its own results. It runs on the device, invents no number and changes nothing.

## Not covered
- One-line drawing, the lightning tracker, inspections, timesheets, field records, news and the troubleshooting guide: reasons are in the test.
- Statements a person must verify ("I verified…") are never ticked from words.
- Native Android and iPhone screens that are not web pages, the hosted Engineering Power, system designer and Revit pages, and signed-in pages that only exist online.
- CEC 2024 references are lookup pointers from the existing catalogue and verification register, not licensed Code text, jurisdictional determinations or a completed compliance audit.
- The JavaFX app: it is being retired. It carries the files, because it refuses to open a page with a missing one, but the helper stays off.
- Conduit fill and box fill are links only. Their wire groups and boxes are not filled from another tool.
- Three-phase panels use the panel on the single-line drawing. Carried circuits go only to the 120/240 V panel schedule.
- A new drawing item is not wired, and a panel's circuits do not go with it.
- Values are not kept between tabs, devices or accounts, and do not come back after the app closes.

## Tests
`portal/src/test/js/ai-assist.test.cjs` and `ai-assist-workflows.test.cjs`, `scripts/test-ai-assist-workflows-browser.cjs` (all four jobs on the real pages, four themes, 320 and 1200 px, and pages opened from a folder as on iPhone), `scripts/test-ai-assist-sources-browser.cjs` (Internal and External with stand-in models; no real model runs in CI), `scripts/test-ai-assist-sign-in.cjs` (the packaged server with throwaway accounts), and `scripts/test-ai-assist-browser.cjs`, which opens every calculator, checks nothing changes before a yes, and compares a filled-in answer with typing by hand. `scripts/test-ai-assist-review-browser.cjs` adds stale-proposal/undo, contextual workflow, signed input, privacy preview and delayed fake-model reply cases to CI.


## 2026-12-26 — contextual field review and draft safety

Review of main at `57cd72a5c91d78692fe4049b18ded166fcabccc9`:
[#133](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/133)
merged the shared calculator Assist; [#177](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/177)
aligned Android circuit/transformer launches with the packaged worksheets.
This change is on a separate feature branch, not drawing recognition PR #197
or synthetic takeoff PR #105.

- Review includes targeted prompts for circuit, transformer, motors, panels,
  raceways, boxes, fire alarm, fire pumps, welders, capacitor banks, refrigeration, taps, industrial and field installation tools; generic
  fallback for other calculators. Related tools come from the canonical
  catalog, with no automatic input transfer. Native/hosted route restrictions
  remain in place. No engineering calculations or licensed values changed.
- Fix lost negative signs (including Unicode minus), conflicting explicitly
  targeted values, inappropriate unit-to-unitless conversions, and duplicate
  or out-of-range external suggestions. Plain words remain heuristic; still
  review every proposed field. No autonomous calculator chaining.
- Proposal/undo and share preview/response use page snapshots. Only explicit
  approval makes changes. Sharing uses the exact preview; private-looking
  labels and result lines are filtered, and manually entered questions may
  still contain confidential information. No external model was called.

| Platform | Current source status | This change / still needed |
| --- | --- | --- |
| Web | Shared script on calculator pages; connected model UI exists, website plan sharing not configured in the inspected docs | Shared review, guarded edits, exact preview; live OAuth remains unverified |
| Android | Shared assets packaged in Play/direct-download; native AI Assist hub and preview tool finder also present | Shared worksheet enhancement on next tested build; standalone hub currently uses hosted preview, native calculator context remains incomplete |
| Windows C# | Shared assets packaged in offline worksheets; separate online Ask ChatGPT route | Same worksheet enhancement on next tested build; installed app and offline route verification pending |
| iOS | Native gated ChatGPT workspace; hosted calculators and separate App Store-bundled branch | Shared hosted-script enhancement; bundled release branch needs sync and device testing |
| JavaFX | Retired | Unchanged |

Evidence: all **14** local AI Assist unit/catalog/packaging-source checks
passed in Node 24.24.0 against fetched main files, including seven new
regressions. JS syntax and workflow YAML checked. Local browser execution
was attempted but the environment's Chromium launcher points to a missing
binary; the focused real-calculator/synthetic browser suite is wired into the
existing GitHub Actions workflow. Initial CI 52024586108 passed all 14 unit checks and reached the signed-temperature synthetic fixture after the real circuit/transformer checks; the fixture lacked a UTF-8 declaration and misdecoded °C. Fixed the fixture encoding without changing the assertion. CI 52024704254 then passed through the stale response privacy check but the second send assertion selected the still-visible disabled Send button instead of waiting for the returned Fill in button. Corrected that synchronization, retaining the two-send and no-unapproved-change assertions; new CI pending. No live OAuth, app
build, physical device, deployment or store publication is claimed.

Next priorities: tested native/offline calculator coverage; explicitly reviewed
cross-calculator handoffs with typed units, provenance and stale-result
invalidation; verified CEC/OESC reference retrieval only from appropriately
licensed sources; separately approved provider/consent/cost controls before
live inference. Keep the drawing/OCR and Revit workstreams independent.


## 2026-12-26 — first typed workflow handoff

PR #200's head `a5d8384a4aae14e8d67bf7428412588e896a9f91` passed all
eight triggered CI workflows (including [selected browser and accessibility
suite 52024789712](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/52024789712),
web, Windows, Google Play candidate, responsive, field edition, enterprise
and credential vault). That evidence applies only to the prior head; not
publication or physical devices. Main advanced to the service-demand
consolidation #199; the follow-up retains the current main catalog and tool
files, and does not touch #198 splitter or #197 drawing work.

### Connected loads → transformer protection

1. Calculate **Transformer From Connected Loads**. Inside Assist, select
   **Review inputs & results**, then **Review transformer protection**.
2. Preview the actual calculator's selected common kVA, primary and
   secondary voltage, phase and numeric provenance (required kVA, mixed
   demand flag and in-page calculation revision). Source input edits or
   an invalid/no-common-size result prevent a stale transfer.
3. **Open transformer protection** writes only the strictly validated numeric
   draft to same-tab session storage, for five minutes, and opens the exact
   existing canonical route. The recipient consumes it once; no field
   changes on arrival. Different origins or unavailable storage may require
   manual entry. No private load names, project/customer records, prompt
   text, manufacturer or Code data, persistent workflow record or provider
   requests are included. This is a local convenience, not an authentication
   boundary.
4. **Use four inputs** requires explicit acceptance again, checks the
   complete destination snapshot (including hidden factors), and uses
   the existing transformer draft adapter. It clears bank arrangement,
   impedance, primary/secondary protection and conductor study factors;
   leaves review unchecked and invalidates the old result. No calculation
   runs automatically; confirm actual settings, then calculate separately.
5. **Undo handoff** only restores the eight original input values if the
   post-import state is unchanged. Advanced fields remain open and the
   review gate remains active, with results/confirmation invalidated. It
   deliberately does not resurrect an old result, confirmation or approval.
   A user edit or recalculation blocks undo rather than overwrite new work.

The size is an estimated common rating from the original deterministic
calculator, **not** a verified manufacturer's nameplate or an OCPD
selection. Mixed service and equipment demand shows a double-counting
warning; the user must resolve it. Source revision is in-page only, not
a durable project ID or live cross-tab source link. The destination retains
the snapshot, not a relationship to a later source recalculation. No changes
to electrical formulas, datasets, code verification, billing or provider setup.

| Platform | Implementation / remaining |
| --- | --- |
| Web | Shared existing assets, same-tab workflow; browser CI for new head pending |
| Android Play/direct | Existing bundled scripts; same-origin/tab transport if WebView preserves session; actual installed navigation and offline transfer not yet tested |
| Windows C# | Existing bundled scripts; same session limitation, installed runtime not tested |
| iOS | Shared hosted pages; separate bundled release branch sync and device test required |
| JavaFX | Retired, unchanged |

Local: 17/17 AI Assist tests on Node 24.24.0, including independently
worked 60 kVA × 1.20 = 72 kVA (75 kVA listed), strict expiry/route/units,
malformed and additional data rejection, source projection and reuse of the
existing transformer draft validator. Local browser binary still unavailable;
expanded real-calculator browser regression uses synthetic loads, source and
destination stale edits, no automatic fill, one-time consent, review gate,
undo, expired draft and no new model calls. CI pending on this revision.

Next: offer distinct primary/secondary circuit handoffs with actual load
and measured one-way length explicitly provided; never substitute nameplate
full-load current for actual load. Then panel/load pathways and physically
tested app parity. Keep manual tools independently accessible.

### Follow-on: primary or secondary winding circuit

The preceding connected-loads → transformer-protection revision
(389528910e5393106c3b58927db66ec197721261) passed real-browser handoff and
review/undo checks in workflow 52027117691 (accessibility job 160864577164).
That workflow also passed the AI Assist browser check on 55 calculator
addresses. Android candidate build/test workflow 52027117689 passed; the
Windows workflow was still finishing its final ARM64 installation check at
the time of this update. These are candidate checks, not store publication
or proof of native same-tab handoff continuity.

From the transformer protection worksheet, **Review inputs & results** in
AI Assist now offers **Review primary circuit** and **Review secondary
circuit**. The fixed source adapter supplies only the selected winding
voltage and phase as entered, **not a calculated result or verified
nameplate**. The general circuit tool is limited to its existing voltage
input range (up to 1,000 V). A 3-phase balanced circuit or a 1-phase
two-wire circuit is offered, not an assumed line-to-neutral branch.
Single-phase derived branches and higher-voltage circuits require their
own appropriate tool and actual inputs.

- Actual circuit load (A) and measured one-way length (m) start blank.
  Enter both explicitly. Never infer the actual load from transformer
  nameplate full-load current, derive a branch voltage, select protection
  factors or calculate a cable size in the assistant.
- Review those four values before opening the exact circuit-sizing route.
  The source snapshot includes hidden transformer factors and the displayed
  result, so an intervening edit aborts the transfer. The five-minute
  local session record contains only winding side, numeric voltage, phase,
  actual current and length, plus fixed planning/verification metadata.
  No project or provider data is sent.
- Destination consumes once and requires a second explicit acceptance.
  The existing circuit draft adapter clears load-sizing, conductor,
  termination, correction, voltage-drop and OCPD inputs. Existing metal
  choice is visible and must be reviewed; no conductor size is carried.
  Invalidate prior answer, confirmation, visual and device link; repeat
  the existing circuit review. Undo compares the complete electrical
  state and restores previous input values only, never the old result or
  review confirmation. New edits block stale undo.
- The generic circuit worksheet screens arithmetic only; it does not
  replace transformer-specific conductor/OCPD sizing, Code checks,
  unbalanced-system analysis or protection coordination. Apply the
  correct rules and equipment parameters independently.

Local tests: 19/19 (includes the previous 17 plus winding selection and
strict actual-load/length validation, unsupported voltage, route/expiry,
unit-specific fields, malformed and extra-data rejection). Inline script
and shared JavaScript syntax checks passed. The real-page browser
regression now also exercises both winding paths, required fields,
stale source/destination, one-time consent, cleared settings, gate,
undo and expired draft; automated browser verification awaits the next
GitHub CI run. Local Playwright is installed but its Chromium executable
is missing; no local browser/device result is claimed.

Uses the existing shared assets and adapters for web and the bundled
Android/Windows worksheets; native cross-page session continuity and
iOS hosted/bundled compatibility still require device testing. JavaFX
remains retired. No licensing data, formulas, rules, entitlement,
billing, external provider, production deployment or store submission
changed. Next optional workflows: service demand → panel sizing and
motor circuits, with applicable winding/feeder or demand assumptions
reviewed individually.

### Follow-on: single-dwelling service demand → panel comparison

The preceding primary/secondary circuit-handoff revision
(abb3950373f558942aff45c8d845190331ea36ea) passed all nine triggered workflows
including the real-browser review and handoff regression, accessibility,
55 calculator addresses, Google Play candidate and Windows candidate
build/installation. No store publication or production deployment was
performed from the draft. Current main b7fdff6b3c9a855e73c0985791e92cc02d80fdb8
has drawing, splitter, catalog and platform updates; all ten prior Assist
paths were checked against their merge base and retained unchanged in the
integration commit 374df9ab0b02d9ec5e17510459a21f9bdbcafb34.

The service-demand worksheet now projects the existing successful
residential calculation into an optional **Review panel demand comparison**
action. It does not reimplement the service calculation or parse displayed
text. The current calculation's input snapshot and output text must match;
a changed input or invalid/recalculated result requires a new review.
Only residential 240 V single-phase data are eligible. The source requires
explicit confirmation that the destination is the **same single dwelling
with a 120/240 V split-phase panel**, because the destination's panel model
does not support three-phase distribution, apartment service aggregation
or other occupancies.

The source review displays the worksheet's calculated demand (kVA), reported
service current and existing unverified service-size suggestion. The strictly
typed, one-use same-tab/session-only record expires after five minutes.
The destination shows the currently entered main and bus ratings and prior
independent calculated demand before accepting the replacement. It transfers
only the demand (VA converted to kVA) into the existing comparison field;
the destination recalculates its established comparison, opens the settings
and comparison details, and leaves all ratings, branch circuits, meter
inputs and other limits unchanged. Undo restores only the previous demand
if all current panel fields/results remain unchanged. Circuit names are
used only in the local destination change-detection snapshot, never in the
transferred payload, or in a provider request.

The existing main rating and panel rating may be defaults. They must not
be treated as verified equipment, and the worksheet's common-size suggestion
is **not** an automatically approved or selected main breaker. The comparison
uses the current balanced-equivalent arithmetic, not actual per-leg measured
load. No generic service-to-circuit automatic transfer or new feeder sizing
formula has been added: an optional link opens the independent circuit tool
without data, since service/feeder rule applicability, conductor ampacity,
protection and actual length need separate review.

Local Node: 20/20 tests (includes synthetic 24 kVA / 100 A output from
the existing residential engine, schema, eligibility, route, expiry,
extra data and inconsistent-current rejection). Inline and shared JavaScript
syntax passed. Expanded actual-page browser regression verifies missing or
stale source calculations, explicit split-phase confirmation, unsupported
voltage, exact demand, unchanged panel/breaker/schedule, stale destination,
undo and expiry. Local Chromium binary remains absent, so new browser
CI is pending. The shared assets are for web and bundled Android/Windows;
iOS hosted and bundled compatibility and real installed session continuity
require device verification. No formulas, Code data, entitlements, billing,
provider settings or production releases changed. Next: investigate a
typed service-specific feeder/protection path and extend to motor/feeder
and other compatible panel systems only after applicability is explicit.


### Follow-on: compact in-calculator workflow card

The previous service-demand draft's browser check failed while waiting for
the 24 kVA projection: the source fingerprint included dynamically added
result/project controls. Narrow the source snapshot and invalidation
listener to actual service occupancy, phase, voltage and demand-component
inputs, while still comparing the original result text. The regression now
reports the actual observed draft and result if the assertion fails and
checks that switching result presentation does not invalidate the draft.

The shared AI Assist now starts collapsed in normal calculator flow. The
header shortcut remains and opens the same card without forcing the
keyboard. Direct actions:
- **Next calculation:** prioritizes the existing eligible, guarded
  connected loads → transformer protection, transformer winding → circuit
  and residential demand → panel comparison transfers. Other catalog links
  are visibly navigation-only and do not transfer values.
- **Review inputs & results:** preserves the previous result and input
  review, explicit sharing and stale-draft safeguards.
- **CEC 2024 references:** per-tool lookup pointers from the existing
  catalogue and CEC2024_CALCULATOR_VERIFICATION_REGISTER.md, with occupancy-
  specific service rules when recognized. Exact rules are not presented as
  verified compliance; section-level pointers are used where exact rule
  mapping is not established. Ontario users must also consult the current
  OESC amendments and applicable bulletins. No Code text is reproduced.
- **Single-line drawing:** for applicable electrical equipment/circuit
  families, lists specific verified data to document and opens the existing
  one-line tool. No project mutation, insertion, or implicit transfer.

Local Node 21/21 passed, including new occupancy-specific reference
mapping, unavailable catalogue destinations and drawing eligibility tests.
Shared and browser-test JavaScript syntax passed. New focused browser tests
check collapsed state, in-flow layout, distinct actions, no implicit
transfer, actual result-mode change, and the existing guarded handoffs.
Local Chromium is unavailable; actual browser and native-device tests
remain pending. No calculation formulas or licensed data changed. No
production merge, publication, releases or paid changes. Additional
typed motor/feeder, three-phase service/panel and reviewed drawing insertion
are remaining work.


### Follow-on: reviewed transformer insertion into the existing one-line

The embedded workflow-card head c5c5f974e5f4ee6cdb70ab8d21a4295fe4690596
passed all ten triggered GitHub workflows, including selected browser /
accessibility CI (52035346336), responsive QA, Android and Windows candidate
builds. The previously failing residential projection test passed. Current
main ddbf72592b66fb603d80ee3f5326651ac60a30c6 contains nine newer commits,
including single-line editing. All twelve prior draft paths were checked
against their merge base and were unchanged on main; the integration
commit b64e05f8dbb1efae9184a1aaf504b463e8ab3358 retains those exact draft
blobs and the new main tree.

Start on Transformer From Connected Loads, open the embedded AI Assist
card → Single-line drawing → **Review transformer for drawing**. A current
successful numeric planning estimate is required; a changed estimate
invalidates the approval. Review the suggested kVA, primary and secondary
voltage and phase; then choose **Open drawing with reviewed draft**.
The strictly typed five-minute session-only destination record contains
only the existing transformer projection and numeric study provenance,
never load names, a saved drawing, user details or an outside request.

The existing one-line editor consumes the record once, displays the
current drawing name and item count, and requires **Add unconnected
transformer**. Closing it makes no change. Exact route, schema, time,
drawing snapshot, stored drawing state and equipment limit are checked at
acceptance. The proposed kVA, rated primary/secondary voltage and phase
go into one new transformer only, with a persistent planning note.
Unknown winding connection, impedance, X/R and primary protection factor
are blank; the study engine may use estimates if connected later, which
is explicitly disclosed. No feed, breaker, tap, wire, load or circuit
is created. The user may set actual equipment values and make connections
in the existing editor; one Undo removes the insertion, preserving
other equipment, wires and study settings. Does not reuse the legacy
splitter import that can generate extra devices or change the open
drawing. The legacy path remains unchanged for its existing users.

Local Node: 63/63 tests (22 Assist and 41 existing one-line); the two
initial missing-fixture errors were resolved by fetching the exact
existing drawing CSS and number-entry-case fixture from main. Added actual
browser coverage for source changes, destination naming and consent,
cancel, cross-tab saved-state change, exact four parameters, no wires,
non-live status, Undo, reload and expiry. Shared and test-script syntax
passed. Browser executable is unavailable locally; new CI and installed
Android/Windows/iOS session continuity are pending. The shared page and
engine are already packaged and cached; no new assets or platform
entitlements. No electrical calculation logic, verified code data,
provider, billing, release or store publication changes. Future paths:
motor nameplate, panel, and circuit documentation with explicit
equipment matching and reviewed connection topology.
