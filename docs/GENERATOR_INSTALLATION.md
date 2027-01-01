# Install a Standby Generator

`generator-install.html` (`generator-install.js`, `generator-install-engine.js`). Catalogue ID `generator-install`. The older `standby-generator` worksheet keeps its ID and its formula, and links here.

| Section | What it does |
| --- | --- |
| Loads | Nameplate amps, motors with locked-rotor amps, and loads locked out on generator power |
| Setup | Hookup, system, fuel and neutral, then a check of each rating, and a one-line drawing that shows where the neutral is bonded |
| Site | Distances measured against what is needed, and a top view |
| Steps | The full procedure for the choices made, with ticks and first-run readings |
| Parts | A list with wire lengths from the run |

Three hookups: whole building with the switch as the new main, whole panel after the main, or chosen circuits. Four systems: 120/240 V, 120/208 V, 347/600 V, 277/480 V. Automatic or manual. Natural gas, propane or diesel.

Not covered: life safety supplies (Section 46, CSA C282), running in parallel with the utility, over 750 V, generators in parallel, portable units.

## Rules it keeps
- **A blank is never a pass and never zero.** A load with no amps stops the answer. A distance that was not measured says Fill in.
- No typical amps are offered. Quick-add gives a name and a voltage only. The opening example is marked as one.
- Running kW is taken as kVA when no power factor is given, and kVA is added straight. Both give the larger answer.
- Hardest start: everything running, and one motor at its locked-rotor amps. Two motors starting together is not worked out.
- Three-phase kVA is never guessed from kW.
- Ticks and readings belong to the hookup, system, neutral, fuel and switch type. Typing a rating does not clear them.
- A tick is a record. It is never an approval.

## Where the neutral is bonded
From ESA Bulletin 10-10-10. ESA names bonding errors among the common defects on these jobs.

| Transfer switch | Generator neutral | Label | Poles |
| --- | --- | --- | --- |
| Does not switch the neutral | Not bonded, no electrode | NEUTRAL FLOATING | 2, or 3 for three-phase |
| Switches the neutral | Bonded once, with an electrode | NEUTRAL BONDED TO FRAME | 3, or 4 for three-phase |
| No neutral loads (three-phase) | Bonded once, with an electrode, not joined to the utility neutral | NEUTRAL BONDED TO FRAME | 3 |

The bulletin describes three-phase switches. The 120/240 V poles follow the same idea and were not read in it.

## Sources, read 2027-01-01
- ESA Bulletins 10-10-10 (generator grounding), 10-24-2 (whole house transfer switch bonding), 2-11-27 (plan review: 400 A three-phase, 600 A single-phase, life safety, over 10 kW in parallel), 2-10-17 (1 m from a natural gas vent).
- ESA podcast episode 8 transcript: 3 m from propane vents, 300 mm between gas and electrical in a trench, panel-cover interlocks not accepted, test with the utility really off.
- TSSA advisory FS-273-25: base for small gas units, top at least 2 in. above the ground.
- Generac installation manuals A0005151099 and the May 2023 10–26 kW guide: 18 in., 3 ft and 5 ft clearances, carbon monoxide alarms, gas pressure checks, 20–30 minute load run, 59.5–60.5 Hz with no load. They follow United States codes.
- Kohler 12RES manual: 10 ft from furnace and similar intakes.
- Electrical Industry Canada, Section 28 guide: Rules 28-902 to 28-914.

These were read through an extract of each page, not line by line.

## Still unverified
None of this was compared with a licensed Code book. Confirm first:
1. Exhaust distance to windows, doors and intakes under CSA B149.1:25 with the Ontario changes. The page shows maker figures.
2. Rule 28-904: 100% and 115% of the nameplate current.
3. Rule 14-612 wording, and whether an ordinary interlock is accepted outside Ontario.
4. A switched neutral on a 120/240 V service.
5. Rule numbers 10-210, 10-212 and 10-214 in the 2024 edition.
6. Transfer switch rating against the larger of the two supplies. This is a plain comparison, not a quoted rule.

Within 5% of nominal volts, 0.5 Hz with no load and 2 Hz loaded are planning marks, not limits.

## Platforms
Website, Android and Windows carry the page offline. iPhone opens the hosted page from Workspaces; the App Store branch must pack the three files with `scripts/prepare-ios-worksheets.py` when it next takes main.
