# Electrical Workbench — task-first navigation standard

## Why

The product spans web, Android, iOS and Windows. Users should not have to understand
internal names such as **pack**, **suite**, **workbench**, **lab** or **KB** to find an action.

## Preferred customer-facing tool labels

| Task group | Label | Destination or surface |
| --- | --- | --- |
| Everyday electrical calculations | Electrical Calculators | CEC section-based workspace; native offline equivalents |
| Guided arithmetic | Step-by-Step Calculators | `/guided-calculators.html` |
| Advanced CEC worksheets | Advanced CEC Calculators | `/advanced-calculations.html` |
| Short-circuit and per-unit analysis | Power System Analysis | Native engineering app / power systems page |
| Conduit measurements | Conduit Bend Marks | `/bend-calcs.html` and native quick bender |
| Visual bend instructions | Conduit Bend Marks + 3D | `/bend-instruction-lab.html` |
| On-site installation workflows | Jobsite Tools | `/field-suite.html` and native Field area |
| Fault isolation | Equipment Troubleshooting | Native offline guide or `/troubleshooting-kb.html` |
| Cloud records | Saved Work | `/account-records.html` (cloud records; local projects have separate storage) |
| Protection, CT/PT and relay calculations | Protection & Relay Calculators | Native industrial field / relay tooling |
| Exam practice | Red Seal Daily Quiz | Native 25-question study mode |
| Regulations and bulletins | Code Updates | `/news.html` |

Use **Offline**, **Web**, **3D**, or **Guided** only when it distinguishes two genuinely different
tools. Do not casually rename route IDs, persisted record types, or API feature flags.

## Core usability principles

1. **Action first** — “Size a circuit” instead of “Open a workspace”.
2. **Three decisions maximum** to reach a common field calculation.
3. **Short form by default** — show only required dimensions; put optional settings under Advanced.
4. **Result first** — display the answer, marking points, units, assumptions and next action.
5. **Safe by design** — CEC/OESC table verification and field engineering checks remain explicit.
6. **Consistent state** — all versions clearly distinguish local records from cloud-synced records.
7. **Accessible on a phone** — visible navigation labels, 44px or larger touch targets, no overlap.
8. **Common vocabulary** — same task names on all four platforms.

## Follow-up priorities

- Create a shared, versioned navigation catalog so labels cannot drift between web, Android, iOS and desktop.
- Add favourite/recent tools and device-local search history (opt-in, not cross-account by default).
- Give each calculator a uniform **Input → Result → Field instructions → Save/Export** layout.
- Consolidate duplicate conduit bending entry points after parity and bend-mark tests.
- Expand task-level deep links beyond the initial Android Study, Field, Projects and Career shortcuts.
- Test small Android screens, tablet split-screen, large text, VoiceOver/TalkBack and keyboard navigation.
- Verify calculation safety, cloud authorization and persisted projects before any release.
- Add screenshots and task-completion usability checks to each platform's release checklist.


## Implementation on the draft usability branch

- **Web**: `/start.html` is a task-first launcher covering bending, calculations,
  power/protection, troubleshooting, projects, and code updates. The shared
  `tool-catalog.js` supplies task names, destinations, synonyms, and guided next steps.
  `tool-state.js` remembers only favourite/recent task IDs, scoped to the signed-in
  username in browser storage.
- **Web worksheets**: `worksheet-actions.js` adds explicit Input → Calculate →
  Verify → Save/Export instructions to guided, section-based and advanced calculators.
  Users must click **Save input draft**. The stored draft contains the selected
  worksheet's non-sensitive inputs and optional visible output, with account-specific
  local storage. It can be restored, exported as JSON, copied or deleted. Restoring
  values deliberately does **not** rerun a Code check automatically.
- **Android**: `MobileToolFinder.kt` provides searchable native/web destinations,
  category filters, favourites, recent tools, offline badges and direct links to
  Study/Field/Projects/Career. Shortcuts are device-local and account-scoped.
- **iOS**: the native Tools tab has a search field, categories, favourites,
  recent tools, offline/cloud distinctions and the existing entitlement gates.
- **Windows**: the Home page supports full-text task search, a favourite star
  per tile, favourite-only/recent-only filters and a scrollable left navigation.

### Privacy and safety constraints

