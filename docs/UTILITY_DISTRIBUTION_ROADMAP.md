# Powerline and utility tools

One engine, `portal/src/main/resources/static/utility-math.js`, runs on every platform. Pages are drawn by `utility-tools.js`. Do not copy the formulas into native code.

| Tool ID | Page | Covers |
| --- | --- | --- |
| `conductor-weight` | `/conductor-weight.html` | Supported weight, hoist load, crossarm moment |
| `sag-tension` | `/sag-tension.html` | Exact catenary and simple formula, support tension, ruling span, clearance, temperature, ice and wind |
| `pole-guy-loading` | `/pole-guy.html` | Angle and dead-end pull, guy and anchor tension, down force, ground moment |
| `transformer-taps` | `/transformer-taps.html` | Voltage at every tap, closest tap, steps, internal drop |
| `transformer-connections` | `/transformer-connections.html` | Bushing simulator, polarity test, three-phase and open-delta banks, parallel units |
| `service-voltage-feasibility` | `/service-voltage.html` | Current, loading and drop from 120/240 V to 44 kV, substation spare, motor starting dip |
| `substation-grounding` | `/grounding-bonding.html?task=grid` | Ground grid touch and step voltage, rods and loop, fence and gates, switch handle and mat, equipment connections (`grounding-math.js`) |
| `overhead-line-layout` | `/overhead-layout.html` | Existing tool, moved to this category with the same ID and path |

## Models and limits

- **Weight:** level spans, low point at mid-span. No uplift or weight-span shift from height differences.
- **Sag:** level supports. The catenary is solved, not approximated. The change-of-state equation is parabolic and elastic, without creep or separate steel and aluminum behaviour. Glaze ice is 900 kg/m³. The user enters the load case.
- **Guy:** the pole is hinged at ground and the guy takes all the pull. Pole bending, buckling, soil, anchor holding and hardware are not checked.
- **Taps:** taps on the primary only. Other rows scale the present reading and assume the same load.
- **Simulator:** ideal coils. Voltages come from a node solver, so any set of jumpers gives a real answer. It does not show current direction or fault current.
- **Parallel:** equal X/R assumed. Polarity, phase shift and sequence are user confirmations, never inferred.
- **Service voltage:** drop is for the new load only. Every voltage uses the same conductor data. No insulation, protection, fault or reliability check. No utility capacity data is included or implied.

Except `substation-grounding`, which names Section 36 rules (see the verification register), none of these tools applies a CEC, CSA C22.3 or utility rule. None gives an approval.

## Conductor data

The two training columns are stored separately. Selecting a conductor uses the column for the units on screen.

| Conductor | kg/m | lb/ft | Finding | Status |
| --- | --- | --- | --- | --- |
| 1/0 ACSR | 0.217 | 0.145 | Matches Southwire Raven 6/1, 145 lb/1000 ft, rated strength 4380 lb | Weight matched |
| 3/0 ACSR | 0.345 | 0.230 | Matches Southwire Pigeon 6/1, 230 lb/1000 ft, rated strength 6620 lb | Weight matched |
| 336 kcmil aluminum | 0.470 | 0.315 | Columns agree. Stranding not stated | Unverified |
| 556 kcmil aluminum | 0.787 | 0.519 | Columns differ by 1.9% | Conflict |
| 1/0 copper | 0.479 | 0.320 | Southwire lists 326 lb/1000 ft for 7-strand | Unverified |
| 4/0 copper | 0.972 | 0.640 | 0.972 kg/m is stranded (653 lb/1000 ft). 0.640 lb/ft is solid (640.5 lb/1000 ft) | Conflict |

Sources: [Southwire SPEC 80100](https://cabletechsupport.southwire.com/tile/23/spec/80100/?country=US), [Southwire 4/0 bare copper](https://southwire.com/wire-cable/copper-bare-covered/bare-copper-wire-and-cable/p/10704542), [Southwire SPEC 10080](https://cabletechsupport.southwire.com/tile/1/spec/10080/?country=US), [Service Wire bare copper](https://www.servicewire.com/ServiceWire/ReferenceDocs/Products/ConversionFactors.pdf). Checked 2026-12-24. Matching a catalogue weight is not approval for field use.

## Tests

`portal/src/test/js/utility-math.test.cjs` holds the training examples from the brief and independent checks: the solved catenary is put back into its own curve and its length is integrated numerically, and the temperature result must keep the same unstretched length. `scripts/test-utility-tools-browser.cjs` runs six pages in four themes at six sizes, plus input, unit, error and simulator checks. CI: `verify-utility-tools.yml`.

## Next

- [ ] Independent review of formulas and wording by a powerline technician or engineer
- [ ] Conductor table: AAC, AAAC and covered types with area, modulus and expansion, from manufacturer sheets
- [ ] Unequal support heights and uplift
- [ ] Current direction and labelled backfeed path in the simulator
- [ ] Pole class and soil checks, only with a licensed or public source
- [ ] Clearance rules, only with licensed CSA C22.3 or utility data
- [ ] Save to projects through the existing account records
- [ ] Practice questions based on these tools
