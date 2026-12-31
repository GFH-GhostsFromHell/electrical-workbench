# Lighting Control Panels

`/lighting-control.html`, catalogue ID `lighting-control`. `lighting-control-math.js` holds the arithmetic and makers' limits, `lighting-control.js` the editor. The one-line drawing opens the same editor.

## What it does
- Each relay, dimmer output, LED driver or contactor pole has a name, load, circuit and breaker. Relays that share a circuit number are added on that breaker.
- Phase follows the circuit number (1-2 A, 3-4 B, 5-6 C) unless one is picked.
- Switches, keypad buttons or a selector show what they turn on, with a wiring picture.
- A missing load, breaker or label rating is reported. It is never read as zero and passed.

## On the one-line
A panel is a `load` with `kind: 'lcp'` and its details in `lcp`, handled in `syncLoad` like a welder. It is stored in amps, so load flow, fault, ETAP, Excel and the splitter see an ordinary load. The busiest phase is used on every phase, so kVA reads high for an uneven panel. A supply that does not match the panel is a Fix. JSON files keep the relays; ETAP and Excel keep only the load.

## Makers' limits and sources (read 2026-12-28)
| System | Used here | Source |
| --- | --- | --- |
| Douglas WR-6161 | 20 A ballast, 16 A electronic (277 V value used at every voltage), 2400 W tungsten at 120 V. 350 mA pulse. 4 relays a switch, 8 with WR-8001, 6 switches a relay | Douglas WR-6161/6172 sheet |
| Douglas WR-6221 | 16 A | Douglas knockout relay sheet; load types and voltage not confirmed |
| Douglas WR-4075 | 1600 mA steady, 3000 mA pulse, wire chart for No. 18 | Douglas WR-4075 sheet |
| GE RR7, RR9 | 20 A ballast to 277 V, 347 V in Canada; 20 A tungsten to 125 V; wire chart by size; over 6 relays needs a sequencer | GE low-voltage switching brochure |
| Lutron XP, GP, LP/LCP128 | 16 A a circuit; 16 A in all for each four-output LP module; GP lists 120 and 277 V, LP 120 V | Lutron 369345, 369401, 369646 |
| Lutron HomeWorks | 8 modules of 4 in a PNL-8, 5 in a PNL-5; 2000 ft link, 500 ft on No. 18 | Lutron 366963, HomeWorks QS layout. The 16 A module limit is taken from the matching Lutron module sheets |
| LED drivers | Mean Well HLG-100H-24A: 96 W, 1.2 A at 115 V, 0.5 A at 277 V, 305 V maximum, 8 on a 16 A C-curve breaker at 230 V | Mean Well sheet and the owner's photo of the label |
| DALI | 64 addresses, 250 mA, 2 V, 300 m | Tridonic DALI guide |
| Square D 8903 L | 30 A ballast, 20 A tungsten and resistive, 2 to 12 poles | Schneider class 8903 catalogue |
| Wattstopper LMCP, Leviton GreenMAX | 20 A at 347 V, used at every voltage | Makers' sheets |
| nLight ARP, others | None. The label value must be typed | |

## Practise wiring
**Practise wiring** at the top of the page, or `#practice`. A link can open one job with `#job=g3`. Not shown in the one-line. All of it is in `lighting-wiring.js`.

- Eight jobs: one or two switches, one or two relays, for Douglas 2-wire and GE 3-wire. The person joins terminals and presses the switches.
- Nothing is compared with a drawing. Joined terminals are one point; a pressed switch adds a path, one way only for 2-wire because of its diode; a relay moves when its coil is between opposite sides of the transformer. So any correct wiring passes. Tests change wires thousands of ways and check that a pass always means the job works.
- Shorts, 120 V on control wires and a switched neutral are called dangerous.
- The jobs follow the owner's George Brown College booklets (ELCL 6030, 2022), redrawn. The 2-wire diode behaviour is from the Douglas page in that booklet. The filled-in answer to question 32 of the owner's test review has no red wire between the two relays, so each switch works only its own relay. A test holds that case. Question 33 (3-wire) is complete.
- Left out: LED switches, the RMS master and relay scanner, weak current through two coils in series, breakers, bonding, boxes and wire sizes.

