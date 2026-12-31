# Panel and branch circuit designer

Status on 2026-12-27: the designer is on main. Feeders between panels, the wiring board and the schedule were merged in #229. The main breaker, 80% and neutral checks with downstream load follow it, taken from #219.

Open it from **Panel Designer** in the tools list (`/one-line.html?panel=new`), from a panel on the one-line (**Open the panel designer**, or double-tap), or from **New > Design a panel**. From the tools list it offers the panels already saved on the device before a new one. Every panel lives in a one-line drawing, so its single-line diagram always exists.

Five views: **Breakers**, **Map**, **Wiring**, **Schedule** and **One-line**.

## What was already there
The audit found a single-line designer with its own engine, so the panel designer extends it instead of adding a second one.

| Area | Existing part | Used as |
| --- | --- | --- |
| Single-line designer | `one-line.js`, `one-line-engine.js` | Host page. A panel is one item of the drawing |
| Panel schedule, demand, balancing | `one-line-panels.js` | Extended |
| Circuit, motor and dwelling sizing | `offline-calculators.js` | Unchanged |
| Load flow, short circuit, motor starting, coordination | `one-line-studies.js` | Unchanged; sees panel changes at once |
| Raceway and material list | `one-line-takeoff.js` | Extended |
| ETAP | `one-line-etap.js`, checked with ETAP 19.0.1 | Unchanged |
| Schedule from a photo or PDF | `drawing-read*.js` | Unchanged; results open in the designer |
| Assist | `ai-assist-engine.js` | Extended |
| Floor plans, Revit | `installation-route*`, `plan-takeoff*`, `integrations/` | Not connected yet |

Open pull request #210 also changes `one-line.js`, the tool list for Assist and the offline cache name. Expect small conflicts in the last two.

