# Install a Transformer

`transformer-install.html` (`transformer-install.js`, `transformer-install-engine.js`). Catalogue ID `transformer-install`.

The person picks a connection and enters the nameplate. The page draws the connection, gives the breaker and wire currents, and lists every step in order with ticks. The last stage shows the voltages to expect and reads the ones entered.

## Connections
| Connection | Supply | Load | Neutral |
| --- | --- | --- | --- |
| Step-down, delta to wye | H1 H2 H3 | X1 X2 X3 | X0 |
| Step-up, delta to wye | X1 X2 X3 | H1 H2 H3 | H0 |
| Step-down unit fed backwards | X1 X2 X3 | H1 H2 H3 | None. X0 stays empty |
| Delta to delta | High side is always H | | None |
| 120/240 V three-wire | H1 H2 | X1 X4 | X2–X3 |
| 120 V two-wire | H1 H2 | X1–X3 | X2–X4 |
| Three units, delta to wye | As in the connection simulator | | Three X2 joined |
| Three units, delta to delta | As in the connection simulator | Corner left open and measured first | None |

Not covered: over 750 V, liquid-filled units, autotransformers (buck-boost), open delta and units in parallel.

## Rules it keeps
- **No second calculation.** Sizes come from `transformerProtection` in `offline-calculators.js`. The tests compare them.
- Ticks and readings belong to one exact setup. Changing an input shows that setup's own list. They stay on the device, for the last 12 setups. Save or print keeps a copy with the job.
- A tick is a record. It is never an approval.
- A size handed over in the address does not replace the page's own entries.
- "Must do" marks a step where a mistake can hurt someone or wreck the unit.
- Bank connections match `bank()` in `utility-math.js`. A test compares them.

## The video it was checked against
Electrician U, "How to Install a Transformer", September 9, 2024: a 15 kVA, 208 V to 480 V step-up, read from its transcript on 2026-12-31 (the picture was not reviewed frame by frame). It follows the NEC. Its order of work is the base for the stages. Its currents (41.6 A and 18 A) and its 60 A breaker match the calculator.

| In the video | On this page | Why |
| --- | --- | --- |
| About 3 in. behind the unit | Nameplate distance, at least 150 mm, 300 mm from combustibles | Rule 26-246; ABB gives 6 in. and 12 in. |
| No load-side breaker, main-lug panel | Load-side protection is the default. Supply-only is a "must do" question for the inspector | Rules 14-606 and 26-254. 60 A acts like 26 A at 480 V |
| No. 12 would do on the load side | Wire must suit the device ahead of it | Rule 26-256 |
| Taps, torque, shipping bolts, insulation test and labels not mentioned | Each is a step | Maker guides |
| Tested with the covers off | Covers on, read at the first disconnect | Safer, same readings |
| Brown, orange or yellow, purple colours | Red, black, blue | Canadian practice |
| Neutral, grounds and electrode joined at H0 | Same, and only there | Rule 10-212 |
| Bonding bushings both sides | Same | |

## Sources
- ESA Bulletin 2-9-9: working space, 1 m access above 50 kVA (Rule 2-312), and Rule 26-246 for ventilation.
- Technical Safety BC IB-EL 2017-02, revision 3: disconnect (26-248), marking, bonding, and grounding through the supply's bonding conductor (10-212).
- IAEI Magazine on C22.1:24 Rules 26-250 to 26-258, and on Rule 10-212 (2018 edition).
- Hammond IOMGDDI, Schneider 43006-850-01, ABB 1TQC1930E0001: handling, shipping bolts, cable entry, taps, torque, tests, reverse feed inrush.
- Reverse feed with X0 left empty: contractor accounts of makers' instructions, not a maker's document. The step sends the person to the maker first.

## Still unverified
None of this was compared with a licensed Code book. Confirm first:
1. Rule 26-246 distances (150 mm and 300 mm). The rule number is from ESA. The distances match ABB's guide but were not read in the Code.
2. Whether a supply-side device alone may protect the load-side panel (14-606 through a transformer).
3. The ground detector rule for ungrounded systems, and when a delta must be grounded instead.
4. Grounding through the supply's bonding conductor. BC allows it. Ontario's position was not found.
5. Rule 26-004 for a combustible floor.

A reading within 5% of the nameplate, and 2 V from neutral to ground, are planning marks, not Code limits.

## Platforms
Website, Android and Windows carry the page offline. iPhone opens the hosted page from Workspaces; the App Store branch must pack the three files with `scripts/prepare-ios-worksheets.py` when it next takes main.
