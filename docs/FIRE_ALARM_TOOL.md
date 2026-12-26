# Fire Alarm & Security Circuits

`/fire-alarm.html`, catalogue ID `calc-firealarm`. Arithmetic in `fire-alarm-math.js`, page and drawings in `fire-alarm.js`, run by the shared `utility-tools.js`. A link can open one job with `?task=`.

| Task | Answers |
| --- | --- |
| `horns` | Voltage at every horn and strobe, smallest wire, most devices. Class B, or Class A from its worse end |
| `battery` | Amp hours and the next battery size for standby plus alarm |
| `wiring` | Tap a wire to break it and see which devices die and what the panel shows, including a T-tap |
| `meter` | What an ohmmeter reading across a disconnected pair points to, with distance to a short |
| `annun` | Annunciator wire size, voltage loss, longest run and terminals |
| `booster` | Load on each booster output and in total, and its terminals |
| `isolator` | Tap a group on an addressable loop to short or break it, with and without isolators, Class A or B |
| `relay` | Which relay contact to use, whether it can switch the load, and the address switches |
| `monitor` | Monitor module wiring in Class A or B, and what the panel hears |
| `home` | How many smoke and CO alarms a house needs, and where |
| `power` | Security panel device load, battery, and plug-in transformer wire |
| `zone` | Meter reading and panel response for each zone wiring and fault |

The older worksheet (`guided-calculators.html?tool=firealarm`) is still there and unchanged. The catalogue now points here.

## Where the numbers come from

- **Wire:** solid copper resistance at 20 °C, corrected to 75 °C for horn circuits and transformer wire, 20 °C for the meter job.
- **Standby and alarm times:** Building Code Article 3.2.7.8, from published text of the Ontario and National codes. Not compared with a licensed 2024 copy.
- **20.4 V start, 16 V device minimum:** common published practice for 24 V horn circuits. Both can be edited.
- **4.7 kΩ, 7 A total, 26 Ah charger:** the Fire-Lite MS-10UD-7 data sheet. That sheet covers the US-listed panel, not the ULC version. It also gives a 2 V wiring drop limit, which is an optional box here and starts blank.
- **700 mA, 16.5 V, 40 VA, 5.6 kΩ, 6 mm separation, unswitched receptacle:** the wiring label inside a DSC PC1616, read from the owner's photo. The 110 mA board current is an assumption that agrees with that label's 24 hour battery note.
- **Isolator, relay and monitor terminals:** the ULC labels on Notifier ISO-XA, FRM-1A and FMM-1A modules, read from the owner's photos. Notifier's newer FRM-1 sheet mentions older terminal numbers, so the page says to follow the label in hand.
- **25 devices between isolators, a relay base as 2.5:** Notifier DN-2243. **Relay contact limits:** I56-3502-004. **47 kΩ and Class A without a resistor:** the FMM-1 data sheet.
- **Annunciator:** Fire-Lite ANN-80 instructions 52749 (48 mA, terminals) and data sheet (8 units, 6,000 ft, 1.2 V loss). A distance table in the N-ANN-80 sheet works out to about 6 V, not 1.2 V. The tool uses 1.2 V.
- **Booster:** 3 A an output, 10 A or 6.5 A in all, 200 mA auxiliary, 15 kΩ, SENSE and TROUBLE terminals and the 30 second wait, from the ULC label of an Edwards APS10A in the owner's photo.
- **27.6 V charging:** the MS-10UD-7 data sheet, shown as an example only. Power-up order is left to the panel's manual.
- **4.7 kΩ in Canada:** the owner's photo of a ULC-listed Fire-Lite/Notifier EOL-CR plate shows a yellow, violet, red resistor, which is 4.7 kΩ.
- **House alarms:** Ontario Fire Code guidance on ontario.ca (smoke alarms on every storey and outside sleeping areas; CO alarms on every storey since 2026-01-01). Bedrooms since 2014 from municipal guidance on the Building Code.
- **Rule 32-200** (alarm branch circuit): published guides to the Canadian Electrical Code, not the licensed text.
- Device currents are examples, and say so.

## Not covered

Candela and sound coverage, detector spacing, loop length and capacitance, sounder bases, two-wire detector compatibility, synchronizing strobes, battery discharge curves, and verification to CAN/ULC-S537.

## The photos

The owner's 50 photos (training boards and a store aisle, 2026-12-26) were used as reference. None is stored in the repository or shown in the app. The drawings are plain shapes, not a maker's product. No photo shows a power transformer, so the transformer sizing and connection tools are unchanged.
