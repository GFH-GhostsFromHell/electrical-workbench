# One-line drawing tool

Panels are designed breaker by breaker in the panel designer, which is part of this tool. See [the designer's roadmap](PANEL_BRANCH_CIRCUIT_DESIGNER_ROADMAP.md).

`one-line.html` (page), `one-line.js` (screen), `one-line-engine.js` (what is connected, estimates), `one-line-studies.js` (load flow, short circuit, capacitors, coordination), `one-line-reports.js` (Studies panel and graph), `one-line-panels.js` (branch circuits in a panel), `one-line-schedule.js` (panel schedule and its PDF), `one-line-etap.js` (ETAP XML), `one-line-exchange.js` (spreadsheets and opening files), `one-line-standby.js` (generators and transfer switches). All packaged in the Android, iPhone, Windows and JavaFX apps; the page makes no network request.

## Saving
Drawings save on the device as they change. **New** starts a blank page or an example and keeps the open drawing. **Drawings** lists, reopens, copies and deletes saved ones. **Clear** empties the page and can be undone. Storage is per device; `File > Save drawing file` moves one elsewhere.

## Editing
- **Connect:** tap a **+**, then the **+** on another item, or the item itself. Loose ends and bars always show one; after the first tap, everything it can join shows one. The supply side feeds the other, whichever was tapped first. Tapping the same **+** twice adds something new. Pulling one **+** onto another also works.
- **Duplicate** puts a second one beside the first, fed from the same place, with every value and the same feeding wire. **Whole circuit** picks the breaker or starter above an item and everything below it, stopping at the bar.
- **Copy** and **Paste** work between drawings on the same device. With a bar selected, the copy is fed from that bar; otherwise it lands unconnected.
- **Select several**, or Shift/Ctrl-click and Shift-drag a box. Drag one to move them all.
- Keys: Ctrl+C, X, V, D, A, Delete, arrows, Escape. Copies get the next free name (M1, M2). One Undo takes off one paste. A drawing holds 500 items.

## Shared and separate calculations
Transformer currents and overcurrent, motor branch, motor group, conductor and standard-size tables come from `offline-calculators.js`, the same engine as the separate calculators. Load flow, short circuit, capacitor placement, relay curves, wire impedance and the standard transformer kVA list are in the one-line files. Tests compare full-load current, wire K factor and capacitor kvar with the separate calculators.

## Quick sizes
Radial network from each utility or generator, nominal voltages, constant power, transformer losses left out.
- **Load**: complex power added upward. Single-phase loads and single-phase transformers keep their phase pair, and the highest line current is shown.
- **Sizes**: transformers use the next standard kVA; overcurrent and conductor starting sizes come from `offline-calculators.js`. Nothing is sized above 750 V.
- **Fault**: bolted symmetrical, series impedance, 4 × FLA motor contribution (on for new drawings, can be switched off). Cable resistance uses K = 12.9 (copper) or 21.2 (aluminum) ohm-cmil/ft and 0.00005 ohm/ft reactance. A supply with no fault level is treated as unlimited.
- **Voltage**: I(R cos + X sin) through wires and transformers, plus a starting dip at 6 × FLA.
- With a loop or a second supply, automatic sizes are left out and the studies below supply every current, voltage and fault level.

## Panels and branch circuits
Tap a panel, then **Branch circuits**. Each circuit has a kind, load, poles, length, demand and space. With circuits, the panel's own load field is replaced by their demand.
- **Phase** follows the space: each row down is the next phase. New circuits go to a light phase; **Balance phases** moves them all, largest first.
- **Breaker**: next standard size at or above the load, or load / 0.8 when continuous (Rule 8-104, breakers marked for 80 %). Lighting and receptacles: up to 12 outlets on 15 A and 16 on 20 A (Rule 8-304 as changed in the 2021 Code). 1 A per outlet is a planning load, not a Code value. A range counts as 8 kW plus 40 % over 12 kW for its own circuit (Rule 8-300) and starts at 40 A. Motors use the motor worksheet: wire at 125 %, breaker at or under 250 %.
- **Wire**: the app's 75 °C column, with small wire held to its Rule 14-104(2) breaker. With a length it is made larger until the drop is 3 % or less.
- **Demand**: the circuits with their own demand %, or the single dwelling worksheet (`service/residential`, Rule 8-200) from the living area. The dwelling result is not treated as continuous (Rule 8-200(3)). Tankless, pool and spa heaters need 100 % and are not separated from other loads over 1500 W.
- **Load by phase** in the schedule is the vector sum of the line currents. Until 2026-12-27 it was the volt-amperes of each phase over the voltage to neutral, which read low for two-pole loads on 120/208 V (27.7 A for one 32 A load). The one-line's own load current was already a vector sum.
- Not decided: where ground-fault, arc-fault and tamper-resistant devices are needed, required circuits (Section 26), temperature and grouping corrections.

## Sizing a transformer
Leave its kVA blank. The size is the next standard kVA at or above the load below it, on its busiest phase, plus **Room for growth**. With no load entered yet, it plans on 80 % of the rating of the first panel or bus below and says so. **What size?** compares neighbouring sizes. A panel offers **Put one before this** and **Feed another panel through one**; a wire offers **Put a transformer in this wire**. Breakers are added with it.
- **Wire behind a breaker.** A feeder wire suits the nearest breaker or fuse ahead of it, past switches, meter bases and transfer switches. After a transfer switch it suits the larger of the two supplies. Wire straight from a supply suits the first breaker it runs to, the main breaker in its panel, or the service size of a switch that is the main. Where a switch or meter base feeds several breakers, the unprotected wire ahead of it carries them all added together. Wire from a generator also carries its nameplate current. Until 2027-01-01 a switch in between hid the breaker, so a light load gave a wire too small for it.
- **Both sides of a transfer switch** have sizes, whichever side is on. The side that is off is worked out with that side on, and a wire that carries more with the switch the other way takes the larger size.
- **Meter base** is a switch with `kind: 'meter'`. Studies, ETAP and older app versions read it as a closed switch.
- A main or feeder breaker is held to the rating of the panel it protects, is not smaller than a transformer breaker it feeds, and the wire matches the breaker ahead of it.
- Seen from a delta primary, a load from one secondary phase to neutral is a load between two primary phases. Continuous panel load adds 25 % to feeder wires and breakers.

## Corrections, raceways and material list
`one-line-takeoff.js` holds these; none of it invents a Code table value.

- **Correction factor.** One number per feeder wire and per branch circuit, entered by the user from their own Code tables. It lowers the 75 °C column value the app picks from. It does not change an ampacity the user typed.
- **Raceway.** One raceway per parallel set, from the wire and raceway areas in `conduit-fill.html` (RW90 areas, 53/31/40 % limits). A test keeps the copies equal. The bond size is entered by the user and is counted only when entered. Sizes above 450 kcmil have no area there, so the app says so.
- **Fault ratings.** The Short circuit study lists each rated device at or below 750 V beside the larger of its three-phase and line-ground fault, with the next common interrupting rating. The button fills blanks only. Series ratings are not considered.
- **Motor starting.** Each motor is replaced by a fixed impedance drawing its starting current (6 × FLA unless entered) at 25 % power factor, and the load flow is solved again with everything else running. Motors behind a drive are not started. The 80 % and 90 % limits are editable planning values. Acceleration is not worked out. It was checked against a hand-worked series impedance, not against ETAP's motor starting module.
- **Material list.** Counts equipment, breakers, feeder wire, raceway and branch runs, with an extra-length allowance, and saves as CSV. Runs with no length or size are listed as not counted. Fittings, boxes, devices and supports are left out.

## Studies
Everything joined without impedance is one bus. Wires with a length and size, transformers and overhead lines are the branches.
- **Load flow**: Newton-Raphson, per unit, balanced. Sources are swing, voltage-controlled or fixed. Loads are constant kVA, constant impedance or a mix; a load entered in amps keeps those amps. Taps: `ratio = (1 + primary tap) / (1 + secondary tap)`, and the percent impedance stays on the tapped secondary voltage, as in ETAP. Voltage limits, loading cases, losses, line power transfer and alerts.
- **Short circuit**: bolted three-phase, line-line, line-line-ground and line-ground by symmetrical components at 100 % voltage and the entered taps. Running motors add current through 1 / locked-rotor ratio at X/R 10 when motor contribution is on. Winding connections decide the zero-sequence path. No decay, DC offset or interrupting-duty factors. Cable zero-sequence impedance is taken as 3 × positive.
- **Capacitors**: adds one bank at a time where it helps the limits most for its cost, then sums purchase, installation, running cost and energy saved. Prices are editable examples. Not a global optimum.
- **Coordination**: U1 to U5 and IEC C1 to C4 curves, 50A/50B, 12 × inrush, 25 × and 10 × through-fault points, fault current along lines, closest gap between relays. Suggested settings are course rules of thumb.
- **Compare**: up to ten saved revisions inside the drawing.

Checks in `one-line.test.cjs`: a looped two-source 345 kV system equals printed ETAP 19.5 load flow and short circuit reports to the printed digits (faults within 1.5 A); a 13.8 kV plant is within 0.25 percentage points with motor data inferred from the printed amps; a 4.8 kV feeder matches a worked relay assignment. These are arithmetic checks, not certification. **No arc flash.**

`one-line.test.cjs` checks a hand-worked 16 kV / 600 V / 240 V layout, an independent point-to-point fault calculation and phase loading.

## Calculation report and next step
Studies > Calculation report lists every answer with its working and rule number, using nameplate currents. It keeps four things apart: the load, the size picked, what a wire must carry and the most a device may be. Then it lists blanks and assumptions. It prints with the diagram. `EWBTakeoff.design()` builds it from the drawing's own results and sizes nothing again.

Checks opens with what to do next and a question box. The words only choose what to show ([AI_ASSIST.md](AI_ASSIST.md)).

Motors take a service factor, room temperature and Table 37 temperature. Wires take their own area, coldest and warmest temperature and joint travel. Excel files keep all of them. What was checked: [INDUSTRIAL_SIZING_AUDIT.md](INDUSTRIAL_SIZING_AUDIT.md).

## ETAP files
**ETAP 19.0.1 was used to check this on 2026-12-24.** The format is ETAP's own one-line XML (`<PDE>` with `COMPONENTS` and `CONNECTIONS`).

- **Into ETAP:** File > Export for ETAP (XML). In ETAP start a blank project, then DataX > Import XML. Importing twice adds a second copy; it does not update the first.
- **From ETAP:** DataX > Export XML – One-Line > Flat Diagram, then File > Open a file here.

### Written
Layout, connections, buses, utilities, generators, two-winding transformers, overhead lines, cables, breakers, reclosers (as HV breakers), fuses, switches, starters, motors, loads and capacitors. ETAP fills in every other field with its defaults. Points found by testing:
- ETAP needs a bus between any two impedances and never joins two buses directly. `Node n` buses and `Tie` switches are added.
- Motor load in ETAP comes from horsepower, efficiency and power factor at 745.7 W/hp. When amps are entered as well, the efficiency they imply is written.
- The load flow uses `MTLoadPercent` for the constant-kVA share of a lumped load. A load entered in amps is written as half constant kVA and half impedance.
- User-entered line ohms need `CalcButton="1"` and the same resistance at both temperatures.
- ETAP 19 refuses a single-phase transformer on a three-phase bus without its phase adapter. Single-phase branches are written as balanced equivalents with the same kVA, kW and percent drop; the app says so. Their amps and fault levels in ETAP are not single-phase values.
- Relay settings are not written.

### Read
The same equipment, plus panels as buses, synchronous motors as motors and three-winding transformers as two transformers. A cable whose ohms differ by more than 15 % from this app's value for its size is drawn as a line with ETAP's ohms. Anything else is listed under "Please check". ETAP's shipped ANSI example opens and solves.

### Results compared in ETAP 19.0.1
Six examples were exported, imported and solved there. Every three-phase bus voltage agreed within 0.002 percentage points and every three-phase, line-line, line-ground and line-line-ground fault within 0.15 % (½ cycle, 100 % voltage, all motors running, unlimited supplies aside). `one-line.test.cjs` keeps those ETAP values. ETAP 16 was not tested. This is an arithmetic check, not certification.

## Excel workbook
File > Excel workbook writes one sheet per kind of equipment for reading and editing, and opens again here. ETAP 19's Excel import accepts only the older `.xls` format and no supplies, lines or breakers, so it is not the way into ETAP. Import accepts `.xlsx` and `.csv` with common ETAP-style headings, saved drawings, and System Designer project JSON. ETAP project files (`.oti` and databases) are not read.

Numbers written as text are read by the same rules as typed numbers (`number-entry-cases.txt`). `1,500` and `1 500` are 1500. The heading's own unit may follow a number (`75 kVA`), `7 1/2` is accepted for HP, and a length may carry ft, m, km or miles. Anything else with digits in it, such as `12,5` or `480 V` under a kV heading, stops the import and is named, because a blank would be filled with a usual value. Cells with no digits (`N/A`, `TBD`) are blanks. In a CSV separated by semicolons the comma is the decimal sign, and the app says so. An unknown wire size is left blank and listed. An ETAP XML file with a comma inside a number it uses is refused.

## Splitters and taps

- A **Splitter** is a bar. The wire from it to each disconnect is a tap: its length and **This tap is in** decide between the 3 m, 7.5 m one-third and full-size rules. With either one missing, the tap stays full size and Checks asks for it.
- The feeder, main and splitter size come from `splitter-planner.js` for whatever mix is tapped: motors, welders, transformers, panels and other loads. If a mix cannot be sized there, the ordinary load sum is used. A plain **Bus** uses no tap rule, so older drawings keep their answers.
- A load has a kind (lighting, heater, arc or resistance welder) and can be continuous (125%). A welder is entered by rated current and duty cycle; its load in amps is worked out from those.
- Load pages send their load through `localStorage` key `ewb.oneLine.add.v1`. With a drawing open, the user picks the bar or a new drawing; nothing is added until then, and one Undo removes it. A bar at a different voltage is not offered.
- The feeder size used on a load page is not carried over. The drawing sizes its own feeder from everything on it, so a tap that uses the one-third rule can change size as loads are added.

One-lines and panel schedules from a photo or PDF: see `DRAWING_PHOTO_READING.md`.


## Reviewed AI Assist transformer draft

In **Transformer From Connected Loads**, open AI Assist → Single-line
drawing → Review transformer for drawing. The current estimate can
carry its proposed kVA, rated primary/secondary voltage, and phase to a
review dialog in the drawing tool. The dialog identifies the open
drawing and requires explicit confirmation. It places one
**unconnected** transformer and preserves the remaining equipment, wiring
and study settings. A planning note retains the source and flags that
nameplate, windings, impedance, X/R, and protection are unverified.
No feeder, protection or wiring is added. Check these values and the
actual supply before connecting or running studies; the drawing engine
may use defaults for blank parameters. Undo removes the item as one
edit. The same-tab draft is single-use and expires in five minutes;
changing the source estimate or saved destination before acceptance
cancels the transfer. This path is separate from the existing
splitter/tap import.

## Standby generators and transfer switches
`one-line-standby.js` (2027-01-01). **Studies > Standby power**, and the same findings in Checks.

- **Add a generator and transfer switch** on a panel or bus puts the switch ahead of it and a generator with its breaker on the second side. Ratings stay blank: they come from the nameplates.
- The drawing is worked out twice, on utility and in an outage (utilities gone, every switch on its second supply). Where a switch sits on the drawing does not change the study.
- **Locked out on generator power** (load, motor, panel, breaker, fuse, starter) drops that item only while it is fed through a switch on its second supply. A circuit inside a panel cannot be locked out by itself: give it its own breaker on the drawing.
- Ratings are judged by `checks()` in `generator-install-engine.js`, the same code as Install a Standby Generator. Do not copy a limit here.
- Also checked: feeding back around a switch, swapped or missing supplies, voltage, two neutral methods on one generator, life safety loads.
- Hardest start: one motor at its starting current with the rest running. Motors behind a drive are left out. Motor and air conditioner circuits inside a panel are taken at 6 x their amps, and the app says so.
- **Install steps** sends the loads and ratings to Install a Standby Generator (`ewb.generatorInstall.add.v1`, one day). Nothing changes there until the person accepts. It follows the first switch of that generator.
- Not worked out: voltage and frequency dip, fuel, generator decrement curves, whether breakers still trip on generator fault current.
- The older example joins the generator through two breakers. Closed together it is a fault to fix. Open, it asks for a transfer switch or an approved interlock.
- Rule meanings come from ESA and published sources: [GENERATOR_INSTALLATION.md](GENERATOR_INSTALLATION.md).
