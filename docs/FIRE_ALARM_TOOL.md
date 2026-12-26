# Fire Alarm & Security Circuits

`/fire-alarm.html`, catalogue ID `calc-firealarm`. Arithmetic in `fire-alarm-math.js`, page and drawings in `fire-alarm.js`, run by the shared `utility-tools.js`. A link can open one job with `?task=`.

| Task | Answers |
| --- | --- |
| `horns` | Voltage at every horn and strobe, smallest wire, most devices. Class B, or Class A from its worse end |
| `battery` | Amp hours and the next battery size for standby plus alarm |
| `wiring` | Tap a wire to break it and see which devices die and what the panel shows, including a T-tap |
| `meter` | What an ohmmeter reading across a disconnected pair points to, with distance to a short |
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
- **House alarms:** Ontario Fire Code guidance on ontario.ca (smoke alarms on every storey and outside sleeping areas; CO alarms on every storey since 2026-01-01). Bedrooms since 2014 from municipal guidance on the Building Code.
- **Rule 32-200** (alarm branch circuit): published guides to the Canadian Electrical Code, not the licensed text.
- Device currents are examples, and say so.

## Not covered

Candela and sound coverage, detector spacing, addressable loops, two-wire detector compatibility, synchronizing strobes, battery discharge curves, and verification to CAN/ULC-S537.

## The photos

The owner's 20 photos (training boards and a store aisle, 2026-12-26) were used as reference. None is stored in the repository or shown in the app. The drawings are plain shapes, not a maker's product. No photo shows a power transformer, so the transformer sizing and connection tools are unchanged.
