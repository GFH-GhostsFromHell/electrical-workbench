# One-line drawing tool

`one-line.html` (page), `one-line.js` (screen), `one-line-engine.js` (what is connected, estimates), `one-line-studies.js` (load flow, short circuit, capacitors, coordination), `one-line-reports.js` (Studies panel and graph), `one-line-exchange.js` (files). All packaged in the Android, iPhone, Windows and JavaFX apps; the page makes no network request.

## Saving
Drawings save on the device as they change. **New** starts a blank page or an example and keeps the open drawing. **Drawings** lists, reopens, copies and deletes saved ones. **Clear** empties the page and can be undone. Storage is per device; `File > Save drawing file` moves one elsewhere.

## Shared and separate calculations
Transformer currents and overcurrent, motor branch, motor group, conductor and standard-size tables come from `offline-calculators.js`, the same engine as the separate calculators. Load flow, short circuit, capacitor placement, relay curves, wire impedance and the standard transformer kVA list are in the one-line files. Tests compare full-load current, wire K factor and capacitor kvar with the separate calculators.

## Quick sizes
Radial network from each utility or generator, nominal voltages, constant power, transformer losses left out.
- **Load**: complex power added upward. Single-phase loads and single-phase transformers keep their phase pair, and the highest line current is shown.
- **Sizes**: transformers use the next standard kVA; overcurrent and conductor starting sizes come from `offline-calculators.js`. Nothing is sized above 750 V.
- **Fault**: bolted symmetrical, series impedance, optional 4 × FLA motor contribution. Cable resistance uses K = 12.9 (copper) or 21.2 (aluminum) ohm-cmil/ft and 0.00005 ohm/ft reactance. A supply with no fault level is treated as unlimited.
- **Voltage**: I(R cos + X sin) through wires and transformers, plus a starting dip at 6 × FLA.
- With a loop or a second supply, automatic sizes are left out and the studies below supply every current, voltage and fault level.

## Studies
Everything joined without impedance is one bus. Wires with a length and size, transformers and overhead lines are the branches.
- **Load flow**: Newton-Raphson, per unit, balanced. Sources are swing, voltage-controlled or fixed. Loads are constant kVA, constant impedance or a mix; a load entered in amps keeps those amps. Taps: `ratio = (1 + primary tap) / (1 + secondary tap)`. Voltage limits, loading cases, losses, line power transfer and alerts.
- **Short circuit**: bolted three-phase, line-line, line-line-ground and line-ground by symmetrical components at 100 % voltage and nominal taps. Winding connections decide the zero-sequence path. No decay, DC offset or interrupting-duty factors. Cable zero-sequence impedance is taken as 3 × positive.
- **Capacitors**: adds one bank at a time where it helps the limits most for its cost, then sums purchase, installation, running cost and energy saved. Prices are editable examples. Not a global optimum.
- **Coordination**: U1 to U5 and IEC C1 to C4 curves, 50A/50B, 12 × inrush, 25 × and 10 × through-fault points, fault current along lines, closest gap between relays. Suggested settings are course rules of thumb.
- **Compare**: up to ten saved revisions inside the drawing.

Checks in `one-line.test.cjs`: a looped two-source 345 kV system equals printed ETAP 19.5 load flow and short circuit reports to the printed digits (faults within 1.5 A); a 13.8 kV plant is within 0.25 percentage points with motor data inferred from the printed amps; a 4.8 kV feeder matches a worked relay assignment. These are arithmetic checks, not certification. **No arc flash.**

`one-line.test.cjs` checks a hand-worked 16 kV / 600 V / 240 V layout, an independent point-to-point fault calculation and phase loading.

## ETAP files
ETAP's DataX **Excel - Open Format** import reads worksheets of buses, cables, two-winding transformers, induction motors and lumped loads (https://etap.com/product/excel-access-interface). The export writes those sheets with bus IDs. Static loads have their own sheet. Supplies, generators, overhead lines, protective devices and settings go on extra sheets because that import does not list them. `Report` sheets hold results and are ignored on import. The `Drawing` and `Panels` sheets only restore the drawing in this app.

Import accepts `.xlsx` and `.csv` with common ETAP-style headings, saved drawings, and System Designer project JSON. ETAP project files (`.oti` and databases) are not read. **Not tested with a licensed copy of ETAP; it needs a real ETAP export to confirm the headings.**