Do not equate local draft storage or native favourites with cloud sync:
different storage backends and user-initiated export mechanisms remain in place.
Do not store passwords, access tokens, or account records in the shortcut catalog.
The Code compliance and CEC table review status are unchanged. A retrieved
worksheet is **not** independently revalidated until the user recalculates it.

### Release gates still required

CI compilation/validation for all four platforms; browser/mobile manual visual
testing at narrow and large text sizes; functional testing of search, clear, restore,
network failure and sign-out/sign-in account switching; and verification that
existing project sync remains intact. Keep the pull request in draft until
these checks are satisfactory.


## Task-first UX refresh (November 2026)

The Home screen is now a **launch point, not a second inventory of every available
calculator**. The web dashboard search forwards to the one searchable `/start.html`
source of task definitions. This avoids maintaining multiple slightly different lists.

- **Primary actions:** bend conduit, size a circuit, troubleshoot equipment, and
  resume saved work. All other functions remain available in the full catalog.
- **Specialist and alternate views:** some older or overlapping calculator
  entry points are hidden from the default list to reduce clutter. Use
  **Show specialist and alternate tools** or search by name to reach them.
  Existing URLs and user favourites remain valid; no calculators were deleted.
- **Reduced scrolling:** favourites/recent on web are inside an expandable panel;
  Windows defaults to common job tiles; iOS Home lists common tasks and links to
  its full finder; Android Home has short workflows rather than an empty reports box.
- **Consistent 4-step sequence:** choose task → enter values → verify
  assumptions/code → save or export. The task guides on the web finder remain
  three concrete task-specific instructions after selection.
- **Readability:** shared high-contrast card, label, focus and mobile-layout
  overrides for the web dashboard and catalog. Calculators keep their own
  domain-specific validation and results.

**Intentional scope:** navigation and presentation changes only. They do not
change CEC source data, calculations, authentication, synchronized records,
plan entitlements, Android package identity, Windows installer name, or iOS
bundle identity. Existing deep links and account-scoped favorites continue.

### Acceptance checklist

1. At 375 px width, portal and tool finder have readable text, no clipped
   controls, and one-column task cards.
2. Search on the web dashboard opens the task finder with a prefilled term.
3. Common jobs are directly accessible; specialist view toggle reveals legacy
   routes and query search can still find them.
4. Favourites and recent tools still open exact task IDs and URLs.
5. Native platforms build and display the same four-stage journey.
6. No changes to the existing calculation engine or saved data schemas.


## Switchable appearance (November 2026)

Use the **◐ Theme** button in the web header (or bottom corner on pages
without a header). Choose **Daylight**, **Midnight**, **Warm Workshop**,
**High Contrast**, or **Follow device**. The selection takes effect immediately,
persists in local browser storage, works across web calculators, and can be
changed without reloading or signing in again. Browser storage is local to
that browser/WebView; it is not a project record and never contains credentials.

The palette override is intentionally added *after* older page styles including
`readable-daylight.css`; the underlying calculation fields, warnings and
form validation remain unchanged. The theme chooser is removed in print.
Browser QA verifies persistence, system preference changes and mobile layout.

## Readable and labelled in every app

`scripts/test-accessibility-browser.cjs` opens every catalogue address and worksheet at phone width in all four themes, opens its sections, presses its tabs and calculate buttons, and checks each state with axe-core (WCAG 2.2 A and AA rules). It runs in "Verify selected Workbench additions".

`scripts/test-signed-in-accessibility-browser.cjs` does the same for the pages the server builds or guards: sign-in, dashboard (worker, business owner, administrator), account centres, Engineering Power, conduit route planner and field operations. It uses invented accounts and reads the text the Java controllers add to a page, so a change there is checked too.

- Give every field a real label: `<label for="id">` beside it, or the field inside the label. Pressing the words must then select the field.
- Use the `--ewb-` theme colours, or a rule in `workbench-themes.css`. A fixed page colour usually disappears in one of the themes.
- A table that scrolls sideways needs `tabindex="0" role="region" aria-label="..."`, so it can be scrolled from a keyboard.
- Anything to press is at least 24 px, and 44 px where there is room.

An automated check finds only part of the problems. It does not replace a person using a screen reader. Not covered: the signed-in dashboard, the conduit route planner and screens written natively for each app.

## Typed numbers