## Open points
- The Douglas wire chart was read from a PDF whose columns did not line up. Its own example allows 4 relays at 600 ft; the chart values used here allow 3, the safer reading. Check against a clean copy.
- Rule 8-104 is applied as 80% of the breaker for continuous lighting. Not compared with a licensed Code.
- Two-pole loads are offered for Douglas (WR-6172, 208 and 240 V only, since its CSA listing stops at 347 V), contactors and panels entered by label. Their amps are added in full to both phases, which reads slightly high beside other loads.
- Neutral and harmonic current are not worked out.
- The LED DC wire uses copper at 20 °C. The 5% warning is a rule of thumb, not a Code limit.
- The short-circuit rating is typed from the label and compared with the one-line's estimated fault. Makers' ratings depend on voltage and the breaker ahead, so none is filled in.

## Layout & circuits (fixed LED shop luminaires)
Open the third view on Lighting Control Panels or the link from Lighting Circuits. It is intentionally separate from relay-panel design and one-line load data.
- Enter a rectangular grid (1–20 rows, 1–40 per row), room dimensions, actual AC supply voltage, 15/20 A branch breaker and identical fixture input data. Change units without changing the physical dimensions.
- Example: 3 × 8 RAB RH1S-LED100A60, 100 W setting, 30 m × 10 m illustrative room. [RAB specification sheet, p. 7](https://rabdesign.ca/wp-content/uploads/2025/05/RAB_2025_01_Spec-Sheet_RH1S_EN_1.0.pdf#page=7), consulted 2026-12-31, lists maximum input A at 120/208/240/277/347 V: 0.88/0.51/0.44/0.38/0.31. The preset is an example, not a verified job label. [Maker product page](https://rabdesign.ca/product/rhs-led/) shows suspension and optional mounting accessories; verify exact fixture and attachment.
- The conservative continuous-load planning limit is 0.8 × breaker rating (CEC 2024 Rule 8-104 and [ESA bulletin 08-03-16](https://esasafe.com/assets/files/esasafe/pdf/Electrical_Safety_Products/Bulletins/08-03-16.pdf#page=1)). Maximum whole fixtures by load is floor(limit / fixture input A). Rule 8-304 allows a known-load approach rather than an automatic twelve-outlet cap; its conditions, the adopted Ontario code and actual equipment require review. No 100%-rated assembly exception is offered. General non-dwelling lighting branch circuit protection at up to 347 V is limited to 20 A (Rule 30-104); other cases/exceptions not modelled.
- At 347 V, 24 × 0.31 A = 7.44 A, inside the 12 A planning limit on a 15 A breaker. At 120 V, 24 × 0.88 A = 21.12 A, above either offered breaker limit. At 208 V, 24 × 0.51 A = 12.24 A; above 15 A × 80%, within 20 A × 80%. These are steady-state comparisons only, not approval to install.
- Use actual maximum input A from the label. When missing, estimate A = input W / (V × PF), explicitly labelled estimate. A manufacturer maximum-driver count for the actual breaker/voltage/control may reduce the calculated fixture count. Unknown inrush is always flagged; current and driver limit are cleared on a supply change. A per-row grouping may exceed a limit; the auto mode divides identical fixtures into the fewest groups allowed by the entered constraints.
- Drawing uses equal centre spacing, named circuit groups, generic junction locations and a parallel-load concept. Hook, pendant and yoke support sketches are generic, not exact maker drawings. Paths are schematic, not measured EMT routes. No lux calculation, real mounting load, wire/conduit sizing, voltage drop, emergency lighting, phase balancing, permit design, saved project plan or automatic one-line transfer. The layout exists during the page session.
- Source uses the existing packed lighting-control files; no new routes or runtime assets. iOS physical release and all native builds still require verification.
