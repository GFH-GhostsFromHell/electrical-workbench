# One-line drawing tool

`one-line.html` (page), `one-line.js` (screen), `one-line-engine.js` (what is connected, estimates), `one-line-exchange.js` (files). All packaged in the Android, iPhone, Windows and JavaFX apps; the page makes no network request.

## Estimates
Radial network from each utility or generator, nominal voltages, constant power, transformer losses left out.
- **Load**: complex power added upward. Single-phase loads and single-phase transformers keep their phase pair, and the highest line current is shown.
- **Sizes**: transformers use the next standard kVA; overcurrent and conductor starting sizes come from `offline-calculators.js`. Nothing is sized above 750 V.
- **Fault**: bolted symmetrical, series impedance, optional 4 × FLA motor contribution. Cable resistance uses K = 12.9 (copper) or 21.2 (aluminum) ohm-cmil/ft and 0.00005 ohm/ft reactance. A supply with no fault level is treated as unlimited.
- **Voltage**: I(R cos + X sin) through wires and transformers, plus a starting dip at 6 × FLA.
- Loops and parallel supplies are reported, not solved. This is not a load flow, coordination or arc flash study.

`one-line.test.cjs` checks a hand-worked 16 kV / 600 V / 240 V layout, an independent point-to-point fault calculation and phase loading.

## ETAP files
ETAP's DataX **Excel - Open Format** import reads worksheets of buses, cables, two-winding transformers, induction motors and lumped loads (https://etap.com/product/excel-access-interface). The export writes those sheets with bus IDs. Supplies, generators and protective devices go on extra sheets because that import does not list them. The `Drawing` and `Panels` sheets only restore the drawing in this app.

Import accepts `.xlsx` and `.csv` with common ETAP-style headings, saved drawings, and System Designer project JSON. ETAP project files (`.oti` and databases) are not read. **Not tested with a licensed copy of ETAP; it needs a real ETAP export to confirm the headings.**