Read a typed number with `EWBResults.readNumber(field)` in `calculation-results.js`, never `parseFloat`. `parseFloat` read "1,500" as 1, so a 1,500 kVA transformer was given the fault current of a 1 kVA one and passed its interrupting rating.

- "1,500" and "1 500" are 1500, and the field then shows 1500. Units, letters, fractions and unclear commas are refused. On a French device a comma is the decimal sign.
- A refused entry is named in the result and explained under its field. An optional field may be blank, but not unreadable.
- A result that contains Infinity or NaN is refused.
- A `type="number"` field that holds text it cannot read reports the same empty value as a blank one. Before treating an optional field as blank, or a row as 0, check `field.validity.badInput`. The job quote gave a total that was too low this way, and panel balancing dropped an equipment limit. `scripts/test-unreadable-numbers-browser.cjs` checks the tools that do not use `readNumber`.
- Native Android screens use `NumberEntry.kt`, iPhone screens `NumberEntry.swift`, and the Windows-only pages `Desk.num`. All follow the same rules; `portal/src/test/resources/number-entry-cases.txt` is the shared list their tests read. Android and iPhone also take a comma as the decimal sign where the device's region does.
- `scripts/test-number-entry-browser.cjs` checks this for every field on the CEC, guided and specialist worksheets.

## Pages the server guards

Engineering Power (also its "no access" page), Field Operations, the system designer and the practice facility load `workbench-theme.js` and `workbench-themes.css`, so they follow the chosen theme. The Google Play copy of Engineering Power has its links removed and keeps the page's own dark colours. The offline field editor is a downloaded file with no shared styles; it follows the device's light or dark setting. `scripts/test-signed-in-accessibility-browser.cjs` checks this, on screen and on paper.

## Conduit bender on a phone (2026-12-25)

- The list asks what the job is: turn a corner, get into a box, get around something. Each bend has its trade name and one plain line. The last three used come first.
- Three steps: **Measure**, **Mark**, **Bend**. The pencil marks, drawn on the straight pipe, and the order of the bends sit beside the inputs. The button to the next step repeats the marks.
- Bend shows one step at a time, with the words that match the bender in bold. **More** holds saving, calibration, limits and reference.
- The full bending warning is on the Bend step. Measure shows a one-line version; a job that cannot be bent always shows the full reason and no marks.
- `scripts/test-bender-phone-browser.cjs` checks this in every theme and that the drawn marks match the mark cards for every bend.

## Answers beside the inputs (2026-12-25)

Circuit sizing, box fill and the CEC motor, transformer, capacitor, service, tap, single welder and derating worksheets show the answer next to the inputs and update it as they change.

- On a phone the answer stays on screen while typing. A missing or bad entry clears it. Until something is typed it says the numbers are an example.
- **Circuit sizing**: load, wire, answer. Picking a size fills in the app's 75°C planning values (the list the one-line uses), circular mils and K. **Find the smallest size that fits** tries that list with the same review the page runs. The app's 15/20/30 A small-wire limits (15/25 A aluminum) also apply. Choosing 60°C or 90°C terminations clears the ampacity, because the app holds no values for them.
- **Box fill**: the bar shows what uses the room. "Room for N more" is the volume left divided by one wire's allowance; it is not a Table 23 count.
- **Motors**: the live numbers use the packaged offline arithmetic. The Calculate button still gives the full worksheet. Fields that cannot affect the answer are hidden.
- **Transformers, capacitors, service demand, taps, single welder, derating**: the same bar, in `calculators.html`. A new worksheet joins it with one entry in `say`. If no listed fuse or breaker is within the limit, it says "None listed". A wire that is too small is named first. An unused field that is blank stays visible, because the worksheet still asks for it.
- Not yet: busbars, Class 1 and 2 circuits, multiple welders and supports. They write their answer as text on the page.
- The Android and iPhone circuit screens are native. They have the same wire picker, size finder and live answer; `scripts/validate-wire-sizes.cjs` keeps their size list equal to the web list.
- `scripts/test-answers-first-browser.cjs` checks that the live numbers equal the full calculation.

## Tool descriptions

`plainUse` in `tool-catalog.js` holds one plain line for each tool, written as the question it answers on the job. Every app's finder shows it. Add a line when adding a tool, then run `node scripts/generate-tool-directory.cjs`.