## Feeders
- A breaker fed straight from a panel is one breaker in that panel, whatever it feeds: a panel, a transformer, a motor or a load. It gets one schedule row (`feeder` holds the breaker's id) that holds its spaces. The breaker on the drawing keeps the rating, and what is below it keeps the load.
- **Another panel** and **Transformer and panel** add one from the breaker list or the wiring board. Joining two panels on the one-line does the same. A full panel refuses it and nothing is added.
- Poles follow the supply. A panel can also be fed with fewer (`feedPoles`): two or one from 120/208 V, one from 120/240 V. Other systems have no 120 V leg, so the setting is ignored and a check says so.
- A panel on fewer poles is worked out at its own voltage. Its fault level uses the loop those poles see: line to line for two poles, one phase to neutral for one. One leg of a 120/240 V transformer is taken as 1.5 times the line-to-line fault, which is on the high side.
- Leg totals with everything below are added as amps, so they are never low. The drawing's own current is the vector sum.
- Checks: main lugs with nothing ahead, a breaker ahead larger than the bus (through a transformer, by the voltage ratio), a main breaker, bus or neutral overloaded with what the panel feeds, 80% of the main or bus for continuous load passed on, no breaker between two panels, and no room for a feeder.

## Map
- **Map** shows the whole panel at once: the panel in the middle and every circuit out to what it feeds, grouped by kind. A phone shows one column. A panel fed from this one lists up to eight of its circuits; tap it to open it.
- It reads the same circuits as the other views and saves nothing of its own. Devices drawn on the wiring board show here by kind and count.
- **Use the example house** fills an empty 120/240 V panel with at least 24 spaces. Its 18 circuits, breaker sizes and loads are made up to be edited. They are not a Code minimum, and no AFCI or GFCI breaker is chosen.
- **Use the example shop** does the same on 120/208, 277/480 and 347/600 V three-phase panels. From 277/480 or 347/600 V it also adds a transformer and a filled 120/208 V Panel B, in one step that one undo takes away. Its loads are made up too.
- It shows what a circuit feeds, not where things are or the order they are wired.

## Shop and office circuits
- Three-phase panels list ready circuits for high bays, office lights, exit lights, a sign, office receptacles, rooftop units, unit heaters, walk-in coolers, ovens, compressors, pumps and welders. Only those that suit the panel's voltage show. A 240 V three-phase panel gets the three-pole ones.
- They are ordinary circuits with a name and a made-up load, so saved files do not change. The app asks for the nameplate each time.
- Not worked out: welder duty cycle, a rooftop unit's marked minimum wire and largest breaker, and demand by type of building.

## Full circuits
- More than 12 outlets no longer moves a circuit to a bigger breaker without saying so. The size picked for you stays at 15 A in a single-phase panel and 20 A in a three-phase one. A size you choose is kept.
- Past 12 outlets on 15 A or 16 on 20 A (Rule 8-304, in-app status, not compared with the licensed Code) the circuit is marked full. **New circuit** keeps that many and moves the rest, as many circuits as it takes. It changes nothing when there is no space or a device is on two circuits.
- Drawn devices move from the far end of the wiring. The first moved one starts at the breaker with no length, and lights cut off from their switch are counted in the message.
- Receptacles entered by count get the 20 A T-slot reminder and the 125 V check that drawn ones already had.
- Saved panels: a circuit of 13 or more outlets with no breaker chosen may open at 15 A and marked full, where it used to show 20 A or more.

## Wiring board
- **Cable route** shows where cable runs, box to box. **Electrical** shows each load across its own hot and neutral. Receptacles and lights are never drawn in line with each other. Only a switch is in line with what it controls.
- A light follows the switches it is wired from. **Switched by** sets it by hand for any load except an alarm (`sw`).
- Smoke alarms are a small load on a house circuit. Fire alarm devices have their own symbols, connect only to a fire alarm control unit, and add no load or branch wire.
- Where things are drawn (`x`, `y`) never changes what is connected. Things that were never moved are laid out by the app.

## Schedule
`one-line-schedule.js` makes the editable schedule, the printed page, the PDF file and the CSV from the same facts. The PDF is written by the app, with no library and no network.

## Data
One panel item in the drawing holds everything. There is no second copy.
- `circuits[]`: each has a permanent `id`, its space, breaker, load and wire. New optional fields: `type`, `half`, `group` (shared neutral), `tie`, `locked`, `pf`, `third`, `kaic`, `volts`, `maker`, `model`, `lug`, `trip`, `trim`. They are saved only when set.
- `points[]`: each device or box, the point it is wired `from`, the circuits it is `on`, its wire length and load.
- Positions on the screen are worked out, not saved, so wiring never depends on how it is drawn.
- Older drawings open as they are and get circuit ids. An older app version drops `points` and the new fields, but keeps the load, because it is also written to the plain fields.
- Wires on the one-line now keep their ids when a drawing is saved and opened.

`one-line-model.js` turns a drawing into `ewb.electrical-exchange.v1`: buses, panels, breakers, circuits, shared neutrals, devices, conductors, connections, voltage levels, results and issues, with screen positions in a separate list. JSON opens again with nothing lost. CSV tables: equipment, connections, branch circuits, branch devices.

## Progress

| Brief | Done | Not done |
| --- | --- | --- |
| 3 Visual panel | Spaces, bus, main, lugs, neutral and bonding bars, feeder, drag, tap, zoom, pan, undo, copy, paste, properties, warnings | Built-in maker layouts. None could be verified, so the panel label is entered instead |
| 4 Breakers | 1, 2 and 3-pole, tandem, quad, GFCI, AFCI, dual, adjustable, common trip, handle ties, ratings, terminal size, label checks | Trip curves for panel breakers |
| 5 Branch circuits | 28 kinds of device, whole-panel wiring board in two views, switching, per-device load | Switch-leg and traveller conductors are drawn in the electrical view but not counted |
| 6 Shared neutrals | Two or three circuits, split receptacles, phasor current, third harmonic, overload, ties, same-phase, one-pole GFCI and AFCI, neutral continuity, open-neutral voltage | |
| 7 Calculations | Load, demand, breaker, wire, drop by length, continuous load, outlet count, EMT fill, motor circuit | Bond size (Table 16 is not stored), box fill inside the designer (it links to the tool), grouping factor (entered by the user) |
| 8 Balancing | Load bars, neutral, spare capacity, preview and approve, locked and shared circuits kept | |
| 9 One-line | Same item, both ways; symbol, summary, every circuit, full panel; copy between panels; change of supply | |
| 10 System analysis | Everything the studies already do, with the panel's real load by phase | Studies treat a panel as one point; circuits past it have voltage drop but no fault level |
| 11 Exchange | JSON, CSV, Excel, ETAP XML with the panel as one load | Branch circuits in ETAP XML. Needs a test import with ETAP |
| 12 Floor plan and Revit | | All of it |
| 13 Assist | Add circuits, share a neutral, balance, loading, checks, rules, feeder, transformer, materials, next step | Whole-panel design from one sentence. Floor-plan context |
| 14 Rules | `one-line-rules.js`: edition, place, rule, conditions, exceptions, source, status | Comparison with the licensed Code and Ontario amendments. Nothing is marked verified |
| 15 Reports | Schedule as a PDF file, print or CSV, edited in place; neutrals, devices and checks in Print or PDF; SVG of the panel, the wiring and a circuit | Revision block |
| 16 Screens | Four themes, 320 to 1440 px, keyboard, offline | Physical devices |

## Tests
- `portal/src/test/js/panel-designer.test.cjs`: arithmetic worked by hand, checks, saving, Excel, exchange. Test names carry the numbers of the brief's list (1 to 17).
- `scripts/test-panel-designer-browser.cjs`: item 18, a whole design at four sizes and themes. Runs in the usability workflow.
- `scripts/test-panel-feeders-browser.cjs`: feeders, the wiring board and the schedule at seven sizes, with save, reload and PDF. Same workflow.

## Known limits
- Loads keep their rated current at any voltage. Harmonics are third order only, in step with their own phase.
- Two or more circuits in one raceway are not corrected for grouping. The count is shown; the factor is entered.
- A panel holds 84 circuits and 400 devices.
- 240 V three-phase is worked out as a wye. A delta with a high leg only gets a warning.
- GFCI breakers with a downstream shared neutral are judged from the drawing. A two-pole GFCI must be one made for a shared neutral; the app cannot tell.

## Next
1. Owner: check the rules in `one-line-rules.js` against the licensed Code book and change their status.
2. On iPhone the tool opens from the website, so it needs a connection, and Save PDF and Print do nothing in the app until files can be saved there. The App Store branch has both. Build and try the iPhone branch `feature/panel-designer-ios`, which bundles the same files for the App Store app.
3. Floor plan: keep the circuit id on the plan, so a later change on either side can be matched.
4. ETAP: export one panel from ETAP 19, read its layout, and test an import before writing any.
5. Switch legs and travellers in the wire count.
6. Demand factors across several panels. Feeder loads are added in full.
